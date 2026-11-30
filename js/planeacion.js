// ══════════════════════════════════════════════════════════════════════
//  Planeación — interfaz (panel, tabla y diálogos)
//
//  Recibe de index.html un objeto `api` con Firestore y las funciones de la
//  app (guardar, modificarPeriodo, esc, toast…): así no duplica lógica y la
//  copia de prueba (tools/harness.mjs) puede reemplazar Firebase.
//
//  Datos (docs/diseno-planeacion.md §4), todo bajo usuarios/{uid}/:
//    config/conceptos        {lista:[{id,nombre,orden,cat,tipo,activo}]}
//    pagosProgramados/{id}   {fecha,per,conceptoId,cat,monto,nota,estado,…}
//    ingresosPlan/{id}       {fecha,per,desc,monto}
//
//  Seguridad: ningún texto del usuario va dentro de un onclick; los eventos
//  se delegan por data-accion y todo texto pasa por esc() al pintarse.
// ══════════════════════════════════════════════════════════════════════
import { construirTabla, aPagado, aPendiente, descGasto, resumenPlan } from './planeacion-core.js';
import { perKey, perDeKey, perDePago, cmpPer, hoyLocal, payDate, partirFecha, prevQ, fechasSerie } from './quincenas.js';

let A = null;
const E = { agrupar: 'q', conceptos: [], pagos: [], plan: [], cargado: false, tabla: null };
const MAX = 100000000;

const rutaConceptos = () => `${A.userRef()}/config/conceptos`;
const rutaPagos = () => `${A.userRef()}/pagosProgramados`;
const rutaPlan = () => `${A.userRef()}/ingresosPlan`;
const idDoc = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const num = n => A.fmtPlain(n).replace('$ ', '');
const nomPer = (k, largo) => { const p = perDeKey(k); return `${(largo ? A.MN : A.MN_S)[p.m]} Q${p.q}${p.y !== A.anio() ? ' ' + p.y : ''}`; };
const fechaCorta = f => { const { m, d } = partirFecha(f); return `${d} ${A.MN_S[m].toLowerCase()}`; };
const concepto = id => E.conceptos.find(c => c.id === id);

export function initPlaneacion(api) {
  A = api;
  window.renderPlan = renderPlan;
  window._planInvalidar = () => { E.cargado = false; };
  window._planAlerta = pintarAlertaPanel;
}

// ── Datos ─────────────────────────────────────────────────────────────
async function cargar() {
  const [c, p, i] = await Promise.all([
    A.getDoc(A.doc(A.db, rutaConceptos())),
    A.getDocs(A.collection(A.db, rutaPagos())),
    A.getDocs(A.collection(A.db, rutaPlan())),
  ]);
  E.conceptos = c.exists() ? (c.data().lista || []) : [];
  E.pagos = p.docs.map(d => ({ id: d.id, ...d.data() }));
  E.plan = i.docs.map(d => ({ id: d.id, ...d.data() }));
  E.cargado = true;
}

// Lee y reescribe la lista de conceptos en una transacción (no pisa cambios
// hechos desde otro dispositivo)
async function modificarConceptos(fn) {
  const ref = A.doc(A.db, rutaConceptos());
  let lista;
  try {
    lista = await A.runTransaction(A.db, async tx => {
      const s = await tx.get(ref);
      const l = s.exists() ? (s.data().lista || []) : [];
      fn(l);
      tx.set(ref, { lista: l, updatedAt: A.serverTimestamp() });
      return l;
    });
  } catch (e) { throw new A.ErrorGuardado(e && e.message || 'error'); }
  E.conceptos = lista;
  return lista;
}

// Escribe un pago leyendo antes su estado: un pago ya pagado no se edita
// ni se borra desde aquí (Fase 4: primero se desmarca)
async function modificarPago(id, fn) {
  const ref = A.doc(A.db, `${rutaPagos()}/${id}`);
  let res;
  try {
    res = await A.runTransaction(A.db, async tx => {
      const s = await tx.get(ref);
      const actual = s.exists() ? s.data() : null;
      if (actual && actual.estado === 'pagado') return { bloqueado: true };
      const nuevo = fn(actual);
      if (nuevo === null) tx.delete(ref); else tx.set(ref, nuevo);
      return { nuevo };
    });
  } catch (e) { throw new A.ErrorGuardado(e && e.message || 'error'); }
  if (res.bloqueado) return 'pagado';
  E.pagos = E.pagos.filter(p => p.id !== id);
  if (res.nuevo) E.pagos.push({ id, ...res.nuevo });
  return 'ok';
}

// ── Render del panel ──────────────────────────────────────────────────
async function renderPlan() {
  const body = document.getElementById('plan-body');
  if (!body) return;
  const yEl = document.getElementById('plan-year'); if (yEl) yEl.textContent = A.anio();
  if (!E.cargado) body.innerHTML = A.spinner('Cargando planeación…');
  try {
    if (!E.cargado) await cargar();
    const y = A.anio(), ancla = A.activa();
    const periodos = {};
    // La cadena del proyectado arranca en la quincena activa: si se mira un
    // año posterior, también hay que leer los años intermedios
    for (let a = Math.min(y, ancla.y); a <= y; a++)
      for (const { mi, q, d } of await A.loadYear(a)) periodos[`${a}_${mi}_${q}`] = d;
    const datos = { periodos, pagos: E.pagos, ingresosPlan: E.plan, conceptos: E.conceptos, ajustes: A.ajustes(),
                    hoy: hoyLocal(), desde: { y, m: 0, q: 1 }, hasta: { y, m: 11, q: 2 }, ancla };
    // El resumen siempre se calcula por quincena, aunque se vea por mes:
    // así dice en qué quincena exacta deja de alcanzar
    const tablaQ = construirTabla({ ...datos, agrupar: 'q' });
    E.tabla = E.agrupar === 'q' ? tablaQ : construirTabla({ ...datos, agrupar: E.agrupar });
    E.resumen = resumenPlan({ tabla: tablaQ, pagos: E.pagos, conceptos: E.conceptos, hoy: datos.hoy });
  } catch (e) {
    console.error(e);
    body.innerHTML = `<div class="empty">No se pudo cargar la planeación. Revisa tu conexión.</div>`;
    return;
  }
  body.innerHTML = barra() + (E.conceptos.length ? resumenHTML(E.resumen) + tablaHTML(E.tabla) : vacio());
  body.onclick = alClic;
  A.refrescarLateral?.();
  // Llevar a la vista la quincena en curso
  const fila = body.querySelector('tr.plan-ancla');
  const caja = body.querySelector('.plan-scroll');
  if (fila && caja && caja.scrollHeight > caja.clientHeight) caja.scrollTop = Math.max(0, fila.offsetTop - 60);
}

function barra() {
  const seg = (v, t) => `<button class="seg-opt${E.agrupar === v ? ' on' : ''}" data-accion="agrupar" data-v="${v}">${t}</button>`;
  return `<section class="plan-barra">
    <div class="seg">${seg('q', 'Quincena')}${seg('m', 'Mes')}</div>
    <div class="plan-acciones">
      <button class="btn btn-primary" data-accion="nuevo-pago"><i class="ph ph-plus"></i> Pago programado</button>
      <button class="btn btn-secondary" data-accion="nuevo-ingreso"><i class="ph ph-plus"></i> Ingreso</button>
      <button class="btn btn-secondary" data-accion="conceptos"><i class="ph ph-columns"></i> Conceptos</button>
    </div>
  </section>
  <div class="plan-leyenda">
    <span><i class="ph ph-check-circle" style="color:var(--st-activo)"></i>Pagado</span>
    <span><i class="ph ph-warning" style="color:var(--st-cerrado)"></i>Vencido sin pagar</span>
    <span><em>5.000.000*</em> Ingreso proyectado</span>
    <span><span class="plan-ancla-dot"></span>Quincena en curso</span>
  </div>`;
}

// ¿Alcanza el plan? — tarjetas sobre la tabla (Fase 5)
function resumenHTML(r) {
  const y = A.anio();
  const conSigno = v => `${v < 0 ? '−' : ''}${A.fmtPlain(v)}`;
  const a = !r.desdeAncla
    ? { cls: '', ic: 'ph-clock-counter-clockwise', t: `${y} ya pasó`, s: 'Solo hay datos reales: no hay nada que proyectar' }
    : r.deficit
      ? { cls: 'plan-res-mal', ic: 'ph-warning', t: `No alcanza en ${nomPer(r.deficit.per, true)}`,
          s: `Faltarían ${A.fmtPlain(-r.deficit.monto)}: ajusta pagos o ingresos de esa quincena o de las anteriores` }
      : { cls: 'plan-res-bien', ic: 'ph-check-circle', t: `Sí alcanza hasta diciembre`,
          s: r.minimo ? `El saldo más bajo será ${conSigno(r.minimo.proyectado)} en ${nomPer(r.minimo.per)}` : '' };
  const tarjeta = (tipo, g, titulo, vacioTxt, mal) => `
    <button class="plan-res plan-res-btn${mal && g.n ? ' plan-res-mal' : ''}" data-accion="lista" data-tipo="${tipo}" ${g.n ? '' : 'disabled'}>
      <div class="stat-lbl">${titulo}</div>
      <div class="plan-res-val">${g.n ? `<span class="num">${A.fmtPlain(g.total)}</span>` : '<span class="plan-ok">—</span>'}</div>
      <div class="plan-res-sub">${g.n ? `${g.n} pago${g.n !== 1 ? 's' : ''} · ver y registrar` : vacioTxt}</div>
    </button>`;
  return `<section class="plan-resumen">
    <div class="plan-res ${a.cls}">
      <div class="stat-lbl">¿Alcanza el plan?</div>
      <div class="plan-res-val"><i class="ph ${a.ic}"></i> ${a.t}</div>
      <div class="plan-res-sub">${a.s}</div>
    </div>
    <div class="plan-res">
      <div class="stat-lbl">Proyectado al cierre de ${y}</div>
      <div class="plan-res-val num${r.cierre < 0 ? ' plan-neg' : ''}">${r.cierre === null ? '—' : conSigno(r.cierre)}</div>
      <div class="plan-res-sub">Después de pagar todo lo programado</div>
    </div>
    ${tarjeta('vencidos', r.vencidos, 'Vencidos sin pagar', 'Nada vencido', true)}
    ${tarjeta('proximos', r.proximos, `Próximos ${r.dias} días`, 'Nada por pagar pronto', false)}
  </section>`;
}

// Lista de pagos vencidos o próximos, con acceso directo a "Registrar pago"
function dialogoLista(tipo) {
  const g = E.resumen && E.resumen[tipo]; if (!g || !g.n) return;
  const hoy = hoyLocal();
  abrir(`<div class="dialog-title">${tipo === 'vencidos' ? 'Pagos vencidos sin pagar' : `Por pagar en los próximos ${E.resumen.dias} días`}</div>
    <div class="plan-lista">${g.pagos.map(p => {
      const c = concepto(p.conceptoId);
      return `<div class="plan-pago${p.fecha < hoy ? ' plan-pago-venc' : ''}">
        <div class="plan-pago-txt"><div>${fechaCorta(p.fecha)} · ${A.esc(p.nota || (c ? c.nombre : 'Pago'))}</div>
          <div class="plan-pago-sub">${A.esc(c ? c.nombre : '')} · ${nomPer(p.per)}</div></div>
        <span class="num">${num(p.monto)}</span>
        <button class="btn btn-secondary" data-accion="pagar" data-id="${A.esc(p.id)}"><i class="ph ph-check"></i> Pagar</button>
      </div>`;
    }).join('')}</div>
    <div class="dialog-actions"><button class="btn btn-secondary" data-accion="cerrar">Cerrar</button></div>`, el => {
    el.addEventListener('click', ev => {
      const b = ev.target.closest('[data-accion]'); if (!b) return;
      if (b.dataset.accion === 'cerrar') cerrar();
      else if (b.dataset.accion === 'pagar') dialogoPagar(b.dataset.id);
    });
  });
}

// Aviso en el Panel cuando hay pagos programados vencidos: hoy solo se
// veían entrando a Planeación
async function pintarAlertaPanel() {
  const el = document.getElementById('plan-alerta');
  if (!el) return;
  try { if (!E.cargado) await cargar(); } catch (e) { return; }
  const r = resumenPlan({ tabla: null, pagos: E.pagos, conceptos: E.conceptos, hoy: hoyLocal() });
  if (!document.body.contains(el)) return;            // el Panel se repintó mientras se cargaba
  if (!r.vencidos.n) { el.innerHTML = ''; return; }
  el.innerHTML = `<button class="banner-accent plan-alerta" data-ir-plan>
    <i class="ph ph-warning" style="font-size:16px;flex:none"></i>
    <span><strong>${r.vencidos.n} pago${r.vencidos.n !== 1 ? 's' : ''} programado${r.vencidos.n !== 1 ? 's' : ''} vencido${r.vencidos.n !== 1 ? 's' : ''}</strong> sin registrar · <span class="num">${A.fmtPlain(r.vencidos.total)}</span></span>
    <span class="plan-alerta-ir">Ver en Planeación <i class="ph ph-arrow-right"></i></span>
  </button>`;
  el.querySelector('[data-ir-plan]').onclick = () => window.sbNav('plan');
}

function vacio() {
  return `<div class="sec plan-vacio">
    <h4 style="margin:0 0 6px">Arma tu flujo de caja</h4>
    <p style="font-size:13px;color:var(--color-neutral-400);margin:0 0 14px">Cada <strong>concepto</strong> es una columna de la tabla: una cuota, el pago de las tarjetas, el fondo de emergencia… Luego programas los pagos con su fecha y la tabla muestra si el plan alcanza.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn btn-primary" data-accion="conceptos-sugeridos"><i class="ph ph-magic-wand"></i> Empezar con conceptos sugeridos</button>
      <button class="btn btn-secondary" data-accion="conceptos">Crear los míos</button>
    </div>
  </div>`;
}

// Cada pendiente de "Qué hacer" es un atajo para registrarlo como pagado
function queHacerHTML(f) {
  if (!f.queHacer.length) return f.todoPagado ? `<span class="plan-ok"><i class="ph ph-check-circle"></i> Todo pagado</span>` : '<span class="plan-nada">—</span>';
  return f.queHacer.map(x => `<span class="plan-qh-item${x.vencido ? ' plan-qh-venc' : ''}" data-accion="pagar" data-id="${A.esc(x.id)}" title="Registrar como pagado">${x.vencido ? '<i class="ph ph-warning"></i> ' : ''}${A.esc(x.texto)}: <span class="num">${num(x.monto)}</span></span>`).join('<span class="plan-sep"> · </span>');
}

function celdaHTML(f, c) {
  const x = f.celdas[c.id];
  const attrs = `data-accion="celda" data-per="${f.per}" data-c="${A.esc(c.id)}"`;
  if (!x) return `<td class="num plan-celda plan-vacia" ${attrs}></td>`;
  if (x.tipo === 'presupuesto') {
    const exced = x.estado === 'excedido' ? ' plan-exced' : '';
    const det = x.real && x.presupuesto ? `<span class="plan-de">/ ${num(x.presupuesto)}</span>` : '';
    return `<td class="num plan-celda${exced}" ${attrs}>${num(x.monto)}${det}</td>`;
  }
  const ic = x.estado === 'pagado' ? '<i class="ph ph-check-circle"></i>' : x.estado === 'vencido' ? '<i class="ph ph-warning"></i>' : '';
  const parcial = x.estado === 'parcial' ? `<span class="plan-de">${x.pagos.length - x.pendientes}/${x.pagos.length}</span>` : '';
  return `<td class="num plan-celda plan-${x.estado}" ${attrs}>${ic}${num(x.monto)}${parcial}</td>`;
}

// Una fila sin ingreso, sin pagos y sin saldo no aporta nada
const filaVacia = f => !f.ingreso && !f.totalPagos && !f.disponible && !f.proyectado && !f.queHacer.length;

function tablaHTML(T0) {
  // Se ocultan las filas vacías del comienzo del año (p. ej. los meses antes
  // de empezar a usar la app). Son ceros: los totales no cambian.
  const primera = T0.filas.findIndex(f => !filaVacia(f));
  const ocultas = primera > 0 ? T0.filas.slice(0, primera) : [];
  const T = { ...T0, filas: primera > 0 ? T0.filas.slice(primera) : T0.filas };
  const cols = T.columnas;
  const ncol = 6 + cols.length;
  const etiqueta = f => f.mes ? `${A.MN[f.p.m]}` : `${A.MN_S[f.p.m]} Q${f.p.q}`;
  const saldo = v => v === null ? '<span class="plan-nada">—</span>' : `<span class="${v < 0 ? 'plan-neg' : ''}">${v < 0 ? '−' : ''}${num(v)}</span>`;
  const filas = T.filas.map(f => `
    <tr class="${f.esAncla ? 'plan-ancla' : ''}${f.real ? '' : ' plan-futura'}">
      <th class="plan-per" scope="row" data-accion="ir" data-per="${f.mes ? f.pers[0] : f.per}">
        ${f.esAncla ? '<span class="plan-ancla-dot"></span>' : ''}${etiqueta(f)}
        ${f.nPend && f.queHacer.some(q => q.vencido) ? '<i class="ph ph-warning plan-per-venc"></i>' : ''}
      </th>
      <td class="plan-qh">${queHacerHTML(f)}</td>
      <td class="num plan-ing" ${f.mes ? '' : `data-accion="ingreso" data-per="${f.per}"`}>${f.usaPlan ? `<em>${num(f.ingreso)}*</em>` : num(f.ingreso)}</td>
      ${cols.map(c => celdaHTML(f, c)).join('')}
      <td class="num plan-tot">${num(f.totalPagos)}</td>
      <td class="num">${saldo(f.disponible)}</td>
      <td class="num plan-proy">${saldo(f.proyectado)}</td>
    </tr>
    ${f.queHacer.length || f.todoPagado ? `<tr class="plan-qh-fila${f.esAncla ? ' plan-ancla' : ''}"><td colspan="${ncol}"><div class="plan-qh-mob">${queHacerHTML(f)}</div></td></tr>` : ''}`).join('');
  const t = T.totales;
  return `<section class="sec-flush plan-caja">
    <div class="plan-scroll"><table class="plan-tbl">
      <thead><tr>
        <th class="plan-per" scope="col">${E.agrupar === 'm' ? 'Mes' : 'Período'}</th>
        <th class="plan-qh" scope="col">Qué hacer este período</th>
        <th class="num" scope="col">Ingreso total</th>
        ${cols.map(c => `<th class="num" scope="col" title="${A.esc(c.nombre)}">${A.esc(c.nombre)}${c.tipo === 'presupuesto' ? ' <span class="plan-de">(presup.)</span>' : ''}</th>`).join('')}
        <th class="num" scope="col">Total pagos</th>
        <th class="num" scope="col">Disponible</th>
        <th class="num" scope="col">Proyectado</th>
      </tr></thead>
      <tbody>${filas}</tbody>
      <tfoot><tr>
        <th class="plan-per" scope="row">Total</th>
        <td class="plan-qh">${t.nPend ? `${t.nPend} pendiente${t.nPend !== 1 ? 's' : ''} · <span class="num">${num(t.pendientes)}</span>` : '<span class="plan-ok"><i class="ph ph-check-circle"></i> Sin pendientes</span>'}</td>
        <td class="num">${num(t.ingreso)}</td>
        ${cols.map(c => `<td class="num">${num(t.celdas[c.id])}</td>`).join('')}
        <td class="num">${num(t.totalPagos)}</td>
        <td class="num" title="Al cierre del rango">${saldo(t.disponible)}</td>
        <td class="num plan-proy" title="Al cierre del rango">${saldo(t.proyectado)}</td>
      </tr></tfoot>
    </table></div>
  </section>
  ${ocultas.length ? `<p class="plan-nota">${ocultas[0].mes ? A.MN[ocultas[0].p.m] : A.MN_S[ocultas[0].p.m] + ' Q' + ocultas[0].p.q} a ${ocultas.at(-1).mes ? A.MN[ocultas.at(-1).p.m] : A.MN_S[ocultas.at(-1).p.m] + ' Q' + ocultas.at(-1).p.q}: sin datos (ocultas).</p>` : ''}
  <p class="plan-nota">Disponible = saldo del Panel (ingresos + sobrante − gastos). Proyectado = lo que quedaría al pagar todo lo pendiente y gastar el presupuesto; los déficits se arrastran. Toca una celda para ver o agregar pagos.</p>`;
}

// ── Eventos del panel ─────────────────────────────────────────────────
async function alClic(ev) {
  const el = ev.target.closest('[data-accion]');
  if (!el) return;
  const a = el.dataset.accion;
  if (a === 'agrupar') { E.agrupar = el.dataset.v; renderPlan(); }
  else if (a === 'nuevo-pago') dialogoPago();
  else if (a === 'nuevo-ingreso') dialogoIngreso();
  else if (a === 'conceptos') dialogoConceptos();
  else if (a === 'conceptos-sugeridos') await crearSugeridos();
  else if (a === 'celda') dialogoCelda(el.dataset.per, el.dataset.c);
  else if (a === 'pagar') dialogoPagar(el.dataset.id);
  else if (a === 'lista') dialogoLista(el.dataset.tipo);
  else if (a === 'ingreso') dialogoIngresosPer(el.dataset.per);
  else if (a === 'ir') { const p = perDeKey(el.dataset.per); A.irAQuincena(p.y, p.m, p.q); }
}

// ── Diálogos ──────────────────────────────────────────────────────────
function abrir(html, alMontar) {
  cerrar();
  const el = document.createElement('div');
  el.className = 'dialog-backdrop'; el.id = 'plan-modal';
  el.innerHTML = `<div class="dialog plan-dialog" role="dialog" aria-modal="true">${html}</div>`;
  el.addEventListener('click', ev => { if (ev.target === el) cerrar(); });
  document.body.appendChild(el);
  if (alMontar) alMontar(el);
  setTimeout(() => el.querySelector('input:not([type=hidden]),select')?.focus(), 60);
  return el;
}
function cerrar() { document.getElementById('plan-modal')?.remove(); }
const val = (el, sel) => el.querySelector(sel).value;

// Celdas: los pagos de un concepto en una quincena (o mes)
function dialogoCelda(perK, cid) {
  const c = concepto(cid);
  const f = E.tabla.filas.find(x => x.per === perK);
  if (!c || !f) return;
  const x = f.celdas[cid];
  const pagos = (x ? x.pagos : []).slice().sort((a, b) => a.fecha < b.fecha ? -1 : 1);
  const hoy = hoyLocal();
  const fila = p => {
    const pagado = p.estado === 'pagado';
    const venc = !pagado && p.fecha < hoy;
    // Casilla "Pagado" (los presupuestos no se pagan: se comparan con el gasto real)
    const casilla = c.tipo === 'presupuesto' ? '' :
      `<label class="plan-chk" title="${pagado ? 'Desmarcar (borra el gasto vinculado)' : 'Registrar como pagado'}"><input type="checkbox" data-accion="pagado" data-id="${A.esc(p.id)}"${pagado ? ' checked' : ''}><span>Pagado</span></label>`;
    return `<div class="plan-pago${venc ? ' plan-pago-venc' : ''}">
      ${casilla}
      <div class="plan-pago-txt">
        <div>${fechaCorta(p.fecha)} · ${A.esc(p.nota || c.nombre)}${p.serieId ? ` <span class="tag tag-neutral plan-serie" title="Pago ${p.serieN} de ${p.serieTotal} (${p.serieTipo === 'q' ? 'cada quincena' : 'cada mes'})"><i class="ph ph-repeat"></i> ${p.serieN}/${p.serieTotal}</span>` : ''}</div>
        <div class="plan-pago-sub">${pagado ? `<i class="ph ph-check-circle" style="color:var(--st-activo)"></i> Pagado ${p.fechaReal ? fechaCorta(p.fechaReal) : ''}${p.perReal && p.perReal !== p.per ? ` · gasto en ${nomPer(p.perReal)}` : ''}${p.montoReal != null && p.montoReal !== p.monto ? ` · programado ${num(p.monto)}` : ''}` : venc ? '<i class="ph ph-warning"></i> Vencido' : 'Pendiente'}${p.cat ? ' · ' + A.esc(p.cat) : ''}</div>
      </div>
      <span class="num">${num(pagado ? (p.montoReal ?? p.monto) : p.monto)}</span>
      ${pagado ? '' : `<button class="btn btn-icon btn-ghost" data-accion="editar" data-id="${A.esc(p.id)}" title="Editar"><i class="ph ph-pencil-simple"></i></button>
      <button class="btn btn-icon btn-ghost" data-accion="borrar" data-id="${A.esc(p.id)}" title="Eliminar" style="color:var(--color-neutral-400)"><i class="ph ph-trash"></i></button>`}
    </div>`;
  };
  const presup = c.tipo === 'presupuesto' && x && x.real
    ? `<p class="dialog-body" style="margin:0">Gastado a mano en ${f.mes ? 'el mes' : 'la quincena'} (sin contar pagos programados): <strong class="num">${num(x.monto)}</strong> de <span class="num">${num(x.presupuesto)}</span> presupuestados.</p>` : '';
  const destino = f.mes ? f.pers[0] : perK;
  abrir(`<div class="dialog-title">${A.esc(c.nombre)} · ${f.mes ? A.MN[f.p.m] : nomPer(perK, true)}</div>
    ${presup}
    <div class="plan-lista">${pagos.length ? pagos.map(fila).join('') : `<div class="empty" style="padding:14px">Sin ${c.tipo === 'presupuesto' ? 'presupuesto' : 'pagos'} en este período</div>`}</div>
    <div class="dialog-actions">
      <button class="btn btn-secondary" data-accion="cerrar">Cerrar</button>
      <button class="btn btn-primary" data-accion="agregar"><i class="ph ph-plus"></i> ${c.tipo === 'presupuesto' ? 'Presupuesto' : 'Pago'} aquí</button>
    </div>`, el => {
    el.addEventListener('click', async ev => {
      const b = ev.target.closest('[data-accion]'); if (!b) return;
      const a = b.dataset.accion;
      if (a === 'pagado') {
        // La casilla no cambia sola: refleja lo guardado cuando termina la operación
        ev.preventDefault();
        const p = E.pagos.find(x => x.id === b.dataset.id);
        if (p && p.estado === 'pagado') desmarcar(p.id); else dialogoPagar(b.dataset.id);
      }
      else if (a === 'cerrar') cerrar();
      else if (a === 'agregar') dialogoPago(null, { conceptoId: cid, fecha: payDate(perDeKey(destino)) });
      else if (a === 'editar') dialogoPago(E.pagos.find(p => p.id === b.dataset.id));
      else if (a === 'borrar') borrarPago(b.dataset.id);
    });
  });
}

// ── Casilla "Pagado" (Fase 4) ─────────────────────────────────────────
// Quincena donde queda el gasto real: la de la regla del salario, pero si
// esa quincena todavía no tiene salario registrado, la anterior que sí lo
// tenga. Es lo mismo que hace el Panel: sigue en la quincena anterior hasta
// que se registra el pago.
async function perParaGasto(fecha) {
  let p = perDePago(fecha);
  for (let i = 0; i < 2; i++) {
    const d = await A.getPeriodo(p.y, p.m, p.q);
    if (d._falla) throw new A.ErrorGuardado('lectura');
    if (d.income > 0) return p;
    p = prevQ(p);
  }
  return perDePago(fecha);
}

const refPago = id => A.doc(A.db, `${rutaPagos()}/${id}`);

function dialogoPagar(id) {
  const p = E.pagos.find(x => x.id === id);
  if (!p) return;
  if (p.estado === 'pagado') { desmarcar(id); return; }
  const c = concepto(p.conceptoId), hoy = hoyLocal();
  abrir(`<div class="dialog-title">Registrar pago</div>
    <p class="dialog-body" style="margin:0"><strong>${A.esc(c ? c.nombre : 'Pago')}</strong>${p.nota ? ' · ' + A.esc(p.nota) : ''}<br>
      <span style="font-size:12.5px;color:var(--color-neutral-400)">Programado para el ${fechaCorta(p.fecha)} por <span class="num">${A.fmtPlain(p.monto)}</span></span></p>
    <div class="plan-form">
      <div class="field"><label>Monto real (COP)</label><input class="input num" type="text" inputmode="text" id="pg-monto" value="${A.esc(num(p.monto))}" oninput="onMoneyInput(this)"><div class="sum-preview"></div></div>
      <div class="field"><label>Fecha real</label><input class="input num" type="date" id="pg-fecha" value="${hoy}" max="${hoy}"></div>
      <div class="field plan-full"><label>Categoría del gasto</label><select class="input" id="pg-cat">${opcionesCats(p.cat || c?.cat)}</select></div>
      <div class="plan-pista plan-full" id="pg-dest"></div>
    </div>
    <div class="dialog-actions">
      <button class="btn btn-secondary" data-accion="cerrar">Cancelar</button>
      <button class="btn btn-primary" data-accion="pagar"><i class="ph ph-check"></i> Registrar pago</button>
    </div>`, el => {
    const fe = el.querySelector('#pg-fecha'), dest = el.querySelector('#pg-dest');
    let turno = 0;
    const pintar = async () => {
      const f = fe.value, t = ++turno;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) { dest.textContent = 'Elige la fecha en que pagaste'; return; }
      if (f > hoy) { dest.textContent = 'La fecha real no puede ser futura'; return; }
      try {
        const per = await perParaGasto(f);
        if (t === turno) dest.innerHTML = `El gasto se registrará en <strong>${A.MN[per.m]} Q${per.q}${per.y !== partirFecha(f).y ? ' ' + per.y : ''}</strong> y aparecerá en su lista de movimientos`;
      } catch (e) { dest.textContent = 'Sin conexión: no se puede registrar ahora'; }
    };
    fe.addEventListener('input', pintar); pintar();
    el.addEventListener('click', async ev => {
      const b = ev.target.closest('[data-accion]'); if (!b) return;
      if (b.dataset.accion === 'cerrar') { cerrar(); return; }
      if (b.dataset.accion !== 'pagar') return;
      const f = fe.value, monto = A.evalMoney(val(el, '#pg-monto')), cat = val(el, '#pg-cat');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f) || f > hoy) { A.toast('La fecha real es obligatoria y no puede ser futura'); return; }
      if (!(monto > 0) || monto > MAX) { A.toast('Ingresa un monto entre $ 1 y $ 100.000.000'); return; }
      b.disabled = true;
      let per = null, motivo = '';
      // UNA transacción: lee el pago y la quincena, crea el gasto (misma
      // función que el formulario del Panel) y marca el pago. O se guardan
      // los dos o ninguno.
      const ok = await A.guardar(async () => {
        per = await perParaGasto(f);
        await A.modificarPeriodo(per.y, per.m, per.q, async (d, tx) => {
          const s = await tx.get(refPago(id));
          if (!s.exists()) { motivo = 'Ese pago ya no existe'; return false; }
          const actual = s.data();
          if (actual.estado === 'pagado') { motivo = 'Ese pago ya estaba registrado como pagado'; return false; }
          const gasto = A.armarGasto({ fecha: f, desc: descGasto(c ? c.nombre : 'Pago programado', actual.nota), monto, cat, pagoProgramadoId: id });
          tx.set(refPago(id), aPagado(actual, { montoReal: monto, fechaReal: f, perReal: perKey(per), gastoId: gasto.id }));
          d.items.push(gasto);
        });
      });
      b.disabled = false;
      if (!ok) return;
      cerrar();
      E.cargado = false;                       // releer los pagos tal como quedaron
      await renderPlan();
      if (motivo) { A.toast(motivo); return; }
      A.toast(`Pagado · gasto registrado en ${A.MN[per.m]} Q${per.q}`, () => desmarcar(id, true));
    });
  });
}

// Desmarcar: borra el gasto vinculado y el pago vuelve a pendiente, en la
// misma transacción. `directo` = desde "Deshacer", sin confirmar.
function desmarcar(id, directo) {
  const p = E.pagos.find(x => x.id === id);
  if (!p || p.estado !== 'pagado') return;
  const per = perDeKey(p.perReal);
  const ejecutar = async () => {
    let motivo = '';
    const ok = await A.guardar(() => A.modificarPeriodo(per.y, per.m, per.q, async (d, tx) => {
      const s = await tx.get(refPago(id));
      if (!s.exists()) { motivo = 'Ese pago ya no existe'; return false; }
      const actual = s.data();
      if (actual.estado !== 'pagado') { motivo = 'Ese pago ya estaba pendiente'; return false; }
      // Si el gasto se movió a otra quincena (cambio desde otro dispositivo),
      // no se toca nada: se relee y el usuario lo vuelve a intentar
      if (actual.perReal !== perKey(per)) { motivo = 'El pago cambió en otro dispositivo; vuelve a intentarlo'; return false; }
      tx.set(refPago(id), aPendiente(actual));
      d.items = d.items.filter(i => i.id !== actual.gastoId);   // si ya no estaba, el pago igual queda pendiente
    }));
    if (!ok) return;
    cerrar();
    E.cargado = false;
    await renderPlan();
    A.toast(motivo || `Pago desmarcado · se quitó el gasto de ${A.MN[per.m]} Q${per.q}`);
  };
  if (directo) { ejecutar(); return; }
  cerrar();
  const c = concepto(p.conceptoId);
  A.askConfirm('Desmarcar pago',
    `Se eliminará el gasto de ${A.fmtPlain(p.montoReal ?? p.monto)} (${c ? c.nombre : 'pago'}) registrado en ${A.MN[per.m]} Q${per.q} y el pago volverá a quedar pendiente.`,
    'Desmarcar', ejecutar, false);
}

// ── Series de pagos repetidos (Fase 6) ────────────────────────────────
// Cada repetición es un pago independiente (se paga, edita y borra solo),
// con serieId / serieN / serieTotal / serieTipo para editar o borrar
// "este y los siguientes".
const siguientesDeSerie = p => !p.serieId ? [p] :
  E.pagos.filter(x => x.serieId === p.serieId && x.estado !== 'pagado' && (x.serieN ?? 0) >= (p.serieN ?? 0))
         .sort((a, b) => (a.serieN ?? 0) - (b.serieN ?? 0));

// Crea todas las repeticiones de una vez (escritura atómica en lote)
async function crearSerie(docs) {
  const lote = A.writeBatch(A.db);
  for (const { id, data } of docs) lote.set(refPago(id), data);
  try { await lote.commit(); } catch (e) { throw new A.ErrorGuardado(e && e.message || 'error'); }
  for (const { id, data } of docs) E.pagos.push({ id, ...data });
}

// Lee y modifica varios pagos en una transacción. fn(actual) devuelve el
// nuevo pago, null para borrarlo o undefined para dejarlo. Los ya pagados
// nunca se tocan. Devuelve cuántos cambió.
async function modificarVarios(ids, fn) {
  let n = 0;
  try {
    n = await A.runTransaction(A.db, async tx => {
      const leidos = [];
      for (const id of ids) leidos.push([id, await tx.get(refPago(id))]);   // todas las lecturas primero
      let k = 0;
      for (const [id, s] of leidos) {
        if (!s.exists()) continue;
        const actual = s.data();
        if (actual.estado === 'pagado') continue;
        const nuevo = fn(actual);
        if (nuevo === undefined) continue;
        if (nuevo === null) tx.delete(refPago(id)); else tx.set(refPago(id), nuevo);
        k++;
      }
      return k;
    });
  } catch (e) { throw new A.ErrorGuardado(e && e.message || 'error'); }
  E.cargado = false;                     // releer tal como quedó
  return n;
}

function borrarPago(id) {
  const p = E.pagos.find(x => x.id === id); if (!p) return;
  const sig = siguientesDeSerie(p);
  const desc = `${A.esc(concepto(p.conceptoId)?.nombre || 'Pago')} del ${fechaCorta(p.fecha)} por <span class="num">${A.fmtPlain(p.monto)}</span>`;
  const borrar = async ids => {
    let n = 0;
    if (!await A.guardar(async () => { n = await modificarVarios(ids, () => null); })) return;
    cerrar();
    A.toast(n === 0 ? 'Ese pago ya está marcado como pagado: desmárcalo primero' : n === 1 ? 'Pago eliminado' : `${n} pagos eliminados`);
    renderPlan();
  };
  abrir(`<div class="dialog-title">Eliminar pago programado</div>
    <p class="dialog-body" style="margin:0">${desc}.${p.serieId ? ` Es el pago ${p.serieN} de ${p.serieTotal} de una serie.` : ''}</p>
    <div class="dialog-actions">
      <button class="btn btn-secondary" data-accion="cerrar">Cancelar</button>
      ${p.serieId && sig.length > 1 ? `<button class="btn btn-danger" data-accion="siguientes">Este y los ${sig.length - 1} siguientes</button>` : ''}
      <button class="btn btn-danger" data-accion="uno">${p.serieId && sig.length > 1 ? 'Solo este' : 'Eliminar'}</button>
    </div>`, el => {
    el.addEventListener('click', ev => {
      const b = ev.target.closest('[data-accion]'); if (!b) return;
      if (b.dataset.accion === 'cerrar') cerrar();
      else if (b.dataset.accion === 'uno') borrar([id]);
      else if (b.dataset.accion === 'siguientes') borrar(sig.map(x => x.id));
    });
  });
}

function opcionesConceptos(sel) {
  const activos = E.conceptos.filter(c => c.activo !== false || c.id === sel).sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));
  return activos.map(c => `<option value="${A.esc(c.id)}"${c.id === sel ? ' selected' : ''}>${A.esc(c.nombre)}${c.tipo === 'presupuesto' ? ' (presupuesto)' : ''}</option>`).join('')
    + `<option value="__nuevo">+ Nuevo concepto…</option>`;
}
function opcionesCats(sel) {
  const cats = A.categorias().slice();
  if (sel && !cats.includes(sel)) cats.unshift(sel);
  return cats.map(c => `<option${c === sel ? ' selected' : ''}>${A.esc(c)}</option>`).join('');
}
// Explica en qué quincena cae una fecha (regla del salario, decisión C1)
function pistaPer(fecha) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha || '')) return '';
  const p = perDePago(fecha);
  return `Cae en <strong>${A.MN[p.m]} Q${p.q}${p.y !== partirFecha(fecha).y ? ' ' + p.y : ''}</strong> · se paga con el salario del ${fechaCorta(payDate(p))}`;
}
// Vista previa de una serie: "12 pagos · 15 ene, 15 feb, 15 mar … 15 dic 2027"
function pistaSerie(fecha, tipo, n) {
  if (!tipo) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha || '')) return 'Elige la fecha del primer pago';
  if (!(n >= 2 && n <= 60)) return 'Entre 2 y 60 pagos';
  const fs = fechasSerie(fecha, tipo, n);
  const ult = fs[fs.length - 1], pu = perDePago(ult);
  const muestra = fs.slice(0, 3).map(fechaCorta).join(', ') + (n > 3 ? ` … ${fechaCorta(ult)} ${partirFecha(ult).y}` : '');
  return `<strong>${n} pagos</strong> · ${muestra}. El último cae en ${A.MN[pu.m]} Q${pu.q} ${pu.y}`;
}

// Crear o editar un pago programado
function dialogoPago(pago, pre = {}) {
  const ed = !!pago;
  const p = pago || { fecha: pre.fecha || hoyLocal(), conceptoId: pre.conceptoId || (E.conceptos.find(c => c.activo !== false && c.tipo !== 'presupuesto') || E.conceptos[0] || {}).id, monto: 0, nota: '' };
  const c0 = concepto(p.conceptoId);
  const sig = ed ? siguientesDeSerie(pago) : [];
  const enSerie = ed && pago.serieId && sig.length > 1;
  const bloqueSerie = !ed ? `
      <div class="field"><label>Repetir</label><select class="input" id="pp-rep"><option value="">No se repite</option><option value="q">Cada quincena</option><option value="m">Cada mes</option></select></div>
      <div class="field" id="pp-veces-f" hidden><label>Número de pagos</label><input class="input num" type="number" id="pp-veces" min="2" max="60" value="12" inputmode="numeric"></div>
      <div class="plan-pista plan-full" id="pp-serie"></div>`
    : enSerie ? `
      <div class="field plan-full"><label>Este es el pago ${pago.serieN} de ${pago.serieTotal} de una serie. Aplicar los cambios a:</label>
        <div class="seg plan-seg-full"><button type="button" class="seg-opt on" data-alcance="uno">Solo este pago</button><button type="button" class="seg-opt" data-alcance="siguientes">Este y los ${sig.length - 1} siguientes</button></div>
        <div class="plan-pista" id="pp-alcance"></div></div>` : '';
  abrir(`<div class="dialog-title">${ed ? 'Editar pago programado' : 'Nuevo pago programado'}</div>
    <div class="plan-form">
      <div class="field"><label>${ed ? 'Fecha programada' : 'Fecha (del primer pago, si se repite)'}</label><input class="input num" type="date" id="pp-fecha" value="${A.esc(p.fecha)}"><div class="plan-pista" id="pp-pista">${pistaPer(p.fecha)}</div></div>
      <div class="field"><label>Concepto (columna)</label><select class="input" id="pp-concepto">${opcionesConceptos(p.conceptoId)}</select></div>
      <div class="field plan-nuevo-c" id="pp-nuevo" hidden>
        <label>Nombre del nuevo concepto</label><input class="input" id="pp-nuevo-nombre" maxlength="40" placeholder="Cuota crédito nuevo">
        <label class="plan-check"><input type="checkbox" id="pp-nuevo-presup"> Es un presupuesto (p. ej. Gastos de vida): se compara con tus gastos del día a día</label>
      </div>
      <div class="field"><label>Categoría del gasto</label><select class="input" id="pp-cat">${opcionesCats(p.cat || c0?.cat || A.categorias()[0])}</select></div>
      <div class="field"><label>Monto programado (COP)</label><input class="input num" type="text" inputmode="text" id="pp-monto" value="${p.monto ? A.esc(num(p.monto)) : ''}" placeholder="0" oninput="onMoneyInput(this)"><div class="sum-preview"></div></div>
      <div class="field plan-full"><label>Nota (aparece en "Qué hacer")</label><input class="input" id="pp-nota" maxlength="80" value="${A.esc(p.nota || '')}" placeholder="Abonar a la 2095"></div>
      ${bloqueSerie}
    </div>
    <div class="dialog-actions">
      <button class="btn btn-secondary" data-accion="cerrar">Cancelar</button>
      <button class="btn btn-primary" data-accion="guardar">${ed ? 'Guardar cambios' : 'Programar pago'}</button>
    </div>`, el => {
    const fecha = el.querySelector('#pp-fecha'), sel = el.querySelector('#pp-concepto');
    const rep = el.querySelector('#pp-rep'), veces = el.querySelector('#pp-veces');
    let alcance = 'uno';
    const pintarSerie = () => {
      if (!rep) return;
      el.querySelector('#pp-veces-f').hidden = !rep.value;
      el.querySelector('#pp-serie').innerHTML = pistaSerie(fecha.value, rep.value, parseInt(veces.value, 10));
      el.querySelector('[data-accion="guardar"]').textContent = rep.value ? `Programar ${parseInt(veces.value, 10) || ''} pagos` : 'Programar pago';
    };
    const pintarAlcance = () => {
      const t = el.querySelector('#pp-alcance'); if (!t) return;
      t.innerHTML = alcance === 'uno' ? '' : (fecha.value !== pago.fecha
        ? `Las fechas de los siguientes se recalculan desde la nueva fecha (${pago.serieTipo === 'q' ? 'cada quincena' : 'cada mes'}). Los ya pagados no cambian.`
        : 'Se cambian monto, concepto, categoría y nota de los pendientes; los ya pagados no cambian.');
    };
    fecha.addEventListener('input', () => { el.querySelector('#pp-pista').innerHTML = pistaPer(fecha.value); pintarSerie(); pintarAlcance(); });
    rep?.addEventListener('change', pintarSerie);
    veces?.addEventListener('input', pintarSerie);
    el.querySelectorAll('[data-alcance]').forEach(b => b.addEventListener('click', () => {
      alcance = b.dataset.alcance;
      el.querySelectorAll('[data-alcance]').forEach(x => x.classList.toggle('on', x === b));
      pintarAlcance();
    }));
    sel.addEventListener('change', () => {
      el.querySelector('#pp-nuevo').hidden = sel.value !== '__nuevo';
      const c = concepto(sel.value);
      if (c && c.cat) { const cs = el.querySelector('#pp-cat'); if ([...cs.options].some(o => o.value === c.cat)) cs.value = c.cat; }
    });
    if (!E.conceptos.length) { sel.value = '__nuevo'; el.querySelector('#pp-nuevo').hidden = false; }
    el.addEventListener('click', async ev => {
      const b = ev.target.closest('[data-accion]'); if (!b) return;
      if (b.dataset.accion === 'cerrar') { cerrar(); return; }
      if (b.dataset.accion !== 'guardar') return;
      const f = val(el, '#pp-fecha'), monto = A.evalMoney(val(el, '#pp-monto'));
      const nota = A.limpiarTexto(val(el, '#pp-nota')).slice(0, 80), cat = val(el, '#pp-cat');
      const tipoRep = rep ? rep.value : '', n = veces ? parseInt(veces.value, 10) : 1;
      let cid = sel.value;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) { A.toast('La fecha programada es obligatoria'); return; }
      if (!(monto > 0) || monto > MAX) { A.toast('Ingresa un monto entre $ 1 y $ 100.000.000'); return; }
      if (tipoRep && !(n >= 2 && n <= 60)) { A.toast('Una serie tiene entre 2 y 60 pagos'); return; }
      b.disabled = true;
      let resultado = '';
      const ok = await A.guardar(async () => {
        if (cid === '__nuevo') {
          const nombre = A.limpiarTexto(val(el, '#pp-nuevo-nombre')).slice(0, 40);
          const presup = el.querySelector('#pp-nuevo-presup').checked;
          const err = validarConcepto(nombre, presup);
          if (err) { A.toast(err); throw new A.ErrorGuardado('limite'); }
          cid = idDoc();
          await modificarConceptos(l => l.push({ id: cid, nombre, orden: l.length, cat, tipo: presup ? 'presupuesto' : 'pago', activo: true }));
        }
        const ahora = Date.now();
        const campos = fe => ({ fecha: fe, per: perKey(perDePago(fe)), conceptoId: cid, cat, monto, nota, actualizado: ahora });
        if (!ed && tipoRep) {
          // Serie nueva: todas las repeticiones en un solo lote
          const serieId = idDoc();
          await crearSerie(fechasSerie(f, tipoRep, n).map((fe, i) => ({
            id: `${idDoc()}${i}`,
            data: { ...campos(fe), estado: 'pendiente', creado: ahora, serieId, serieN: i + 1, serieTotal: n, serieTipo: tipoRep },
          })));
          resultado = `${n} pagos programados`;
        } else if (enSerie && alcance === 'siguientes') {
          // Este y los siguientes pendientes; si cambió la fecha, se recalculan
          // las de los siguientes desde la nueva, manteniendo su posición
          const cambioFecha = f !== pago.fecha, base = pago.serieN;
          const k = await modificarVarios(sig.map(x => x.id), actual => {
            const fe = cambioFecha ? fechasSerie(f, actual.serieTipo || 'm', actual.serieN - base + 1).at(-1) : actual.fecha;
            return { ...actual, ...campos(fe) };
          });
          resultado = `${k} pago${k !== 1 ? 's' : ''} actualizado${k !== 1 ? 's' : ''}`;
        } else {
          const id = ed ? pago.id : idDoc();
          const r = await modificarPago(id, actual => ({ ...(actual || { creado: ahora, estado: 'pendiente' }), ...campos(f) }));
          if (r === 'pagado') { A.toast('Ese pago ya está marcado como pagado: desmárcalo primero'); throw new A.ErrorGuardado('limite'); }
          resultado = `${ed ? 'Pago actualizado' : 'Pago programado'} en ${nomPer(perKey(perDePago(f)), true)}`;
        }
      });
      b.disabled = false;
      if (!ok) return;
      cerrar();
      A.toast(resultado);
      renderPlan();
    });
  });
}

function validarConcepto(nombre, presup, idPropio) {
  if (!nombre) return 'Escribe el nombre del concepto';
  if (E.conceptos.some(c => c.id !== idPropio && c.nombre.toLowerCase() === nombre.toLowerCase())) return 'Ya existe un concepto con ese nombre';
  if (presup && E.conceptos.some(c => c.id !== idPropio && c.tipo === 'presupuesto' && c.activo !== false)) return 'Solo puede haber un concepto de presupuesto activo';
  return '';
}

// Ingresos: en quincenas actuales o pasadas son reales (ingreso adicional en
// el Panel); en las futuras son una proyección hasta que llegue el salario
function dialogoIngreso(pre = {}) {
  const destino = f => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f || '')) return '';
    const p = perDePago(f);
    return cmpPer(p, A.activa()) <= 0
      ? `Se registra como <strong>ingreso adicional real</strong> de ${A.MN[p.m]} Q${p.q} (lo verás también en el Panel)`
      : `Se registra como <strong>ingreso proyectado</strong> de ${A.MN[p.m]} Q${p.q}. Deja de contar cuando registres el salario real en el Panel.`;
  };
  const f0 = pre.fecha || hoyLocal();
  abrir(`<div class="dialog-title">Nuevo ingreso</div>
    <div class="plan-form">
      <div class="field"><label>Fecha</label><input class="input num" type="date" id="pi-fecha" value="${A.esc(f0)}"></div>
      <div class="field"><label>Monto (COP)</label><input class="input num" type="text" inputmode="text" id="pi-monto" placeholder="0" oninput="onMoneyInput(this)"><div class="sum-preview"></div></div>
      <div class="field plan-full"><label>Descripción</label><input class="input" id="pi-desc" maxlength="60" placeholder="Salario, prima, freelance…" value="Salario"></div>
      <div class="plan-pista plan-full" id="pi-pista">${destino(f0)}</div>
    </div>
    <div class="dialog-actions">
      <button class="btn btn-secondary" data-accion="cerrar">Cancelar</button>
      <button class="btn btn-primary" data-accion="guardar">Agregar ingreso</button>
    </div>`, el => {
    const fe = el.querySelector('#pi-fecha');
    fe.addEventListener('input', () => { el.querySelector('#pi-pista').innerHTML = destino(fe.value); });
    el.addEventListener('click', async ev => {
      const b = ev.target.closest('[data-accion]'); if (!b) return;
      if (b.dataset.accion === 'cerrar') { cerrar(); return; }
      if (b.dataset.accion !== 'guardar') return;
      const f = fe.value, monto = A.evalMoney(val(el, '#pi-monto')), desc = A.limpiarTexto(val(el, '#pi-desc')).slice(0, 60) || 'Ingreso';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) { A.toast('La fecha es obligatoria'); return; }
      if (!(monto > 0) || monto > MAX) { A.toast('Ingresa un monto entre $ 1 y $ 100.000.000'); return; }
      const p = perDePago(f), real = cmpPer(p, A.activa()) <= 0;
      b.disabled = true;
      const ok = await A.guardar(async () => {
        if (real) {
          await A.modificarPeriodo(p.y, p.m, p.q, d => { d.extraIncome.push({ id: A.nuevoId(), desc, amount: monto, date: f }); });
        } else {
          const id = idDoc(), doc = { fecha: f, per: perKey(p), desc, monto };
          try { await A.setDoc(A.doc(A.db, `${rutaPlan()}/${id}`), doc); }
          catch (e) { throw new A.ErrorGuardado(e && e.message || 'error'); }
          E.plan.push({ id, ...doc });
        }
      });
      b.disabled = false;
      if (!ok) return;
      cerrar();
      A.toast(`${real ? 'Ingreso adicional' : 'Ingreso proyectado'} agregado en ${A.MN[p.m]} Q${p.q}`);
      renderPlan();
    });
  });
}

// Detalle del ingreso de una quincena
function dialogoIngresosPer(perK) {
  const f = E.tabla.filas.find(x => x.per === perK); if (!f) return;
  const plan = E.plan.filter(i => i.per === perK).sort((a, b) => a.fecha < b.fecha ? -1 : 1);
  const lineasPlan = plan.map(i => `<div class="plan-pago${f.usaPlan ? '' : ' plan-tachado'}">
      <div class="plan-pago-txt"><div>${fechaCorta(i.fecha)} · ${A.esc(i.desc)}</div><div class="plan-pago-sub">Proyectado${f.usaPlan ? '' : ' · ya no cuenta: hay salario real'}</div></div>
      <span class="num">${num(i.monto)}</span>
      <button class="btn btn-icon btn-ghost" data-accion="borrar" data-id="${A.esc(i.id)}" title="Eliminar" style="color:var(--color-neutral-400)"><i class="ph ph-trash"></i></button>
    </div>`).join('');
  const real = f.real || f.income > 0
    ? `<div class="plan-pago"><div class="plan-pago-txt"><div>Salario registrado</div><div class="plan-pago-sub">Real · se edita en el Panel</div></div><span class="num">${num(f.income)}</span></div>
       ${f.extra ? `<div class="plan-pago"><div class="plan-pago-txt"><div>Ingresos adicionales</div><div class="plan-pago-sub">Real · se editan en el Panel</div></div><span class="num">${num(f.extra)}</span></div>` : ''}` : '';
  abrir(`<div class="dialog-title">Ingreso · ${nomPer(perK, true)}</div>
    <div class="plan-lista">${real}${lineasPlan || (real ? '' : '<div class="empty" style="padding:14px">Sin ingresos en esta quincena</div>')}</div>
    <div class="dialog-actions">
      ${f.real ? '<button class="btn btn-secondary" data-accion="panel">Abrir en el Panel</button>' : ''}
      <button class="btn btn-secondary" data-accion="cerrar">Cerrar</button>
      <button class="btn btn-primary" data-accion="agregar"><i class="ph ph-plus"></i> Ingreso</button>
    </div>`, el => {
    el.addEventListener('click', async ev => {
      const b = ev.target.closest('[data-accion]'); if (!b) return;
      const a = b.dataset.accion;
      if (a === 'cerrar') cerrar();
      else if (a === 'panel') { cerrar(); const p = perDeKey(perK); A.irAQuincena(p.y, p.m, p.q); }
      else if (a === 'agregar') dialogoIngreso({ fecha: payDate(perDeKey(perK)) });
      else if (a === 'borrar') {
        const id = b.dataset.id;
        const ok = await A.guardar(async () => {
          try { await A.deleteDoc(A.doc(A.db, `${rutaPlan()}/${id}`)); }
          catch (e) { throw new A.ErrorGuardado(e && e.message || 'error'); }
        });
        if (!ok) return;
        E.plan = E.plan.filter(i => i.id !== id);
        A.toast('Ingreso proyectado eliminado');
        await renderPlan(); dialogoIngresosPer(perK);
      }
    });
  });
}

// Conceptos = columnas de la tabla
function dialogoConceptos() {
  const lista = E.conceptos.slice().sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));
  const usados = new Set(E.pagos.map(p => p.conceptoId));
  const fila = (c, i) => `<div class="plan-concepto" data-id="${A.esc(c.id)}">
      <div class="plan-concepto-orden">
        <button class="btn btn-icon btn-ghost" data-accion="subir" ${i === 0 ? 'disabled' : ''} title="Subir"><i class="ph ph-caret-up"></i></button>
        <button class="btn btn-icon btn-ghost" data-accion="bajar" ${i === lista.length - 1 ? 'disabled' : ''} title="Bajar"><i class="ph ph-caret-down"></i></button>
      </div>
      <div class="plan-concepto-txt">
        <div>${A.esc(c.nombre)}${c.activo === false ? ' <span class="tag tag-neutral">inactivo</span>' : ''}</div>
        <div class="plan-pago-sub">${c.tipo === 'presupuesto' ? 'Presupuesto' : 'Pago'} · ${A.esc(c.cat || '—')}</div>
      </div>
      <button class="btn btn-icon btn-ghost" data-accion="editar" title="Editar"><i class="ph ph-pencil-simple"></i></button>
      <button class="switch${c.activo !== false ? ' on' : ''}" data-accion="activo" title="${c.activo !== false ? 'Desactivar' : 'Activar'}"><span></span></button>
      ${usados.has(c.id) ? '' : '<button class="btn btn-icon btn-ghost" data-accion="borrar" title="Eliminar" style="color:var(--color-neutral-400)"><i class="ph ph-trash"></i></button>'}
    </div>`;
  abrir(`<div class="dialog-title">Conceptos (columnas)</div>
    <p class="dialog-body" style="margin:0">Un concepto con pagos no se puede borrar: desactívalo para ocultarlo de las nuevas quincenas.</p>
    <div class="plan-lista">${lista.map(fila).join('') || '<div class="empty" style="padding:14px">Aún no hay conceptos</div>'}</div>
    <div class="plan-form plan-form-c" id="pc-form">
      <div class="field"><label id="pc-titulo">Nuevo concepto</label><input class="input" id="pc-nombre" maxlength="40" placeholder="Pago tarjetas"></div>
      <div class="field"><label>Categoría por defecto</label><select class="input" id="pc-cat">${opcionesCats(A.categorias()[0])}</select></div>
      <label class="plan-check plan-full"><input type="checkbox" id="pc-presup"> Es un presupuesto (p. ej. Gastos de vida): se compara con tus gastos del día a día en vez de marcarse como pagado</label>
    </div>
    <div class="dialog-actions">
      <button class="btn btn-secondary" data-accion="cerrar">Cerrar</button>
      <button class="btn btn-primary" data-accion="agregar" id="pc-btn"><i class="ph ph-plus"></i> Agregar</button>
    </div>`, el => {
    let editando = null;
    el.addEventListener('click', async ev => {
      const b = ev.target.closest('[data-accion]'); if (!b) return;
      const a = b.dataset.accion, id = b.closest('[data-id]')?.dataset.id;
      if (a === 'cerrar') { cerrar(); return; }
      if (a === 'editar') {
        const c = concepto(id); editando = id;
        el.querySelector('#pc-titulo').textContent = 'Editar concepto';
        el.querySelector('#pc-nombre').value = c.nombre;
        const cs = el.querySelector('#pc-cat'); if (![...cs.options].some(o => o.value === c.cat)) cs.insertAdjacentHTML('afterbegin', `<option>${A.esc(c.cat)}</option>`); cs.value = c.cat;
        el.querySelector('#pc-presup').checked = c.tipo === 'presupuesto';
        el.querySelector('#pc-btn').innerHTML = 'Guardar cambios';
        el.querySelector('#pc-nombre').focus();
        return;
      }
      let ok = true, msg = '';
      if (a === 'agregar') {
        const nombre = A.limpiarTexto(val(el, '#pc-nombre')).slice(0, 40), cat = val(el, '#pc-cat'), presup = el.querySelector('#pc-presup').checked;
        const err = validarConcepto(nombre, presup, editando);
        if (err) { A.toast(err); return; }
        ok = await A.guardar(() => modificarConceptos(l => {
          if (editando) { const c = l.find(x => x.id === editando); if (c) Object.assign(c, { nombre, cat, tipo: presup ? 'presupuesto' : 'pago' }); }
          else l.push({ id: idDoc(), nombre, orden: l.length, cat, tipo: presup ? 'presupuesto' : 'pago', activo: true });
        }));
        msg = editando ? 'Concepto actualizado' : 'Concepto agregado';
      } else if (a === 'activo') {
        const c = concepto(id);
        if (c.activo === false && c.tipo === 'presupuesto' && validarConcepto(c.nombre + ' ', true, id)) { A.toast('Solo puede haber un concepto de presupuesto activo'); return; }
        ok = await A.guardar(() => modificarConceptos(l => { const x = l.find(y => y.id === id); if (x) x.activo = x.activo === false; }));
      } else if (a === 'subir' || a === 'bajar') {
        ok = await A.guardar(() => modificarConceptos(l => {
          l.sort((x, y) => (x.orden ?? 0) - (y.orden ?? 0));
          const i = l.findIndex(x => x.id === id), j = a === 'subir' ? i - 1 : i + 1;
          if (i < 0 || j < 0 || j >= l.length) return;
          [l[i], l[j]] = [l[j], l[i]];
          l.forEach((x, k) => { x.orden = k; });
        }));
      } else if (a === 'borrar') {
        if (E.pagos.some(p => p.conceptoId === id)) { A.toast('Tiene pagos programados: desactívalo en lugar de borrarlo'); return; }
        ok = await A.guardar(() => modificarConceptos(l => { const i = l.findIndex(x => x.id === id); if (i >= 0) l.splice(i, 1); }));
        msg = 'Concepto eliminado';
      } else return;
      if (!ok) return;
      if (msg) A.toast(msg);
      await renderPlan();
      dialogoConceptos();
    });
  });
}

// Primer uso: las columnas de la hoja de referencia del usuario
async function crearSugeridos() {
  const cats = A.categorias();
  const cat = (...prefs) => prefs.find(p => cats.includes(p)) || cats[0];
  const base = [
    ['Gastos de vida', 'presupuesto', cat('Alimentación', 'Mercado')],
    ['Cuotas de créditos', 'pago', cat('Préstamos', 'Deudas')],
    ['Pago tarjetas', 'pago', cat('Tarjetas', 'Deudas', 'Préstamos')],
    ['Fondo de emergencia', 'pago', cat('Ahorro', 'Inversión')],
    ['Abono a capital', 'pago', cat('Préstamos', 'Deudas')],
  ];
  const ok = await A.guardar(() => modificarConceptos(l => {
    for (const [nombre, tipo, c] of base)
      if (!l.some(x => x.nombre.toLowerCase() === nombre.toLowerCase())) l.push({ id: idDoc(), nombre, orden: l.length, cat: c, tipo, activo: true });
  }));
  if (!ok) return;
  A.toast('Conceptos creados: ajústalos en "Conceptos"');
  renderPlan();
}
