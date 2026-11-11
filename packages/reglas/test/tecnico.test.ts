import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diasPosparto, rangoPosparto, tecnicoDe } from '../src/analisisProtocolo.ts';
import { tecnicoAnterior } from '../src/jornada.ts';
import { reproDeManga, rotuloTecnico } from '../src/reproManga.ts';

test('el inseminador y quien aspiró pasan de la manga a REPRODUCCIÓN', () => {
  const r = reproDeManga([
    { id: '1', animalId: 'a', fecha: '2026-10-29', tipo: 'servicio', texto: 'Tsunami', resultado: 'Inseminada', trabajo: 'IATF', origen: 'Manga · IATF · 08:00', datos: { tipo: 'inseminacion', tecnico: 'Juan' } },
    { id: '2', animalId: 'b', fecha: '2026-10-29', tipo: 'aspiracion', texto: '', resultado: '', trabajo: 'OPU', origen: 'Manga · OPU · 09:00', datos: { aspirados: 12, viables: 8, tecnico: 'Fertiliza' } },
  ], (n) => n);
  assert.equal(r[0].tecnico, 'Juan');
  assert.equal(r[1].tipo, 'aspiracion');
  assert.equal(r[1].resultado, '8 viables de 12');
  assert.equal(r[1].tecnico, 'Fertiliza');
  assert.equal(rotuloTecnico('aspiracion'), 'Aspiró');
  assert.equal(tecnicoDe('Grupo 1 (rojo) · Inseminó: Juan · Registrado en la manga'), 'Juan');
});

test('el técnico se repite de la pasada anterior de la jornada', () => {
  assert.equal(tecnicoAnterior([{ orden: 1, datos: { tecnico: 'Ana' } }, { orden: 3, datos: { tecnico: 'Luis' } }, { orden: 2, datos: {} }]), 'Luis');
  assert.equal(tecnicoAnterior([]), '');
});

test('días posparto al Día 0', () => {
  assert.equal(diasPosparto('2026-10-19', ['2025-08-01', '2026-07-21', '2026-11-01']), 90);
  assert.equal(rangoPosparto(90, false), '90 a 119 días');
  assert.equal(rangoPosparto(null, true), 'Nulípara');
  assert.equal(rangoPosparto(null, false), 'Sin parto registrado');
});

test('parto estimado: servicio con preñez confirmada y sin pérdida', async () => {
  const { partosEstimados } = await import('../src/analisisProtocolo.ts');
  const e = (id: string, tipo: string, fecha: string, resultado = '', vieneDe: string | null = null) => ({ id, tipo, fecha, resultado, vieneDe });
  assert.deepEqual(partosEstimados([e('s1', 'inseminacion', '2025-06-01'), e('d1', 'diagnostico', '2025-07-10', 'Preñada IATF', 's1')]), ['2026-03-18']);
  assert.deepEqual(partosEstimados([e('s1', 'inseminacion', '2025-06-01'), e('d1', 'diagnostico', '2025-07-10', 'Preñada', 's1'), e('c', 'control', '2025-12-01', 'Vacía')]), []);
});

test('destetes: identificaciones compuestas se enlazan por sus partes', async () => {
  const { enlazarDestetes, partesIdentificacion } = await import('../src/pesajes.ts');
  assert.deepEqual(partesIdentificacion('150 - REI-27'), ['150', 'REI-27']);
  assert.deepEqual(partesIdentificacion('72 (4702-A)'), ['72', '4702-A']);
  const an = [
    { clave: 'x', ternero: '', areteA: '', estado: 'Activo', lote: 'DESTETES', registros: ['REI-27'], eid: '982000456570001', lomo: '' },
    { clave: 'y', ternero: '', areteA: '', estado: 'Activo', lote: 'DESTETES', eid: '982000456578598', lomo: '5-001' },
  ];
  const p = { hoja: 'H', columnas: [], ultimaFecha: null, filas: [
    { fila: 2, ternero: '150 - REI-27', raza: '', celdas: [] },
    { fila: 3, ternero: '8598', raza: '', celdas: [] },
    { fila: 4, ternero: '5-001', raza: '', celdas: [] },
  ] };
  const r = enlazarDestetes(p, an);
  assert.equal(r.get(2)!.clave, 'x');
  assert.equal(r.get(3)!.clave, 'y');
  assert.equal(r.get(4)!.clave, 'y');
});

test('destetes: últimos números del chip solo entre jóvenes, y la parte del ternero gana a la vaca', async () => {
  const { enlazarDestetes } = await import('../src/pesajes.ts');
  const an = [
    { clave: 'cria', ternero: '', areteA: '', estado: 'Activo', lote: 'DESTETES', eid: '982000456570451', lomo: '', categoria: 'Destete' },
    { clave: 'vaca', ternero: '', areteA: '', estado: 'Activo', lote: 'L.A.', eid: '982000456571128', lomo: '72', categoria: 'Multípara' },
    { clave: 't72', ternero: '72', areteA: '4702-A', estado: 'Activo', lote: 'DESTETES', eid: '', lomo: '', categoria: 'Destete' },
    { clave: 'reil', ternero: '29', areteA: '', estado: 'Activo', lote: 'DESTETES', eid: '', lomo: '', categoria: 'Destete', registros: ['REIL-074'] },
  ];
  const p = { hoja: 'H', columnas: [], ultimaFecha: null, filas: [
    { fila: 2, ternero: '451', raza: '', celdas: [] },
    { fila: 3, ternero: '1128', raza: '', celdas: [] },
    { fila: 4, ternero: '72 (4702-A)', raza: '', celdas: [] },
    { fila: 5, ternero: 'REIL-74', raza: '', celdas: [] },
  ] };
  const r = enlazarDestetes(p, an);
  assert.equal(r.get(2)!.clave, 'cria');
  assert.equal(r.get(3)!.clave, null, 'una vaca adulta nunca por los últimos números');
  assert.equal(r.get(4)!.clave, 't72');
  assert.equal(r.get(5)!.clave, 'reil');
});

test('Día 0: solo Buena y Regular son trabajadas', async () => {
  const { situacionDia0 } = await import('../src/tipoTrabajo.ts');
  const d = (x: object) => ({ noTrab: null, calif: null, peso: null, cc: null, ...x });
  assert.equal(situacionDia0(d({ calif: 'Buena', cc: 3 })).tipo, 'trabajada');
  // 01/11/2026: sin calificación (solo otros trabajos) no es refugo
  assert.deepEqual(situacionDia0(d({ cc: 3, diag: { resultado: 'Preñada' } })), { tipo: 'vino', motivo: 'Preñada' });
  assert.deepEqual(situacionDia0(d({ cc: 3 })), { tipo: 'vino', motivo: 'Sin calificación' });
  assert.deepEqual(situacionDia0(d({ calif: 'Preñada', noTrab: { refugo: true, motivo: 'Preñada' } })), { tipo: 'refugada', motivo: 'Preñada' });
  assert.deepEqual(situacionDia0(d({ calif: 'Refugo', noTrab: { refugo: true, motivo: 'Metritis' } })), { tipo: 'refugada', motivo: 'Metritis' });
  assert.deepEqual(situacionDia0(d({ calif: 'Refugo', noTrab: { refugo: true, motivo: 'Ovarios inactivos' } })), { tipo: 'refugada', motivo: 'Ovarios inactivos' });
  assert.equal(situacionDia0(d({ noTrab: { motivo: 'Se escapó', escapo: true } })).tipo, 'sin');
});

test('destetes (v0.9.22): un número que solo es el lomo de una vaca adulta no se enlaza; en la tropa de destetes sí', async () => {
  const { enlazarDestetes } = await import('../src/pesajes.ts');
  const an = [
    { clave: 'vaca182', ternero: '', areteA: '', estado: 'Activo', lote: 'COMERCIALES RECEPTORAS FIV', eid: '982000456570869', lomo: '182', categoria: 'Multípara' },
    { clave: 'prim', ternero: '', areteA: '', estado: 'Activo', lote: 'L.A. VACIAS', eid: '982000456571233', lomo: '150', categoria: 'Primípara' },
    { clave: 'viejo', ternero: '45', areteA: '', estado: 'Activo', lote: 'LECHERIA', eid: '', lomo: '', categoria: 'Multípara' },
    { clave: 'dest', ternero: '', areteA: '', estado: 'Activo', lote: 'DESTETES', eid: '982000456571110', lomo: '', categoria: 'Primípara' },
  ];
  const p = { hoja: 'H', columnas: [], ultimaFecha: null, filas: [
    { fila: 2, ternero: '182', raza: '', celdas: [] },
    { fila: 3, ternero: '150 - REI-27', raza: '', celdas: [] },
    { fila: 4, ternero: '45', raza: '', celdas: [] },
    { fila: 5, ternero: '1110', raza: '', celdas: [] },
  ] };
  const r = enlazarDestetes(p, an);
  assert.equal(r.get(2)!.clave, null);
  assert.match(r.get(2)!.como, /vaca adulta de lomo 182/);
  assert.equal(r.get(3)!.clave, null);
  assert.equal(r.get(4)!.clave, null, 'el N.º de ternero de cuando una vaca era cría no se usa');
  assert.equal(r.get(5)!.clave, 'dest', 'en la tropa de destetes vale aunque el Excel diga Primípara');
});
