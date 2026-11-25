import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AnimalAso } from '../src/asocebu.ts';
import { aspiracionesDeSesiones, cdsDeNacimiento, claveCdsFiv, nacimientosParaCdn, sesionesDeTransferencias, transferenciasDeSesiones } from '../src/asocebu.ts';
import { indiceFamilia } from '../src/familia.ts';

const base: AnimalAso = {
  id: '', eid: '', eid4: '', lomo: '', ternero: '', rgn: '', rgd: '', la: '', areteA: '', tipoRegistro: 'Sin registro', raza: 'Gyr', sexo: 'Hembra', estado: 'Activo',
  categoria: 'Multípara', nacimiento: null, padre: '', donante: '', lote: '', madreEid: '', madreLid: '',
};
const A = (x: Partial<AnimalAso>): AnimalAso => ({ ...base, ...x });
const sesion = {
  id: 'S1', fechaOpu: '2026-01-08', fechaFiv: '2026-01-08', donanteId: 'd1', donanteTxt: 'REIG-901', toro: 'Fantasma', toroRgd: 'GYR-T777', dosis: 1, viables: 6,
  transferidos: 2, congelados: 0, stock: 0, receptoras: [{ animalId: 'r1', fecha: '2026-01-15' }, { animalId: 'r2', fecha: null }], empresa: 'Lab', nota: 'FIV de prueba',
};

test('una sesión FIV anotada en la app es una transferencia en cada receptora y una aspiración de la donante', () => {
  const t = transferenciasDeSesiones([sesion]);
  assert.deepEqual(t.map((x) => [x.animalId, x.fecha, x.tipo, x.donante, x.toro, x.programa]), [
    ['r1', '2026-01-15', 'transferencia', 'REIG-901', 'Fantasma', 'FIV de prueba'],
    ['r2', '2026-01-15', 'transferencia', 'REIG-901', 'Fantasma', 'FIV de prueba'], // sin fecha: OPU + 7 días
  ]);
  assert.equal(claveCdsFiv(t[0].id), 'FIV|S1');
  assert.equal(claveCdsFiv('evento-del-excel'), '');
  assert.equal(transferenciasDeSesiones([sesion], [{ animalId: 'r1', tipo: 'transferencia', fecha: '2026-01-15' }]).length, 1, 'la del Excel no se repite');
  assert.equal(sesionesDeTransferencias(t.map((x) => ({ ...x })), []).length, 0, 'no se vuelve a proponer como sesión');
  const a = aspiracionesDeSesiones([sesion, { ...sesion, id: 'S2', toro: 'Otro', viables: 3 }]);
  assert.deepEqual(a.map((x) => [x.animalId, x.fecha, x.viables]), [['d1', '2026-01-08', 9]], 'una aspiración por donante y fecha, con todos sus viables');
  assert.equal(aspiracionesDeSesiones([sesion], [{ animalId: 'd1', tipo: 'aspiracion', fecha: '2026-01-08' }]).length, 0);
});

test('la cría FIV de una sesión va a la CDN con su CDS FIV («FIV-5»), la donante como madre y la receptora', () => {
  const donante = A({ id: 'd1', eid: '982000000002001', lomo: '9-901', rgn: 'REIG-901', rgd: 'GYR-9001', tipoRegistro: 'Tradicional' });
  const receptora = A({ id: 'r1', eid: '982000000002100', lomo: '8-810', raza: 'Girolando' });
  const cria = A({ id: 'c1', ternero: 'T-901', categoria: 'Lactante', madreEid: '982000000002100', donante: 'GYR-9001', padre: 'Fantasma', nacimiento: '2026-10-18' });
  const todos = [donante, receptora, cria];
  const ev = transferenciasDeSesiones([sesion]);
  const [f] = nacimientosParaCdn(todos, ev, indiceFamilia(todos), () => 'GYR-T777', new Set(), new Set(), '2026-10-25');
  assert.equal(f.metodo, 'FIV');
  assert.equal(f.madreRgd, 'GYR-9001');
  assert.equal(f.madreRgn, 'REIG-901');
  assert.equal(f.receptoraTxt, '2100', 'la receptora con los últimos 4 de su chip');
  assert.equal(f.trabajo, 'FIV de prueba');
  assert.equal(f.claveServicio, 'FIV|S1');
  assert.equal(cdsDeNacimiento(f.claveServicio, [{ tipo: 'CDS', metodo: 'FIV', raza: 'Gyr', numero: 5, claves: ['FIV|S1'] }]), 'FIV-5');
});
