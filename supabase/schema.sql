-- =====================================================================
-- Orbite — classement en ligne (version 2.0)
-- À coller dans Supabase : SQL Editor > New query > Run.
-- Le script peut être relancé sans risque (il remplace les fonctions).
--
-- Principe de sécurité : le jeu (clé publique) n'a AUCUN accès direct
-- aux tables. Il passe uniquement par des fonctions qui vérifient tout
-- côté serveur : set_pseudo, submit_score, get_leaderboard, player_info,
-- set_skins et player_profile (2.3).
-- =====================================================================

-- ---------- Tables ----------
create table if not exists public.players (
  id            uuid primary key,                 -- identifiant secret, créé sur l'appareil du joueur
  pseudo        text not null,
  pseudo_key    text not null unique,             -- pseudo normalisé (minuscules, sans accents) : unicité
  created_at    timestamptz not null default now(),
  last_score_at timestamptz
);

create table if not exists public.scores (
  id          bigint generated always as identity primary key,
  player_id   uuid not null references public.players(id) on delete cascade,
  laps        integer not null check (laps between 0 and 100000),
  duration    real    not null check (duration between 0 and 36000),   -- secondes de jeu (hors pause)
  gems        integer not null check (gems >= 0),
  best_chain  integer not null check (best_chain >= 0),                -- meilleure série de frôlements
  version     text,
  created_at  timestamptz not null default now()
);
create index if not exists scores_created_at_idx on public.scores (created_at);
create index if not exists scores_player_idx     on public.scores (player_id);

-- Historique des changements de pseudo (limite de 3 par mois, « anciennement … », pseudo réservé 30 jours)
create table if not exists public.pseudo_changes (
  id          bigint generated always as identity primary key,
  player_id   uuid not null references public.players(id) on delete cascade,
  old_pseudo  text not null,
  old_key     text not null,
  new_pseudo  text not null,
  changed_at  timestamptz not null default now()
);
create index if not exists pseudo_changes_player_idx on public.pseudo_changes (player_id, changed_at);
create index if not exists pseudo_changes_oldkey_idx on public.pseudo_changes (old_key, changed_at);

-- Skins des joueurs (2.3) : affichés dans le profil public. Envoyés par le jeu (set_skins) ; null = pas encore envoyés.
alter table public.players add column if not exists skin     text;
alter table public.players add column if not exists skins    text[];
alter table public.players add column if not exists skins_at timestamptz;
alter table public.players add column if not exists grade smallint;      -- 2.9.1 (voir section 8)
alter table public.players add column if not exists grade_at timestamptz;

-- Aucun accès direct aux tables depuis le jeu : sécurité au niveau des lignes activée, sans règle d'accès.
alter table public.players enable row level security;
alter table public.scores  enable row level security;
alter table public.pseudo_changes enable row level security;
revoke all on public.players, public.scores, public.pseudo_changes from anon, authenticated;

-- ---------- Outils ----------
-- Pseudo normalisé : minuscules, accents retirés, chiffres « leet » remplacés.
create or replace function public.orbite_norm(p text) returns text
language sql immutable as $$
  select translate(lower(p),
    'àâäáãåçéèêëíìîïñóòôöõúùûüýÿ013457@$',
    'aaaaaaceeeeiiiinooooouuuuyyoieastas')
$$;

-- Nombre maximal de tours possible en p_duration secondes (vitesse de la partie difficile, la plus rapide).
create or replace function public.orbite_max_laps(p_duration real) returns real
language sql immutable as $$
  select (case when p_duration <= 1.85/0.046
            then 1.75*p_duration + 0.023*p_duration^2
            else 1.75*(1.85/0.046) + 0.023*(1.85/0.046)^2 + 3.6*(p_duration - 1.85/0.046)
          end) / (2*pi())
$$;

-- Nombre minimal de tours en p_duration secondes (vitesse de la partie normale, la plus lente).
create or replace function public.orbite_min_laps(p_duration real) returns real
language sql immutable as $$
  select (case when p_duration <= 1.75/0.039
            then 1.5*p_duration + 0.0195*p_duration^2
            else 1.5*(1.75/0.039) + 0.0195*(1.75/0.039)^2 + 3.25*(p_duration - 1.75/0.039)
          end) / (2*pi())
$$;

-- Début du mois en cours (heure de Paris) : le compteur de changements repart à zéro le 1er.
create or replace function public.orbite_month_start() returns timestamptz
language sql stable as $$
  select date_trunc('month', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris'
$$;

-- ---------- 1. Choisir ou changer son pseudo ----------
-- Le premier pseudo est libre ; ensuite 3 changements par mois au plus.
-- Un ancien pseudo reste réservé à son propriétaire pendant 30 jours.
-- 2.9.6 : un seul changement gratuit (pour toujours) ; ensuite 1 changement par mois (remise à zéro le 1er, heure de Paris)
-- après 3 publicités regardées (p_ad). Les changements payés en pubs sont marqués (pseudo_changes.ad).
alter table public.pseudo_changes add column if not exists ad boolean not null default false;
drop function if exists public.set_pseudo(uuid, text);
create or replace function public.set_pseudo(p_id uuid, p_pseudo text, p_ad boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_pseudo text := btrim(regexp_replace(coalesce(p_pseudo, ''), '\s+', ' ', 'g'));
  v_key    text;
  v_flat   text;
  v_old    text;
  v_old_key text;
  v_ad     boolean;
begin
  if p_id is null then raise exception 'joueur_inconnu'; end if;
  if char_length(v_pseudo) < 3 or char_length(v_pseudo) > 16
     or v_pseudo !~ '^[A-Za-z0-9À-ÖØ-öø-ÿ _.\-]+$' then
    raise exception 'pseudo_invalide';
  end if;
  v_key  := orbite_norm(v_pseudo);
  v_flat := regexp_replace(v_key, '[^a-z]', '', 'g');
  -- Filtre de grossièretés (mots inclus n'importe où, et mots courts seulement isolés)
  if v_flat ~ '(connard|connasse|salope|pute|encul|batard|nique|bite|couille|chier|putain|merde|nazi|hitler|fuck|shit|bitch|cunt|nigg|fagg|dick|pussy|whore|slut|asshole|negre|bougnoul|pedale|tapette)'
     or v_key ~ '(^|[^a-z])(pd|fdp|ntm|tg|ta mere|ta race)([^a-z]|$)' then
    raise exception 'pseudo_interdit';
  end if;
  if exists (select 1 from players where pseudo_key = v_key and id <> p_id)
     or exists (select 1 from pseudo_changes where old_key = v_key and player_id <> p_id
                and changed_at > now() - interval '30 days') then
    raise exception 'pseudo_pris';
  end if;
  select pseudo, pseudo_key into v_old, v_old_key from players where id = p_id;
  if not found then
    insert into players (id, pseudo, pseudo_key) values (p_id, v_pseudo, v_key);
    return v_pseudo;
  end if;
  if v_old = v_pseudo then return v_pseudo; end if;            -- rien ne change
  if not exists (select 1 from pseudo_changes where player_id = p_id and not ad) then
    v_ad := false;                                              -- le changement gratuit
  elsif not coalesce(p_ad, false) then
    raise exception 'pseudo_pub';                               -- gratuit déjà utilisé : il faut les publicités
  elsif exists (select 1 from pseudo_changes where player_id = p_id and ad and changed_at >= orbite_month_start()) then
    raise exception 'pseudo_limite';                            -- déjà un changement par pub ce mois-ci
  else
    v_ad := true;
  end if;
  insert into pseudo_changes (player_id, old_pseudo, old_key, new_pseudo, ad) values (p_id, v_old, v_old_key, v_pseudo, v_ad);
  update players set pseudo = v_pseudo, pseudo_key = v_key where id = p_id;
  return v_pseudo;
end $$;

-- Infos du joueur pour le jeu (2.9.6) : pseudo, changement gratuit encore disponible (free), changement par publicités
-- possible ce mois-ci (ad_ok), date de remise à zéro. changes_left reste pour les anciennes versions du jeu.
create or replace function public.player_info(p_id uuid) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'pseudo', x.pseudo, 'free', x.free, 'ad_ok', x.ad_ok,
    'changes_left', case when x.free then 1 else 0 end,
    'next_reset', to_char(orbite_month_start() at time zone 'Europe/Paris' + interval '1 month', 'YYYY-MM-DD'))
  from (select p.pseudo,
          not exists (select 1 from pseudo_changes c where c.player_id = p.id and not c.ad) as free,
          not exists (select 1 from pseudo_changes c where c.player_id = p.id and c.ad and c.changed_at >= orbite_month_start()) as ad_ok
        from players p where p.id = p_id) x
$$;

-- ---------- 2. Envoyer le score d'une partie ----------
create or replace function public.submit_score(
  p_id uuid, p_laps integer, p_duration real, p_gems integer, p_best_chain integer, p_version text default null
) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_last timestamptz;
  v_today integer;
begin
  select last_score_at into v_last from players where id = p_id;
  if not found then raise exception 'joueur_inconnu'; end if;

  -- Limites d'envoi : une partie toutes les 3 secondes au plus, 400 par jour au plus.
  if v_last is not null and now() - v_last < interval '3 seconds' then raise exception 'trop_rapide'; end if;
  select count(*) into v_today from scores where player_id = p_id and created_at > now() - interval '1 day';
  if v_today >= 400 then raise exception 'trop_rapide'; end if;

  -- Vraisemblance : tours cohérents avec le temps joué (dans les deux sens), éclats et frôlements plafonnés.
  if p_laps is null or p_duration is null or p_gems is null or p_best_chain is null
     or p_laps < 0 or p_duration < 0 or p_gems < 0 or p_best_chain < 0
     or p_laps > orbite_max_laps(p_duration) * 1.03 + 1
     or p_laps < orbite_min_laps(p_duration) * 0.97 - 2
     or p_gems > 3 * floor(p_laps / 5.0) + 3
     or p_best_chain > 3 * p_laps + 3 then
    raise exception 'score_impossible';
  end if;

  insert into scores (player_id, laps, duration, gems, best_chain, version)
  values (p_id, p_laps, p_duration, p_gems, p_best_chain, left(p_version, 16));
  update players set last_score_at = now() where id = p_id;
  return true;
end $$;

-- ---------- 3. Lire un classement ----------
-- p_sort   : 'laps' (tours), 'gems' (éclats), 'chain' (meilleure série de frôlements)
-- p_period : 'week' (depuis lundi, heure de Paris) ou 'all' (tous les temps)
-- Une seule ligne par joueur (son meilleur résultat), + la ligne du joueur s'il est hors du top.
drop function if exists public.get_leaderboard(text, text, uuid, integer);   -- la liste des colonnes a changé (old_pseudo)
create or replace function public.get_leaderboard(p_sort text, p_period text, p_me uuid default null, p_limit integer default 50)
returns table (rank bigint, pseudo text, old_pseudo text, laps integer, duration real, gems integer, best_chain integer, is_me boolean)
language sql stable security definer set search_path = public as $$
  with s as (
    select * from scores
    where p_period <> 'week'
       or created_at >= (date_trunc('week', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris')
  ),
  best as (
    select distinct on (player_id) player_id, laps, duration, gems, best_chain, created_at,
      case p_sort when 'gems' then gems when 'chain' then best_chain else laps end as v
    from s
    order by player_id, (case p_sort when 'gems' then gems when 'chain' then best_chain else laps end) desc, created_at asc
  ),
  ranked as (
    select rank() over (order by b.v desc) as rk, b.*, p.pseudo
    from best b join players p on p.id = b.player_id
    where b.v > 0
  )
  select rk, pseudo,
    (select c.old_pseudo from pseudo_changes c where c.player_id = ranked.player_id
      and c.changed_at > now() - interval '30 days' order by c.changed_at desc limit 1),
    laps, duration, gems, best_chain, (player_id = p_me)
  from ranked
  where rk <= least(greatest(p_limit, 1), 100) or player_id = p_me
  order by rk, created_at
$$;

-- ---------- 4. Profil public (2.3) ----------
-- Skins débloqués et skin équipé, envoyés par le jeu. Seuls les skins connus sont gardés ; la Sonde est toujours là.
create or replace function public.set_skins(p_id uuid, p_skin text, p_skins text[]) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_known text[] := array['sonde','comete','glacier','nebuleuse','aurore','trounoir','mezen','commandant','legende','regulus','supernova'];   -- grades et Régulus (2.9)
  v_skins text[];
  v_last  timestamptz;
begin
  select skins_at into v_last from players where id = p_id;
  if not found then raise exception 'joueur_inconnu'; end if;
  if v_last is not null and now() - v_last < interval '2 seconds' then raise exception 'trop_rapide'; end if;
  select array_agg(k order by array_position(v_known, k)) into v_skins
    from unnest(v_known) k where k = 'sonde' or k = any(coalesce(p_skins, '{}'));
  update players set skins = v_skins, skin = case when p_skin = any(v_skins) then p_skin else 'sonde' end, skins_at = now()
   where id = p_id;
  return true;
end $$;

-- Profil d'un joueur du classement, retrouvé par son pseudo (l'identifiant secret n'est jamais montré).
create or replace function public.player_profile(p_pseudo text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'pseudo', p.pseudo,
    'old_pseudo', (select c.old_pseudo from pseudo_changes c where c.player_id = p.id
                    and c.changed_at > now() - interval '30 days' order by c.changed_at desc limit 1),
    'since', to_char(p.created_at at time zone 'Europe/Paris', 'YYYY-MM-DD'),
    'games', (select count(*) from scores s where s.player_id = p.id),
    'laps_total', (select coalesce(sum(laps), 0) from scores s where s.player_id = p.id),
    'best', (select coalesce(max(laps), 0) from scores s where s.player_id = p.id),
    'best_date', (select to_char(s.created_at at time zone 'Europe/Paris', 'YYYY-MM-DD') from scores s
                   where s.player_id = p.id order by s.laps desc, s.created_at asc limit 1),
    'best_gems', (select coalesce(max(gems), 0) from scores s where s.player_id = p.id),
    'best_chain', (select coalesce(max(best_chain), 0) from scores s where s.player_id = p.id),
    'rank', (select 1 + count(*) from (select player_id, max(laps) m from scores group by player_id) b
              where b.m > (select coalesce(max(laps), 0) from scores s where s.player_id = p.id)),
    'skin', p.skin,
    'skins', p.skins,
    'grade', p.grade)
  from players p where p.pseudo_key = orbite_norm(btrim(coalesce(p_pseudo, '')))
$$;

-- Le jeu (clé publique) ne peut appeler QUE ces fonctions.
revoke all on function public.set_pseudo(uuid, text, boolean) from public;
revoke all on function public.submit_score(uuid, integer, real, integer, integer, text) from public;
revoke all on function public.get_leaderboard(text, text, uuid, integer) from public;
revoke all on function public.player_info(uuid) from public;
revoke all on function public.orbite_norm(text), public.orbite_max_laps(real), public.orbite_min_laps(real), public.orbite_month_start() from public;
grant execute on function public.player_info(uuid) to anon, authenticated;
grant execute on function public.set_pseudo(uuid, text, boolean) to anon, authenticated;
grant execute on function public.submit_score(uuid, integer, real, integer, integer, text) to anon, authenticated;
grant execute on function public.get_leaderboard(text, text, uuid, integer) to anon, authenticated;
revoke all on function public.set_skins(uuid, text, text[]) from public;
revoke all on function public.player_profile(text) from public;
grant execute on function public.set_skins(uuid, text, text[]) to anon, authenticated;
grant execute on function public.player_profile(text) to anon, authenticated;

-- =====================================================================
-- 5. Statistiques anonymes (2.6)
-- Événements envoyés par le jeu SANS pseudo ni identifiant de joueur : seulement un numéro tiré au hasard
-- sur l'appareil (aid). Le joueur peut couper l'envoi (Réglages > Confidentialité). Effacés après 13 mois.
-- Lecture par le propriétaire uniquement, dans l'éditeur SQL : schéma « stats » (jamais exposé au jeu).
-- =====================================================================
create table if not exists public.events (
  id         bigint generated always as identity primary key,
  aid        uuid not null,
  kind       text not null,
  data       jsonb not null default '{}',
  version    text,
  platform   text,
  at         timestamptz not null default now()
);
create index if not exists events_at_idx  on public.events (at);
create index if not exists events_aid_idx on public.events (aid, at);
alter table public.events enable row level security;
revoke all on public.events from anon, authenticated;

create or replace function public.log_events(p_aid uuid, p_version text, p_platform text, p_events jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_kinds text[] := array['open','game','tuto','buy','revive','view'];
  v_n integer := 0;
  e jsonb;
  v_at timestamptz;
begin
  if p_aid is null or jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) > 50 then raise exception 'invalide'; end if;
  if (select count(*) from events where aid = p_aid and at > now() - interval '1 day') > 2000 then raise exception 'trop_rapide'; end if;
  for e in select * from jsonb_array_elements(p_events) loop
    continue when not (e->>'k' = any(v_kinds)) or jsonb_typeof(coalesce(e->'d', '{}')) <> 'object' or length((e->'d')::text) > 600;
    begin v_at := (e->>'at')::timestamptz; exception when others then v_at := now(); end;
    if v_at is null or v_at > now() or v_at < now() - interval '30 days' then v_at := now(); end if;
    insert into events (aid, kind, data, version, platform, at)
    values (p_aid, e->>'k', coalesce(e->'d', '{}'), left(p_version, 20), left(p_platform, 20), v_at);
    v_n := v_n + 1;
  end loop;
  if random() < 0.01 then delete from events where at < now() - interval '13 months'; end if;   -- ménage
  return v_n;
end $$;
revoke all on function public.log_events(uuid, text, text, jsonb) from public;
grant execute on function public.log_events(uuid, text, text, jsonb) to anon, authenticated;

-- ---------- Vues pour le propriétaire (éditeur SQL : select * from stats.jours;) ----------
create schema if not exists stats;
revoke all on schema stats from public, anon, authenticated;

-- Hors adresse de test (version « -test ») et hors entraînement.
create or replace view stats.parties as
  select aid, at, version, platform, (data->>'laps')::int laps, (data->>'dur')::int duree, (data->>'gems')::int eclats,
         (data->>'hard')::boolean difficile, (data->>'revived')::boolean seconde_chance, (data->>'record')::boolean record
  from public.events where kind = 'game' and version not like '%-test' and data->>'train' is null;

-- Une ligne par jour (heure de Paris) : appareils actifs, nouveaux, parties, tours.
create or replace view stats.jours as
  with ev as (select aid, (at at time zone 'Europe/Paris')::date jour, kind, data, platform from public.events where version not like '%-test'),
  premiers as (select aid, min(jour) jour from ev group by aid)
  select e.jour,
    count(distinct e.aid) as appareils_actifs,
    (select count(*) from premiers p where p.jour = e.jour) as nouveaux,
    count(*) filter (where kind = 'game' and data->>'train' is null) as parties,
    round(avg((data->>'laps')::int) filter (where kind = 'game' and data->>'train' is null), 1) as tours_moyens,
    max((data->>'laps')::int) filter (where kind = 'game' and data->>'train' is null) as tours_max,
    count(distinct e.aid) filter (where platform like '%-app') as appareils_appli_installee
  from ev e group by e.jour order by e.jour desc;

-- Résumé : appareils, parties, plateformes (7 et 30 derniers jours).
create or replace view stats.resume as
  select periode,
    count(distinct aid) as appareils,
    count(*) filter (where kind = 'game' and data->>'train' is null) as parties,
    count(*) filter (where kind = 'game' and data->>'train' is not null) as entrainements,
    count(distinct aid) filter (where platform like 'ios%') as iphone,
    count(distinct aid) filter (where platform like 'android%') as android,
    count(distinct aid) filter (where platform like 'desktop%') as ordinateur,
    count(distinct aid) filter (where platform like '%-app') as appli_installee
  from (select '7 jours' periode, * from public.events where at > now() - interval '7 days' and version not like '%-test'
        union all select '30 jours', * from public.events where at > now() - interval '30 days' and version not like '%-test') x
  group by periode;

-- Quelle part des parties atteint chaque palier.
create or replace view stats.paliers as
  select count(*) as parties,
    round(100.0 * count(*) filter (where laps >= 10)  / nullif(count(*), 0), 1) as pct_10,
    round(100.0 * count(*) filter (where laps >= 30)  / nullif(count(*), 0), 1) as pct_30_pluie,
    round(100.0 * count(*) filter (where laps >= 40)  / nullif(count(*), 0), 1) as pct_40_rapides,
    round(100.0 * count(*) filter (where laps >= 50)  / nullif(count(*), 0), 1) as pct_50_inversion,
    round(100.0 * count(*) filter (where laps >= 100) / nullif(count(*), 0), 1) as pct_100,
    round(100.0 * count(*) filter (where laps >= 200) / nullif(count(*), 0), 1) as pct_200
  from stats.parties;

-- Fidélité : parmi les appareils arrivés un jour donné, combien sont revenus le lendemain, et 7 jours après.
create or replace view stats.fidelite as
  with j as (select distinct aid, (at at time zone 'Europe/Paris')::date jour from public.events where version not like '%-test'),
  f as (select aid, min(jour) premier from j group by aid)
  select f.premier as arrives_le, count(*) as appareils,
    count(*) filter (where exists (select 1 from j where j.aid = f.aid and j.jour = f.premier + 1)) as revenus_j1,
    count(*) filter (where exists (select 1 from j where j.aid = f.aid and j.jour between f.premier + 7 and f.premier + 13)) as revenus_semaine_2
  from f group by f.premier order by f.premier desc;

-- Didacticiel, skins achetés, seconde chance, écrans ouverts.
create or replace view stats.didacticiel as
  select data->>'from' as lance_depuis, count(*) as fois,
    count(*) filter (where (data->>'done')::boolean) as termines, round(avg((data->>'step')::int), 1) as etape_moyenne_quittee
  from public.events where kind = 'tuto' and version not like '%-test' group by 1;
create or replace view stats.skins as
  select data->>'skin' as skin, count(*) as achats from public.events where kind = 'buy' and data ? 'skin' and version not like '%-test' group by 1 order by 2 desc;
create or replace view stats.seconde_chance as
  select count(*) filter (where (data->>'used')::boolean) as utilisees, count(*) filter (where not (data->>'used')::boolean) as refusees,
    round(avg((data->>'laps')::int) filter (where (data->>'used')::boolean), 1) as tour_moyen_utilisee
  from public.events where kind = 'revive' and version not like '%-test';
create or replace view stats.ecrans as
  select data->>'s' as ecran, count(*) as ouvertures, count(distinct aid) as appareils
  from public.events where kind = 'view' and version not like '%-test' group by 1 order by 2 desc;
revoke all on all tables in schema stats from public, anon, authenticated;

-- Joueurs du classement (données déjà publiques du classement, par pseudo) : select * from stats.joueurs;
create or replace view stats.joueurs as
  select p.pseudo, p.created_at::date as arrive_le, count(s.id) as parties_classees, max(s.laps) as record,
    coalesce(sum(s.laps), 0) as tours, max(s.created_at) as derniere_partie, p.skin as skin_equipe,
    coalesce(array_length(p.skins, 1), 0) as nb_skins
  from public.players p left join public.scores s on s.player_id = p.id
  group by p.id order by derniere_partie desc nulls last;
revoke all on all tables in schema stats from public, anon, authenticated;


-- =====================================================================
-- 6. Défis entre amis (2.8)
-- Un joueur qui vient de battre son record peut le partager en défi (lien avec un code). L'ami a UNE partie pour
-- le battre (challenge_start enregistre la tentative). S'il gagne, il reçoit 100 éclats et choisit combien en offrir
-- (0 à 100) à celui qui l'a défié, qui les reçoit à sa prochaine ouverture du jeu (challenge_gifts).
-- =====================================================================
create table if not exists public.challenges (
  code       text primary key,
  creator    uuid not null references public.players(id) on delete cascade,
  laps       integer not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days'
);
create index if not exists challenges_creator_idx on public.challenges (creator, created_at);
create table if not exists public.challenge_runs (
  code       text not null references public.challenges(code) on delete cascade,
  player     uuid not null,
  started_at timestamptz not null default now(),
  won        boolean not null default false,
  laps       integer,
  gift       integer,
  collected  boolean not null default false,
  primary key (code, player)
);
alter table public.challenges enable row level security;
alter table public.challenge_runs enable row level security;
revoke all on public.challenges, public.challenge_runs from anon, authenticated;

-- Créer un défi : seulement avec un record déjà enregistré sur le serveur (au moins 50 tours depuis 2.8.1), 20 défis par jour au plus.
create or replace function public.create_challenge(p_id uuid, p_laps integer) returns text
language plpgsql security definer set search_path = public as $$
declare v_code text;
begin
  if not exists (select 1 from players where id = p_id) then raise exception 'joueur_inconnu'; end if;
  if p_laps is null or p_laps < 50 or p_laps > (select coalesce(max(laps), 0) from scores where player_id = p_id) then
    raise exception 'record_inconnu';
  end if;
  select code into v_code from challenges where creator = p_id and laps = p_laps and expires_at > now() + interval '1 day'
    order by created_at desc limit 1;
  if found then return v_code; end if;                                      -- même record : même défi
  if (select count(*) from challenges where creator = p_id and created_at > now() - interval '1 day') >= 20 then
    raise exception 'trop_rapide';
  end if;
  loop
    v_code := substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);   -- 8 caractères tirés au hasard
    exit when not exists (select 1 from challenges where code = v_code);
  end loop;
  insert into challenges (code, creator, laps) values (v_code, p_id, p_laps);
  return v_code;
end $$;

-- Ce que l'ami voit en ouvrant le lien.
create or replace function public.challenge_info(p_code text, p_id uuid default null) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('pseudo', p.pseudo, 'laps', c.laps, 'expired', c.expires_at < now(),
    'mine', c.creator = p_id,
    'tried', exists (select 1 from challenge_runs r where r.code = c.code and r.player = p_id))
  from challenges c join players p on p.id = c.creator where c.code = lower(p_code)
$$;

-- L'ami commence sa seule partie : enregistrée une fois pour toutes.
create or replace function public.challenge_start(p_code text, p_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare c challenges;
begin
  select * into c from challenges where code = lower(p_code);
  if not found then raise exception 'defi_inconnu'; end if;
  if c.expires_at < now() then raise exception 'defi_expire'; end if;
  if c.creator = p_id then raise exception 'ton_defi'; end if;
  if (select count(*) from challenge_runs where player = p_id and started_at > now() - interval '1 day') >= 30 then raise exception 'trop_rapide'; end if;
  insert into challenge_runs (code, player) values (c.code, p_id)
    on conflict do nothing;
  if not found then raise exception 'deja_tente'; end if;
  return true;
end $$;

-- L'ami a battu le défi : vérifications, puis il garde 100 - p_gift éclats (rendu au jeu).
create or replace function public.challenge_claim(p_code text, p_id uuid, p_laps integer, p_duration real, p_gift integer) returns integer
language plpgsql security definer set search_path = public as $$
declare c challenges; r challenge_runs;
begin
  select * into c from challenges where code = lower(p_code);
  if not found then raise exception 'defi_inconnu'; end if;
  select * into r from challenge_runs where code = c.code and player = p_id;
  if not found then raise exception 'pas_commence'; end if;
  if r.won then raise exception 'deja_gagne'; end if;
  if p_gift is null or p_gift < 0 or p_gift > 100 then raise exception 'invalide'; end if;
  if p_laps is null or p_duration is null or p_laps <= c.laps
     or p_laps > orbite_max_laps(p_duration) * 1.03 + 1 or p_laps < orbite_min_laps(p_duration) * 0.97 - 2
     or extract(epoch from now() - r.started_at) < p_duration * 0.95 - 5 then   -- la partie a vraiment duré ce temps
    raise exception 'score_impossible';
  end if;
  update challenge_runs set won = true, laps = p_laps, gift = p_gift where code = c.code and player = p_id;
  return 100 - p_gift;
end $$;

-- Celui qui a lancé le défi récupère les cadeaux (une seule fois chacun).
create or replace function public.challenge_gifts(p_id uuid) returns table (pseudo text, laps integer, target integer, gift integer)
language sql security definer set search_path = public as $$
  update challenge_runs r set collected = true
  from challenges c
  where r.code = c.code and c.creator = p_id and r.won and not r.collected
  returning coalesce((select p.pseudo from players p where p.id = r.player), 'Un ami'), r.laps, c.laps, r.gift
$$;

revoke all on function public.create_challenge(uuid, integer), public.challenge_info(text, uuid), public.challenge_start(text, uuid),
  public.challenge_claim(text, uuid, integer, real, integer), public.challenge_gifts(uuid) from public;
grant execute on function public.create_challenge(uuid, integer), public.challenge_info(text, uuid), public.challenge_start(text, uuid),
  public.challenge_claim(text, uuid, integer, real, integer), public.challenge_gifts(uuid) to anon, authenticated;

-- =====================================================================
-- 7. Grades (2.9) : « premier de la semaine » pour l'objectif Légende
-- Nombre de semaines terminées (lundi → dimanche, heure de Paris) où le joueur a été premier (ex æquo compris)
-- en tours, en éclats ou en série de frôlements.
-- =====================================================================
create or replace function public.weekly_wins(p_id uuid) returns integer
language sql stable security definer set search_path = public as $$
  with w as (
    select player_id, date_trunc('week', created_at at time zone 'Europe/Paris') as wk,
           max(laps) as l, max(gems) as g, max(best_chain) as c
    from scores
    where created_at < date_trunc('week', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris'
    group by 1, 2
  ), top as (select wk, max(l) as l, max(g) as g, max(c) as c from w group by wk)
  select count(*)::integer from w join top using (wk)
  where w.player_id = p_id and ((w.l = top.l and w.l > 0) or (w.g = top.g and w.g > 0) or (w.c = top.c and w.c > 0))
$$;
revoke all on function public.weekly_wins(uuid) from public;
grant execute on function public.weekly_wins(uuid) to anon, authenticated;

-- =====================================================================
-- 8. Grade visible dans le profil public (2.9.1) : 0 = Recrue … 4 = Légende de l'espace, envoyé par le jeu (affichage).
-- =====================================================================
alter table public.players add column if not exists grade smallint;
alter table public.players add column if not exists grade_at timestamptz;
create or replace function public.set_grade(p_id uuid, p_grade integer) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_last timestamptz;
begin
  select grade_at into v_last from players where id = p_id;
  if not found then raise exception 'joueur_inconnu'; end if;
  if p_grade is null or p_grade < 0 or p_grade > 4 then raise exception 'invalide'; end if;
  if v_last is not null and now() - v_last < interval '2 seconds' then raise exception 'trop_rapide'; end if;
  update players set grade = p_grade, grade_at = now() where id = p_id;
  return true;
end $$;
revoke all on function public.set_grade(uuid, integer) from public;
grant execute on function public.set_grade(uuid, integer) to anon, authenticated;

-- ---------- Vues qui dépendent des défis : en fin de script ----------
-- Défis dans le tableau de bord (2.8) : select * from stats.defis;
create or replace view stats.defis as
  select count(*) as defis_crees,
    count(*) filter (where created_at > now() - interval '7 days') as crees_7_jours,
    (select count(*) from public.challenge_runs) as parties_jouees,
    (select count(*) from public.challenge_runs where won) as gagnes,
    (select round(100.0 * count(*) filter (where won) / nullif(count(*), 0), 1) from public.challenge_runs) as pct_gagnes,
    (select round(avg(gift), 1) from public.challenge_runs where won) as eclats_offerts_moyenne,
    (select count(distinct player) from public.challenge_runs r where not exists (select 1 from public.players p where p.id = r.player)) as joueurs_sans_pseudo
  from public.challenges;
revoke all on all tables in schema stats from public, anon, authenticated;

-- Missions du jour et de la semaine (3.0, chiffres en 3.1) : select * from stats.missions;
-- Une ligne par mission : réussites, appareils, jours où elle était proposée, et taux de réussite = appareils qui l'ont
-- réussie ce jour-là / appareils qui ont joué ce jour-là avec les missions débloquées (grade ≥ 1 ; les parties de la 3.0,
-- sans grade, comptent toutes). Missions de la semaine : jours = jours où elle a été réussie au moins une fois.
-- 3.2 : les missions du parcours d'accueil (différentes pour chaque joueur) sont à part (« Accueil »), sans %.
create or replace view stats.missions as
  with ok as (select aid, (at at time zone 'Europe/Paris')::date jour, data->>'txt' txt, data->>'lvl' lvl, coalesce((data->>'week')::boolean, false) semaine,
                     coalesce((data->>'acc')::boolean, false) accueil
              from public.events where kind = 'view' and data->>'s' = 'mission' and version not like '%-test'),
  joue as (select (at at time zone 'Europe/Paris')::date jour, count(distinct aid) n from public.events
           where kind = 'game' and data->>'train' is null and version not like '%-test' and coalesce((data->>'grade')::int, 1) >= 1 group by 1),
  par_jour as (select txt, lvl, semaine, accueil, jour, count(distinct aid) reussi from ok group by 1, 2, 3, 4, 5)
  select case when d.accueil then (case when d.semaine then 'Accueil (semaine)' else 'Accueil' end) when d.semaine then 'Semaine' else 'Jour' end as type,
    case d.lvl when 'F' then 'Facile' when 'M' then 'Moyen' when 'D' then 'Difficile' when 'T' then 'Très difficile' when 'L' then 'Légendaire' else d.lvl end as niveau,
    d.txt as mission, sum(d.reussi) as reussites, count(*) as jours,
    case when d.semaine or d.accueil then null else round(100.0 * sum(d.reussi) / nullif(sum(j.n), 0), 1) end as pct_reussite,
    max(d.jour) as derniere_fois
  from par_jour d left join joue j on j.jour = d.jour
  group by d.accueil, d.semaine, d.lvl, d.txt
  order by d.accueil, d.semaine, pct_reussite desc nulls last, reussites desc;
revoke all on all tables in schema stats from public, anon, authenticated;

-- Tableau de bord du propriétaire (2.6) : tous les chiffres clés en une seule requête.
-- select * from stats.tableau;
create or replace view stats.tableau as
with ev as (select * from public.events where version not like '%-test'),
     p as (select * from stats.parties),
     t as (select * from ev where kind = 'tuto'),
     r as (select * from ev where kind = 'revive')
select * from (values
  (1,  'Joueurs',        'Appareils aujourd''hui',               (select count(distinct aid) from ev where at >= date_trunc('day', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris')::text),
  (2,  'Joueurs',        'Appareils sur 7 jours',                (select count(distinct aid) from ev where at > now() - interval '7 days')::text),
  (3,  'Joueurs',        'Appareils sur 30 jours',               (select count(distinct aid) from ev where at > now() - interval '30 days')::text),
  (4,  'Joueurs',        'Appareils depuis le début',            (select count(distinct aid) from ev)::text),
  (5,  'Joueurs',        'Nouveaux appareils sur 7 jours',       (select count(*) from (select aid, min(at) m from ev group by aid) x where m > now() - interval '7 days')::text),
  (6,  'Joueurs',        'iPhone / Android / ordinateur',        (select count(distinct aid) filter (where platform like 'ios%') || ' / ' || count(distinct aid) filter (where platform like 'android%') || ' / ' || count(distinct aid) filter (where platform like 'desktop%') from ev)),
  (7,  'Joueurs',        'Avec l''application installée',        (select count(distinct aid) from ev where platform like '%-app')::text),
  (8,  'Joueurs',        'Joueurs avec un pseudo (classement)',  (select count(*) from public.players)::text),
  (10, 'Parties',        'Parties aujourd''hui',                 (select count(*) from p where at >= date_trunc('day', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris')::text),
  (11, 'Parties',        'Parties sur 7 jours',                  (select count(*) from p where at > now() - interval '7 days')::text),
  (12, 'Parties',        'Parties depuis le début',              (select count(*) from p)::text),
  (13, 'Parties',        'Parties par appareil (moyenne)',       (select round(count(*)::numeric / nullif(count(distinct aid), 0), 1) from p)::text),
  (14, 'Parties',        'Tours par partie (moyenne)',           (select round(avg(laps), 1) from p)::text),
  (15, 'Parties',        'Tours par partie (médiane)',           (select percentile_cont(0.5) within group (order by laps) from p)::text),
  (16, 'Parties',        'Durée moyenne d''une partie (s)',      (select round(avg(duree)) from p)::text),
  (17, 'Parties',        'Meilleure partie (tours)',             (select max(laps) from p)::text),
  (18, 'Parties',        'Entraînements lancés',                 (select count(*) from ev where kind = 'game' and data->>'train' is not null)::text),
  (20, 'Paliers',        '% des parties ≥ 30 tours (pluie)',     (select round(100.0 * count(*) filter (where laps >= 30) / nullif(count(*), 0), 1) from p)::text),
  (21, 'Paliers',        '% des parties ≥ 40 tours (rapides)',   (select round(100.0 * count(*) filter (where laps >= 40) / nullif(count(*), 0), 1) from p)::text),
  (22, 'Paliers',        '% des parties ≥ 50 tours (inversion)', (select round(100.0 * count(*) filter (where laps >= 50) / nullif(count(*), 0), 1) from p)::text),
  (23, 'Paliers',        '% des parties ≥ 100 tours',            (select round(100.0 * count(*) filter (where laps >= 100) / nullif(count(*), 0), 1) from p)::text),
  (24, 'Paliers',        '% des parties ≥ 200 tours',            (select round(100.0 * count(*) filter (where laps >= 200) / nullif(count(*), 0), 1) from p)::text),
  (30, 'Fidélité',       'Revenus le lendemain (%)',             (select round(100.0 * sum(revenus_j1) / nullif(sum(appareils), 0), 1) from stats.fidelite where arrives_le < current_date)::text),
  (31, 'Fidélité',       'Revenus la semaine suivante (%)',      (select round(100.0 * sum(revenus_semaine_2) / nullif(sum(appareils), 0), 1) from stats.fidelite where arrives_le < current_date - 13)::text),
  (40, 'Didacticiel',    'Commencés / terminés',                 (select count(*) || ' / ' || count(*) filter (where (data->>'done')::boolean) from t)),
  (41, 'Didacticiel',    'Étape moyenne quand abandonné',        (select round(avg((data->>'step')::int + 1), 1) from t where not (data->>'done')::boolean)::text),
  (50, 'Économie',       'Skins achetés',                        (select count(*) from ev where kind = 'buy' and data ? 'skin')::text),
  (51, 'Économie',       'Skin le plus acheté',                  (select data->>'skin' from ev where kind = 'buy' and data ? 'skin' group by 1 order by count(*) desc limit 1)),
  (52, 'Économie',       'Secondes chances utilisées / refusées',(select count(*) filter (where (data->>'used')::boolean) || ' / ' || count(*) filter (where not (data->>'used')::boolean) from r)),
  (60, 'Écrans',         'Écran le plus ouvert',                 (select data->>'s' from ev where kind = 'view' group by 1 order by count(*) desc limit 1)),
  (61, 'Écrans',         'Classement / profil / skins ouverts',  (select count(*) filter (where data->>'s' = 'board') || ' / ' || count(*) filter (where data->>'s' = 'profile') || ' / ' || count(*) filter (where data->>'s' = 'shop') from ev where kind = 'view')),
  (55, 'Série',          'Séries en cours ≥ 3 / 7 / 30 jours',  (select count(*) filter (where v >= 3) || ' / ' || count(*) filter (where v >= 7) || ' / ' || count(*) filter (where v >= 30)
                                                                   from (select distinct on (aid) aid, (data->>'streak')::int v from ev where kind = 'game' and data ? 'streak' and at > now() - interval '2 days' order by aid, at desc) x)),
  (56, 'Série',          'Plus longue série en cours',            (select max((data->>'streak')::int) from ev where kind = 'game' and data ? 'streak' and at > now() - interval '2 days')::text),
  (58, 'Défis',          'Défis créés / joués / gagnés',          (select defis_crees || ' / ' || parties_jouees || ' / ' || gagnes from stats.defis)),
  (59, 'Défis',          'Éclats offerts en moyenne (sur 100)',    (select eclats_offerts_moyenne::text from stats.defis)),
  (57, 'Série',          'Protections de série achetées',         (select count(*) from ev where kind = 'buy' and data->>'item' = 'protection')::text),
  (62, 'Missions',       'Missions du jour réussies sur 7 jours', (select count(*) from ev where kind = 'view' and data->>'s' = 'mission' and not coalesce((data->>'week')::boolean, false) and at > now() - interval '7 days')::text),
  (63, 'Missions',       'Journées complètes (2 missions) sur 7 jours', (select count(*) from ev where kind = 'view' and data->>'s' = 'mission_jour' and at > now() - interval '7 days')::text),
  (64, 'Missions',       'Missions de la semaine réussies sur 30 jours', (select count(*) from ev where kind = 'view' and data->>'s' = 'mission' and coalesce((data->>'week')::boolean, false) and at > now() - interval '30 days')::text),
  (65, 'Missions',       'Mission du jour la plus réussie',       (select mission || ' (' || pct_reussite || ' %)' from stats.missions where type = 'Jour' and pct_reussite is not null order by pct_reussite desc limit 1)),
  (66, 'Missions',       'Mission du jour la moins réussie',      (select mission || ' (' || pct_reussite || ' %)' from stats.missions where type = 'Jour' and pct_reussite is not null order by pct_reussite asc limit 1)),
  (67, 'Missions',       'Écran Missions ouvert sur 7 jours',     (select count(*) from ev where kind = 'view' and data->>'s' = 'missions' and at > now() - interval '7 days')::text),
  (70, 'Réglages',       'Son coupé (% des ouvertures)',         (select round(100.0 * count(*) filter (where not (data->>'sound')::boolean) / nullif(count(*), 0), 1) from ev where kind = 'open')::text),
  (99, 'Mise à jour',    'Données à jour au',                    to_char(now() at time zone 'Europe/Paris', 'DD/MM/YYYY HH24:MI'))
) as x(ordre, rubrique, indicateur, valeur)
order by ordre;
revoke all on all tables in schema stats from public, anon, authenticated;
