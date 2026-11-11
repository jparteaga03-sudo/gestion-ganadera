import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cambiosReproDeJornada } from '../src/jornada.ts';
import type { Pasada } from '../src/jornada.ts';

const pas = (animalId: string, orden: number, datos: Record<string, unknown>): Pasada =>
  ({ id: animalId + orden, jornadaId: 'j', animalId, hora: '08:00', orden, datos: { calif: null, peso: null, cc: null, nota: '', ...datos } as unknown as Pasada['datos'] });
const animales: Record<string, { estadoRepro: string; fechaServicio: string | null }> = {
  a: { estadoRepro: 'Vacía', fechaServicio: null },
  b: { estadoRepro: 'Vacía', fechaServicio: '2026-09-01' },
  c: { estadoRepro: 'Preñada (IATF)', fechaServicio: '2026-07-01' },
  d: { estadoRepro: 'Vacía', fechaServicio: null },
};

test('servicios y diagnósticos de la manga cambian el estado reproductivo al terminar', () => {
  const r = cambiosReproDeJornada('2026-10-25', [
    pas('a', 1, { servicio: { toro: 'Amoled' } }),
    pas('b', 2, { diag: { resultado: 'Preñada' } }),
    pas('c', 3, { diag: { resultado: 'Vacía' } }),
    pas('d', 4, { transferencia: { embrion: 'E-12' } }),
    pas('d', 5, { noTrab: { motivo: 'se lastimó' } }),
  ], (id) => animales[id], (id) => (id === 'b' ? { tipo: 'transferencia', fecha: '2026-09-01' } : null));
  const por = new Map(r.map((x) => [x.animalId, x]));
  assert.deepEqual(por.get('a'), { animalId: 'a', estadoRepro: 'Pendiente de confirmación', fechaServicio: '2026-10-25', partoProbable: null, que: 'inseminada' });
  assert.equal(por.get('b')!.estadoRepro, 'Preñada (FIV)');
  assert.equal(por.get('b')!.partoProbable, '2027-06-11', 'transferencia: 283 días desde el servicio');
  assert.equal(por.get('c')!.estadoRepro, 'Vacía');
  assert.equal(por.get('c')!.partoProbable, null);
  assert.equal(por.has('d'), false, 'la última pasada fue «no trabajar»');
});

test('una lactante o un destete nunca queda vacía al terminar', () => {
  const r = cambiosReproDeJornada('2026-10-25', [pas('t', 1, { diag: { resultado: 'Vacía' } })], () => ({ estadoRepro: '', fechaServicio: null, sexo: 'Hembra', categoria: 'Destete' }));
  assert.equal(r.length, 0);
});
