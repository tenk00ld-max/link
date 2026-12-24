'use strict';
// Modération des noms visibles par les autres personnes (Claude, pseudo, agent). Liste volontairement limitée aux insultes, au racisme, au nazisme et au sexe.
const PARTOUT = 'nigger nigga negre negresse bougnoul bounioul bamboula youpin youtre niakoue chinetoque chintok sandnigger hitler himmler goebbels mengele siegheil whitepower whitesuprem suprematieblanche kukluxklan faggot tarlouze tafiole pedophil pedocriminel pedoporn holocaust chambreagaz gaschamber genocid terroris jihadist djihadist alqaida binladen benladen daesh encule niquetamere niquetarace filsdepute salope connard connasse putain motherfuck fuck bitch violeur negationnis antisemit 1488'.split(' ');
const MOTS = new Set('negro negros nigga niggas bicot bicots raton ratons bougnole gook chink spic kike coon wetback paki tranny pd pede pedes gouine tapette triso mongolien nazi nazis neonazi fuhrer reich kkk ss pute putes pouffiasse bite bites couille couilles nique niquer ntm fdp zob penis vagin sexe sex porn porno pornos hentai rape rapist viol cunt slut whore dick asshole batard encul salaud merde'.split(' '));
const HAINE = /(sales?|mort(aux?|a)?|death(to)?|kill|tue[rz]?|anti|hait?)(les)?(juif|arabe|noir|blanc|musulman|chretien|chinois|asiatique|africain|maghrebin|marocain|algerien|gitan|rom|gay|homo|trans|jew|black|muslim|white|arab)s?$/;
const SOSIES = { а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', х: 'x', у: 'y', і: 'i', к: 'k', м: 'm', т: 't', н: 'h', в: 'b', α: 'a', ο: 'o', ε: 'e', ι: 'i', ν: 'v', ρ: 'p', τ: 't' };
const lettres = (s, un) => s.replace(/[0134578@$!|]/g, c => ({ 0: 'o', 1: un, 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': un, '|': un })[c]);
function interdit(nom) {
  const s = String(nom).replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/./gu, c => SOSIES[c] || c);
  for (const v of [s, lettres(s, 'i'), lettres(s, 'l')]) for (const w of [v, v.replace(/(.)\1{2,}/g, '$1$1'), v.replace(/(.)\1{2,}/g, '$1')]) {
    const mots = w.split(/[^a-z0-9]+/).filter(Boolean), colle = mots.join(''); if (PARTOUT.some(x => colle.includes(x)) || MOTS.has(colle) || mots.some(m => MOTS.has(m)) || HAINE.test(colle)) return true;
  }
  return false;
}
module.exports = { interdit };
