import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RAZA_POR_DEFINIR, claveCruza, normRaza, razaDeCria } from '../src/razaCria.ts';

test('raza del ternero por la raza genética del padre y de la madre (01/12/2026)', () => {
  assert.equal(razaDeCria('Gyr', 'Gyr').raza, 'Gyr');
  assert.equal(razaDeCria('Nelore', 'NELORE').raza, 'Nelore');
  // Gyr, Holstein y Girolando entre sí = Girolando (también donante Gyr × toro Holstein: no es Gyr)
  assert.equal(razaDeCria('Holstein', 'Gyr').raza, 'Girolando');
  assert.equal(razaDeCria('Gyr', 'HOLANDO').raza, 'Girolando');
  assert.equal(razaDeCria('Girolando', 'Gyr').raza, 'Girolando');
  assert.equal(razaDeCria('Gyr', 'Girolando').raza, 'Girolando');
  // madre criolla
  assert.equal(razaDeCria('Holstein', 'Criolla').raza, 'Criolla de Holstein');
  assert.equal(razaDeCria('Girolando', 'Criolla de Gyr').raza, 'Criolla de Girolando');
  // sin raza de alguno: no se asume nada
  assert.deepEqual([razaDeCria('', 'Gyr').raza, razaDeCria('', 'Gyr').falta], [null, 'padre']);
  assert.deepEqual([razaDeCria('Gyr', 'Pendiente').raza, razaDeCria('Gyr', RAZA_POR_DEFINIR).falta], [null, 'madre']);
  // otra cruza: el nombre que le dio el dueño
  assert.equal(razaDeCria('Nelore', 'Gyr').falta, 'cruza');
  assert.equal(razaDeCria('Nelore', 'Gyr', { [claveCruza('Nelore', 'Gyr')]: 'Nelgyr' }).raza, 'Nelgyr');
  assert.equal(razaDeCria('Gyr', 'Nelore', { [claveCruza('Nelore', 'Gyr')]: 'Nelgyr' }).falta, 'cruza');
  assert.equal(normRaza('holando'), 'Holstein');
});
