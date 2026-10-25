import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AnimalPregunta, ExtraPregunta } from '../src/preguntas.ts';
import { ALERTA_DESCARTE, cumplePregunta, ejemplosPregunta, grupoRepro, interpretarPregunta, normalizarPregunta } from '../src/preguntas.ts';

// datos inventados
const ctx = {
  hoy: '2026-10-25',
  lotes: ['L.A. VACIAS', 'L.A. PREÑADAS', 'DESTETES 2026', 'TOROS', 'LECHERIA', 'GYR PURO'],
  productos: ['Aftosa', 'Vacuna Brucelosis C19', 'Ivermectina 1%'],
};
const preg = (q: string) => interpretarPregunta(q, ctx);

test('normaliza: sin tildes, sin puntos ni signos', () => {
  assert.equal(normalizarPregunta('¿Cuántas del L.A. VACÍAS?'), 'cuantas del la vacias');
  assert.equal(normalizarPregunta('Preñadas este año'), 'prenadas este ano');
});

test('boceto: vacas del L.A. VACIAS que no vienen al corral desde septiembre', () => {
  const r = preg('¿Cuántas vacas del L.A. VACIAS no vienen al corral desde septiembre?');
  assert.equal(r.ok, true);
  assert.deepEqual(r.filtro.lotes, ['L.A. VACIAS']);
  assert.deepEqual(r.filtro.sexos, ['Hembra']);
  assert.equal(r.filtro.sinCorralDesde, '2026-09-01');
  assert.deepEqual(r.filtro.repro, [], 'el «vacias» del nombre de la tropa no es el estado reproductivo');
  assert.match(r.entendi, /tropa L\.A\. VACIAS/);
  assert.match(r.entendi, /sin venir al corral desde el 01\/09\/2026/);
  assert.equal(r.quiereLista, false);
});

test('boceto: candidatas a descarte en una tropa, como lista', () => {
  const r = preg('¿Cuáles son las candidatas a descarte en L.A. VACIAS?');
  assert.equal(r.ok, true);
  assert.deepEqual(r.filtro.lotes, ['L.A. VACIAS']);
  assert.deepEqual(r.filtro.alertas, [ALERTA_DESCARTE]);
  assert.deepEqual(r.filtro.estados, [], 'siguen siendo activas');
  assert.equal(r.quiereLista, true);
});

test('boceto: preñadas que van a parir en noviembre', () => {
  const r = preg('¿Cuántas preñadas van a parir en noviembre?');
  assert.deepEqual(r.filtro.repro, ['Preñada']);
  assert.equal(r.filtro.partoDesde, '2026-11-01');
  assert.equal(r.filtro.partoHasta, '2026-11-30');
});

test('partos: un mes ya pasado es del año que viene; «próximos 15 días»; «este mes»', () => {
  assert.equal(preg('¿Quiénes paren en febrero?').filtro.partoDesde, '2027-02-01');
  const r = preg('partos de los próximos 15 días');
  assert.equal(r.filtro.partoDesde, '2026-10-25');
  assert.equal(r.filtro.partoHasta, '2026-11-09');
  assert.equal(preg('¿cuántas paren este mes?').filtro.partoHasta, '2026-10-31');
});

test('boceto: animales que recibieron Aftosa este año', () => {
  const r = preg('¿Qué animales recibieron Aftosa este año?');
  assert.equal(r.filtro.producto, 'aftosa');
  assert.equal(r.filtro.productoDesde, '2026-01-01');
  assert.equal(r.quiereLista, true);
  assert.match(r.entendi, /recibieron «Aftosa» desde el 01\/01\/2026/);
});

test('un producto por una palabra de su nombre (no por «vacuna»)', () => {
  const r = preg('terneras vacunadas contra brucelosis desde hace 6 meses');
  assert.equal(r.filtro.producto, 'brucelosis');
  assert.equal(r.filtro.productoDesde, '2026-04-28');
  assert.ok(r.filtro.categorias.includes('Destete'));
});

test('boceto: cuántos destetes hay (categoría, no la tropa DESTETES 2026)', () => {
  const r = preg('¿Cuántos destetes hay?');
  assert.deepEqual(r.filtro.categorias, ['Destete']);
  assert.deepEqual(r.filtro.lotes, []);
});

test('tropa por su palabra propia y con «tropa» delante', () => {
  assert.deepEqual(preg('¿cuántos animales hay en GYR PURO?').filtro.lotes, ['GYR PURO']);
  assert.deepEqual(preg('animales de la tropa lecheria').filtro.lotes, ['LECHERIA']);
  assert.deepEqual(preg('vacas en ordeño').filtro.lotes, []);
  assert.deepEqual(preg('vacas en ordeño').filtro.funciones, ['Ordeño']);
});

test('cuántas tropas; total del hato; vacías y pendientes de diagnóstico; bajas', () => {
  assert.equal(preg('¿Cuántas tropas hay?').tipo, 'tropas');
  const t = preg('¿Cuántos animales hay?');
  assert.equal(t.ok, true);
  assert.equal(t.entendi, 'Animales activos');
  assert.deepEqual(preg('¿cuántas vacías hay?').filtro.repro, ['Vacía']);
  assert.deepEqual(preg('servidas pendientes de diagnóstico').filtro.repro, ['Pendiente de confirmación']);
  assert.deepEqual(preg('¿Cuántos muertos este año?').filtro.estados, ['Muerto']);
  assert.match(preg('dados de baja').entendi, /^Animales dados de baja/);
});

test('razas, sexo, registro y alertas', () => {
  const r = preg('machos nelore sin registro');
  assert.deepEqual(r.filtro.sexos, ['Macho']);
  assert.deepEqual(r.filtro.razas, ['Nelore']);
  assert.deepEqual(r.filtro.registros, ['Sin registro']);
  assert.deepEqual(preg('Criolla de Gyr').filtro.razas, ['Criolla de Gyr']);
  assert.deepEqual(preg('partos atrasados').filtro.alertas, ['Parto atrasado']);
  assert.deepEqual(preg('partos atrasados').filtro.repro, []);
  assert.deepEqual(preg('raza pendiente').filtro.alertas, ['Raza pendiente']);
  assert.deepEqual(preg('raza pendiente').filtro.repro, []);
});

test('no entiende: lo dice y ofrece ejemplos', () => {
  const r = preg('¿qué tiempo hará mañana?');
  assert.equal(r.ok, false);
  assert.match(r.entendi, /No entendí/);
  assert.equal(preg('').ok, false);
  assert.equal(ejemplosPregunta(ctx.lotes)[0], '¿Cuántas vacas del L.A. VACIAS no vienen al corral desde septiembre?');
});

const animal = (x: Partial<AnimalPregunta> = {}): AnimalPregunta => ({
  estado: 'Activo', lote: 'L.A. VACIAS', categoria: 'Multípara', sexo: 'Hembra', raza: 'Girolando', estadoRepro: 'Vacía', fechaServicio: null,
  partoProbable: null, tipoRegistro: 'L.A.', funciones: ['Vientre'], ...x,
});
const extra = (x: Partial<ExtraPregunta> = {}): ExtraPregunta => ({ ultimaVez: null, productos: [], alertas: [], ...x });

test('cumple: corral, partos, productos, solo activos', () => {
  const f = preg('¿Cuántas vacas del L.A. VACIAS no vienen al corral desde septiembre?').filtro;
  assert.equal(cumplePregunta(animal(), f, extra({ ultimaVez: '2026-08-10' })), true);
  assert.equal(cumplePregunta(animal(), f, extra()), true, 'nunca vino');
  assert.equal(cumplePregunta(animal(), f, extra({ ultimaVez: '2026-10-01' })), false);
  assert.equal(cumplePregunta(animal({ estado: 'Muerto' }), f, extra()), false);
  assert.equal(cumplePregunta(animal({ lote: 'TOROS' }), f, extra()), false);
  const p = preg('¿Cuántas preñadas van a parir en noviembre?').filtro;
  assert.equal(cumplePregunta(animal({ estadoRepro: 'Preñada (IATF)', partoProbable: '2026-11-12' }), p, extra()), true);
  assert.equal(cumplePregunta(animal({ estadoRepro: 'Preñada (IATF)', partoProbable: '2026-12-02' }), p, extra()), false);
  const a = preg('¿Qué animales recibieron Aftosa este año?').filtro;
  assert.equal(cumplePregunta(animal(), a, extra({ productos: [{ producto: 'Aftosa', fecha: '2026-03-01' }] })), true);
  assert.equal(cumplePregunta(animal(), a, extra({ productos: [{ producto: 'Aftosa', fecha: '2025-11-01' }] })), false);
  const d = preg('candidatas a descarte').filtro;
  assert.equal(cumplePregunta(animal(), d, extra({ alertas: [ALERTA_DESCARTE] })), true);
  assert.equal(cumplePregunta(animal(), d, extra()), false);
});

test('grupo reproductivo', () => {
  assert.equal(grupoRepro({ estadoRepro: 'Preñada (FIV)', fechaServicio: null }), 'Preñada');
  assert.equal(grupoRepro({ estadoRepro: 'Vacía', fechaServicio: '2026-01-01' }), 'Vacía');
  assert.equal(grupoRepro({ estadoRepro: '', fechaServicio: '2026-01-01' }), 'Pendiente de confirmación');
  assert.equal(grupoRepro({ estadoRepro: '', fechaServicio: null }), 'Sin dato');
});
