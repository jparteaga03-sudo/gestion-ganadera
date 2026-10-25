import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AnimalArbol } from '../src/arbol.ts';
import { arbolDe, completitud, descendientes } from '../src/arbol.ts';
import { indiceFamilia } from '../src/familia.ts';

const base: AnimalArbol = { id: '', eid: '', eid4: '', lomo: '', rgn: '', rgd: '', la: '', areteA: '', sexo: 'Hembra', categoria: 'Multípara', lote: '', estado: 'Activo', nacimiento: null, madreEid: '', madreLid: '', donante: '', padre: '', raza: 'Gyr' };
const A = (x: Partial<AnimalArbol>): AnimalArbol => ({ ...base, ...x });

// abuela (donante) → madre (FIV, gestada por una receptora) → ternera; el padre de la madre es un toro del hato
const abuela = A({ id: 'ab', eid: '982000456570001', rgd: 'AFSA-121' });
const receptora = A({ id: 'rc', eid: '982000456570002', lomo: '300', raza: 'Criolla' });
const toroHato = A({ id: 'th', eid: '982000456570003', rgd: 'REIG-50', sexo: 'Macho', categoria: 'Toro' });
const madre = A({ id: 'm', eid: '982000456570004', rgd: 'REIG-80', madreEid: '982000456570002', donante: 'AFSA-0121', padre: 'Bartolomeu' });
const ternera = A({ id: 't', eid: '982000456570005', categoria: 'Lactante', madreEid: '982000456570004', padre: 'Carcaza', nacimiento: '2026-06-01' });
const nieta = A({ id: 'n', eid: '982000456570006', categoria: 'Lactante', madreEid: '982000456570005', padre: 'Carcaza' });
const todos = [abuela, receptora, toroHato, madre, ternera, nieta];
const porId = new Map(todos.map((a) => [a.id, a]));
const fam = indiceFamilia(todos);
const toros = { rgd: (n: string) => (n === 'Bartolomeu' ? 'REIG-50' : n === 'Carcaza' ? 'REI-1' : '') };

test('árbol: madre genética (donante en FIV), receptora aparte, padre con su RGD y toro del hato con sus padres', () => {
  const a = arbolDe('t', porId, fam, toros)!;
  assert.equal(a.texto, '…0005', 'sin registro: últimos 4 del chip');
  const [padre, madreN] = a.padres;
  assert.deepEqual([padre!.texto, padre!.registro, padre!.id], ['Carcaza', 'RGD REI-1', null]);
  assert.deepEqual([madreN!.id, madreN!.registro, madreN!.receptora], ['m', 'RGD REIG-80', '…0002']);
  const [abuelo, abuelaN] = madreN!.padres;
  assert.equal(abuelo!.id, 'th', 'el toro Bartolomeu está en el hato por su RGD');
  assert.equal(abuelo!.texto, 'Bartolomeu · RGD REIG-50');
  assert.equal(abuelaN!.id, 'ab', 'la madre genética es la donante, no la receptora');
  assert.deepEqual(completitud(a), [2, 2]);
});

test('descendientes: hijos y nietos; la receptora no tiene hijos genéticos del embrión', () => {
  assert.deepEqual(descendientes('ab', porId, fam, toros).map((d) => [d.id, d.generacion]), [['m', 1], ['t', 2]]);
  assert.deepEqual(descendientes('rc', porId, fam, toros), []);
  assert.deepEqual(descendientes('th', porId, fam, toros).map((d) => [d.id, d.generacion]), [['m', 1], ['t', 2]], 'toro del hato: por su registro');
  assert.deepEqual(descendientes('m', porId, fam, toros).map((d) => d.id), ['t', 'n']);
});
