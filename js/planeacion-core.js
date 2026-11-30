// ══════════════════════════════════════════════════════════════════════
//  Planeación — construcción de la tabla de flujo de caja (función pura)
//
//  Sin Firebase ni DOM: recibe los datos ya leídos y devuelve filas y
//  totales. La interfaz (planeacion.js) solo pinta lo que sale de aquí.
//  Reglas en docs/diseno-planeacion.md §5. Pruebas: tests/planeacion-core.test.mjs
// ══════════════════════════════════════════════════════════════════════
import { perKey, perDeKey, cmpPer, quincenasEntre, sumarDias } from './quincenas.js';

const suma = (arr, campo) => (arr || []).reduce((a, x) => a + (Number(x[campo]) || 0), 0);
const PESO_ESTADO = { pagado: 0, pendiente: 1, parcial: 2, vencido: 3 };

// Conceptos que se muestran como columnas: los activos, más los inactivos
// que todavía tengan pagos en el rango (para no esconder plata planeada).
export function columnasVisibles(conceptos, pagos, desde, hasta) {
  const usados = new Set(pagos
    .filter(p => { const q = perDeKey(p.per); return cmpPer(q, desde) >= 0 && cmpPer(q, hasta) <= 0; })
    .map(p => p.conceptoId));
  return conceptos
    .filter(c => c.activo !== false || usados.has(c.id))
    .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));
}

/**
 * @param periodos     {[perKey]: {income, extraIncome[], transferIn, items[]}}  (documentos del Panel)
 * @param pagos        [{id, per, fecha, conceptoId, monto, nota, estado, montoReal}]
 * @param ingresosPlan [{id, per, fecha, desc, monto}]   ingresos proyectados
 * @param conceptos    [{id, nombre, orden, cat, tipo:'pago'|'presupuesto', activo}]
 * @param ajustes      {[perKey]: number}  nivelación de cada quincena
 * @param hoy          'YYYY-MM-DD'
 * @param desde,hasta  quincenas visibles {y,m,q}
 * @param ancla        última quincena con datos reales (la activa del Panel).
 *                     Hasta ella el saldo es real; después, proyectado.
 * @param agrupar      'q' | 'm'
 */
export function construirTabla({ periodos, pagos, ingresosPlan, conceptos, ajustes = {}, hoy, desde, hasta, ancla, agrupar = 'q' }) {
  const cols = columnasVisibles(conceptos, pagos, desde, hasta);
  // La cadena del proyectado empieza en la quincena ancla aunque no se vea
  const inicio = ancla && cmpPer(ancla, desde) < 0 ? ancla : desde;
  // Pagos pendientes de quincenas anteriores al inicio: siguen debiéndose.
  // Los de presupuesto no: un presupuesto pasado no gastado no es deuda.
  const esPresupuesto = new Set(conceptos.filter(c => c.tipo === 'presupuesto').map(c => c.id));
  let pendAcum = pagos
    .filter(p => p.estado !== 'pagado' && !esPresupuesto.has(p.conceptoId) && cmpPer(perDeKey(p.per), inicio) < 0)
    .reduce((a, p) => a + p.monto, 0);
  const presupuestoId = (cols.find(c => c.tipo === 'presupuesto') || {}).id;

  const filas = [];
  let proyPrev = null;
  for (const p of quincenasEntre(inicio, hasta)) {
    const k = perKey(p);
    const d = periodos[k] || {};
    const real = !ancla || cmpPer(p, ancla) <= 0;
    const esAncla = !!ancla && cmpPer(p, ancla) === 0;
    const income = d.income || 0, extra = suma(d.extraIncome, 'amount');
    const plan = ingresosPlan.filter(i => i.per === k);
    // Los ingresos proyectados solo valen mientras no llegue el salario real
    const usaPlan = !real && !(income > 0);
    const ingreso = income + extra + (usaPlan ? suma(plan, 'monto') : 0);
    const items = d.items || [];
    const gastoNoProg = items.filter(i => !i.pagoProgramadoId).reduce((a, i) => a + (i.amount || 0), 0);
    const pagosP = pagos.filter(x => x.per === k);

    const celdas = {};
    let totalPagos = 0, pendientes = 0, nPend = 0, presup = 0;
    const queHacer = [];
    for (const c of cols) {
      const ps = pagosP.filter(x => x.conceptoId === c.id);
      if (c.tipo === 'presupuesto') {
        const pr = suma(ps, 'monto');
        presup += pr;
        // En quincenas reales la columna muestra lo gastado a mano (sin
        // contar lo programado) frente al presupuesto. Solo un concepto de
        // presupuesto recibe ese gasto, para no contarlo dos veces.
        const gastoReal = c.id === presupuestoId ? gastoNoProg : 0;
        const monto = real ? gastoReal : pr;
        if (!ps.length && !(real && gastoReal)) { celdas[c.id] = null; continue; }
        celdas[c.id] = { tipo: 'presupuesto', monto, presupuesto: pr, real, pagos: ps,
                         estado: real && pr > 0 && gastoReal > pr ? 'excedido' : 'normal' };
        totalPagos += monto;
        continue;
      }
      if (!ps.length) { celdas[c.id] = null; continue; }
      let monto = 0, np = 0, nv = 0;
      for (const x of ps) {
        if (x.estado === 'pagado') { monto += x.montoReal ?? x.monto; continue; }
        monto += x.monto; np++; pendientes += x.monto;
        const vencido = x.fecha < hoy;
        if (vencido) nv++;
        queHacer.push({ id: x.id, texto: x.nota || c.nombre, monto: x.monto, fecha: x.fecha, vencido });
      }
      nPend += np;
      const estado = nv ? 'vencido' : np === 0 ? 'pagado' : np < ps.length ? 'parcial' : 'pendiente';
      celdas[c.id] = { tipo: 'pago', monto, estado, pagos: ps, pendientes: np };
      totalPagos += monto;
    }
    queHacer.sort((a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0);

    let disponible = null, proyectado;
    if (real) {
      // Igual al saldo del Panel: ingreso + sobrante + extra − gastos + nivelación
      disponible = income + (d.transferIn || 0) + extra
        - items.reduce((a, i) => a + (i.amount || 0), 0) + (ajustes[k] || 0);
      pendAcum += pendientes;
      // El presupuesto que falta gastar solo cuenta en la quincena en curso;
      // en las pasadas ya no se va a gastar.
      const resta = esAncla || !ancla ? Math.max(0, presup - gastoNoProg) : 0;
      proyectado = disponible - pendAcum - resta;
    } else {
      // Futuro: arrastra el proyectado anterior, aunque sea negativo (C5)
      proyectado = (proyPrev ?? 0) + ingreso - pendientes - presup + (ajustes[k] || 0);
    }
    proyPrev = proyectado;

    filas.push({ per: k, p, real, esAncla, usaPlan, ingreso, income, extra, plan, celdas, totalPagos,
                 pendientes, nPend, gastoNoProg, disponible, proyectado, queHacer,
                 todoPagado: pagosP.some(x => cols.find(c => c.id === x.conceptoId)?.tipo !== 'presupuesto') && nPend === 0 });
  }

  let visibles = filas.filter(f => cmpPer(f.p, desde) >= 0);
  if (agrupar === 'm') visibles = agruparPorMes(visibles, cols);
  return { columnas: cols, filas: visibles, totales: totalizar(visibles, cols) };
}

function peorEstado(a, b) {
  if (!a) return b; if (!b) return a;
  if (a === b) return a;
  if (a === 'vencido' || b === 'vencido') return 'vencido';
  return 'parcial';                       // mezcla de pagado y pendiente
}

function agruparPorMes(filas, cols) {
  const out = [];
  for (const f of filas) {
    const ult = out[out.length - 1];
    if (ult && ult.p.y === f.p.y && ult.p.m === f.p.m) {
      ult.ingreso += f.ingreso; ult.income += f.income; ult.extra += f.extra;
      ult.totalPagos += f.totalPagos; ult.pendientes += f.pendientes; ult.nPend += f.nPend;
      ult.gastoNoProg += f.gastoNoProg; ult.usaPlan = ult.usaPlan || f.usaPlan;
      ult.queHacer = ult.queHacer.concat(f.queHacer);
      ult.real = f.real; ult.esAncla = ult.esAncla || f.esAncla;
      // Los saldos del mes son los de su Q2: lo que pasa al mes siguiente
      if (f.disponible !== null) ult.disponible = f.disponible;
      ult.proyectado = f.proyectado;
      ult.todoPagado = (ult.todoPagado || f.todoPagado) && ult.nPend === 0;
      for (const c of cols) {
        const a = ult.celdas[c.id], b = f.celdas[c.id];
        if (!b) continue;
        if (!a) { ult.celdas[c.id] = { ...b, pagos: [...b.pagos] }; continue; }
        a.monto += b.monto; a.pagos = a.pagos.concat(b.pagos);
        if (a.tipo === 'presupuesto') { a.presupuesto += b.presupuesto; a.estado = a.estado === 'excedido' || b.estado === 'excedido' ? 'excedido' : 'normal'; }
        else { a.estado = peorEstado(a.estado, b.estado); a.pendientes += b.pendientes; }
      }
      ult.pers.push(f.per);
    } else {
      out.push({ ...f, per: `${f.p.y}_${f.p.m}`, mes: true, pers: [f.per],
                 celdas: Object.fromEntries(Object.entries(f.celdas).map(([k, v]) => [k, v && { ...v, pagos: [...v.pagos] }])),
                 queHacer: [...f.queHacer] });
    }
  }
  return out;
}

function totalizar(filas, cols) {
  const t = { ingreso: 0, totalPagos: 0, pendientes: 0, nPend: 0, celdas: {}, disponible: null, proyectado: null };
  for (const c of cols) t.celdas[c.id] = 0;
  for (const f of filas) {
    t.ingreso += f.ingreso; t.totalPagos += f.totalPagos; t.pendientes += f.pendientes; t.nPend += f.nPend;
    for (const c of cols) if (f.celdas[c.id]) t.celdas[c.id] += f.celdas[c.id].monto;
    // Los saldos no se suman: se muestra el del cierre del rango
    if (f.disponible !== null) t.disponible = f.disponible;
    t.proyectado = f.proyectado;
  }
  return t;
}

// ── Resumen: ¿alcanza el plan? (Fase 5) ───────────────────────────────
// tabla: resultado de construirTabla en vista QUINCENAL (puede ser null si
// solo se piden los vencidos, p. ej. para el aviso del Panel).
export function resumenPlan({ tabla, pagos, conceptos, hoy, dias = 15 }) {
  const presu = new Set(conceptos.filter(c => c.tipo === 'presupuesto').map(c => c.id));
  const porFecha = (a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0;
  const pend = pagos.filter(p => p.estado !== 'pagado' && !presu.has(p.conceptoId));
  const vencidos = pend.filter(p => p.fecha < hoy).sort(porFecha);
  const limite = sumarDias(hoy, dias);
  const proximos = pend.filter(p => p.fecha >= hoy && p.fecha <= limite).sort(porFecha);
  const grupo = l => ({ n: l.length, total: l.reduce((a, p) => a + p.monto, 0), pagos: l });
  const r = { vencidos: grupo(vencidos), proximos: grupo(proximos), dias, deficit: null, cierre: null, desdeAncla: false };
  if (tabla) {
    // Solo importa desde la quincena en curso: un "proyectado" negativo de
    // una quincena pasada ya no se puede corregir
    const vigentes = tabla.filas.filter(f => f.esAncla || !f.real);
    const f = vigentes.find(x => x.proyectado < 0);
    r.desdeAncla = vigentes.length > 0;
    if (f) r.deficit = { per: f.per, p: f.p, monto: f.proyectado };
    r.cierre = tabla.totales.proyectado;
    r.minimo = vigentes.length ? vigentes.reduce((m, x) => x.proyectado < m.proyectado ? x : m) : null;
  }
  return r;
}

// ── Estado de un pago programado (Fase 4) ─────────────────────────────
// Únicas funciones que pasan un pago entre "pendiente" y "pagado". Las usan
// tanto el módulo como el Panel (al borrar o editar el gasto vinculado).
const CAMPOS_REALES = ['montoReal', 'fechaReal', 'perReal', 'gastoId', 'pagadoEn'];
export function aPagado(pago, { montoReal, fechaReal, perReal, gastoId }, ahora = Date.now()) {
  return { ...pago, estado: 'pagado', montoReal, fechaReal, perReal, gastoId, pagadoEn: ahora, actualizado: ahora };
}
export function aPendiente(pago, ahora = Date.now()) {
  const p = { ...pago, estado: 'pendiente', actualizado: ahora };
  for (const k of CAMPOS_REALES) delete p[k];
  return p;
}
// Descripción del gasto que se crea al pagar: concepto y, si hay, la nota
export function descGasto(nombreConcepto, nota) {
  return nota ? `${nombreConcepto} · ${nota}` : nombreConcepto;
}

export { PESO_ESTADO };
