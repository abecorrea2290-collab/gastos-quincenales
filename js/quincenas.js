// ══════════════════════════════════════════════════════════════════════
//  Quincenas y fechas — funciones puras (sin Firebase ni DOM)
//
//  Las fechas son strings 'YYYY-MM-DD' que se parten a mano: nunca
//  new Date('YYYY-MM-DD'), que las interpreta en UTC y en Colombia
//  (UTC−5) corre el día. Una quincena es {y, m, q} con m base 0.
//  Se prueban con `node --test tests/`.
// ══════════════════════════════════════════════════════════════════════

const pad = n => String(n).padStart(2, '0');

export const perKey = p => `${p.y}_${p.m}_${p.q}`;
export function perDeKey(k) { const [y, m, q] = String(k).split('_').map(Number); return { y, m, q }; }

export const prevQ = ({ y, m, q }) => q === 2 ? { y, m, q: 1 } : m === 0 ? { y: y - 1, m: 11, q: 2 } : { y, m: m - 1, q: 2 };
export const nextQ = ({ y, m, q }) => q === 1 ? { y, m, q: 2 } : m === 11 ? { y: y + 1, m: 0, q: 1 } : { y, m: m + 1, q: 1 };

// −1 | 0 | 1 según el orden cronológico
export function cmpPer(a, b) {
  const x = a.y * 24 + a.m * 2 + a.q, z = b.y * 24 + b.m * 2 + b.q;
  return x < z ? -1 : x > z ? 1 : 0;
}

export const ultimoDia = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

export function fechaStr(y, m, d) { return `${y}-${pad(m + 1)}-${pad(d)}`; }
export function partirFecha(f) { const [y, m, d] = String(f).split('-').map(Number); return { y, m: m - 1, d }; }

// Fecha de hoy en la hora LOCAL del dispositivo. toISOString() da la fecha
// UTC: en Colombia, después de las 7 p. m. ya es "mañana".
export function hoyLocal(d = new Date()) { return fechaStr(d.getFullYear(), d.getMonth(), d.getDate()); }

// Rango de días calendario de una quincena (1–15 / 16–fin)
export function rangoCal({ y, m, q }) {
  return q === 1 ? { desde: fechaStr(y, m, 1), hasta: fechaStr(y, m, 15) }
                 : { desde: fechaStr(y, m, 16), hasta: fechaStr(y, m, ultimoDia(y, m)) };
}

// ── Festivos de Colombia ──────────────────────────────────────────────
// Pascua por el algoritmo de Butcher (calendario gregoriano)
function pascua(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, mm = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * mm + 114) / 31), dia = ((h + l - 7 * mm + 114) % 31) + 1;
  return Date.UTC(y, mes - 1, dia);
}
const DIA = 864e5;
const isoUTC = t => { const d = new Date(t); return fechaStr(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
// Ley 51 de 1983 (Emiliani): estos festivos se corren al lunes siguiente
const alLunes = t => { const w = new Date(t).getUTCDay(); return w === 1 ? t : t + ((8 - w) % 7) * DIA; };

const _festCache = new Map();
// Set de 'MM-DD' festivos del año
export function festivosCO(y) {
  if (_festCache.has(y)) return _festCache.get(y);
  const P = pascua(y), U = (m, d) => Date.UTC(y, m - 1, d);
  const dias = [
    U(1, 1), U(5, 1), U(7, 20), U(8, 7), U(12, 8), U(12, 25),        // fijos
    P - 3 * DIA, P - 2 * DIA,                                       // Jueves y Viernes Santo
    alLunes(U(1, 6)), alLunes(U(3, 19)), alLunes(U(6, 29)), alLunes(U(8, 15)),
    alLunes(U(10, 12)), alLunes(U(11, 1)), alLunes(U(11, 11)),       // trasladables
    P + 43 * DIA, P + 64 * DIA, P + 71 * DIA,                        // Ascensión, Corpus, Sagrado Corazón (ya en lunes)
  ];
  const s = new Set(dias.map(t => isoUTC(t).slice(5)));
  _festCache.set(y, s);
  return s;
}
export function esHabil(f) {
  const { y, m, d } = partirFecha(f);
  const w = new Date(Date.UTC(y, m, d)).getUTCDay();
  return w !== 0 && w !== 6 && !festivosCO(y).has(f.slice(5));
}

// Día de pago: 15 para Q1; 30 para Q2 (o el último día si el mes es más
// corto), corrido al hábil anterior si cae en fin de semana o festivo.
export function payDate({ y, m, q }) {
  const ult = ultimoDia(y, m);
  let t = Date.UTC(y, m, q === 1 ? 15 : (ult === 31 ? 30 : ult));
  while (!esHabil(isoUTC(t))) t -= DIA;
  return isoUTC(t);
}

// Regla de calendario: 1–15 → Q1, 16–fin → Q2 del mismo mes
export function perCalendario(f) { const { y, m, d } = partirFecha(f); return { y, m, q: d <= 15 ? 1 : 2 }; }

// Regla de salario (la del Panel desde v2.1.0): una fecha pertenece a la
// quincena cuyo salario ya se había pagado ese día. El 5 de diciembre se
// paga con el salario del 30 de noviembre → Nov Q2.
export function perDePago(f) {
  const c = perCalendario(f);
  return f < payDate(c) ? prevQ(c) : c;
}

export const mesDePer = ({ y, m }) => `${y}_${m}`;

// Fechas de un pago que se repite (Fase 6). Devuelve n fechas empezando por f0.
//  'm' (cada mes): el mismo día cada mes; si el mes es más corto, su último
//      día (31 ene → 28 feb → 31 mar: se vuelve al día original).
//  'q' (cada quincena): alterna un día de la primera mitad y el mismo +15 en
//      la segunda (15 → 30, 1 → 16, 20 → 5 del mes siguiente), con el mismo
//      tope de fin de mes.
export function fechasSerie(f0, tipo, n) {
  const { y, m, d } = partirFecha(f0);
  const out = [];
  if (tipo === 'm') {
    for (let i = 0; i < n; i++) {
      const mm = m + i, yy = y + Math.floor(mm / 12), m12 = ((mm % 12) + 12) % 12;
      out.push(fechaStr(yy, m12, Math.min(d, ultimoDia(yy, m12))));
    }
    return out;
  }
  // Quincenal: a = día de la primera mitad, a + 15 = día de la segunda
  const a = d <= 15 ? d : d - 15;
  let mi = m, yi = y, segunda = d > 15;
  for (let i = 0; i < n; i++) {
    const dia = segunda ? Math.min(a + 15, ultimoDia(yi, mi)) : a;
    out.push(fechaStr(yi, mi, dia));
    if (segunda) { mi++; if (mi === 12) { mi = 0; yi++; } }
    segunda = !segunda;
  }
  return out;
}

// Suma (o resta) días a una fecha 'YYYY-MM-DD' sin pasar por la zona horaria
export function sumarDias(f, n) {
  const { y, m, d } = partirFecha(f);
  return isoUTC(Date.UTC(y, m, d) + n * DIA);
}

// Lista inclusiva de quincenas entre a y b
export function quincenasEntre(a, b) {
  const out = [];
  for (let p = { ...a }; cmpPer(p, b) <= 0; p = nextQ(p)) out.push(p);
  return out;
}
