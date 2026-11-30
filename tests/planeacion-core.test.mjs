// node --test tests/
// Caso del diseño (§10): Ene Q1 y Ene Q2 de 2027 con datos reales, Feb futuro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { construirTabla, columnasVisibles, aPagado, aPendiente, descGasto, resumenPlan } from '../js/planeacion-core.js';
import { perDeKey } from '../js/quincenas.js';

const P = perDeKey;
const conceptos = [
  { id: 'vida', nombre: 'Gastos de vida', orden: 0, cat: 'Alimentación', tipo: 'presupuesto', activo: true },
  { id: 'c5942', nombre: 'Cuota 5942', orden: 1, cat: 'Deudas', tipo: 'pago', activo: true },
  { id: 'fondo', nombre: 'Fondo de emergencia', orden: 2, cat: 'Ahorro', tipo: 'pago', activo: true },
  { id: 'viejo', nombre: 'Concepto inactivo', orden: 3, cat: 'Otros', tipo: 'pago', activo: false },
];
const periodos = {
  '2027_0_1': { income: 5000000, transferIn: 200000, extraIncome: [],
    items: [{ id: 1, amount: 1400000 }, { id: 2, amount: 850000, pagoProgramadoId: 'p1' }] },
  '2027_0_2': { income: 5000000, transferIn: 2950000, extraIncome: [], items: [{ id: 3, amount: 300000 }] },
};
const pagos = [
  { id: 'p1', per: '2027_0_1', fecha: '2027-01-16', conceptoId: 'c5942', monto: 850000, estado: 'pagado', montoReal: 850000 },
  { id: 'p2', per: '2027_0_1', fecha: '2027-01-20', conceptoId: 'fondo', monto: 200000, estado: 'pendiente', nota: 'Ahorrar en el fondo' },
  { id: 'p3', per: '2027_0_1', fecha: '2027-01-15', conceptoId: 'vida', monto: 1500000, estado: 'pendiente' },
  { id: 'p4', per: '2027_0_2', fecha: '2027-01-30', conceptoId: 'c5942', monto: 850000, estado: 'pendiente' },
  { id: 'p5', per: '2027_0_2', fecha: '2027-01-29', conceptoId: 'vida', monto: 1500000, estado: 'pendiente' },
  { id: 'p6', per: '2027_1_1', fecha: '2027-02-15', conceptoId: 'c5942', monto: 850000, estado: 'pendiente' },
  { id: 'p7', per: '2027_1_1', fecha: '2027-02-15', conceptoId: 'vida', monto: 1500000, estado: 'pendiente' },
  { id: 'p8', per: '2027_1_1', fecha: '2027-02-20', conceptoId: 'fondo', monto: 9000000, estado: 'pendiente' },
];
const ingresosPlan = [
  { id: 'i1', per: '2027_1_1', fecha: '2027-02-12', desc: 'Salario', monto: 5000000 },
  { id: 'i2', per: '2027_1_2', fecha: '2027-02-26', desc: 'Salario', monto: 5000000 },
  { id: 'i3', per: '2027_0_2', fecha: '2027-01-29', desc: 'Ignorado: ya hay salario', monto: 999 },
];
const base = { periodos, pagos, ingresosPlan, conceptos, hoy: '2027-01-25',
               desde: P('2027_0_1'), hasta: P('2027_1_2'), ancla: P('2027_0_2') };
const T = construirTabla(base);
const fila = k => T.filas.find(f => f.per === k);

test('columnas: activas ordenadas; la inactiva sin pagos no aparece', () => {
  assert.deepEqual(T.columnas.map(c => c.id), ['vida', 'c5942', 'fondo']);
  const conPago = columnasVisibles(conceptos, [...pagos, { id: 'x', per: '2027_0_1', conceptoId: 'viejo', monto: 1, estado: 'pendiente' }], base.desde, base.hasta);
  assert.ok(conPago.some(c => c.id === 'viejo'));
});

test('ingreso: real cuando hay salario, proyectado cuando no', () => {
  assert.equal(fila('2027_0_1').ingreso, 5000000);
  assert.equal(fila('2027_0_2').ingreso, 5000000);          // ignora el plan i3
  assert.equal(fila('2027_1_1').ingreso, 5000000);
  assert.equal(fila('2027_1_1').usaPlan, true);
});

test('celdas: suma, estados y presupuesto contra gasto real', () => {
  const q1 = fila('2027_0_1');
  assert.deepEqual([q1.celdas.c5942.monto, q1.celdas.c5942.estado], [850000, 'pagado']);
  assert.deepEqual([q1.celdas.fondo.monto, q1.celdas.fondo.estado], [200000, 'vencido']);
  assert.deepEqual([q1.celdas.vida.monto, q1.celdas.vida.presupuesto], [1400000, 1500000]); // gasto manual / presupuesto
  assert.equal(q1.totalPagos, 1400000 + 850000 + 200000);
  const feb = fila('2027_1_1');
  assert.equal(feb.celdas.vida.monto, 1500000);              // futuro: presupuesto
  assert.equal(feb.totalPagos, 1500000 + 850000 + 9000000);
  assert.equal(fila('2027_1_2').celdas.c5942, null);
});

test('qué hacer: pendientes por fecha, con nota y vencidos', () => {
  assert.deepEqual(fila('2027_0_1').queHacer.map(q => [q.texto, q.monto, q.vencido]),
    [['Ahorrar en el fondo', 200000, true]]);
  assert.deepEqual(fila('2027_1_1').queHacer.map(q => q.texto), ['Cuota 5942', 'Fondo de emergencia']);
});

test('disponible = saldo del Panel (ingreso + sobrante + extra − gastos + nivelación)', () => {
  assert.equal(fila('2027_0_1').disponible, 5000000 + 200000 - 1400000 - 850000);
  assert.equal(fila('2027_0_2').disponible, 5000000 + 2950000 - 300000);
  assert.equal(fila('2027_1_1').disponible, null);
  const conAj = construirTabla({ ...base, ajustes: { '2027_0_2': -50000 } });
  assert.equal(conAj.filas.find(f => f.per === '2027_0_2').disponible, 7650000 - 50000);
});

test('proyectado: pendientes acumulados, presupuesto restante y arrastre de déficit', () => {
  assert.equal(fila('2027_0_1').proyectado, 2950000 - 200000);
  // ancla: 7.650.000 − (200.000 vencido de Q1 + 850.000) − (1.500.000 − 300.000)
  assert.equal(fila('2027_0_2').proyectado, 5400000);
  // futuro: 5.400.000 + 5.000.000 − 9.850.000 − 1.500.000
  assert.equal(fila('2027_1_1').proyectado, -950000);
  assert.equal(fila('2027_1_2').proyectado, 4050000);       // el déficit se arrastra
});

test('totales: suma de columnas y saldos al cierre', () => {
  assert.equal(T.totales.ingreso, 20000000);
  assert.equal(T.totales.celdas.c5942, 850000 * 3);
  assert.equal(T.totales.totalPagos, 2450000 + 1150000 + 11350000);
  assert.equal(T.totales.disponible, 7650000);
  assert.equal(T.totales.proyectado, 4050000);
  assert.equal(T.totales.nPend, 4);                          // los presupuestos no cuentan como pendientes
});

test('rango que empieza en el futuro: la cadena arranca en el ancla igual', () => {
  const soloFeb = construirTabla({ ...base, desde: P('2027_1_1') });
  assert.deepEqual(soloFeb.filas.map(f => f.per), ['2027_1_1', '2027_1_2']);
  assert.equal(soloFeb.filas[0].proyectado, -950000);
});

test('vista mensual: suma la quincena y toma los saldos de Q2', () => {
  const M = construirTabla({ ...base, agrupar: 'm' });
  assert.deepEqual(M.filas.map(f => f.per), ['2027_0', '2027_1']);
  const ene = M.filas[0];
  assert.equal(ene.ingreso, 10000000);
  assert.equal(ene.disponible, 7650000);
  assert.equal(ene.proyectado, 5400000);
  assert.equal(ene.celdas.c5942.monto, 1700000);
  assert.equal(ene.celdas.c5942.estado, 'parcial');           // pagado + pendiente
  assert.equal(ene.celdas.fondo.estado, 'vencido');
  assert.equal(M.totales.totalPagos, T.totales.totalPagos);
});

test('estado de un pago: pagado y de vuelta a pendiente sin dejar restos', () => {
  const p = { fecha: '2027-01-20', per: '2027_0_1', conceptoId: 'fondo', monto: 200000, nota: 'x', estado: 'pendiente', creado: 1 };
  const pagado = aPagado(p, { montoReal: 210000, fechaReal: '2027-01-21', perReal: '2027_0_1', gastoId: 77 }, 5);
  assert.deepEqual([pagado.estado, pagado.montoReal, pagado.gastoId, pagado.pagadoEn], ['pagado', 210000, 77, 5]);
  const vuelta = aPendiente(pagado, 9);
  assert.deepEqual(vuelta, { ...p, actualizado: 9 });
  assert.equal(descGasto('Fondo', ''), 'Fondo');
  assert.equal(descGasto('Fondo', 'Ahorrar'), 'Fondo · Ahorrar');
});

test('un pago pagado deja de ser pendiente: el proyectado no lo descuenta dos veces', () => {
  // Pagar p4 (850.000) crea un gasto en Ene Q2: baja el disponible y el
  // proyectado queda igual
  const pagos2 = pagos.map(p => p.id === 'p4' ? aPagado(p, { montoReal: 850000, fechaReal: '2027-01-25', perReal: '2027_0_2', gastoId: 9 }) : p);
  const per2 = { ...periodos, '2027_0_2': { ...periodos['2027_0_2'], items: [...periodos['2027_0_2'].items, { id: 9, amount: 850000, pagoProgramadoId: 'p4' }] } };
  const T2 = construirTabla({ ...base, periodos: per2, pagos: pagos2 });
  const f2 = T2.filas.find(f => f.per === '2027_0_2');
  assert.equal(f2.disponible, 7650000 - 850000);
  assert.equal(f2.proyectado, 5400000);
  assert.equal(f2.celdas.c5942.estado, 'pagado');
  assert.equal(f2.celdas.vida.monto, 300000);                 // el gasto programado no cuenta como gasto de vida
});

test('resumen: déficit desde la quincena en curso, cierre, vencidos y próximos', () => {
  const R = resumenPlan({ tabla: T, pagos, conceptos, hoy: '2027-01-25' });
  assert.deepEqual([R.deficit.per, R.deficit.monto], ['2027_1_1', -950000]);   // primera quincena que no alcanza
  assert.equal(R.cierre, 4050000);
  assert.equal(R.minimo.per, '2027_1_1');
  // vencido: p2 (20 ene). Los presupuestos (p3, p5) no cuentan
  assert.deepEqual(R.vencidos.pagos.map(p => p.id), ['p2']);
  assert.equal(R.vencidos.total, 200000);
  // próximos 15 días (25 ene → 9 feb): p4 (30 ene)
  assert.deepEqual(R.proximos.pagos.map(p => p.id), ['p4']);
  // Sin tabla (aviso del Panel): solo vencidos y próximos
  const S = resumenPlan({ tabla: null, pagos, conceptos, hoy: '2027-01-25' });
  assert.equal(S.deficit, null);
  assert.equal(S.vencidos.n, 1);
});

test('resumen: un déficit en una quincena pasada no cuenta como "no alcanza"', () => {
  const per = { ...periodos, '2027_0_1': { ...periodos['2027_0_1'], items: [{ id: 1, amount: 9000000 }] } };
  const T3 = construirTabla({ ...base, periodos: per, pagos: pagos.filter(p => p.id !== 'p8') });
  assert.ok(T3.filas.find(f => f.per === '2027_0_1').proyectado < 0);
  const R = resumenPlan({ tabla: T3, pagos: pagos.filter(p => p.id !== 'p8'), conceptos, hoy: '2027-01-25' });
  assert.equal(R.deficit, null);
});
