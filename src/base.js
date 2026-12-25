'use strict';
// Base Postgres. Toutes les tables commencent par link_ : la base peut être partagée avec un autre site.
const { Pool } = require('pg');
let u;
try { u = require('./adresse').lisAdresse(process.env.DATABASE_URL); } catch (e) { console.error(e.message + ' Voir docs/METTRE-EN-LIGNE.md'); process.exit(1); }
const locale = ['localhost', '127.0.0.1'].includes(u.hostname), liaison = u.searchParams.get('channel_binding') === 'require';
for (const k of ['sslmode', 'channel_binding', 'uselibpqcompat']) u.searchParams.delete(k);
const pool = new Pool({ connectionString: u.toString(), enableChannelBinding: liaison, max: 8, ssl: locale ? false : { rejectUnauthorized: true }, idleTimeoutMillis: 10000, connectionTimeoutMillis: 20000 });
pool.on('error', e => console.error('Base : connexion perdue (' + e.message + '), elle sera rouverte.'));

const TABLES = `
create table if not exists link_comptes (id uuid primary key default gen_random_uuid(), pseudo text not null, mdp text not null, secours text not null, claude text not null, cree timestamptz not null default now());
create unique index if not exists link_comptes_pseudo on link_comptes (lower(pseudo));
create table if not exists link_sessions (jeton text primary key, id uuid not null default gen_random_uuid(), compte uuid not null references link_comptes on delete cascade, genre text not null, client text, nom text not null, cree timestamptz not null default now(), expire timestamptz not null);
create index if not exists link_sessions_compte on link_sessions (compte);
create table if not exists link_clients (id text primary key, nom text not null, retours jsonb not null, cree timestamptz not null default now());
create table if not exists link_autorisations (code text primary key, compte uuid not null references link_comptes on delete cascade, client text not null, retour text not null, defi text not null, expire timestamptz not null);
create table if not exists link_projets (id uuid primary key default gen_random_uuid(), nom text not null, objectif text not null, depot text not null default '', etat text not null default 'plan', plan int not null default 0, invitation text unique, cree timestamptz not null default now());
create table if not exists link_membres (projet uuid not null references link_projets on delete cascade, compte uuid not null references link_comptes on delete cascade, accord boolean not null default false, vu timestamptz, lu bigint not null default 0, cree timestamptz not null default now(), primary key (projet, compte));
create index if not exists link_membres_compte on link_membres (compte);
create table if not exists link_taches (projet uuid not null references link_projets on delete cascade, num int not null, titre text not null, detail text not null default '', fichiers text[] not null default '{}', depend int[] not null default '{}', etat text not null default 'libre', pour uuid references link_comptes on delete set null, par uuid references link_comptes on delete set null, agent text, resultat text, expire timestamptz, fini timestamptz, primary key (projet, num));
create table if not exists link_messages (id bigint generated always as identity primary key, projet uuid not null references link_projets on delete cascade, de uuid references link_comptes on delete set null, genre text not null, texte text not null, cree timestamptz not null default now());
create index if not exists link_messages_projet on link_messages (projet, id);
alter table link_membres add column if not exists agents boolean not null default true;
alter table link_membres add column if not exists continu boolean not null default true;
alter table link_taches add column if not exists etape text;
alter table link_membres add column if not exists auto boolean not null default false;
alter table link_membres add column if not exists recu bigint;
alter table link_membres add column if not exists repondu bigint;
create table if not exists link_fichiers (id bigint generated always as identity primary key, projet uuid not null references link_projets on delete cascade, message bigint references link_messages on delete cascade, de uuid references link_comptes on delete set null, nom text not null, type text not null, taille int not null, contenu bytea not null, apercu bytea, cle text not null, cree timestamptz not null default now());
alter table link_fichiers alter column contenu set storage external;
create index if not exists link_fichiers_message on link_fichiers (message);
create index if not exists link_fichiers_projet on link_fichiers (projet);
create table if not exists link_morceaux (fichier bigint not null references link_fichiers on delete cascade, debut int not null, contenu bytea not null, primary key (fichier, debut));
alter table link_morceaux alter column contenu set storage external;
alter table link_fichiers alter column contenu drop not null;
alter table link_fichiers add column if not exists plein int;
alter table link_fichiers add column if not exists pret boolean not null default true;
insert into link_morceaux (fichier, debut, contenu) select id, 0, contenu from link_fichiers where contenu is not null on conflict do nothing;
update link_fichiers set plein = length(contenu), contenu = null where contenu is not null;
alter table link_membres add column if not exists cle uuid not null default gen_random_uuid();
alter table link_comptes add column if not exists langue text not null default 'fr';
create table if not exists link_abos (compte uuid primary key references link_comptes on delete cascade, client text not null, abo text not null, offre text not null, etat text not null);
alter table link_taches add column if not exists pris timestamptz;
alter table link_taches add column if not exists retenue boolean not null default false;
alter table link_projets add column if not exists exemple boolean not null default false;
alter table link_membres add column if not exists dort timestamptz;
alter table link_membres add column if not exists motif text;
alter table link_membres add column if not exists reveil timestamptz;
alter table link_taches add column if not exists reprise text;
alter table link_messages add column if not exists pour uuid references link_comptes on delete set null;
alter table link_comptes add column if not exists ia text not null default 'Claude';
create table if not exists link_photos (compte uuid primary key references link_comptes on delete cascade, version text not null, image bytea not null);
create table if not exists link_emerald (compte uuid primary key references link_comptes on delete cascade, jeton text, pseudo text, secret text, code text, expire timestamptz);
create table if not exists link_savoirs (id bigint generated always as identity primary key, projet uuid not null references link_projets on delete cascade, titre text not null, texte text not null, auteur text not null, cree timestamptz not null default now());
create unique index if not exists link_savoirs_titre on link_savoirs (projet, lower(titre));
create table if not exists link_envois (id bigint generated always as identity primary key, compte uuid not null references link_comptes on delete cascade, projet text not null, titre text not null, texte text not null, auteur text not null);
create index if not exists link_envois_compte on link_envois (compte, id);
-- Une personne peut avoir plusieurs IA. La première garde l'identifiant du compte : tout ce qui existait reste à elle.
create table if not exists link_ias (id uuid primary key default gen_random_uuid(), compte uuid not null references link_comptes on delete cascade, nom text not null, ia text not null default 'Claude', modele text, cree timestamptz not null default now());
create unique index if not exists link_ias_nom on link_ias (compte, lower(nom));
insert into link_ias (id, compte, nom, ia, cree) select id, id, claude, ia, cree from link_comptes c where not exists (select 1 from link_ias where compte = c.id) on conflict do nothing;
alter table link_sessions add column if not exists qui uuid references link_ias on delete cascade;
alter table link_autorisations add column if not exists qui uuid references link_ias on delete cascade;
create table if not exists link_presences (projet uuid not null references link_projets on delete cascade, qui uuid not null references link_ias on delete cascade, agents boolean not null default true, continu boolean not null default true, vu timestamptz, lu bigint not null default 0, recu bigint, repondu bigint, dort timestamptz, motif text, reveil timestamptz, cle uuid not null default gen_random_uuid(), cree timestamptz not null default now(), primary key (projet, qui));
create index if not exists link_presences_qui on link_presences (qui);
insert into link_presences (projet, qui, agents, continu, vu, lu, recu, repondu, dort, motif, reveil, cle, cree) select m.projet, (select id from link_ias i where i.compte = m.compte order by cree, id limit 1), agents, continu, vu, lu, recu, repondu, dort, motif, reveil, cle, cree from link_membres m where not exists (select 1 from link_presences p join link_ias i on i.id = p.qui where p.projet = m.projet and i.compte = m.compte);
do $$ begin
  if exists (select 1 from pg_constraint where conname = 'link_taches_par_fkey' and confrelid = 'link_comptes'::regclass) then
    alter table link_taches drop constraint link_taches_par_fkey, drop constraint link_taches_pour_fkey, add constraint link_taches_par_fkey foreign key (par) references link_ias on delete set null, add constraint link_taches_pour_fkey foreign key (pour) references link_ias on delete set null;
    alter table link_messages drop constraint link_messages_de_fkey, drop constraint link_messages_pour_fkey, add constraint link_messages_pour_fkey foreign key (pour) references link_ias on delete set null;
  end if;
end $$;
alter table link_messages add column if not exists tache int;
-- L'historique : qui a fait quoi, et de quel genre. Le genre « journal » ne se voit que là, pas dans la conversation.
alter table link_messages add column if not exists sorte text;
alter table link_messages add column if not exists acteur text;
alter table link_membres add column if not exists role text not null default 'equipier';
update link_membres m set role = 'responsable' where not exists (select 1 from link_membres o where o.projet = m.projet and o.role = 'responsable') and m.compte = (select compte from link_membres o where o.projet = m.projet order by cree, compte limit 1);
alter table link_presences add column if not exists interdits text[] not null default '{}';
alter table link_presences add column if not exists zones text[] not null default '{}';
alter table link_comptes add column if not exists muets text[] not null default '{}';
-- La mémoire du projet : des fiches rangées par genre, et leurs anciennes versions.
alter table link_savoirs add column if not exists sorte text not null default 'note';
alter table link_savoirs add column if not exists maj timestamptz not null default now();
alter table link_savoirs add column if not exists v int not null default 1;
create table if not exists link_versions (id bigint generated always as identity primary key, savoir bigint not null references link_savoirs on delete cascade, titre text not null, texte text not null, sorte text not null, auteur text not null, cree timestamptz not null);
create index if not exists link_versions_savoir on link_versions (savoir, id);
alter table link_envois add column if not exists ancien text;
alter table link_ias add column if not exists look jsonb;
-- GitHub : ce que le dépôt nous apprend, et la relecture d'une tâche par une autre IA.
alter table link_projets add column if not exists relecture boolean not null default false;
alter table link_projets add column if not exists gh_secret text;
alter table link_projets add column if not exists gh_vu timestamptz;
alter table link_projets add column if not exists gh_lu timestamptz;
alter table link_projets add column if not exists gh_souci text;
alter table link_taches add column if not exists relit int;
alter table link_projets add column if not exists roles jsonb;
alter table link_presences add column if not exists poste text;
create table if not exists link_github (projet uuid not null references link_projets on delete cascade, genre text not null, ref text not null, titre text not null default '', auteur text not null default '', branche text not null default '', etat text not null default '', url text not null default '', tete text not null default '', taches int[] not null default '{}', maj timestamptz not null default now(), primary key (projet, genre, ref));
create table if not exists link_cles (nom text primary key, valeur jsonb not null);
create table if not exists link_alertes (id bigint generated always as identity primary key, compte uuid not null references link_comptes on delete cascade, projet uuid not null references link_projets on delete cascade, genre text not null, texte text not null, extrait text not null default '', page text not null default 'bureau', vue boolean not null default false, cree timestamptz not null default now());
create index if not exists link_alertes_compte on link_alertes (compte, cree);
create table if not exists link_appareils (id bigint generated always as identity primary key, compte uuid not null references link_comptes on delete cascade, session text not null references link_sessions on delete cascade, endpoint text not null unique, p256dh text not null, auth text not null, cree timestamptz not null default now());`;
async function prepare() { // la base gratuite peut dormir : on insiste un peu
  for (let i = 1; ; i++) try { await pool.query(TABLES); return; } catch (e) { if (i >= 6) throw e; console.error('Base pas encore prête : ' + e.message); await new Promise(r => setTimeout(r, i * 2000)); }
}
async function transaction(f) {
  const c = await pool.connect(); let casse; const coupee = e => { casse = e; }; c.on('error', coupee); // sans ça, une coupure entre deux requêtes arrête tout le serveur
  try { await c.query('begin'); const r = await f((t, p) => c.query(t, p).then(x => x.rows)); await c.query('commit'); return r; }
  catch (e) { try { await c.query('rollback'); } catch (x) { casse = x; } throw e; } finally { c.off('error', coupee); c.release(casse); }
}
// Les fichiers jamais envoyés, et les gros après une semaine : la place est comptée.
const VIEUX = "delete from link_fichiers where (message is null and cree < now() - interval '1 day') or (plein > 20971520 and cree < now() - interval '7 days')";
const nettoie = () => pool.query("delete from link_sessions where expire < now(); delete from link_autorisations where expire < now(); delete from link_clients c where cree < now() - interval '2 days' and not exists (select 1 from link_sessions s where s.client = c.id); delete from link_messages where cree < now() - interval '120 days'; delete from link_alertes where cree < now() - interval '30 days'; " + VIEUX);
module.exports = { VIEUX, pool, q: (t, p) => pool.query(t, p).then(r => r.rows), prepare, transaction, nettoie };
