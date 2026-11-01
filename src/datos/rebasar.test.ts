import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rebasarTextos } from './rebasar.ts';

test('Baja registrada con el editor abierto: Guardar ya no vuelve a poner Activo', () => {
  const viejo = { estado: 'Activo', lote: 'L.A. VACIAS', nota: '' };
  const nuevo = { estado: 'Descarte', lote: 'L.A. VACIAS', nota: '' };
  // el usuario no tocó nada: todo toma el valor nuevo
  assert.deepEqual(rebasarTextos({ ...viejo }, viejo, nuevo), nuevo);
  // tocó la nota: la nota se respeta y el estado pasa a Descarte
  assert.deepEqual(rebasarTextos({ ...viejo, nota: 'Revisar' }, viejo, nuevo), { estado: 'Descarte', lote: 'L.A. VACIAS', nota: 'Revisar' });
});

test('Un campo que el usuario cambió no se pisa aunque cambie afuera', () => {
  const viejo = { lote: 'A' };
  const nuevo = { lote: 'B' };
  assert.deepEqual(rebasarTextos({ lote: 'C' }, viejo, nuevo), { lote: 'C' });
});
