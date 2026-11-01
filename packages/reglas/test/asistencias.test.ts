import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AnimalJornada, Jornada, Pasada } from '../src/jornada.ts';
import { animalesEnFecha, CAMBIO_A_MANO, cambiosDeTropa, faltasDeJornada, faltasSeguidas, presencias, resumenCambiosPorTropa, textoHace, tropaEnFecha, ultimasPresencias } from '../src/asistencias.ts';

const an = (id: string, lote: string, extra: Partial<AnimalJornada> = {}): AnimalJornada => ({ id, eid: '98200045657' + id.padStart(4, '0'), eid4: '', lomo: '', ternero: '', numRegistro: '', areteA: '', estado: 'Activo', lote, ...extra });
const jor = (id: string, fecha: string, lotes: string[], extra: Partial<Jornada> = {}): Jornada => ({ id, nombre: `Pesaje ${fecha}`, tipo: 'Pesaje', fecha, actividades: { calif: false, peso: true, cc: true }, alcance: { lotes, animales: [] }, nota: '', estado: 'cerrada', cerradaEn: null, ...extra });
const pas = (jornadaId: string, animalId: string, datos: Partial<Pasada['datos']> = {}): Pasada => ({ id: jornadaId + animalId, jornadaId, animalId, hora: '10:00', orden: 1, datos: { leido: '', por: '', peso: null, cc: null, calif: null, nota: '', noTrab: null, fueraDeLista: false, ...datos } });

test('quiénes faltan: de la lista y de las otras tropas que vinieron, sin números negativos', () => {
  const animales = [an('1', 'VBP'), an('2', 'VBP'), an('3', 'VBP'), an('4', 'FIV'), an('5', 'FIV'), an('6', 'FIV'), an('7', 'DONANTES'), an('8', 'VBP', { estado: 'Muerto' })];
  const j = jor('j', '2026-10-31', ['VBP']);
  const r = faltasDeJornada(j, [pas('j', '1'), pas('j', '4'), pas('j', '5')], animales);
  const vbp = r.tropas.find((t) => t.tropa === 'VBP')!;
  assert.deepEqual({ ...vbp }, { tropa: 'VBP', deLaLista: true, enTropa: 3, enLista: 3, vinieronDeLista: 1, vinieronFuera: 0, faltanDeLista: 2, faltanResto: 0 });
  const fiv = r.tropas.find((t) => t.tropa === 'FIV')!;
  assert.deepEqual({ ...fiv }, { tropa: 'FIV', deLaLista: false, enTropa: 3, enLista: 0, vinieronDeLista: 0, vinieronFuera: 2, faltanDeLista: 0, faltanResto: 1 });
  assert.equal(r.tropas.some((t) => t.tropa === 'DONANTES'), false, 'De DONANTES no vino nadie: no se lista');
  assert.deepEqual(r.faltan.map((f) => [f.animalId, f.deLaLista]), [['2', true], ['3', true], ['6', false]]);
  assert.equal(r.tropas[0].tropa, 'VBP', 'Primero las tropas de la lista');
});

test('presencias: la manga y el Excel, sin «No asistió» ni lo de la manga repetido', () => {
  const jornadas = [jor('j', '2026-10-31', ['VBP'])];
  const ps = presencias(
    [pas('j', '1')],
    jornadas,
    [
      { animalId: '1', fecha: '2026-10-31', tipo: 'peso', resultado: '', trabajo: 'x', pasadaId: 'p1', valor: 300 },
      { animalId: '2', fecha: '2026-09-02', tipo: 'peso', resultado: '', trabajo: 'Pesaje de destetes', valor: 120.5 },
      { animalId: '2', fecha: '2026-09-10', tipo: 'asistencia', resultado: 'No asistió', trabajo: 'IATF' },
    ],
    [
      { id: 'r1', animalId: '3', fecha: '2026-08-01', tipo: 'inseminacion', resultado: 'Inseminada', programa: 'IATF N.º 7' },
      { id: 'manga-x', animalId: '3', fecha: '2026-10-01', tipo: 'inseminacion', resultado: 'Inseminada', programa: 'IATF N.º 9' },
      { id: 'abort|3|2026-09-01', animalId: '3', fecha: '2026-09-01', tipo: 'control', resultado: 'Aborto (detectado)' },
    ],
  );
  assert.equal(ps.length, 3);
  const u = ultimasPresencias(ps);
  assert.equal(u.get('1')!.trabajo, 'Pesaje 2026-10-31');
  assert.equal(u.get('1')!.fuente, 'Manga');
  assert.equal(u.get('2')!.que, 'Peso 120,5 kg');
  assert.equal(u.get('3')!.trabajo, 'IATF N.º 7');
  assert.equal(textoHace('2026-10-21', '2026-10-31'), 'Hace 10 días');
  assert.equal(textoHace(null, '2026-10-31'), 'Nunca pasó por la manga');
});

test('cambios de tropa de la auditoría: al terminar la jornada o a mano', () => {
  const jornadas = [jor('j', '2026-10-31', ['VBP'])];
  const pasadas = [pas('j', '1', { tropa: 'FIV' })];
  const det = (de: string, a: string) => JSON.stringify({ antes: { lote: de }, despues: { lote: a } });
  const c = cambiosDeTropa([
    { id: 1, fecha: '2026-10-31T12:04:00', registro_id: '1', detalle: det('VBP', 'FIV') },
    { id: 2, fecha: '2026-11-01T09:00:00', registro_id: '2', detalle: det('VBP', 'DONANTES') },
    { id: 3, fecha: '2026-11-01T09:00:00', registro_id: '3', detalle: JSON.stringify({ antes: { raza: 'Gyr' }, despues: { raza: 'Nelore' } }) },
  ], pasadas, jornadas);
  assert.equal(c.length, 2);
  assert.equal(c[0].como, 'Al terminar la jornada «Pesaje 2026-10-31»');
  assert.equal(c[1].como, CAMBIO_A_MANO);
  assert.deepEqual(resumenCambiosPorTropa(c).find((r) => r.tropa === 'VBP'), { tropa: 'VBP', entraron: 0, salieron: 2 });
  // la tropa que tenía cada uno el día de la jornada
  assert.equal(tropaEnFecha('1', 'FIV', '2026-10-31', c), 'VBP');
  assert.equal(tropaEnFecha('1', 'FIV', '2026-11-05', c), 'FIV');
  const ahora = animalesEnFecha([an('1', 'FIV'), an('2', 'DONANTES'), an('3', 'X')], '2026-10-31', c);
  assert.deepEqual(ahora.map((a) => a.lote), ['VBP', 'VBP', 'X']);
});

test('faltas seguidas desde la última presencia', () => {
  const a = an('1', 'VBP');
  const js = [jor('a', '2026-10-01', ['VBP']), jor('b', '2026-10-10', ['VBP']), jor('c', '2026-10-20', ['VBP']), jor('d', '2026-10-25', [])];
  const vin = new Map([['a', new Set(['1', '2'])], ['b', new Set(['2'])], ['c', new Set(['2'])], ['d', new Set(['2'])]]);
  assert.equal(faltasSeguidas(a, '2026-10-01', js, vin, () => 'VBP', '2026-10-31'), 2);
  assert.equal(faltasSeguidas(a, null, js, vin, () => 'OTRA', '2026-10-31'), 0);
});
