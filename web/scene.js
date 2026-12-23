// Le décor de l'accueil : deux anneaux enlacés qu'on tire, des fichiers qu'on donne, des agents qui courent.
import * as T from './three/three.js';
const calme = matchMedia('(prefers-reduced-motion:reduce)').matches, R = 1.5, r = .15, BLEU = new T.Color(.12, .3, 1), CORAIL = new T.Color(1, .27, .12), Z = new T.Vector3(0, 0, 1);
export function scene(cv, { surAnneau, surFichier, surGlisse, surTension }) {
  const gl = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' }); gl.outputColorSpace = T.LinearSRGBColorSpace; gl.setClearColor(0, 0);
  const monde = new T.Scene(), cam = new T.PerspectiveCamera(35, 1, .1, 50); cam.position.z = 10;
  const racine = new T.Group(), tour = new T.Group(); racine.add(tour); monde.add(racine);
  const VS = 'varying vec3 n;varying vec3 v;varying vec2 u;void main(){u=uv;vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}';
  const J = { value: 0 }; // 0 la nuit : les lueurs s'ajoutent au noir ; 1 le jour : elles teintent le fond clair
  const lumiere = { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor, transparent: true, depthWrite: false };
  /* ---------- Les anneaux ---------- */
  const anneau = (couleur, cote) => {
    const uni = { c: { value: couleur }, g: { value: 1 }, o: { value: 9 }, oa: { value: 0 }, j: J }, g = new T.Group(); g.rotation.x = cote * -.78;
    const coeur = new T.Mesh(new T.TorusGeometry(R, r, 40, 220), new T.ShaderMaterial({ uniforms: uni, vertexShader: VS, fragmentShader: `varying vec3 n;varying vec3 v;varying vec2 u;uniform vec3 c;uniform float g,o,oa,j;
      void main(){float f=max(0.,dot(normalize(n),normalize(v)));float d=abs(fract(u.x-oa+.5)-.5);float w=exp(-pow((d-o*.55)*16.,2.))*exp(-o*1.6);
      vec3 k=c*(.25+.95*smoothstep(0.,.7,f))+vec3(1.)*pow(f,3.2)*.8+c*pow(1.-f,3.)*.5;gl_FragColor=vec4(mix(k*(.09+.91*g),mix(vec3(.84,.87,.96),k,.12+.88*min(1.,g)),j)+(c+.7)*w*1.4,1.);}` }));
    const halo = (taille, force, p) => new T.Mesh(new T.TorusGeometry(R, r * taille, 20, 140), new T.ShaderMaterial({ ...lumiere, uniforms: uni, vertexShader: VS, fragmentShader: `varying vec3 n;varying vec3 v;varying vec2 u;uniform vec3 c;uniform float g,o,oa,j;void main(){float f=max(0.,dot(normalize(n),normalize(v)));float a=pow(f,${p})*${force}*g;gl_FragColor=vec4(c*a,a*j);}` }));
    const prise = new T.Mesh(new T.TorusGeometry(R, r * 2.4, 8, 60), new T.MeshBasicMaterial({ visible: false })); prise.userData.cote = cote;
    g.add(coeur, halo(2.2, '.34', '2.2'), halo(5, '.17', '3.2'), prise); tour.add(g);
    return { g, uni, prise, cote, pos: new T.Vector3(cote * 5, 0, 0), vit: new T.Vector3(), repos: .85, lum: 1, tenu: null };
  };
  const A = [anneau(BLEU, -1), anneau(CORAIL, 1)];
  /* ---------- Les agents : des lumières qui filent autour des anneaux ---------- */
  const point = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), d = x.createRadialGradient(32, 32, 0, 32, 32, 32); d.addColorStop(0, '#fff'); d.addColorStop(.18, 'rgba(255,255,255,.8)'); d.addColorStop(.45, 'rgba(255,255,255,.14)'); d.addColorStop(1, 'transparent'); x.fillStyle = d; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
  const QUEUE = 26, agents = A.flatMap((a, k) => Array.from({ length: 6 }, (_, i) => { const m = Array.from({ length: QUEUE }, (_, q) => { const s = new T.Sprite(new T.SpriteMaterial({ map: point, color: (k ? CORAIL : BLEU).clone().lerp(new T.Color(1, 1, 1), q ? .35 : 1), blending: T.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.setScalar((q ? .2 : .42) * (1 - q / QUEUE)); a.g.add(s); return s; }); return { a, i, m, f: 0 }; })); let nbAgents = 1;
  const eclaire = () => { J.value = +(document.documentElement.dataset.theme === 'jour'); agents.forEach(g => g.m.forEach((s, q) => { s.material.blending = J.value ? T.NormalBlending : T.AdditiveBlending; s.material.color.copy(g.a.cote > 0 ? CORAIL : BLEU).lerp(new T.Color(1, 1, 1), J.value ? 0 : q ? .35 : 1); })); };
  eclaire(); new MutationObserver(() => { eclaire(); fichiers.forEach(peins); dispatchEvent(new Event('resize')); }).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  /* ---------- La poussière, qui s'écarte devant le curseur ---------- */
  const N = innerWidth < 800 ? 900 : 1800, pp = new Float32Array(N * 3), pa = new Float32Array(N); for (let i = 0; i < N; i++) { pp.set([(Math.random() - .5) * 15, (Math.random() - .5) * 9, (Math.random() - .7) * 6], i * 3); pa[i] = Math.random(); }
  const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(pp, 3)); pg.setAttribute('a', new T.BufferAttribute(pa, 1));
  const pu = { t: { value: 0 }, s: { value: new T.Vector2(99, 99) }, d: { value: 1 }, b: { value: BLEU }, c: { value: CORAIL }, j: J };
  const poudre = new T.Points(pg, new T.ShaderMaterial({ ...lumiere, uniforms: pu, vertexShader: 'attribute float a;uniform float t,d;uniform vec2 s;uniform vec3 b,c;varying vec3 k;void main(){vec3 p=position;p.y=mod(p.y+t*(.03+a*.06)+4.5,9.)-4.5;p.x+=sin(t*.2+a*40.)*.2;vec2 e=p.xy-s;p.xy+=normalize(e+.001)*.9*exp(-dot(e,e)*1.4);vec4 q=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;gl_PointSize=d*(1.+a*a*3.)*10./-q.z;k=mix(b,c,smoothstep(-2.5,2.5,p.x)+(a-.5)*.4)+.25;k*=(.15+.5*a)*(.6+.4*sin(t*(.5+a)+a*90.));}', fragmentShader: 'varying vec3 k;uniform float j;void main(){float a=max(0.,1.-length(gl_PointCoord-.5)*2.);gl_FragColor=vec4(k*a,a*j*.75);}' })); poudre.frustumCulled = false; monde.add(poudre);
  /* ---------- Les fichiers ---------- */
  const fichiers = ['heros.js', 'ennemis.js', 'menu.html', 'armes.js', 'sons/', 'carte.json'].map((nom, i) => {
    const c = document.createElement('canvas'); c.width = 480; c.height = 168; const tex = new T.CanvasTexture(c); tex.anisotropy = 4;
    const m = new T.Mesh(new T.PlaneGeometry(1.26, .441), new T.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false })); m.renderOrder = 5; racine.add(m);
    const f = { nom, i, m, c, tex, a: 0, but: new T.Vector3(), secoue: 0, vu: 0, tenu: false }; m.userData.f = f; m.position.set((i % 3 - 1) * 1.6, i < 3 ? 4 : -4, 1.8); return f;
  });
  function peins(f) { const x = f.c.getContext('2d'), C = f.a < 0 ? ['#1b3fd8', '#7f9bff'] : f.a > 0 ? ['#d63a1c', '#ffab97'] : J.value ? ['#ffffff', '#a9b3d6'] : ['#15161c', '#8a8fa3']; x.clearRect(0, 0, 480, 168); x.beginPath(); x.roundRect(12, 12, 456, 144, 72); x.fillStyle = C[0]; x.fill(); x.lineWidth = 5; x.strokeStyle = C[1]; x.stroke(); x.fillStyle = J.value && !f.a ? '#0d1230' : '#fff'; x.font = '500 58px Geist, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(f.nom, 240, 88); f.tex.needsUpdate = true; }
  function place() { const n = { '-1': 0, 1: 0 }; for (const f of fichiers) if (f.a) f.but.set(f.a * (1.86 - (n[f.a] % 2) * .12), (n[f.a]++ - 1) * -.52 + .05, 1.6); else f.but.set((f.i % 3 - 1) * 1.5, f.i < 3 ? 1.92 : -1.75, 1.6); }
  function donne(f, a) { f.a = a; peins(f); place(); const x = A[a < 0 ? 0 : 1]; x.uni.o.value = 0; x.uni.oa.value = a < 0 ? .5 : 0; }
  document.fonts.load('500 58px Geist').finally(() => fichiers.forEach(peins)); place();
  /* ---------- Les cadrages ---------- */
  let W, H, large, dpr = Math.min(devicePixelRatio || 1, 2), etape = 0; const vue = { x: 0, y: 0, s: .5, rx: 0, ry: 0 }, but = { ...vue };
  const ANGLES = [[.16, -.42], [.1, .5], [.12, 0], [.42, .25], [.75, -.3], [-.25, .6]];
  function cadre() {
    const h = 2 * 10 * Math.tan(17.5 * Math.PI / 180), w = h * W / H; large = W > 860 || W > H * 1.3;
    if (!etape) Object.assign(but, large ? { x: 0, y: h * .15, s: Math.min(h * .127, w / 7) } : { x: 0, y: h * .1, s: Math.min(.8, w / 5.7) });
    else Object.assign(but, large ? { x: w * .21, y: -.1, s: Math.min(.98, w * .55 / 5.9) } : { x: 0, y: h * .19, s: Math.min(w / 5.9, h * .085 + .1) });
    if (etape === 2) { but.s *= .9; but.y -= large ? .1 : .16; }
    if (H < 480) { but.s *= .84; but.y -= .25; }
    [but.rx, but.ry] = ANGLES[etape];
  }
  function taille() { W = innerWidth; H = innerHeight; gl.setPixelRatio(dpr); gl.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); pu.d.value = dpr; cadre(); } taille(); Object.assign(vue, but); addEventListener('resize', taille);
  /* ---------- Les gestes ---------- */
  const rayon = new T.Raycaster(), so = new T.Vector2(), plan = new T.Plane(Z, 0), V = new T.Vector3(), iq = new T.Quaternion(); let geste = null, ux = 0, uy = 0, vx = 0;
  const vise = e => { so.set(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2); rayon.setFromCamera(so, cam); };
  const surPlan = z => { plan.constant = -z; return rayon.ray.intersectPlane(plan, V) ? V.clone() : V.set(0, 0, 0).clone(); };
  const sous = () => { if (etape === 2) { const h = rayon.intersectObjects(fichiers.map(f => f.m))[0]; if (h) return { f: h.object.userData.f }; } const h = rayon.intersectObjects(A.map(a => a.prise))[0]; return h ? { a: A[h.object.userData.cote < 0 ? 0 : 1], h } : {}; };
  function onde(a, h) { a.uni.o.value = 0; a.uni.oa.value = h?.uv?.x ?? 0; }
  cv.addEventListener('pointerdown', e => { if (geste || e.button > 0) return; vise(e); const { f, a, h } = sous(); geste = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, bouge: false, f, a, h, touche: e.pointerType !== 'mouse' }; cv.setPointerCapture(e.pointerId);
    if (f) { f.tenu = true; f.m.renderOrder = 9; } else if (a) { geste.p = surPlan(0); a.tenu = new T.Vector3(); } cv.style.cursor = 'grabbing'; });
  cv.addEventListener('pointermove', e => { vise(e); const p = surPlan(0); pu.s.value.set(p.x, p.y);
    if (!geste) { if (e.pointerType === 'mouse') { const s = sous(); cv.style.cursor = s.f || s.a ? 'grab' : 'default'; for (const a of A) a.survol = s.a === a; } return; } if (e.pointerId !== geste.id) return;
    if (Math.hypot(e.clientX - geste.x0, e.clientY - geste.y0) > 7) geste.bouge = true;
    if (geste.f) { const q = surPlan(1.6 * vue.s); racine.worldToLocal(q); geste.f.but.set(q.x, q.y, 1.8); const c = q.x < 0 ? -1 : 1; for (const a of A) a.survol = Math.abs(q.y) < 1.5 && a.cote === c; }
    else if (geste.a) geste.a.tenu.copy(p.sub(geste.p)).divideScalar(vue.s).applyQuaternion(iq.copy(tour.quaternion).invert());
    else { vx = (e.clientX - geste.x) * .006; ux += vx; if (!geste.touche) uy = Math.max(-1, Math.min(1, uy + (e.clientY - geste.y) * .005)); } geste.x = e.clientX; geste.y = e.clientY; });
  const lache = e => { if (!geste || e.pointerId !== geste.id) return; const g = geste; geste = null; cv.style.cursor = ''; for (const a of A) { a.tenu = null; a.survol = false; } if (g.touche) pu.s.value.set(99, 99);
    if (g.f) { const f = g.f; f.tenu = false; f.m.renderOrder = 5; const zone = Math.abs(f.but.y) < 1.5 ? (f.but.x < 0 ? -1 : 1) : 0; place(); if (e.type === 'pointerup') surFichier(f, g.bouge ? zone : -1); }
    else if (g.a) { if (!g.bouge && e.type === 'pointerup') { onde(g.a, g.h); surAnneau(g.a.cote); } }
    else if (g.touche && e.type === 'pointerup') { const dx = e.clientX - g.x0, dy = e.clientY - g.y0; if (Math.abs(dy) > 50 && Math.abs(dy) > Math.abs(dx) * 1.3) surGlisse(dy < 0 ? 1 : -1); } };
  cv.addEventListener('pointerup', lache); cv.addEventListener('pointercancel', lache); cv.addEventListener('pointerleave', () => { if (!geste) { pu.s.value.set(99, 99); for (const a of A) a.survol = false; } });
  /* ---------- L'image ---------- */
  const reperes = []; let avant = performance.now(), t = 0, lent = 0, tendu = false, vivant = true; const D = new T.Vector3();
  function image(ms) {
    if (!vivant) return; requestAnimationFrame(image); const reel = ms - avant, dt = Math.min(.033, Math.max(0, reel) / 1000); avant = ms; t += dt;
    if (reel < 200) { lent = lent * .97 + reel * .03; if (lent > 26 && dpr > 1) { dpr = Math.max(1, dpr - .25); lent = 16; taille(); } } // un appareil qui peine reçoit une image moins fine
    const k = calme ? 1 : 1 - Math.exp(-dt * 4.2); for (const c in vue) vue[c] += (but[c] - vue[c]) * k;
    if (!geste || geste.f || geste.a) { ux += vx; vx *= .94; uy *= .985; ux *= .995; }
    racine.position.set(vue.x, vue.y, 0); racine.scale.setScalar(vue.s); tour.rotation.set(vue.rx + uy + (calme ? 0 : Math.sin(t * .5) * .05), vue.ry + ux + (calme ? 0 : Math.sin(t * .33) * .12), calme ? 0 : Math.sin(t * .4) * .03);
    // Chaque anneau est rappelé par un ressort ; enlacés, ils ne peuvent jamais se séparer.
    for (let s = 0; s < 2; s++) for (const a of A) { D.set(a.cote * a.repos, 0, 0); if (a.tenu) D.add(a.tenu); D.sub(a.pos).multiplyScalar(a.tenu ? 190 : 70); a.vit.addScaledVector(D, dt / 2).multiplyScalar(Math.exp(-dt / 2 * (a.tenu ? 20 : t < 1.2 ? 15 : 6))); a.pos.addScaledVector(a.vit, dt / 2); }
    D.copy(A[1].pos).sub(A[0].pos); const lon = D.length(), max = 2 * R - 2 * r - .06; let force = 0; if (t > .6 || calme) {
      if (lon > max) { force = lon - max; D.multiplyScalar(force / lon / 2); A[0].pos.add(D); A[1].pos.sub(D); for (const a of A) a.vit.multiplyScalar(.8); } } if (D.copy(A[1].pos).sub(A[0].pos).x < .5) { const m = (.5 - D.x) / 2; A[0].pos.x -= m; A[1].pos.x += m; }
    { for (const a of A) { a.pos.y = Math.max(-1, Math.min(1, a.pos.y)); a.pos.z = Math.max(-1, Math.min(1, a.pos.z)); } }
    if (force > .004 && !tendu) { tendu = true; A.forEach((a, i) => { a.uni.o.value = 0; a.uni.oa.value = i ? .5 : 0; }); surTension(); } else if (lon < max - .25) tendu = false;
    for (const a of A) { a.g.position.copy(a.pos); a.uni.g.value += ((a.lum + (a.survol || a.tenu ? .45 : 0)) - a.uni.g.value) * Math.min(1, dt * 8); a.uni.o.value += dt * 1.1; }
    for (const g of agents) { const on = g.i < nbAgents ? g.a.lum : 0; g.f += (on - g.f) * Math.min(1, dt * 5); for (let q = 0; q < QUEUE; q++) { const s = g.m[q]; s.visible = g.f > .02; if (!s.visible) continue; const u = (calme ? 0 : t * .75) * g.a.cote + g.i * Math.PI / 3 - q * .022 * g.a.cote, h = u * 5 + g.i, e = r * 2.1, m = R + Math.cos(h) * e; s.position.set(Math.cos(u) * m, Math.sin(u) * m, Math.sin(h) * e); s.material.opacity = g.f * (1 - q / QUEUE); } }
    const voir = etape === 2 ? 1 : 0; for (const f of fichiers) { f.vu += (voir - f.vu) * Math.min(1, dt * 6); f.m.visible = f.vu > .01; f.m.material.opacity = f.vu; f.secoue *= Math.exp(-dt * 5); f.m.position.lerp(f.but, calme ? 1 : 1 - Math.exp(-dt * (f.tenu ? 25 : 7))); f.m.rotation.z = calme ? 0 : Math.sin(t * .8 + f.i) * .025; if (!f.tenu && !calme) f.m.position.y += Math.sin(t + f.i * 2) * .0015; f.m.position.x += Math.sin(t * 45) * f.secoue * .05; f.m.scale.setScalar((f.tenu ? 1.12 : 1) * (.6 + .4 * f.vu)); }
    pu.t.value = calme ? 0 : t; racine.updateMatrixWorld(true);
    for (const o of reperes) { if (o.el.hidden) continue; o.p(D); D.project(cam); o.el.style.transform = `translate(${((D.x + 1) / 2 * W).toFixed(1)}px,${((1 - D.y) / 2 * H).toFixed(1)}px) translate(-50%,-50%)`; }
    gl.render(monde, cam);
  }
  requestAnimationFrame(image); cv.addEventListener('webglcontextlost', () => { vivant = false; document.documentElement.classList.add('sans3d'); });
  const nomPos = i => v => { const y = v.set(0, 0, 1).transformDirection(A[i].g.matrixWorld).y; A[i].g.getWorldPosition(v); v.x += A[i].cote * .3 * vue.s; v.y += (R * Math.sqrt(1 - y * y) + r) * vue.s + .2; return v; }, bord = (i, an) => v => A[i].g.localToWorld(v.set(Math.cos(an) * R, Math.sin(an) * R, 0));
  return { fichiers, donne, onde: i => onde(A[i], { uv: { x: i ? .5 : 0 } }), secoue: f => { f.secoue = 1; }, etape(n) { etape = n; ux = Math.atan2(Math.sin(ux), Math.cos(ux)); vx = 0; if (n) uy = 0; cadre(); }, agents(n) { nbAgents = n; },
    lum(a, b, ecart) { A[0].lum = a; A[1].lum = b; A[0].repos = A[1].repos = ecart; }, remets() { for (const f of fichiers) { f.a = 0; peins(f); } place(); },
    suis(el, ou) { reperes.push({ el, p: { nova: nomPos(0), dan: nomPos(1), bleu: bord(0, 2.5), corail: bord(1, .5), croix: v => tour.localToWorld(v.set((A[0].pos.x + A[1].pos.x) / 2, 0, 0)), bas: bord(1, -1.9) }[ou] }); } };
}
