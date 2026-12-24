'use strict';
// Les IA connues de Link : comment les reconnaître, et les adresses de retour vérifiées dans leur documentation.
const LOCAL = ['localhost', '127.0.0.1', '[::1]'];
const IAS = [
  ['ChatGPT', /chatgpt/i, ['chatgpt.com']], ['Codex', /codex/i, []], ['Cursor', /cursor/i, ['cursor.com', 'www.cursor.com'], ['cursor']],
  ['Copilot', /visual studio code|vs ?code|copilot/i, ['vscode.dev', 'insiders.vscode.dev'], ['vscode', 'vscode-insiders']], ['Windsurf', /windsurf|devin/i, ['windsurf.com', 'devin.ai'], ['windsurf', 'windsurf-next', 'devin']],
  ['Gemini', /gemini|antigravity/i, [], ['antigravity']], ['Mistral', /mistral|le chat/i, ['mistral.ai']], ['Grok', /grok/i, ['grok.com', 'x.ai']], ['Perplexity', /perplexity/i, ['perplexity.ai']], ['Claude', /claude/i, ['claude.ai', 'claude.com']]
];
const NOMS = [...IAS.map(i => i[0]), 'IA'], APPLIS = [...IAS.flatMap(i => i[3] || []), 'kiro', 'zed', 'warp', 'trae'];
const SURS = [/^https:\/\/claude\.(ai|com)\//, /^https:\/\/chatgpt\.com\/connector(_platform_oauth_redirect|\/oauth\/[\w-]{1,200})$/, /^https:\/\/(www\.)?cursor\.com\/agents\/mcp\/oauth\/callback$/, /^https:\/\/(insiders\.)?vscode\.dev\/redirect$/, /^https:\/\/(www|enterprise)\.perplexity\.ai\/rest\/connections\/oauth_callback$/];
/* Où renvoyer après l'accord. « sur » : adresse officielle ou machine de la personne. Sinon c'est accepté,
   mais la page de connexion montre l'adresse et demande une confirmation : refuser d'office bloquerait des IA honnêtes. */
function retour(v) {
  let u; try { u = new URL(v); } catch { return null; } const proto = u.protocol.slice(0, -1); if (typeof v !== 'string' || v.length > 500 || u.hash || u.username || u.password) return null;
  if (proto === 'http') return LOCAL.includes(u.hostname) ? { u, sur: true, local: true } : null;
  if (proto === 'https') return SURS.some(r => r.test(v)) ? { u, sur: true } : /\.[a-z][a-z0-9-]+$/i.test(u.hostname) && !/\.(local|internal|localhost)$/i.test(u.hostname) ? { u, sur: false } : null;
  return APPLIS.includes(proto) && u.host ? { u, sur: true, local: true } : null;
}
const siteDe = (h, l) => l.some(d => h === d || h.endsWith('.' + d));
// L'adresse de retour compte plus que le nom annoncé, qui est libre.
function reconnais(nom, retours = []) {
  const l = retours.map(retour).filter(Boolean); for (const [ia, , sites, applis = []] of IAS) if (l.some(r => r.u.protocol === 'https:' ? siteDe(r.u.hostname, sites) : applis.includes(r.u.protocol.slice(0, -1)))) return ia;
  return IAS.find(i => i[1].test(nom || ''))?.[0] || 'IA';
}
const leIA = ia => ia === 'IA' ? 'l’IA' : 'le ' + ia;
module.exports = { NOMS, LOCAL, retour, reconnais, leIA };
