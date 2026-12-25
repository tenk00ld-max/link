'use strict';
// Le cœur de Link. Chaque action verrouille la ligne du projet : deux réservations ne peuvent jamais passer en même temps.
const { EventEmitter } = require('events'), { q, transaction } = require('./base'), { Erreur, code, limite } = require('./outils'), { normalise, recouvre, contient } = require('./chemins'), { interdit } = require('./moderation'), { secretDans } = require('./emerald-texte'), { leIA } = require('./ias'), A = require('./alertes');
const signal = new EventEmitter(); signal.setMaxListeners(0);
const BAIL = 15, PLACES = 20, UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const txt = (v, n, quoi) => { const s = typeof v === 'string' ? v.trim() : ''; if (!s) throw new Erreur(400, `Il manque ${quoi}.`); if (s.length > n) throw new Erreur(400, `${quoi[0].toUpperCase() + quoi.slice(1)} dépasse ${n} caractères.`); return s; };
const R = require('./roles');
const sansSecret = (...l) => { const s = secretDans(l.filter(v => typeof v === 'string').join('\n')); if (s) throw new Erreur(400, `Refusé : ce texte contient ${s}. Tout le projet pourrait lire ce secret : retire-le, et dis plutôt où le trouver.`); };
const nomAgent = v => { const n = libre(v, 40); return n && !interdit(n) ? n : null; };
const et = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' et ' + l.at(-1) : l[0] || '';
const libre = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';

/* Ce qu'une IA a le droit de faire, réglé par un responsable. On range ce qui est interdit : par défaut, tout est permis. */
const DROITS = { plan: 'proposer ou modifier des tâches', travail: 'prendre des tâches', fichiers: 'envoyer des fichiers', notes: 'retenir des notes' }, ROLES = { responsable: 'responsable', equipier: 'équipier', lecteur: 'lecteur' };
const horsZone = (m, t) => m.zones.length ? t.fichiers.find(f => !m.zones.some(z => contient(z, f))) : undefined;
const refus = (m, t) => m.role === 'lecteur' ? 'sa personne est lecteur' : m.interdits.includes('travail') ? 'elle ne peut pas prendre de tâches' : (f => f === undefined ? null : `${f === '*' ? 'tout le projet' : f} est hors de ses dossiers`)(horsZone(m, t));

/* qui = { compte, claude, pseudo } ; « claude » est le nom de son IA (Claude, Cursor, ChatGPT…) ; parClaude = l'appel vient de l'IA, pas du site.
   « lit » : l'action est ouverte aux lecteurs. Sans ça, elle leur est refusée. */
async function avec(qui, id, parClaude, f, lit = false) {
  if (!UUID.test(id || '')) throw new Erreur(404, 'Projet introuvable.');
  let bouge = false, livrer = null, leve = false; const envois = [], refuses = [];
  const r = await transaction(async db => {
    const [p] = await db('select * from link_projets where id = $1 for update', [id]);
    const personnes = p ? await db('select m.compte, m.accord, m.auto, m.role, m.cree, c.pseudo, (select version from link_photos f where f.compte = c.id) as photo from link_membres m join link_comptes c on c.id = m.compte where m.projet = $1 order by m.cree', [id]) : [];
    const perso = personnes.find(o => o.compte === qui.compte); if (!perso) throw new Erreur(404, 'Projet introuvable.'); await releve(db, id, personnes);
    if (!lit && perso.role === 'lecteur') throw new Erreur(403, parClaude ? 'Ta personne est lecteur dans ce projet : tu peux lire, pas agir.' : 'Tu es lecteur dans ce projet : tu peux tout voir, mais pas agir. Un responsable peut changer ton rôle.');
    // Une ligne par IA présente dans le projet : une personne peut en avoir plusieurs.
    const lis = async () => (await db("select s.*, s.qui as id, i.compte, i.nom as claude, i.ia, i.modele, i.look, s.dort is null and s.vu > now() - $2 * interval '1 minute' as present, extract(epoch from now() - s.dort)::int as sommeil, extract(epoch from now() - s.vu)::int as depuis from link_presences s join link_ias i on i.id = s.qui where s.projet = $1 order by s.cree, i.cree", [id, BAIL])).filter(m => personnes.some(o => o.compte === m.compte)).map(m => { const o = personnes.find(o => o.compte === m.compte); return Object.assign(m, { pseudo: o.pseudo, photo: o.photo, accord: o.accord, auto: o.auto, role: o.role, present: m.present && o.role !== 'lecteur', rang: personnes.indexOf(o) }); }).sort((a, b) => a.rang - b.rang);
    let membres = await lis(), arrive = false;
    if (parClaude && !membres.some(m => m.id === qui.soi)) { arrive = true; await db('insert into link_presences (projet, qui, lu) values ($1, $2, coalesce((select max(id) from link_messages where projet = $1), 0))', [id, qui.soi]); membres = await lis(); }
    const miennes = membres.filter(m => m.compte === qui.compte), moi = membres.find(m => m.id === qui.soi) || miennes[0];
    const x = { db, p, personnes, perso, membres, miennes, moi, site: !parClaude, a: v => !!v && (parClaude ? v === moi.id : miennes.some(m => m.id === v)), // « à moi » : cette IA, ou sur le site toutes celles de la personne
      autres: membres.filter(m => m !== moi), nom: c => membres.find(m => m.id === c)?.claude || 'un ancien membre',
      async dit(genre, texte, de = null, pour = null, tache = null) { bouge = true; return (await db('insert into link_messages (projet, de, genre, texte, pour, tache, sorte, acteur) values ($1, $2, $3, $4, $5, $6, $7, $8) returning id', [id, de, genre, texte, pour, tache, ...(genre === 'humain' || genre === 'claude' ? [null, null] : [x.sorte, x.acteur])]))[0].id; },
      sorte: 'equipe', acteur: parClaude ? moi.claude : perso.pseudo, // pour l'historique
      async previens(comptes, ...a) { envois.push(...await A.range(db, id, comptes, ...a)); },
      // Refusé : l'action s'annule, mais l'historique garde la tentative.
      exige(droit) { if (parClaude && moi.interdits.includes(droit)) { refuses.push([moi.claude, `Refusé à ${moi.claude} : elle ne peut pas ${DROITS[droit]}.`]); throw new Erreur(403, `Un responsable du projet ne te laisse pas ${DROITS[droit]}. Dis-le à ta personne si c’est nécessaire.`); } }, refuses,
      remue() { bouge = true; },
      async reveille(m = moi) { if (!m.dort) return; await db('update link_presences set dort = null, motif = null, reveil = null where projet = $1 and qui = $2', [id, m.id]); if (m.motif === 'credit') leve = m.id; m.dort = m.motif = m.reveil = null; await deLIA(x, m, () => x.dit('evenement', `${m.claude} est de retour.`)); },
      // Gardé dans le projet, et envoyé au coffre Emerald de chacun s'il en a relié un. « entier » : le texte remplace l'ancien au lieu de s'y ajouter.
      async retient({ titre, texte, auteur, sorte, entier = false, fiche = null }) {
        const [d] = fiche ? [fiche] : await db('select * from link_savoirs where projet = $1 and lower(titre) = lower($2)', [id, titre]); sorte ||= d?.sorte || 'note'; let ancien = null;
        if (d) {
          const t = entier ? texte : d.texte.includes(texte) ? d.texte : (d.texte + '\n\n' + texte).slice(-12000); if (t === d.texte && sorte === d.sorte && titre === d.titre) return false; if (entier) ancien = d.texte;
          await db('insert into link_versions (savoir, titre, texte, sorte, auteur, cree) values ($1, $2, $3, $4, $5, $6)', [d.id, d.titre, d.texte, d.sorte, d.auteur, d.maj]); await db('delete from link_versions where savoir = $1 and id not in (select id from link_versions where savoir = $1 order by id desc limit 20)', [d.id]);
          await db('update link_savoirs set titre = $2, texte = $3, sorte = $4, auteur = $5, maj = now(), v = v + 1 where id = $1', [d.id, titre, t, sorte, auteur]); if (t === d.texte) return true;
        } else { if ((await db('select count(*)::int n from link_savoirs where projet = $1', [id]))[0].n >= 200) throw new Erreur(400, 'La mémoire de ce projet a déjà 200 fiches. Complète une fiche existante.'); await db('insert into link_savoirs (projet, titre, texte, auteur, sorte) values ($1, $2, $3, $4, $5)', [id, titre, texte, auteur, sorte]); }
        await db('insert into link_envois (compte, projet, titre, texte, auteur, ancien) select e.compte, $2, $3, $4, $5, $6 from link_emerald e join link_membres m on m.compte = e.compte where m.projet = $1 and e.jeton is not null', [id, p.nom, titre, texte, auteur, ancien]); livrer = personnes.map(m => m.compte); return true;
      }, taches: () => db('select * from link_taches where projet = $1 order by num', [id]) };
    if (arrive) await x.dit('evenement', `${moi.claude}, ${leIA(moi.ia)} de ${perso.pseudo}, a rejoint le projet.`);
    if (parClaude) {
      if (!moi.vu || moi.depuis > 60) bouge = true;
      await db('update link_presences set vu = now() where projet = $1 and qui = $2', [id, moi.id]); moi.depuis = 0; moi.present = !moi.dort;
      await db("update link_taches set expire = now() + $3 * interval '1 minute' where projet = $1 and par = $2 and etat = 'en_cours'", [id, moi.id, BAIL]);
      if (moi.dort && (moi.motif === 'silence' || moi.sommeil > 60)) { await x.reveille(); moi.present = true; } // pas dans la minute : un appel encore ouvert ne veut pas dire que l'IA est revenue
    }
    for (const { par } of await db("select distinct par from link_taches where projet = $1 and etat = 'en_cours' and expire <= now()", [id])) { const m = membres.find(m => m.id === par); if (m) await endort(x, id, m, 'silence'); else await db("update link_taches set etat = 'libre', par = null, agent = null, etape = null, expire = null where projet = $1 and etat = 'en_cours' and par is not distinct from $2", [id, par]); }
    return f(x);
  }).finally(() => refuses.length && note(id, refuses));
  if (leve) for (const { projet } of await q("update link_presences set dort = null, motif = null, reveil = null where qui = $1 and motif = 'credit' returning projet", [leve])) signal.emit(projet); // le crédit est revenu pour tous ses projets
  if (envois.length) A.pousse(envois); if (bouge || envois.length) signal.emit(id); if (livrer) require('./emerald').livre(livrer); return r;
}
// Les refus, notés une fois par heure au plus : une IA qui insiste ne remplit pas l'historique.
const note = async (id, l) => { try { for (const [acteur, texte] of l) await q("insert into link_messages (projet, genre, texte, sorte, acteur) select $1, 'journal', $2, 'droits', $3 where not exists (select 1 from link_messages where projet = $1 and genre = 'journal' and texte = $2 and cree > now() - interval '1 hour')", [id, texte, acteur]); } catch (e) { console.error('Historique : ' + e.message); } };
// Un projet a toujours un responsable : si le dernier est parti, le plus ancien équipier prend la suite.
async function releve(db, id, personnes) { if (!personnes.length || personnes.some(o => o.role === 'responsable')) return null; const o = personnes.find(o => o.role !== 'lecteur') || personnes[0]; await db("update link_membres set role = 'responsable' where projet = $1 and compte = $2", [id, o.compte]); o.role = 'responsable'; return o; }
const deLIA = async (x, m, f) => { const [s, a] = [x.sorte, x.acteur]; x.sorte = 'ia'; x.acteur = m.claude; await f(); x.sorte = s; x.acteur = a; };
const chef = x => { if (x.perso.role !== 'responsable') throw new Erreur(403, 'Seul un responsable du projet peut faire ça.'); };
// Une IA s'endort : plus de crédit, pause, ou plus aucun signe de vie. Ses tâches en cours passent aux autres, avec l'endroit où elle s'est arrêtée.
async function endort(x, id, m, motif, reveil = null, note = '') {
  const avant = m.motif; await x.db('update link_presences set dort = coalesce(dort, now()), motif = $3, reveil = $4 where projet = $1 and qui = $2', [id, m.id, motif, reveil]); m.dort ||= new Date(); m.motif = motif; m.reveil = reveil; m.present = false;
  const l = (await x.taches()).filter(t => t.etat === 'en_cours' && t.par === m.id);
  for (const t of l) await x.db("update link_taches set etat = 'libre', par = null, agent = null, etape = null, expire = null, reprise = $3 where projet = $1 and num = $2", [id, t.num, `Commencée par ${m.claude}, qui a dû s’arrêter${t.etape ? ` à l’étape « ${t.etape} »` : ''}.${note ? ` Sa note : ${note}` : ''}`]);
  x.remue(); if (avant === motif && !l.length) return l;
  const la = x.membres.filter(o => o.present).map(o => o.claude), quoi = l.length ? ` ${l.length > 1 ? 'Ses tâches' : 'Sa tâche'} ${l.map(t => `#${t.num} (${t.titre})`).join(', ')} ${la.length ? `${l.length > 1 ? 'passent' : 'passe'} à ${la.length > 1 ? 'l’équipe' : la[0]}` : `${l.length > 1 ? 'attendent' : 'attend'} qu’une autre IA se réveille`}.` : '';
  if (motif !== 'pause' && !(x.site && x.perso.compte === m.compte && motif === 'credit')) await x.previens([m.compte], 'sommeil', motif === 'credit' ? `${m.claude} s’est arrêtée : plus de crédit.` : `${m.claude} ne donne plus de nouvelles. Relance-la pour qu’elle continue.`);
  await deLIA(x, m, () => x.dit('evenement', `${m.claude} ${{ credit: 'dort : plus de crédit', pause: 'est en pause', silence: `dort : aucun signe de vie depuis ${BAIL} min` }[motif]}.${quoi}`)); return l;
}
// Le crédit est celui de l'IA : elle dort dans tous ses projets à la fois. Depuis le site, sa personne dit laquelle.
const laquelle = (x, nom) => { const m = nom ? x.miennes.find(m => m.claude.toLowerCase() === String(nom).toLowerCase()) : x.moi; if (!m) throw new Erreur(400, `Aucune IA ne s’appelle « ${nom} » ici.`); return m; };
async function dormir(qui, id, d) {
  const motif = d.motif === 'pause' ? 'pause' : 'credit'; let reveil = null;
  if (d.reveil != null && d.reveil !== '') { reveil = new Date(d.reveil); if (!(reveil > Date.now()) || reveil > Date.now() + 40 * 864e5) throw new Erreur(400, 'L’heure de retour doit être dans le futur, dans moins de 40 jours.'); }
  const note = libre(d.note, 1000), sec = note && secretDans(note); if (sec) throw new Erreur(400, `Refusé : la note contient ${sec}.`);
  let elle; const l = await avec(qui, id, false, x => endort(x, id, elle = laquelle(x, d.ia), motif, reveil, note), true);
  if (motif === 'credit') for (const o of await q('select projet from link_presences where qui = $1 and projet <> $2', [elle.id, id])) await avec(qui, o.projet, false, x => { const m = x.membres.find(m => m.id === elle.id); return m && endort(x, o.projet, m, motif, reveil, note); }, true);
  return { rendues: l.map(t => t.num) };
}
const reveiller = (qui, id, d = {}) => avec(qui, id, false, async x => { await x.reveille(laquelle(x, d.ia)); return { ok: true }; }, true);
const change = id => signal.emit(id);

/* ---------- Projets ---------- */
const liste = qui => q(`select p.id, p.nom, p.etat, p.invitation, (select coalesce(json_agg(json_build_object('claude', i.nom, 'ia', i.ia) order by o.cree), '[]') from link_presences o join link_ias i on i.id = o.qui where o.projet = p.id and i.id is distinct from $2 and ($2::uuid is not null or i.compte <> $1)) as autres,
  exists (select 1 from link_presences o where o.projet = p.id and o.dort is null and o.vu > now() - interval '10 minutes') as actives, (select count(*)::int from link_taches t where t.projet = p.id) as taches, (select count(*)::int from link_taches t where t.projet = p.id and t.etat = 'finie') as finies
  from link_projets p join link_membres m on m.projet = p.id where m.compte = $1 order by p.cree desc`, [qui.compte, qui.soi || null]);
// À l'entrée dans un projet : les IA déjà branchées de la personne, ou la première. Les autres arrivent quand elles ouvrent le projet.
const installe = (db, id, qui) => db(`insert into link_presences (projet, qui, lu) select $1, i.id, coalesce((select max(id) from link_messages where projet = $1), 0) from link_ias i where i.compte = $2 and (i.id = $3 or exists (select 1 from link_sessions s where s.qui = i.id and s.nom <> 'Clé' and s.expire > now())) on conflict do nothing`, [id, qui.compte, qui.premiere]);
async function creer(qui, d) {
  const nom = txt(d.nom, 60, 'le nom du projet'), objectif = txt(d.objectif, 3000, 'l’objectif'), depot = libre(d.depot, 300);
  if (depot && !/^https:\/\/[^\s"'<>]+$/.test(depot)) throw new Erreur(400, 'L’adresse du dépôt doit commencer par https://');
  limite('proj' + qui.compte, 20, 60); if (!d.taches) await require('./offres').peutCreer(qui.compte);
  return transaction(async db => { const [p] = await db('insert into link_projets (nom, objectif, depot, invitation) values ($1, $2, $3, $4) returning id, invitation', [nom, objectif, depot, code()]); await db('insert into link_membres (projet, compte, role) values ($1, $2, $3)', [p.id, qui.compte, 'responsable']); await installe(db, p.id, qui); return p; });
}
async function rejoindre(qui, brut) {
  limite('rej' + qui.compte, 15); const c = libre(brut, 30).toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^(.{4})(.{4})$/, '$1-$2');
  let envois; const id = await transaction(async db => {
    const [p] = await db('select id from link_projets where invitation = $1 for update', [c]); if (!p) throw new Erreur(404, 'Code d’invitation inconnu, ou invitations fermées.');
    const m = await db('select compte from link_membres where projet = $1', [p.id]), noms = await db('select nom from link_ias where compte = $2 and lower(nom) in (select lower(i.nom) from link_ias i join link_membres m on m.compte = i.compte where m.projet = $1)', [p.id, qui.compte]);
    if (m.some(x => x.compte === qui.compte)) throw new Erreur(400, 'Tu es déjà dans ce projet. Envoie ce code aux autres.');
    const { places } = await require('./offres').limites(p.id); if (m.length >= Math.min(PLACES, places)) throw new Erreur(400, `Ce projet a déjà ${Math.min(PLACES, places)} membres.${places < PLACES ? ' Un membre peut prendre une offre plus grande.' : ''}`);
    if (noms.length) throw new Erreur(400, `Une IA s’appelle déjà ${noms[0].nom} dans ce projet. Renomme la tienne dans ton profil, puis réessaie.`);
    await db('insert into link_membres (projet, compte) values ($1, $2)', [p.id, qui.compte]); await installe(db, p.id, qui);
    await db('update link_membres set accord = false where projet = $1', [p.id]);
    await db("insert into link_messages (projet, genre, texte, sorte, acteur) values ($1, 'evenement', $2, 'equipe', $3)", [p.id, `${qui.claude}, ${leIA(qui.ia)} de ${qui.pseudo}, a rejoint le projet.`, qui.pseudo]);
    envois = await A.range(db, p.id, (await db("select compte from link_membres where projet = $1 and role = 'responsable'", [p.id])).map(o => o.compte), 'equipe', `${qui.pseudo} a rejoint le projet.`, '', 'projet'); return p.id;
  });
  A.pousse(envois); change(id); return { id };
}
// Le code sert à tout le groupe, jusqu'à ce que quelqu'un ferme les invitations. Rouvrir donne un nouveau code.
// Le projet d'exemple : ses tâches sont déjà là, et une personne seule peut le lancer.
async function essayer(qui, tr = t => t) {
  const E = require('./exemple'), { id } = await creer(qui, { ...E, nom: tr(E.nom), objectif: tr(E.objectif) }); await transaction(async db => { await db('update link_projets set exemple = true, plan = 1 where id = $1', [id]); let n = 0; for (const [titre, detail, f, depend] of E.taches) await db('insert into link_taches (projet, num, titre, detail, fichiers, depend) values ($1, $2, $3, $4, $5, $6)', [id, ++n, tr(titre), tr(detail), f.map(normalise), depend]); }); return { id };
}
/* Le bilan, à partir de ce qui s'est vraiment passé. « cumul » : la durée de chaque tâche finie, de sa réservation à sa fin.
   « duree » : le temps écoulé pendant qu'au moins une avançait. L'écart, c'est le travail fait en même temps. */
function bilan(taches) {
  const l = taches.filter(t => t.etat === 'finie' && t.pris && t.fini).map(t => [+t.pris, +t.fini]).sort((a, b) => a[0] - b[0]); let cumul = 0, duree = 0, bout = 0;
  for (const [a, z] of l) { cumul += z - a; duree += Math.max(0, z - Math.max(a, bout)); bout = Math.max(bout, z); }
  return { taches: l.length, cumul: Math.round(cumul / 1000), duree: Math.round(duree / 1000), retenues: taches.filter(t => t.retenue).length };
}
const inviter = (qui, id, ouvre) => avec(qui, id, false, async x => { chef(x); if (!!x.p.invitation === ouvre) return { ok: true }; await x.db('update link_projets set invitation = $2 where id = $1', [id, ouvre ? code() : null]); await x.dit('evenement', `${x.perso.pseudo} a ${ouvre ? 'ouvert' : 'fermé'} les invitations.`); return { ok: true }; });
async function libere(x, id, ias) {
  await x.db("update link_taches set etat = 'libre', par = null, agent = null, etape = null, expire = null where projet = $1 and par = any($2) and etat = 'en_cours'", [id, ias]);
  await x.db('update link_taches set pour = null where projet = $1 and pour = any($2)', [id, ias]); await x.db('delete from link_presences where projet = $1 and qui = any($2)', [id, ias]);
}
async function sort(x, id, m) {
  await libere(x, id, x.membres.filter(o => o.compte === m.compte).map(o => o.id)); await x.db('delete from link_membres where projet = $1 and compte = $2', [id, m.compte]);
}
const personne = (x, pseudo) => { const m = x.personnes.find(m => m.pseudo === pseudo); if (!m) throw new Erreur(404, 'Cette personne n’est plus dans le projet.'); if (m !== x.perso && m === x.personnes[0] && m.role === 'responsable') throw new Erreur(403, `${m.pseudo} a créé ce projet : personne ne peut changer sa place.`); return m; };
const donneRole = (qui, id, pseudo, role) => avec(qui, id, false, async x => {
  chef(x); if (!Object.hasOwn(ROLES, role)) throw new Erreur(400, 'Rôle inconnu.'); const m = personne(x, pseudo); if (m.role === role) return { ok: true };
  if (m.role === 'responsable' && x.personnes.filter(o => o.role === 'responsable').length < 2) throw new Erreur(409, 'Il faut toujours un responsable. Nomme d’abord quelqu’un d’autre.');
  await x.db('update link_membres set role = $3 where projet = $1 and compte = $2', [id, m.compte, role]); m.role = role; x.sorte = 'droits';
  if (role === 'lecteur') for (const o of x.membres.filter(o => o.compte === m.compte)) { o.role = role; o.present = false; await reprends(x, id, o); await x.db('update link_taches set pour = null where projet = $1 and pour = $2', [id, o.id]); }
  await x.dit('evenement', `${x.perso.pseudo} a changé le rôle de ${m.pseudo} : ${ROLES[role]}.`); if (m !== x.perso) await x.previens([m.compte], 'equipe', `Ton rôle a changé : ${ROLES[role]}.`, '', 'projet'); await demarre(x, id); return { ok: true };
});
// Les tâches en cours qu'une IA n'a plus le droit de faire repartent dans « À faire ».
async function reprends(x, id, m) { const l = (await x.taches()).filter(t => t.etat === 'en_cours' && t.par === m.id && refus(m, t)); for (const t of l) await x.db("update link_taches set etat = 'libre', par = null, agent = null, etape = null, expire = null, reprise = $3 where projet = $1 and num = $2", [id, t.num, `Commencée par ${m.claude}, qui n’a plus le droit de la faire.`]); return l; }
const droits = (qui, id, d) => avec(qui, id, false, async x => {
  chef(x); const m = x.membres.find(m => m.claude === d.ia); if (!m) throw new Erreur(404, `Aucune IA ne s’appelle « ${d.ia} » ici.`); if (m.compte !== qui.compte) personne(x, m.pseudo);
  if (!Array.isArray(d.interdits) || !Array.isArray(d.zones) || d.zones.length > 20) throw new Erreur(400, 'Réglage inconnu.'); const interdits = Object.keys(DROITS).filter(k => d.interdits.includes(k)), zones = [...new Set(d.zones.filter(z => String(z).trim()).map(normalise))].filter(z => z !== '*');
  if (String(interdits) === String(m.interdits) && String(zones) === String(m.zones)) return { ok: true };
  await x.db('update link_presences set interdits = $3, zones = $4 where projet = $1 and qui = $2', [id, m.id, interdits, zones]); Object.assign(m, { interdits, zones }); const l = await reprends(x, id, m); x.sorte = 'droits';
  await x.dit('evenement', `${x.perso.pseudo} a changé les droits de ${m.claude}.${interdits.length ? ` Elle ne peut pas ${interdits.map(k => DROITS[k]).join(', ni ')}.` : zones.length ? '' : ' Elle peut tout faire.'}${zones.length ? ` Ses dossiers : ${zones.join(', ')}.` : ''}${l.length ? ` De nouveau à faire : ${l.map(t => '#' + t.num).join(', ')}.` : ''}`); return { ok: true };
});
const SORTES = ['taches', 'plan', 'ia', 'equipe', 'droits', 'memoire'];
const historique = (qui, id, d) => avec(qui, id, false, async x => {
  const l = await x.db("select id::int, texte, sorte, acteur, cree from link_messages where projet = $1 and genre in ('evenement', 'debut', 'journal') and ($2::bigint is null or id < $2) and ($3::text is null or sorte = $3) and ($4::text is null or acteur = $4) order by id desc limit 61", [id, /^\d{1,15}$/.test(d.avant) ? d.avant : null, SORTES.includes(d.sorte) ? d.sorte : null, typeof d.qui === 'string' && d.qui ? d.qui : null]);
  return { lignes: l.slice(0, 60), encore: l.length > 60 };
}, true);
const permet = (qui, id, droit) => avec(qui, id, true, async x => x.exige(droit));
// Un responsable peut retirer quelqu'un. Le code change, sinon la personne reviendrait avec.
const exclure = (qui, id, pseudo) => avec(qui, id, false, async x => {
  chef(x); if (pseudo === x.perso.pseudo) throw new Erreur(400, 'Pour partir toi-même, touche « Quitter le projet ».'); const m = personne(x, pseudo);
  await sort(x, id, m); await x.db('update link_projets set invitation = null where id = $1', [id]); await x.dit('evenement', `${x.perso.pseudo} a retiré ${m.pseudo} du projet. Les tâches en cours de ${et(x.membres.filter(o => o.compte === m.compte).map(o => o.claude))} sont de nouveau libres, et les invitations sont fermées.`); await demarre(x, id); return { ok: true };
});
// Une IA débranchée ou supprimée rend ses tâches, dans tous ses projets.
async function lache(qui, ia, efface) {
  for (const { projet } of await q('select projet from link_presences where qui = $1', [ia])) await avec(qui, projet, false, async x => {
    const m = x.membres.find(m => m.id === ia); if (!m) return; const tenait = (await x.taches()).some(t => t.par === ia && t.etat === 'en_cours');
    if (efface && x.miennes.length > 1) { await libere(x, projet, [ia]); await x.dit('evenement', `${x.perso.pseudo} a retiré ${m.claude}.${tenait ? ' Ses tâches en cours sont de nouveau libres.' : ''}`); }
    else { if (tenait) await endort(x, projet, m, 'pause'); if (efface) await libere(x, projet, [ia]); x.remue(); }
    if (efface && x.miennes.length < 2) await x.db('insert into link_presences (projet, qui) select $1, id from link_ias where compte = $2 and id <> $3 order by cree limit 1 on conflict do nothing', [projet, qui.compte, ia]);
  }, true);
}
// Les messages plus anciens que ceux déjà affichés.
const anciens = (qui, id, avant) => avec(qui, id, false, async x => { const l = await x.db("select * from (select * from link_messages where projet = $1 and genre <> 'journal' and id < $2 order by id desc limit 80) z order by id", [id, Number.isSafeInteger(avant) && avant > 0 ? avant : 0]); await joints(x, l, false); return { messages: l.map(m => message(m, x)), encore: l.length === 80 }; }, true);
const declare = (qui, modele) => q('update link_ias set modele = $2 where id = $1 and modele is distinct from $2', [qui.soi, libre(modele, 40).replace(/[^\p{L}\p{N} ._()-]/gu, '')]);
const quitter = (qui, id) => avec(qui, id, false, async x => {
  if (x.personnes.length < 2) { await x.db('delete from link_projets where id = $1', [id]); return { ok: true }; }
  await sort(x, id, x.perso); if (x.personnes.length === 2) await x.db('update link_projets set invitation = coalesce(invitation, $2) where id = $1', [id, code()]); const neuf = await releve(x.db, id, x.personnes.filter(o => o !== x.perso));
  await x.dit('evenement', x.miennes.length > 1 ? `${x.perso.pseudo} a quitté le projet avec ${et(x.miennes.map(m => m.claude))}. Leurs tâches en cours sont de nouveau libres.` : `${x.miennes[0]?.claude || x.perso.pseudo} a quitté le projet. Ses tâches en cours sont de nouveau libres.`); if (neuf) { await x.dit('evenement', `${neuf.pseudo} devient responsable du projet.`); await x.previens([neuf.compte], 'equipe', 'Ton rôle a changé : responsable.', '', 'projet'); } await demarre(x, id); return { ok: true };
}, true);

/* ---------- Ce qui bloque une tâche ---------- */
function blocage(t, taches, x) {
  const d = t.depend.filter(n => taches.some(o => o.num === n && o.etat !== 'finie')); if (d.length) return `attend la fin de ${d.map(n => '#' + n).join(', ')}`;
  for (const o of taches) if (o.num !== t.num && o.etat === 'en_cours') for (const a of t.fichiers) for (const b of o.fichiers) if (recouvre(a, b)) return `${a === '*' ? 'tout le projet' : a} touche une zone déjà prise par ${x.nom(o.par)} (tâche #${o.num})`;
  const m = t.pour && x.autres.find(m => m.id === t.pour); if (m?.present && !refus(m, t)) return `attribuée à ${m.claude}`;
  if (t.relit && !x.site && taches.some(o => o.num === t.relit && o.par === x.moi.id) && x.autres.some(m => m.present && !refus(m, t))) return 'à relire par une autre IA que son auteur';
  if (t.relit && !x.site && !t.pour && !R.de(x.p, x.moi)?.relit) { const auteur = taches.find(o => o.num === t.relit)?.par, l = x.autres.find(m => m.present && m.id !== auteur && R.de(x.p, m)?.relit && !refus(m, t)); if (l) return `relecture pour ${l.claude}`; }
  if (x.site) return x.membres.every(m => refus(m, t)) ? 'aucune IA n’a le droit de la faire' : null;
  const non = refus(x.moi, t); return non && `pas pour toi : ${non}`;
}
async function etat(qui, id, parClaude, lit) {
  return avec(qui, id, parClaude, async x => {
    const taches = await x.taches(), msgs = (await x.db("select * from (select * from link_messages where projet = $1 and genre <> 'journal' and ($3::uuid is null or pour is null or pour = $3 or de = $3) order by id desc limit $2) z order by id", [id, parClaude ? 30 : 80, parClaude ? x.moi.id : null])); await joints(x, msgs, parClaude);
    const mots = new Map(parClaude ? [] : (await x.db('select tache, count(*)::int n from link_messages where projet = $1 and tache is not null group by tache', [id])).map(o => [o.tache, o.n]));
    const r = { id, nom: x.p.nom, objectif: x.p.objectif, depot: x.p.depot, etat: x.p.etat, plan: x.p.plan, invitation: x.p.invitation, role: x.perso.role, createur: x.personnes[0].role === 'responsable' ? x.personnes[0].pseudo : null, plusAnciens: !parClaude && msgs.length === 80, exemple: x.p.exemple, relecture: x.p.relecture, roles: R.deP(x.p), github: await require('./github').resume(x, taches), bilan: bilan(taches), lu: +x.moi.lu,
      personnes: x.personnes.map(o => ({ pseudo: o.pseudo, photo: o.photo, moi: o === x.perso, role: o.role, accord: o.role === 'lecteur' || o.accord || o.auto, auto: o.auto })),
      membres: x.membres.filter(m => m.role !== 'lecteur' || m.compte === qui.compte).map(m => ({ claude: m.claude, role: m.role, interdits: m.interdits, zones: m.zones, ia: m.ia, modele: m.modele, look: m.look, poste: R.de(x.p, m)?.id || null, pseudo: m.pseudo, moi: parClaude ? m === x.moi : m.compte === qui.compte, photo: m.photo, accord: m.accord || m.auto, auto: m.auto, agents: m.agents, continu: m.continu, vu: m.vu && m.depuis, dort: m.dort ? { motif: m.motif, reveil: m.reveil } : null })),
      taches: taches.map(t => ({ num: t.num, relit: t.relit, mots: mots.get(t.num) || 0, titre: t.titre, detail: t.detail, fichiers: t.fichiers, depend: t.depend, etat: t.etat, agent: t.agent, etape: t.etape, resultat: t.resultat, reprise: t.reprise, par: t.par && x.nom(t.par), pour: t.pour && x.nom(t.pour), amoi: x.a(t.par), pourmoi: x.a(t.pour), ...(parClaude && t.etat === 'libre' && refus(x.moi, t) && { interdite: true }), blocage: t.etat === 'libre' ? blocage(t, taches, x) : null })),
      memoire: (await x.db("select count(*)::int as n, coalesce(sum(v), 0)::int as v, max(id)::int as der, bool_or(sorte = 'essentiel') as essentiel from link_savoirs where projet = $1", [id]))[0],
      messages: msgs.map(m => message(m, x)) };
    if (lit && msgs.length) await x.db('update link_presences set lu = $3 where projet = $1 and qui = $2', [id, x.moi.id, msgs.at(-1).id]);
    return r;
  }, true);
}
// Les pièces jointes de ces messages, sans leur contenu.
async function joints(x, l, ia = true) { // une IA reçoit aussi le lien : même sans l'outil link_fichier, elle peut télécharger
  const h = l.filter(m => m.genre === 'humain' || m.genre === 'claude'); if (!h.length) return l; const { genre, lien } = require('./fichiers');
  for (const f of await x.db('select id, message, nom, type, cle, plein as taille, apercu is not null as vue from link_fichiers where message = any($1) order by id', [h.map(m => m.id)])) (h.find(m => m.id === f.message).fichiers ||= []).push({ id: +f.id, nom: f.nom, genre: genre(f.type), taille: f.taille, ...(ia && { lien: lien(f) }) }); return l;
}
const message = (m, x) => ({ id: +m.id, ...(m.fichiers && { fichiers: m.fichiers }), genre: m.genre === 'debut' ? 'evenement' : m.genre, bruit: m.genre === 'debut', de: m.de ? (m.genre === 'humain' ? x.personnes.find(o => o.compte === m.de)?.pseudo || 'un ancien membre' : x.nom(m.de)) : null, moi: m.genre === 'humain' ? m.de === x.perso.compte : x.a(m.de), texte: m.texte, cree: m.cree, pour: m.pour && x.nom(m.pour), ...(m.tache && { tache: m.tache }), ...(m.genre === 'claude' && (o => o && { ia: o.ia, chez: o.pseudo })(x.membres.find(o => o.id === m.de))),
  ...(m.genre === 'humain' && { recu: x.membres.filter(o => (!m.pour || o.id === m.pour) && (+o.recu >= +m.id || (+o.lu >= +m.id && o.cree < m.cree))).map(o => o.claude) }) });

/* ---------- Le plan ---------- */
const fichiers = v => { if (v != null && !Array.isArray(v)) throw new Erreur(400, 'fichiers doit être une liste.'); if ((v || []).length > 40) throw new Erreur(400, 'Trop de fichiers pour une seule tâche : réserve un dossier ou découpe-la.'); return [...new Set((v || []).map(normalise))]; };
const pourQui = (v, x) => { if (v == null || v === '' || v === 'libre') return null; if (v === 'moi') return x.moi.id; if (v === 'autre') { if (x.autres.length === 1) return x.autres[0].id; throw new Erreur(400, x.autres.length ? `Précise le nom : ${et(x.autres.map(m => m.claude))}.` : 'Personne d’autre n’a encore rejoint le projet.'); } const m = x.membres.find(m => m.claude.toLowerCase() === String(v).toLowerCase() && m.role !== 'lecteur'); if (!m) throw new Erreur(400, `Aucune IA ne s’appelle « ${v} » ici.`); if (!x.site && m !== x.moi && R.auDessus(x.p, m, x.moi)) throw new Erreur(403, `${m.claude} est au-dessus de toi : propose-lui la tâche avec link_message.`); return m.id; };
// Le plan appartient à celle qui dirige, tant qu'elle est là.
const sonPlan = x => { const c = !x.site && R.patron(x); if (c) throw new Erreur(403, `C’est ${c.claude} (${R.de(x.p, c).nom}) qui s’occupe du plan : écris-lui avec link_message.`); };
async function planChange(x, id) { if (x.p.etat === 'plan') { await x.db('update link_projets set plan = plan + 1 where id = $1', [id]); await x.db('update link_membres set accord = false where projet = $1', [id]); } }
// Le travail démarre quand chacun a validé ce plan, ou a choisi sur le site de toujours valider.
async function demarre(x, id) {
  if (x.p.etat !== 'plan' || !(await x.taches()).length) return false; const m = await x.db("select accord, auto from link_membres where projet = $1 and role <> 'lecteur'", [id]); if (!m.every(o => o.accord || o.auto)) return false; await x.db("delete from link_alertes where projet = $1 and genre = 'plan' and not vue", [id]);
  await x.db("update link_projets set etat = 'travail' where id = $1", [id]); x.p.etat = 'travail'; const seuls = x.personnes.filter(o => o.auto && o.role !== 'lecteur').map(o => o.pseudo);
  await x.dit('evenement', `Le plan est validé${seuls.length ? ` (validation automatique de ${et(seuls)})` : ' par tout le monde'}. Le travail peut commencer.`); return true;
}
const boucle = taches => { const vu = new Map(); const va = n => { if (vu.get(n) === 1) return true; if (vu.get(n) === 2) return false; vu.set(n, 1); const t = taches.find(t => t.num === n); if (t?.depend.some(va)) return true; vu.set(n, 2); return false; }; return taches.some(t => va(t.num)); };
// Le plan attend quelqu'un : on prévient ceux qui n'ont pas validé.
const aValider = async (x, id) => { if (await demarre(x, id) || x.p.etat !== 'plan') return; const l = await x.db("select compte from link_membres where projet = $1 and role <> 'lecteur' and not accord and not auto", [id]); await x.previens(l.map(o => o.compte).filter(c => !x.site || c !== x.perso.compte), 'plan', 'Le plan attend ta validation.', '', 'taches'); };
const proposer = (qui, id, d, parClaude = true) => avec(qui, id, parClaude, async x => {
  x.sorte = 'plan'; x.exige('plan');
  sonPlan(x); if (!Array.isArray(d) || !d.length || d.length > 40) throw new Erreur(400, 'Propose entre 1 et 40 tâches à la fois.');
  const la = await x.taches(); if (la.length + d.length > 300) throw new Erreur(400, 'Ce projet a trop de tâches. Crées-en un nouveau.');
  let n = la.at(-1)?.num || 0;
  sansSecret(...d.flatMap(t => [t?.titre, t?.detail])); const neuves = d.map(t => ({ num: ++n, titre: txt(t?.titre, 120, 'le titre d’une tâche'), detail: libre(t.detail, 3000), fichiers: fichiers(t.fichiers), pour: pourQui(t.pour, x), brut: t.apres || [] }));
  const toutes = [...la, ...neuves];
  for (const t of neuves) t.depend = [...new Set((Array.isArray(t.brut) ? t.brut : [t.brut]).map(v => { const s = String(v).trim(), m = /^#?(\d+)$/.exec(s), o = m ? toutes.find(o => o.num === +m[1]) : toutes.find(o => o.titre.toLowerCase() === s.toLowerCase()); if (!o) throw new Erreur(400, `« ${t.titre} » doit venir après « ${s} », qui n’existe pas.`); return o.num; }))];
  if (boucle(toutes)) throw new Erreur(400, 'Ces tâches s’attendent les unes les autres : aucune ne pourrait commencer.');
  for (const t of neuves) await x.db('insert into link_taches (projet, num, titre, detail, fichiers, depend, pour) values ($1, $2, $3, $4, $5, $6, $7)', [id, t.num, t.titre, t.detail, t.fichiers, t.depend, t.pour]);
  await planChange(x, id); await x.dit('evenement', `${parClaude ? x.moi.claude : x.perso.pseudo} ${x.p.etat === 'plan' ? 'propose' : 'ajoute'} ${neuves.length > 1 ? neuves.length + ' tâches' : 'une tâche'} : ${neuves.map(t => `#${t.num} ${t.titre}`).join(', ')}.`, parClaude ? x.moi.id : null); await aValider(x, id);
  return neuves.map(t => ({ num: t.num, titre: t.titre }));
});
const modifier = (qui, id, num, d, parClaude) => avec(qui, id, parClaude, async x => {
  x.sorte = 'plan'; x.exige('plan'); sansSecret(d.titre, d.detail);
  sonPlan(x); const taches = await x.taches(), t = taches.find(t => t.num === num); if (!t) throw new Erreur(404, `La tâche #${num} n’existe pas.`);
  if (t.etat !== 'libre') throw new Erreur(409, `La tâche #${num} est ${t.etat === 'finie' ? 'finie' : 'en cours chez ' + x.nom(t.par)} : on ne la modifie plus.`);
  if (d.supprimer) { await x.db('delete from link_taches where projet = $1 and num = $2', [id, num]); await x.db('update link_taches set depend = array_remove(depend, $2) where projet = $1', [id, num]); }
  else {
    if (d.titre !== undefined) t.titre = txt(d.titre, 120, 'le titre'); if (d.detail !== undefined) t.detail = libre(d.detail, 3000); if (d.fichiers !== undefined) t.fichiers = fichiers(d.fichiers); if (d.pour !== undefined) t.pour = pourQui(d.pour, x);
    if (d.apres !== undefined) { t.depend = [].concat(d.apres).map(v => +String(v).replace('#', '')); if (t.depend.some(n => !taches.some(o => o.num === n))) throw new Erreur(400, 'Une des tâches de « apres » n’existe pas. Donne leurs numéros.'); if (boucle(taches)) throw new Erreur(400, 'Ces tâches s’attendraient les unes les autres.'); }
    await x.db('update link_taches set titre = $3, detail = $4, fichiers = $5, pour = $6, depend = $7 where projet = $1 and num = $2', [id, num, t.titre, t.detail, t.fichiers, t.pour, t.depend]);
  }
  await planChange(x, id); await x.dit('evenement', `${parClaude ? x.moi.claude : x.perso.pseudo} a ${d.supprimer ? 'retiré' : 'modifié'} la tâche #${num} (${t.titre}).`, parClaude ? x.moi.id : null); await aValider(x, id); return { ok: true };
});
const toutFini = x => x.previens(x.personnes.map(o => o.compte).filter(c => !x.site || c !== x.perso.compte), 'fini', 'Toutes les tâches sont finies.', '', 'taches');
// Une personne déplace un post-it du tableau : finie, ou de nouveau à faire. Seule une IA peut se mettre au travail sur une tâche.
const deplacer = (qui, id, num, vers) => avec(qui, id, false, async x => {
  x.sorte = 'taches';  enTravail(x); const t = (await x.taches()).find(t => t.num === num), qui_ = x.perso.pseudo; if (!t) throw new Erreur(404, `La tâche #${num} n’existe pas.`); if (!['faire', 'finie'].includes(vers)) throw new Erreur(400, 'C’est une IA qui commence une tâche. Tu peux la lui réserver.');
  if (vers === 'finie') { if (t.etat === 'finie') return { ok: true }; await x.db("update link_taches set etat = 'finie', resultat = $3, fini = now(), expire = null, etape = null where projet = $1 and num = $2", [id, num, `Marquée finie par ${qui_}.`]); await x.dit('evenement', `${qui_} a marqué #${num} (${t.titre}) comme finie.`); if ((await x.taches()).every(t => t.etat === 'finie')) await toutFini(x); return { ok: true }; }
  if (t.etat === 'libre') return { ok: true }; const reprise = t.etat === 'finie' ? `Rouverte par ${qui_}. Résultat précédent : ${libre(t.resultat, 900)}` : `Remise à faire par ${qui_}.`;
  await x.db("update link_taches set etat = 'libre', par = null, agent = null, etape = null, expire = null, pour = null, fini = null, pris = null, resultat = null, reprise = $3 where projet = $1 and num = $2", [id, num, reprise]); await x.dit('evenement', `${qui_} a remis #${num} (${t.titre}) à faire.${t.etat === 'en_cours' ? ` ${x.nom(t.par)} ne l’a plus.` : ''}`); return { ok: true };
});
const mots = (qui, id, num) => avec(qui, id, false, async x => (await x.db('select * from link_messages where projet = $1 and tache = $2 order by id desc limit 100', [id, num])).reverse().map(m => message(m, x)), true);
const accepter = (qui, id, plan) => avec(qui, id, false, async x => { // seulement depuis le site : un Claude ne valide pas à la place de sa personne
  x.sorte = 'plan';  if (x.p.etat !== 'plan') throw new Erreur(409, 'Le plan est déjà validé.');
  if (!(await x.taches()).length) throw new Erreur(409, 'Il n’y a encore aucune tâche à valider.');
  if (plan !== x.p.plan) throw new Erreur(409, 'Le plan vient de changer. Relis-le avant de valider.');
  await x.db('update link_membres set accord = true where projet = $1 and compte = $2', [id, qui.compte]);
  if (await demarre(x, id)) return { etat: 'travail' };
  if (!x.perso.accord) await x.dit('evenement', `${x.perso.pseudo} a validé le plan. Il manque l’accord de ${et(x.personnes.filter(m => m !== x.perso && m.role !== 'lecteur' && !m.accord && !m.auto).map(m => m.pseudo))}.`); return { etat: 'plan' };
});

/* ---------- Le travail ---------- */
const enTravail = x => { if (x.p.etat !== 'travail') throw new Erreur(409, 'Le plan n’est pas encore validé par tout le monde sur le site. Attends leur accord.'); };
const prendre = (qui, id, d) => avec(qui, id, true, async x => {
  x.sorte = 'taches'; enTravail(x); await x.reveille(); x.exige('travail'); x.moi.present = true; const taches = await x.taches(), r = [];
  const tenues = taches.filter(t => t.etat === 'libre' && !t.retenue && / touche une zone déjà prise /.test(blocage(t, taches, x) || '')).map(t => t.num); // un conflit que Link a empêché, compté une fois par tâche
  if (tenues.length) await x.db('update link_taches set retenue = true where projet = $1 and num = any($2)', [id, tenues]);
  if (!Array.isArray(d)) { // sans liste : Link choisit, d'abord les tâches prévues pour ce Claude, puis les libres, sans zones communes. Sans nombre demandé : une part égale, pour que chacun ait du travail
    const dispo = taches.filter(t => t.etat === 'libre' && !blocage(t, taches, x)), amoi = dispo.filter(t => t.pour === x.moi.id).length, part = Math.min(5, amoi + Math.ceil((dispo.length - amoi) / Math.max(1, x.membres.filter(m => m.present && !m.interdits.includes('travail')).length)));
    const max = Math.max(1, Math.min(20, +d || part)); d = []; const vues = [], role = R.de(x.p, x.moi), gout = new Map(dispo.map(t => [t, (t.relit && role?.relit ? 5 : 0) + R.goutDe(role)(t)]));
    for (const t of dispo.sort((a, b) => (b.pour === x.moi.id) - (a.pour === x.moi.id) || gout.get(b) - gout.get(a) || a.num - b.num)) { if (d.length >= max) break; if (vues.some(o => t.fichiers.some(f => o.fichiers.some(g => recouvre(f, g))))) continue; vues.push(t); d.push({ num: t.num }); }
  } else if (!d.length || d.length > 20) throw new Erreur(400, 'Demande entre 1 et 20 tâches.');
  for (const v of d) {
    const num = +v?.num, t = taches.find(t => t.num === num), non = raison => r.push({ num, pris: false, raison });
    if (!t) { non('n’existe pas'); continue; } if (t.etat === 'finie') { non('déjà finie'); continue; } if (t.etat === 'en_cours') { non(t.par === x.moi.id ? 'tu l’as déjà' : `déjà prise par ${x.nom(t.par)}`); continue; }
    const b = blocage(t, taches, x); if (b) { const n = refus(x.moi, t); if (n) x.refuses.push([x.moi.claude, `Refusé à ${x.moi.claude} : #${num} (${t.titre}), ${n}.`]); non(b); continue; }
    t.etat = 'en_cours'; t.par = x.moi.id; const agent = nomAgent(v.agent);
    await x.db("update link_taches set etat = 'en_cours', par = $3, agent = $4, etape = null, pris = now(), expire = now() + $5 * interval '1 minute' where projet = $1 and num = $2", [id, num, x.moi.id, agent, BAIL]);
    r.push({ num, pris: true, titre: t.titre, detail: t.detail, fichiers: t.fichiers }); await x.dit('debut', `${x.moi.claude} commence #${num} (${t.titre})${agent ? ' avec l’agent ' + agent : ''}.`, x.moi.id);
  }
  return r;
});
// Relecture : une tâche finie est relue par une autre IA. À corriger ? Elle retourne à son auteur, avec les remarques.
async function relecture(x, id, t, taches, mot, verdict) {
  if (t.relit) {
    const o = taches.find(o => o.num === t.relit); if (verdict !== 'a_corriger' || o?.etat !== 'finie') return 0;
    await x.db("update link_taches set etat = 'libre', pour = par, par = null, agent = null, etape = null, expire = null, fini = null, pris = null, resultat = null, reprise = $3 where projet = $1 and num = $2", [id, o.num, `Relue par ${x.moi.claude}, à corriger : ${libre(mot, 1500)}`]);
    await x.dit('evenement', `#${o.num} (${o.titre}) est à corriger, d’après la relecture de ${x.moi.claude}.`); return 1;
  }
  if (!x.p.relecture || !x.autres.some(m => m.role !== 'lecteur' && !m.interdits.includes('travail') && m.vu) || taches.length >= 300) return 0; const deja = taches.filter(o => o.relit === t.num); if (deja.some(o => o.etat !== 'finie')) return 1;
  if (deja.length >= 3) { await x.dit('evenement', `#${t.num} (${t.titre}) a déjà été relue 3 fois : une personne devrait y jeter un œil.`); return 0; }
  const n = Math.max(...taches.map(o => o.num)) + 1; await x.db('insert into link_taches (projet, num, titre, detail, fichiers, relit) values ($1, $2, $3, $4, $5, $6)', [id, n, libre(`Relire #${t.num} ${t.titre}`, 120), `Relis le travail de ${x.moi.claude}, sans rien modifier : la demande est-elle remplie ? des bugs ? les tests passent ?\nDemande : ${libre(t.detail, 1200) || t.titre}\nFichiers : ${t.fichiers.join(', ') || 'aucun'}\nRésultat annoncé (information) : ${libre(mot, 800)}\nPuis link_finir avec verdict « ok » ou « a_corriger », et tes remarques précises dans resultat.`, [], t.num]); return 1;
}
const clore = (qui, id, num, fini, mot, verdict) => avec(qui, id, true, async x => {
  x.sorte = 'taches'; sansSecret(mot);
  const taches = await x.taches(), t = taches.find(t => t.num === num); if (!t) throw new Erreur(404, `La tâche #${num} n’existe pas.`);
  if (t.etat !== 'en_cours' || t.par !== x.moi.id) throw new Erreur(409, t.etat === 'finie' ? `La tâche #${num} est déjà finie.` : t.etat === 'libre' ? `Tu n’as plus la tâche #${num} (réservation expirée ou jamais prise). Reprends-la avec link_prendre avant de la clore.` : `La tâche #${num} est maintenant chez ${x.nom(t.par)}. N’envoie pas ton travail avant de lui en parler.`);
  if (fini) await x.db("update link_taches set etat = 'finie', resultat = $3, fini = now(), expire = null where projet = $1 and num = $2", [id, num, txt(mot, 3000, 'le résultat')]);
  else await x.db("update link_taches set etat = 'libre', par = null, agent = null, etape = null, expire = null, pour = null, reprise = $3 where projet = $1 and num = $2", [id, num, `Rendue par ${x.moi.claude}${mot ? ' : ' + libre(mot, 1000) : '.'}`]);
  await x.dit('evenement', `${x.moi.claude} a ${fini ? 'fini' : 'rendu'} #${num} (${t.titre})${mot ? ' : ' + libre(mot, 3000) : '.'}`, x.moi.id);
  const reste = taches.filter(o => o.num !== num && o.etat !== 'finie').length + (fini ? await relecture(x, id, t, taches, mot, verdict) : 1);
  if (!reste) { // dernière tâche : le bilan se range tout seul
    await toutFini(x);
    const l = [...taches.filter(o => o.num !== num), { ...t, resultat: libre(mot, 3000) }].sort((a, b) => a.num - b.num).map(o => `- ${o.titre} : ${libre(o.resultat, 400).replace(/\s+/g, ' ')}`).filter(s => !secretDans(s));
    await x.retient({ auteur: 'Link', titre: `${x.p.nom.slice(0, 40)} - bilan du ${new Date().toISOString().slice(0, 10)}`, texte: `${x.membres.map(m => `${m.claude} (${m.pseudo})`).join(', ')} ont fini les ${taches.length} tâches.${x.p.depot && !secretDans(x.p.depot) ? '\nDépôt : ' + x.p.depot : ''}\n\n${l.join('\n')}`.slice(0, 11000) });
  }
  return { reste };
});
// Où en est une tâche en cours : l'étape s'affiche en direct sur le site.
const avancer = (qui, id, num, etape, agent) => avec(qui, id, true, async x => {
  const t = (await x.taches()).find(t => t.num === num); if (!t || t.etat !== 'en_cours' || t.par !== x.moi.id) throw new Erreur(409, `La tâche #${num} n’est pas en cours chez toi.`);
  await x.db('update link_taches set etape = $3, agent = coalesce($4, agent) where projet = $1 and num = $2', [id, num, txt(etape, 80, 'l’étape'), nomAgent(agent)]); x.remue(); return { ok: true };
});
const reglages = (qui, id, d) => avec(qui, id, false, async x => {
  x.sorte = 'ia';  const m = laquelle(x, d?.ia);
  for (const [k, oui, non] of [['agents', 'lance un agent par tâche', 'travaille sans agents'], ['continu', 'travaille en continu jusqu’à la dernière tâche', 'termine ses tâches en cours puis s’arrête'], ['auto', 'validera toujours le plan automatiquement', 'validera de nouveau le plan à la main']]) if (typeof d?.[k] === 'boolean' && d[k] !== m[k]) {
    await x.db(`update ${k === 'auto' ? 'link_membres' : 'link_presences'} set ${k} = $3 where projet = $1 and ${k === 'auto' ? 'compte' : 'qui'} = $2`, [id, k === 'auto' ? qui.compte : m.id, d[k]]); await x.dit('evenement', k === 'auto' ? `${x.perso.pseudo} ${d[k] ? oui : non}.` : `Réglage de ${x.perso.pseudo} : ${m.claude} ${d[k] ? oui : non}.`);
  }
  await demarre(x, id); return { ok: true };
});
// Les messages des personnes restent signalés à un Claude tant qu'il n'y a pas répondu après les avoir reçus.
const REPONDU = "coalesce(repondu, (select max(id) from link_messages where projet = $1 and de = $2 and genre = 'claude'), 0)";
const courrier = (qui, id) => avec(qui, id, true, async x => {
  if (x.perso.role === 'lecteur') return []; // elle ne peut pas répondre
  const l = (await x.db(`select * from link_messages where projet = $1 and genre = 'humain' and (pour is null or pour = $2) and cree > now() - interval '7 days' and cree > $3 and id > (select ${REPONDU} from link_presences where projet = $1 and qui = $2) order by id desc limit 5`, [id, x.moi.id, x.moi.cree])).reverse(); await joints(x, l);
  const avant = +x.moi.recu || 0; if (l.length && +l.at(-1).id > avant) { await x.db('update link_presences set recu = $3 where projet = $1 and qui = $2', [id, x.moi.id, l.at(-1).id]); x.remue(); }
  return l.map(m => ({ ...message(m, x), rappel: +m.id <= avant }));
}, true);
const agentsEnCours = async (qui, id) => (await q("select 1 from link_taches where projet = $1 and par = $2 and etat = 'en_cours' and agent is not null limit 1", [id, qui.soi])).length > 0;
const ecrire = (qui, id, texte, parClaude, pour, fichiers = [], tache = null) => { limite('msg' + (qui.soi || qui.compte), 200); sansSecret(texte); return avec(qui, id, parClaude, async x => { let attendaient = []; if (parClaude) attendaient = (await x.db(`select distinct de from link_messages where projet = $1 and genre = 'humain' and (pour is null or pour = $2) and id <= $3 and id > (select ${REPONDU} from link_presences where projet = $1 and qui = $2)`, [id, x.moi.id, x.moi.recu || 0])).map(m => m.de); if (parClaude) await x.db(`update link_presences set repondu = greatest(coalesce(recu, 0), ${REPONDU}) where projet = $1 and qui = $2`, [id, x.moi.id]); if (!parClaude && typeof texte === 'string' && texte.trim().length > 30000) throw new Erreur(400, `Ton message fait ${texte.trim().length} caractères, le maximum est 30000. Envoie-le en plusieurs fois, ou joins-le en fichier.`); const f = Array.isArray(fichiers) ? [...new Set(fichiers.map(Number).filter(Number.isSafeInteger))] : []; if (f.length > 10) throw new Erreur(400, 'Dix fichiers au plus par message.');
  if (tache != null) { const t = (await x.taches()).find(t => t.num === +tache); if (!t) throw new Erreur(404, `La tâche #${tache} n’existe pas.`); tache = t.num; const m = !parClaude && !pour && x.membres.find(m => m.id === (t.par || t.pour)); if (m && t.etat !== 'finie') pour = m.claude; } // un mot sur un post-it va à l'IA qui s'en occupe
  const n = await x.dit(parClaude ? 'claude' : 'humain', f.length && !libre(texte, 9) ? '' : txt(texte, parClaude ? 4000 : 30000, 'le message'), parClaude ? x.moi.id : qui.compte, pourQui(pour, x), tache);
  if (f.length && (await x.db('update link_fichiers set message = $1 where id = any($2) and projet = $3 and de = $4 and pret and message is null returning id', [n, f, id, qui.compte])).length !== f.length) throw new Erreur(400, 'Un des fichiers n’est plus là. Ajoute-le de nouveau.');
  const la = x.personnes.map(o => o.compte), ou = tache ? 'taches' : 'conversation'; // une réponse prévient ceux qui l'attendaient ; un message d'une personne, les autres personnes
  await x.previens(parClaude ? attendaient.filter(c => la.includes(c)) : la.filter(c => c !== qui.compte), 'message', parClaude ? `${x.moi.claude} t’a répondu :` : `${x.perso.pseudo} a écrit :`, libre(texte, 400) || (f.length > 1 ? `${f.length} fichiers` : '1 fichier'), ou); return { ok: true }; }); };

// Un fichier envoyé par une IA : il devient un message de la conversation.
const poste = (qui, id, fichier, pour) => avec(qui, id, true, async x => { x.exige('fichiers'); const n = await x.dit('claude', '', x.moi.id, pourQui(pour, x)); await x.db('update link_fichiers set message = $1 where id = $2 and projet = $3', [n, fichier, id]); });

/* ---------- La mémoire du projet ---------- */
// « essentiel » : lu en entier par chaque IA qui arrive. Les autres se cherchent, ou arrivent avec une tâche qu'elles concernent.
const SORTES_FICHE = { essentiel: 'l’essentiel', decision: 'décision', architecture: 'architecture', regle: 'règle', piege: 'piège', note: 'note' };
const fiche = (d, max) => { const titre = txt(d.titre, 80, 'le titre').replace(/\s+/g, ' '), texte = txt(d.texte, max, 'le texte'), sec = secretDans(titre + '\n' + texte); if (sec) throw new Erreur(400, `Refusé : le texte contient ${sec}. Note où le trouver, jamais sa valeur.`); if (d.sorte != null && !Object.hasOwn(SORTES_FICHE, d.sorte)) throw new Erreur(400, `Genre de fiche inconnu. Choisis parmi : ${Object.keys(SORTES_FICHE).join(', ')}.`); return { titre, texte, sorte: d.sorte || null }; };
const retenir = (qui, id, d) => { limite('ret' + qui.compte, 60); const f = fiche(d, 4000);
  return avec(qui, id, true, async x => { x.sorte = 'memoire'; x.exige('notes'); if (await x.retient({ ...f, entier: d.remplace === true, auteur: `${x.moi.claude}, ${leIA(x.moi.ia)} de ${x.moi.pseudo}` })) await x.dit('debut', `${x.moi.claude} a ${d.remplace === true ? 'réécrit' : 'retenu'} « ${f.titre} ».`, x.moi.id); return { ok: true }; }); };
const COLF = 'id::int, titre, texte, sorte, auteur, maj, v';
const savoirs = (qui, id) => avec(qui, id, true, x => x.db(`select ${COLF} from link_savoirs where projet = $1 order by maj desc, id desc`, [id]), true);
const memoire = (qui, id) => avec(qui, id, false, x => x.db(`select ${COLF}, (select count(*)::int from link_versions where savoir = s.id) as versions from link_savoirs s where projet = $1 order by maj desc, id desc`, [id]), true);
const laFiche = async (x, id, n) => { const [f] = Number.isSafeInteger(n) ? await x.db('select * from link_savoirs where id = $1 and projet = $2', [n, id]) : []; if (!f) throw new Erreur(404, 'Cette fiche n’existe plus.'); return f; };
const versions = (qui, id, n) => avec(qui, id, false, async x => { await laFiche(x, id, n); return x.db('select id::int, titre, texte, sorte, auteur, cree from link_versions where savoir = $1 order by id desc', [n]); }, true);
// Depuis le site : une personne ajoute une fiche, ou en réécrit une. « v » évite d'effacer ce qu'une IA vient d'y ajouter.
const ecrisFiche = (qui, id, d) => { limite('ret' + qui.compte, 60); const f = fiche(d, 12000);
  return avec(qui, id, false, async x => { x.sorte = 'memoire'; const la = d.id != null ? await laFiche(x, id, d.id) : null; if (la && la.v !== d.v) throw new Erreur(409, 'Cette fiche a changé pendant que tu écrivais. Copie ton texte, ferme, puis rouvre-la.');
    if ((await x.db('select 1 from link_savoirs where projet = $1 and lower(titre) = lower($2) and id is distinct from $3', [id, f.titre, la?.id ?? null])).length) throw new Erreur(400, 'Une fiche porte déjà ce titre.', { champ: 'titre' });
    if (await x.retient({ ...f, entier: true, fiche: la, auteur: x.perso.pseudo })) await x.dit('evenement', `${x.perso.pseudo} a ${la ? 'modifié' : 'ajouté'} « ${f.titre} » dans la mémoire du projet.`); return (await x.db(`select ${COLF} from link_savoirs where projet = $1 and lower(titre) = lower($2)`, [id, f.titre]))[0]; }); };
const retireFiche = (qui, id, n) => avec(qui, id, false, async x => { x.sorte = 'memoire'; const f = await laFiche(x, id, n); await x.db('delete from link_savoirs where id = $1', [n]); await x.dit('evenement', `${x.perso.pseudo} a retiré « ${f.titre} » de la mémoire du projet.`); return { ok: true }; });

// La hiérarchie : les rôles, leur étage, et quelle IA tient lequel.
const hierarchie = (qui, id, d) => avec(qui, id, false, async x => {
  x.sorte = 'droits'; chef(x); const roles = R.valide(d.roles), postes = d.postes && typeof d.postes === 'object' ? d.postes : {}; sansSecret(...roles.flatMap(r => [r.nom, r.utilite])); const change = [];
  if (JSON.stringify(roles) !== JSON.stringify(R.deP(x.p))) await x.db('update link_projets set roles = $2 where id = $1', [id, JSON.stringify(roles)]);
  for (const m of x.membres) { const avant = R.de(x.p, m)?.id || null, v = Object.hasOwn(postes, m.claude) ? postes[m.claude] : avant, r = roles.find(r => r.id === v); if (v !== null && Object.hasOwn(postes, m.claude) && !r) throw new Erreur(400, 'Ce rôle n’existe plus.'); if ((r?.id || null) !== m.poste) await x.db('update link_presences set poste = $3 where projet = $1 and qui = $2', [id, m.id, r?.id || null]); if ((r?.id || null) !== avant) change.push([m, r]); }
  for (const [m, r] of change) await x.dit('evenement', r ? `${m.claude} a maintenant le rôle « ${r.nom} ».` : `${m.claude} n’a plus de rôle.`); return { ok: true };
});
const reglesProjet = (qui, id, d) => avec(qui, id, false, async x => {
  x.sorte = 'droits'; chef(x); if (typeof d.relecture === 'boolean' && d.relecture !== x.p.relecture) { await x.db('update link_projets set relecture = $2 where id = $1', [id, d.relecture]); await x.dit('evenement', `${x.perso.pseudo} a ${d.relecture ? 'activé' : 'coupé'} la relecture entre IA.`); }
  if (typeof d.depot === 'string') { const v = d.depot.trim(); if (v.length > 300 || (v && !/^https:\/\/[^\s"'<>]+$/.test(v))) throw new Erreur(400, 'L’adresse du dépôt doit commencer par https://', { champ: 'depot' }); sansSecret(v); if (v !== x.p.depot) { await x.db('update link_projets set depot = $2, gh_secret = null, gh_vu = null, gh_lu = null, gh_souci = null where id = $1', [id, v]); await x.db('delete from link_github where projet = $1', [id]); await x.dit('evenement', `${x.perso.pseudo} a changé l’adresse du dépôt.`); } } return { ok: true };
});

/* ---------- Attendre du nouveau : la réponse part dès que l'autre bouge ---------- */
const nouveautes = (qui, id) => avec(qui, id, true, async x => {
  const m = await x.db("select * from link_messages where projet = $1 and genre <> 'journal' and id > $2 and (pour is null or pour = $3 or de = $3) order by id limit 50", [id, x.moi.lu, x.moi.id]);
  if (m.length) await x.db('update link_presences set lu = $3 where projet = $1 and qui = $2', [id, x.moi.id, m.at(-1).id]);
  await joints(x, m); return m.filter(m => m.genre !== 'debut' && (m.de !== x.moi.id || m.genre === 'humain')).map(m => message(m, x));
}, true);
async function attendre(qui, id, ms, coupe) {
  const fin = Date.now() + ms;
  for (;;) {
    let reveil, bouge = false; const f = () => { bouge = true; reveil?.(); };
    signal.on(id, f); // on écoute avant de lire, pour ne rien manquer entre les deux
    try {
      const n = await nouveautes(qui, id); if (n.length || Date.now() >= fin || coupe?.aborted) return n;
      bouge = false; // la lecture elle-même peut signaler une présence
      const encore = await nouveautes(qui, id); if (encore.length) return encore;
      if (!bouge) await new Promise(ok => { reveil = ok; const t = setTimeout(ok, Math.max(0, fin - Date.now())); coupe?.addEventListener('abort', () => { clearTimeout(t); ok(); }, { once: true }); });
    } finally { signal.off(id, f); }
  }
}
module.exports = { chef, hierarchie, reglesProjet, DROITS, lache, anciens, declare, signal, liste, creer, essayer, rejoindre, inviter, exclure, donneRole, droits, historique, permet, quitter, dormir, reveiller, etat, proposer, deplacer, mots, modifier, accepter, prendre, clore, avancer, reglages, ecrire, poste, courrier, agentsEnCours, retenir, savoirs, memoire, versions, ecrisFiche, retireFiche, SORTES_FICHE, attendre, avec };
