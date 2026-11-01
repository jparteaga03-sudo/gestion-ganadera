import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AnimalFamilia } from '../src/familia.ts';
import { indiceFamilia, terneroAlPie, terneroSeparadoDe, unNumeroDistinto } from '../src/familia.ts';
import { revisarRepro, servicioDelParto, textoErrorDiagnostico, textoImposible, textoServicioDelParto } from '../src/revisionRepro.ts';
import { abortosDetectados } from '../src/infertilidad.ts';
import { avisoPartoReciente } from '../src/descarte.ts';

const base: AnimalFamilia = { id: '', eid: '', eid4: '', lomo: '', rgn: '', rgd: '', la: '', areteA: '', sexo: 'Hembra', categoria: 'Multípara', lote: 'DONANTES', estado: 'Activo', nacimiento: null, madreEid: '', madreLid: '', donante: '', padre: '', raza: 'Girolando' };
const A = (x: Partial<AnimalFamilia>): AnimalFamilia => ({ ...base, ...x });

test('madre con el chip mal escrito (985 por 982) o con su registro en la columna del lomo', () => {
  const vaca = A({ id: 'v', eid: '982000456586032', lomo: '414' });
  const otra = A({ id: 'o', eid: '982000456571087', rgd: 'GRAH-741' });
  const toro = A({ id: 't', eid: '982000456586033', sexo: 'Macho', categoria: 'Toro' });
  const c1 = A({ id: 'c1', categoria: 'Lactante', lote: 'LACTANTES LECHERIA', madreEid: '985000456586032', nacimiento: '2026-08-02' });
  const c2 = A({ id: 'c2', categoria: 'Lactante', madreEid: '999999999999999', madreLid: 'GRAH-741', nacimiento: '2026-08-07' });
  const c3 = A({ id: 'c3', categoria: 'Lactante', madreEid: '982000456586700' }); // dos números distintos: no
  const f = indiceFamilia([vaca, otra, toro, c1, c2, c3]);
  assert.equal(f.madreId.get('c1'), 'v', 'un número distinto y el toro no cuenta');
  assert.deepEqual(f.madreCorregida.get('c1'), { escrito: '985000456586032', como: 'chip con un número distinto' });
  assert.equal(f.madreId.get('c2'), 'o', 'por el RGD escrito en la columna del lomo');
  assert.equal(f.madreId.get('c3'), undefined);
  assert.ok(unNumeroDistinto('984000456571087', '982000456571087'));
  assert.ok(!unNumeroDistinto('982000456571087', '982000456571087'));
});

test('dos vacas posibles con un número distinto: no se enlaza', () => {
  const a = A({ id: 'a', eid: '982000456586031' });
  const b = A({ id: 'b', eid: '982000456586039' });
  const c = A({ id: 'c', categoria: 'Lactante', madreEid: '982000456586030' });
  assert.equal(indiceFamilia([a, b, c]).madreId.get('c'), undefined);
});

test('ternero en LACTANTES LECHERIA o marcado: la madre no tiene ternero al pie', () => {
  const vaca = A({ id: 'v', eid: '982000456571171' });
  const t = A({ id: 't', categoria: 'Lactante', lote: 'LACTANTES LECHERIA', madreEid: '982000456571171', nacimiento: '2026-09-24' });
  const f = indiceFamilia([vaca, t]);
  const porId = new Map([vaca, t].map((x) => [x.id, x]));
  assert.equal(terneroAlPie(vaca, f, porId), null);
  assert.equal(terneroSeparadoDe(vaca, f, porId)?.id, 't');
  const t2 = { ...t, lote: 'LOTE MATERNIDAD (AL PARIR)' };
  const porId2 = new Map([vaca, t2].map((x) => [x.id, x]));
  assert.equal(terneroAlPie(vaca, f, porId2)?.id, 't', 'con la madre');
  assert.equal(terneroAlPie(vaca, f, new Map([vaca, { ...t2, separadoMadre: true }].map((x) => [x.id, x]))), null, 'marcado como separado');
});

const ev = (id: string, tipo: string, fecha: string, resultado = '', toro = '') => ({ id, animal: 'v', tipo, fecha, resultado, toro, vieneDe: null, programa: '' });

test('vacía y parió 45 días después: error de diagnóstico, no aborto (vaca …1087)', () => {
  const evs = [ev('s', 'inseminacion', '2025-11-03', 'Inseminada', 'Coromandel'), ev('p', 'diagnostico', '2025-12-08', 'Preñada'), ev('v', 'control', '2026-06-23', 'Vacía')];
  const nac = new Map([['v', ['2026-08-07']]]);
  const r = revisarRepro(evs, nac);
  assert.equal(r.errores.length, 1);
  assert.equal(r.errores[0].servicio?.id, 's');
  assert.match(textoErrorDiagnostico(r.errores[0]), /Se anotó vacía, pero parió el 07\/08\/2026 \(45 días después\): Estaba preñada del servicio del 03\/11\/2025 \(Coromandel\)/);
  assert.equal(abortosDetectados(evs, nac).length, 1, 'sin la revisión contaba un aborto');
  const corregidos = evs.map((e) => (e.id === 'v' ? { ...e, resultado: 'Preñada (error de diagnóstico)' } : e));
  assert.equal(abortosDetectados(corregidos, nac).length, 0);
  assert.equal(r.imposibles.length, 0);
  assert.equal(r.sinServicio.length, 0);
});

test('servicio anotado mientras estaba preñada: registro imposible', () => {
  const evs = [ev('s1', 'inseminacion', '2025-11-03', 'Inseminada', 'Mayo'), ev('s2', 'inseminacion', '2026-02-23', 'Inseminada', 'Curry'), ev('d', 'diagnostico', '2026-03-30', 'Vacía')];
  const r = revisarRepro(evs, new Map([['v', ['2026-08-06']]]));
  assert.equal(r.imposibles.length, 1);
  assert.equal(r.imposibles[0].servicio.id, 's2');
  assert.match(textoImposible(r.imposibles[0]), /Estaba preñada del servicio del 03\/11\/2025 \(Mayo\) y parió el 06\/08\/2026/);
  assert.equal(r.errores.length, 1, 'el vacío del 30/03 también fue un error');
  // doble inseminación (3 días): es el mismo servicio
  const r2 = revisarRepro([ev('a', 'inseminacion', '2025-11-03'), ev('b', 'inseminacion', '2025-11-05')], new Map([['v', ['2026-08-15']]]));
  assert.equal(r2.imposibles.length, 0);
  // se volvió a servir 21 días después y parió del segundo: nada imposible
  const r3 = revisarRepro([ev('a', 'inseminacion', '2025-11-03'), ev('b', 'inseminacion', '2025-11-24')], new Map([['v', ['2026-09-01']]]));
  assert.equal(r3.imposibles.length, 0);
});

test('parto sin servicio que cuadre: servicio no registrado (monta natural), solo si estaba en control', () => {
  const r = revisarRepro([ev('s', 'inseminacion', '2025-11-03'), ev('d', 'diagnostico', '2026-05-27', 'Vacía')], new Map([['v', ['2026-09-24']]]));
  assert.equal(r.sinServicio.length, 1);
  assert.equal(r.sinServicio[0].estimado, '2025-12-15');
  assert.equal(r.errores.length, 1);
  assert.equal(r.errores[0].servicio, null);
  // una vaca sin registros (monta natural de siempre): no se avisa
  assert.equal(revisarRepro([], new Map([['v', ['2026-09-24']]])).sinServicio.length, 0);
  assert.equal(textoServicioDelParto([], '2026-09-24'), 'Servicio no registrado (monta natural, aprox. 15/12/2025)');
  assert.equal(servicioDelParto([{ tipo: 'inseminacion', fecha: '2025-11-03', toro: 'X' }], '2026-08-15')?.toro, 'X');
});

test('candidata por no preñar que parió hace poco: se avisa, no se saca', () => {
  const c = { animalId: 'v', fecha: '2026-10-22', trabajo: 'Día 0 LECHERIA · 22/10/2026', motivo: 'Repetidora (no preña)' };
  assert.equal(avisoPartoReciente(c, ['2026-08-18']), 'Ojo: parió el 18/08/2026 — revisar si sigue siendo candidata');
  assert.equal(avisoPartoReciente({ ...c, motivo: 'Pata lastimada' }, ['2026-08-18']), '', 'motivo que no es de preñez');
  assert.equal(avisoPartoReciente(c, ['2024-01-10']), '', 'parto viejo');
});
