import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alertasDe, contextoAlertas, tipoAlerta, ALERTA } from '../src/alertas.ts';

const base = { ternero: '', eid: '', lote: 'LECHERIA', estado: 'Activo', raza: 'Girolando', estadoRepro: '', partoProbable: null, ultimoTrabajo: null, baja: '' };

test('ternero repetido: sigue mientras haya dos con el mismo número', () => {
  const A = [{ ...base, ternero: '0297' }, { ...base, ternero: '297' }, { ...base, ternero: '298' }];
  const ctx = contextoAlertas(A, '2026-10-13');
  assert.deepEqual(alertasDe(A[0], ctx), [ALERTA.terneroRepetido]);
  assert.deepEqual(alertasDe(A[2], ctx), []);
  A[1].ternero = '299';
  assert.deepEqual(alertasDe(A[0], contextoAlertas(A, '2026-10-13')), []);
});

test('paradero, raza pendiente, parto atrasado y baja', () => {
  const ctx = contextoAlertas([], '2026-10-13');
  assert.deepEqual(alertasDe({ ...base, lote: 'DESCONOCIDO', ultimoTrabajo: '2026-02-14' }, ctx), ['Paradero por confirmar · último trabajo 14/02/2026']);
  assert.deepEqual(alertasDe({ ...base, raza: 'Pendiente' }, ctx), ['Raza pendiente']);
  assert.deepEqual(alertasDe({ ...base, estadoRepro: 'Preñada (IATF)', partoProbable: '2026-10-12' }, ctx), ['Parto atrasado']);
  assert.deepEqual(alertasDe({ ...base, estadoRepro: 'Preñada (IATF)', partoProbable: '2026-10-13' }, ctx), []);
  assert.deepEqual(alertasDe({ ...base, estado: 'Muerto', baja: 'muerte · causa diarrea' }, ctx), ['Muerto: muerte · causa diarrea']);
  assert.deepEqual(alertasDe({ ...base, estado: 'Muerto', baja: 'muerte' }, ctx, { incluirBaja: false }), []);
});

test('chip repetido', () => {
  const A = [{ ...base, eid: '982000000000001' }, { ...base, eid: '982000000000001' }];
  assert.deepEqual(alertasDe(A[0], contextoAlertas(A, '2026-10-13')), [ALERTA.chipRepetido]);
});

test('tipo de alerta', () => {
  assert.equal(tipoAlerta('Paradero por confirmar · último trabajo 14/02/2026'), 'Paradero por confirmar');
  assert.equal(tipoAlerta('Muerto: muerte · causa diarrea'), 'Muerto');
  assert.equal(tipoAlerta(ALERTA.terneroRepetido), 'N.º de ternero repetido');
  assert.equal(tipoAlerta(ALERTA.chipRepetido), 'Chip repetido');
});
