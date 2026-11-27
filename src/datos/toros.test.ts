import { test } from 'node:test';
import assert from 'node:assert/strict';
import { indiceToros } from './toros.ts';

test('cada toro con su RGD; sin RGD lo dice; dos toros en un servicio', () => {
  const t = indiceToros([
    { id: 't1', clave: 'TSUNAMI', nombre: 'Tsunami', veces: 3, rgd: 'REI-5120' },
    { id: 't2', clave: 'CRIADOR', nombre: 'El Criador', veces: 2, rgd: '' },
    { id: 't3', clave: 'CARCAZA', nombre: 'Carcaza', veces: 1, rgd: 'ASOC-9' },
  ]);
  assert.equal(t.texto('Tsunami'), 'Tsunami (RGD REI-5120)');
  assert.equal(t.texto('El Criador / Carcaza'), 'El Criador (sin RGD) / Carcaza (RGD ASOC-9)');
  assert.equal(t.rgd('TSUNAMI'), 'REI-5120');
  assert.equal(t.texto('Mr. Carcaza'), 'Mr. Carcaza (RGD ASOC-9)', 'se reconoce como el catálogo');
  assert.equal(t.texto(''), '');
});

test('toros escritos en la manga que no están en el catálogo se agregan (sin repetir)', async () => {
  const { torosNuevos, nombreToroLimpio } = await import('./toros.ts');
  const cat = [{ id: 't1', clave: 'COROMANDEL', nombre: 'Coromandel', veces: 3, rgd: '' }];
  let n = 0;
  const r = torosNuevos(cat, ['coromandel', 'Coromándel (sin RGD)', 'Jambu FIV da Caroupa', '  jambu fiv da caroupa ', 'Nuevo / Coromandel', ''], { cabanaId: 'c', dispositivoId: 'd' }, '2026-11-01 10:00', () => 'n' + ++n);
  assert.deepEqual(r.map((x) => x.nombre), ['Jambu FIV da Caroupa', 'Nuevo']);
  assert.equal(nombreToroLimpio('Mayo (RGD REI-41)'), 'Mayo');
});

test('un chip no entra al catálogo como toro y un toro renombrado sigue encontrándose por su nombre viejo (08/11/2026)', async () => {
  const { pareceChip, torosNuevos, buscarToro, indiceToros } = await import('./toros.ts');
  assert.equal(pareceChip('982000456571097'), true);
  assert.equal(pareceChip('982 000 456 571 097'), true);
  assert.equal(pareceChip('Tsunami'), false);
  assert.equal(pareceChip('REI-5120'), false);
  const eq = { cabanaId: 'c', dispositivoId: 'd' };
  assert.deepEqual(torosNuevos([], ['982000456571097'], eq, 'x', () => 'id'), []);
  const nuevo = torosNuevos([], ['Bravo'], eq, 'x', () => 'id', 'Manga · IATF · toro asignado a …1097');
  assert.equal(nuevo[0].origen, 'Manga · IATF · toro asignado a …1097');
  const t = { id: 't1', clave: 'MAGNUS', nombre: 'Magnus FIV', veces: 0, rgd: 'REI-1', escritoComo: ['Magnus Maxima'] };
  assert.equal(buscarToro([t], 'Magnus Maxima')?.id, 't1');
  assert.equal(indiceToros([t]).rgd('Magnus Maxima'), 'REI-1');
});

test('al corregir transferencias se propone el toro del catálogo que empieza con lo escrito (27/11/2026)', async () => {
  const { toroParecido } = await import('./toros.ts');
  const cat = [
    { id: 't1', clave: 'JAMBUFIVDAGAROUPA', nombre: 'Jambu FIV da Garoupa', veces: 0, rgd: '' },
    { id: 't2', clave: 'DORITOS', nombre: 'Doritos', veces: 0, rgd: 'X-1' },
    { id: 't3', clave: 'KORINGAA', nombre: 'Koringa FIV Tol', veces: 0, rgd: '' },
    { id: 't4', clave: 'KORINGAB', nombre: 'Koringa da Sertã', veces: 0, rgd: '' },
  ];
  assert.equal(toroParecido(cat, 'JAMBU')?.id, 't1');
  assert.equal(toroParecido(cat, 'doritos')?.id, 't2');
  assert.equal(toroParecido(cat, 'KORINGA'), undefined); // dos posibles: no se adivina
  assert.equal(toroParecido(cat, 'JA'), undefined);
  assert.equal(toroParecido(cat, 'LANDROVER'), undefined);
});
