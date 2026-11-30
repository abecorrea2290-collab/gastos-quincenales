// node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  festivosCO, payDate, perDePago, perCalendario, perKey, perDeKey, prevQ, nextQ,
  rangoCal, hoyLocal, cmpPer, quincenasEntre, ultimoDia, esHabil, sumarDias, fechasSerie,
} from '../js/quincenas.js';

const P = k => perDeKey(k);

test('festivos de Colombia 2026', () => {
  assert.deepEqual([...festivosCO(2026)].sort(), [
    '01-01', '01-12', '03-23', '04-02', '04-03', '05-01', '05-18', '06-08', '06-15',
    '06-29', '07-20', '08-07', '08-17', '10-12', '11-02', '11-16', '12-08', '12-25']);
});

test('festivos de Colombia 2025 (la lista fija vieja tenía 05-26 y 06-16, que no lo son)', () => {
  const f = festivosCO(2025);
  assert.ok(f.has('06-02') && f.has('06-23') && f.has('06-30'));
  assert.ok(!f.has('05-26') && !f.has('06-16'));
  // 17 y no 18: en 2025 San Pedro (29 jun → lunes 30) coincide con el Sagrado Corazón
  assert.equal(f.size, 17);
});

test('festivos 2027: Pascua el 28 de marzo', () => {
  const f = festivosCO(2027);
  assert.ok(f.has('03-25') && f.has('03-26'));   // jueves y viernes santo
  assert.ok(f.has('05-10'));                     // Ascensión (Pascua + 43)
});

test('día de pago: festivos, fines de semana, meses cortos y bisiestos', () => {
  assert.equal(payDate(P('2026_5_1')), '2026-06-12');   // 15 jun = festivo lunes
  assert.equal(payDate(P('2026_7_1')), '2026-08-14');   // 15 ago = sábado
  assert.equal(payDate(P('2026_11_2')), '2026-12-30');  // mes de 31 → 30
  assert.equal(payDate(P('2026_10_2')), '2026-11-30');  // lunes normal
  assert.equal(payDate(P('2027_1_2')), '2027-02-26');   // 28 feb domingo
  assert.equal(payDate(P('2028_1_2')), '2028-02-29');   // bisiesto, martes
  assert.equal(payDate(P('2026_3_2')), '2026-04-30');   // abril: 30 días
});

test('regla de salario: fecha → quincena', () => {
  const k = f => perKey(perDePago(f));
  assert.equal(k('2026-12-05'), '2026_10_2');
  assert.equal(k('2026-12-15'), '2026_11_1');
  assert.equal(k('2026-12-20'), '2026_11_1');
  assert.equal(k('2026-12-29'), '2026_11_1');
  assert.equal(k('2026-12-30'), '2026_11_2');
  assert.equal(k('2026-12-31'), '2026_11_2');
  assert.equal(k('2027-01-10'), '2026_11_2');   // cambio de año hacia atrás
  assert.equal(k('2026-06-11'), '2026_4_2');
  assert.equal(k('2026-06-12'), '2026_5_1');    // salario adelantado por festivo
  assert.equal(k('2027-02-25'), '2027_1_1');
  assert.equal(k('2027-02-26'), '2027_1_2');
  assert.equal(k('2028-02-29'), '2028_1_2');
});

test('regla de calendario', () => {
  assert.equal(perKey(perCalendario('2026-12-15')), '2026_11_1');
  assert.equal(perKey(perCalendario('2026-12-16')), '2026_11_2');
  assert.equal(perKey(perCalendario('2028-02-29')), '2028_1_2');
});

test('siguiente / anterior con cambio de año', () => {
  assert.equal(perKey(nextQ(P('2026_11_2'))), '2027_0_1');
  assert.equal(perKey(prevQ(P('2027_0_1'))), '2026_11_2');
  assert.equal(perKey(nextQ(P('2026_4_1'))), '2026_4_2');
  assert.equal(perKey(prevQ(P('2026_4_1'))), '2026_3_2');
});

test('rangos de calendario y último día', () => {
  assert.deepEqual(rangoCal(P('2026_3_2')), { desde: '2026-04-16', hasta: '2026-04-30' });
  assert.deepEqual(rangoCal(P('2027_1_2')), { desde: '2027-02-16', hasta: '2027-02-28' });
  assert.deepEqual(rangoCal(P('2028_1_2')), { desde: '2028-02-16', hasta: '2028-02-29' });
  assert.equal(ultimoDia(2026, 11), 31);
});

test('hoy en hora local (no UTC)', () => {
  // 15 nov 2026 a las 8 p. m. hora local: en UTC ya es el 16
  assert.equal(hoyLocal(new Date(2026, 10, 15, 20, 0)), '2026-11-15');
  assert.equal(hoyLocal(new Date(2026, 11, 31, 23, 30)), '2026-12-31');
});

test('orden y listas de quincenas', () => {
  assert.equal(cmpPer(P('2026_11_2'), P('2027_0_1')), -1);
  assert.equal(cmpPer(P('2026_5_1'), P('2026_5_1')), 0);
  assert.deepEqual(quincenasEntre(P('2026_11_1'), P('2027_0_2')).map(perKey),
    ['2026_11_1', '2026_11_2', '2027_0_1', '2027_0_2']);
});

test('días hábiles', () => {
  assert.equal(esHabil('2026-06-15'), false);
  assert.equal(esHabil('2026-06-16'), true);
  assert.equal(esHabil('2026-11-28'), false);   // sábado
});

test('sumar días cruzando meses, años y bisiestos', () => {
  assert.equal(sumarDias('2026-11-30', 15), '2026-12-15');
  assert.equal(sumarDias('2026-12-25', 10), '2027-01-04');
  assert.equal(sumarDias('2028-02-28', 1), '2028-02-29');
  assert.equal(sumarDias('2027-03-01', -1), '2027-02-28');
});

test('serie mensual: fin de mes, febrero, bisiesto y cambio de año', () => {
  assert.deepEqual(fechasSerie('2027-01-31', 'm', 4), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  assert.deepEqual(fechasSerie('2027-11-15', 'm', 3), ['2027-11-15', '2027-12-15', '2028-01-15']);
  assert.deepEqual(fechasSerie('2028-01-30', 'm', 2), ['2028-01-30', '2028-02-29']);
  assert.equal(fechasSerie('2027-01-10', 'm', 12).length, 12);
});

test('serie quincenal: alterna mitades del mes con tope de fin de mes', () => {
  assert.deepEqual(fechasSerie('2027-01-15', 'q', 4), ['2027-01-15', '2027-01-30', '2027-02-15', '2027-02-28']);
  assert.deepEqual(fechasSerie('2027-12-20', 'q', 3), ['2027-12-20', '2028-01-05', '2028-01-20']);
  assert.deepEqual(fechasSerie('2028-02-01', 'q', 2), ['2028-02-01', '2028-02-16']);
  assert.deepEqual(fechasSerie('2028-01-14', 'q', 4), ['2028-01-14', '2028-01-29', '2028-02-14', '2028-02-29']);
});

test('una serie quincenal cae en quincenas consecutivas (regla del salario)', () => {
  // Pagos el 15 y el 30 (día de salario): cada uno en una quincena distinta y seguida
  const pers = fechasSerie('2027-01-15', 'q', 6).map(f => perKey(perDePago(f)));
  assert.deepEqual(pers, ['2027_0_1', '2027_0_2', '2027_1_1', '2027_1_2', '2027_2_1', '2027_2_2']);
});
