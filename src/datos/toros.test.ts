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
