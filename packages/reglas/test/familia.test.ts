import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AnimalFamilia } from '../src/familia.ts';
import { contarHijos, indiceFamilia, metodoConcepcion, terneroAlPie, ultimoParto } from '../src/familia.ts';

const base: AnimalFamilia = { id: '', eid: '', eid4: '', lomo: '', rgn: '', rgd: '', la: '', areteA: '', sexo: 'Hembra', categoria: 'Multípara', lote: 'VACAS CON CRÍA', estado: 'Activo', nacimiento: null, madreEid: '', madreLid: '', donante: '', padre: '', raza: 'Nelore' };
const A = (x: Partial<AnimalFamilia>): AnimalFamilia => ({ ...base, ...x });

const vaca = A({ id: 'v', eid: '982000456570419', lomo: '4-14' });
const donante = A({ id: 'd', eid: '982000456571077', rgd: 'AFSA-121', raza: 'Gyr', lote: 'DONANTES' });
const lechera = A({ id: 'l', eid: '982000456571111', lote: 'LECHERIA' });
const t1 = A({ id: 't1', sexo: 'Macho', categoria: 'Lactante', madreEid: '982000456570419', nacimiento: '2026-06-12' });
const t0 = A({ id: 't0', categoria: 'Destete', madreLid: '4-14', nacimiento: '2025-07-01' });
const tm = A({ id: 'tm', categoria: 'Lactante', madreEid: '0419', estado: 'Muerto', nacimiento: '2024-05-01' });
const fiv = A({ id: 'f', categoria: 'Lactante', madreEid: '982000456571111', donante: 'AFSA-0121', nacimiento: '2026-03-01' });
const todos = [vaca, donante, lechera, t1, t0, tm, fiv];
const porId = new Map(todos.map((a) => [a.id, a]));
const f = indiceFamilia(todos);

test('madre por chip, por últimos 4 y por lomo; donante por registro', () => {
  assert.deepEqual(f.hijosParidos.get('v')?.sort(), ['t0', 't1', 'tm']);
  assert.equal(f.madreId.get('f'), 'l');
  assert.equal(f.donanteId.get('f'), 'd', 'AFSA-0121 = AFSA-121');
});

test('ternero al pie: lactante vivo; nunca en lechería; separado no cuenta', () => {
  assert.equal(terneroAlPie(vaca, f, porId)?.id, 't1');
  assert.equal(terneroAlPie(vaca, f, porId, new Set(['t1'])), null);
  assert.equal(terneroAlPie(lechera, f, porId), null, 'la lechera parió, pero está en lechería');
  assert.equal(terneroAlPie({ ...vaca }, f, new Map([...porId, ['t1', { ...t1, categoria: 'Destete' }]])), null, 'al destetar deja de tenerlo');
});

test('último parto, hijos y método de concepción', () => {
  assert.equal(ultimoParto(vaca, f, porId), '2026-06-12');
  assert.deepEqual(contarHijos(vaca, f, porId), { vivos: 2, muertos: 1, geneticos: 0 });
  assert.deepEqual(contarHijos(donante, f, porId), { vivos: 1, muertos: 0, geneticos: 1 });
  assert.equal(metodoConcepcion(fiv, 'd', 'l', []), 'FIV');
  assert.equal(metodoConcepcion(t1, undefined, 'v', [{ tipo: 'inseminacion', fecha: '2025-09-02' }]), 'IA');
  assert.equal(metodoConcepcion(t1, undefined, 'v', []), '');
});

test('la donante con RGN y RGD iguales no queda «ambigua»', () => {
  const d = A({ id: 'g', eid: '982000456571153', rgn: 'GRAH-823', rgd: 'GRAH-823', raza: 'Girolando' });
  const h1 = A({ id: 'h1', categoria: 'Destete', donante: 'GRAH-823', madreLid: '588' });
  const h2 = A({ id: 'h2', categoria: 'Destete', donante: 'GRAH-0823' });
  const f2 = indiceFamilia([d, h1, h2]);
  assert.deepEqual(f2.hijosGeneticos.get('g'), ['h1', 'h2']);
});
