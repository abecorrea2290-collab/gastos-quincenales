// Copia de prueba de la app SIN login: reemplaza Firebase por un Firestore en
// memoria (window._DB) con datos ficticios, e incluye runTransaction e
// interruptores window._fallaLectura / window._fallaEscritura.
// Uso:  node tools/harness.mjs index.html <carpeta-salida>
//       npx http-server <carpeta-salida> -p 5181 -c-1
// No contiene datos reales. La salida no se versiona.

// Builds a login-free copy of index.html with an in-memory Firestore.
// Usage: node make.mjs <src index.html> <out dir>
import fs from 'node:fs';
import path from 'node:path';

const [src, outDir] = process.argv.slice(2);
let html = fs.readFileSync(src, 'utf8');

const start = html.indexOf("import { initializeApp }");
const end = html.indexOf("const db   = getFirestore(app);");
if (start < 0 || end < 0) throw new Error('firebase block not found');
const endLine = html.indexOf('\n', end) + 1;

const U = 'usuarios/u1/periodos/';
const it = (id, desc, amount, cat, date) => ({ id, ref: '', desc, amount, cat, date });
// Scenario: Oct Q2 income registered when Oct Q1 had 3 items; a 4th Oct Q1
// item (200k) was added later. Sobrante frozen at 900k, real is 700k.
const seed = {
  [U + '2026_9_1']: { income: 3000000, extraIncome: [], transferIn: 0, transferLabel: '', closed: true,
    items: [it(1, 'Arriendo', 1500000, 'Vivienda', '2026-10-02'), it(2, 'Mercado', 400000, 'Alimentación', '2026-10-05'),
            it(3, 'Pan &amp; caf&#x27;e &quot;bueno&quot;', 200000, 'Servicios', '2026-10-08'), it(4, 'Gasolina', 200000, 'Transporte', '2026-10-14')] },
  [U + '2026_9_2']: { income: 3000000, extraIncome: [], transferIn: 900000, transferLabel: 'Sobrante Octubre Q1', closed: true,
    items: [it(5, 'Tarjeta crédito', 1800000, 'Deudas', '2026-10-17'), it(6, 'Mercado', 500000, 'Alimentación', '2026-10-20'),
            it(7, 'Restaurante', 250000, 'Alimentación', '2026-10-25')] },
  [U + '2026_10_1']: { income: 3000000, extraIncome: [{ id: 9, desc: 'Freelance', amount: 350000 }], transferIn: 1150000, transferLabel: 'Sobrante Octubre Q2', closed: true,
    items: [it(10, 'Arriendo', 1500000, 'Vivienda', '2026-11-02'), it(11, 'Mercado', 420000, 'Alimentación', '2026-11-06'),
            it(12, 'Internet', 120000, 'Servicios', '2026-11-09')] },
  [U + '2026_10_2']: { income: 3000000, extraIncome: [], transferIn: 2310000, transferLabel: 'Sobrante Noviembre Q1', closed: false,
    items: [it(13, 'Tarjeta crédito', 1700000, 'Deudas', '2026-11-17'), it(14, 'Mercado', 380000, 'Alimentación', '2026-11-20'),
            it(15, 'Cine', 60000, 'Entretenimiento', '2026-11-22'), it(16, 'Farmacia', 85000, 'Salud', '2026-11-24')] },
  'usuarios/u1/config/favoritos': { lista: [{ id: 7, desc: 'Tinto &amp; pan', amount: 4500, cat: 'Alimentación' }] },
  'usuarios/u1/config/ajuste': { lista: [{ id: 1, monto: -11879, nota: 'Banco', fecha: '2026-10-28' }] },
};

const stub = `
// ── HARNESS: in-memory Firebase (never commit) ──
const _DB = ${JSON.stringify(seed)};
window._DB = _DB;
const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
const initializeApp = () => ({});
const getAuth = () => ({});
const getFirestore = () => ({});
function GoogleAuthProvider() {}
const signInWithPopup = async () => {};
const signInWithRedirect = async () => {};
const getRedirectResult = async () => {};
const signOut = async () => {};
const onAuthStateChanged = (a, cb) => setTimeout(() => cb({ uid: 'u1', displayName: 'Abraham Prueba', reload: async () => {} }), 30);
const doc = (d, p) => ({ path: p });
window._fallaLectura = false; window._fallaEscritura = false;
const getDoc = async r => { if (window._fallaLectura) throw new Error('lectura simulada'); const v = _DB[r.path]; return { exists: () => v !== undefined, data: () => clone(v) }; };
const setDoc = async (r, v) => { if (window._fallaEscritura) throw new Error('escritura simulada'); _DB[r.path] = clone(v); };
const runTransaction = async (d, fn) => {
  const w = [];
  const tx = {
    get: async r => { if (window._fallaLectura) throw new Error('lectura simulada'); const v = _DB[r.path]; return { exists: () => v !== undefined, data: () => clone(v) }; },
    set: (r, v, o) => { w.push(() => { _DB[r.path] = o && o.merge ? { ...(_DB[r.path] || {}), ...clone(v) } : clone(v); }); return tx; },
    update: (r, v) => { w.push(() => { if (!_DB[r.path]) throw new Error('no existe'); _DB[r.path] = { ..._DB[r.path], ...clone(v) }; }); return tx; },
    delete: r => { w.push(() => { delete _DB[r.path]; }); return tx; },
  };
  const res = await fn(tx);
  if (window._fallaEscritura) throw new Error('escritura simulada');
  w.forEach(f => f());
  return res;
};
const deleteDoc = async r => { delete _DB[r.path]; };
const collection = (d, p) => ({ path: p });
const getDocs = async c => { const docs = Object.keys(_DB).filter(k => k.startsWith(c.path + '/') && !k.slice(c.path.length + 1).includes('/')).map(k => ({ id: k.split('/').pop(), ref: { path: k }, data: () => clone(_DB[k]) })); return { docs, size: docs.length, empty: !docs.length, forEach: f => docs.forEach(f) }; };
const writeBatch = () => { const ops = []; return { delete: r => ops.push(() => delete _DB[r.path]), set: (r, v) => ops.push(() => { _DB[r.path] = clone(v); }), commit: async () => { if (window._fallaEscritura) throw new Error('escritura simulada'); ops.forEach(o => o()); } }; };
const serverTimestamp = () => Date.now();
const app = {}, auth = {}, db = {};
window._probe = () => ({ cache, CP, ACTIVE, CY });
`;

html = html.slice(0, start) + stub + html.slice(endLine);
html = html.replace("if('serviceWorker' in navigator){", "if(false){");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'index.html'), html);
for (const f of ['assets', 'manifest.json', 'js']) {
  if (!fs.existsSync(path.join(path.dirname(src), f))) continue;
  fs.cpSync(path.join(path.dirname(src), f), path.join(outDir, f), { recursive: true });
}
console.log('harness written', html.length);
