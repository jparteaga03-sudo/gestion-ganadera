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
