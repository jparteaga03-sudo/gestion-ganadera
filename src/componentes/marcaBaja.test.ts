import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contarSinBaja, filaClaseBaja, textoBaja, textoCuenta } from './marcaBaja.ts';

test('marca de baja en las listas de participación', () => {
  const vivo = { estado: 'Activo', bajaFecha: null };
  const muerto = { estado: 'Muerto', bajaFecha: '2026-03-10' };
  const vendido = { estado: 'Vendido', bajaFecha: '2026-08-01', bajaFechaAprox: true };
  const desc = { estado: 'Descarte', bajaFecha: null };
  assert.equal(filaClaseBaja(vivo), '');
  assert.equal(filaClaseBaja(muerto), 'fila-baja');
  assert.equal(filaClaseBaja(undefined), '');
  assert.equal(textoBaja(muerto), 'murió el 10/03/2026');
  assert.equal(textoBaja(vendido), 'vendido el 01/08/2026 aprox.');
  assert.equal(textoBaja(desc), 'descartado (sin fecha)');
  assert.equal(textoBaja(vivo), '');
  const l = [vivo, muerto, vendido, vivo];
  assert.deepEqual(contarSinBaja(l, (x) => x), { n: 2, conBaja: 2 });
  assert.equal(textoCuenta(l, (x) => x), '2 (sin contar 2 con baja)');
  assert.equal(textoCuenta([vivo], (x) => x), '1');
});
