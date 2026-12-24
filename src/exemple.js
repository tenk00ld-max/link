'use strict';
// Un petit projet prêt à lancer, pour voir Link marcher sans attendre un partenaire.
module.exports = {
  nom: 'Attrape l’étoile', objectif: 'Un mini-jeu dans le navigateur, sans rien installer : on déplace un panier pour attraper des étoiles qui tombent. Trois fichiers, HTML, CSS et JavaScript, à créer dans un dossier « attrape-etoile ».',
  taches: [
    ['La page', 'Crée index.html : un titre, une zone de jeu de 400 sur 600, un score et un bouton Rejouer. Relie style.css, jeu.js et score.js. Vérifie que la page s’ouvre sans erreur.', ['attrape-etoile/index.html'], []],
    ['Le style', 'Crée style.css : fond de nuit, zone de jeu centrée, panier et étoiles bien visibles, lisible sur téléphone.', ['attrape-etoile/style.css'], []],
    ['Le score', 'Crée score.js : garde le score et le meilleur score dans le navigateur. Expose ajoute(), perd() et remets().', ['attrape-etoile/score.js'], []],
    ['Le jeu', 'Crée jeu.js : le panier suit la souris, le doigt et les flèches. Les étoiles tombent de plus en plus vite. Utilise les fonctions de score.js.', ['attrape-etoile/jeu.js'], [3]],
    ['Essai complet', 'Ouvre le jeu, joue une partie, corrige ce qui ne va pas et dis comment le lancer.', ['attrape-etoile'], [1, 2, 4]]
  ]
};
