import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cdsDeNacimiento, nombreCdn, numeroCds, ordenarCdn } from '../src/asocebu.ts';

test('nombre del ternero con «DEL REINO»', () => {
  assert.equal(nombreCdn('Alquimia'), 'ALQUIMIA DEL REINO');
  assert.equal(nombreCdn('  ágata  del reino '), 'ÁGATA DEL REINO', 'no lo repite');
  assert.equal(nombreCdn('Tsunami', false), 'TSUNAMI');
  assert.equal(nombreCdn('   '), '');
});

test('la CDS que comunicó el servicio de la madre (armada o marcada como enviada)', () => {
  const docs = [
    { tipo: 'CDS', metodo: 'IA', raza: 'Nelore', numero: 17, claves: ['CDS|IA|vaca1|2025-12-12', 'CDS|IA|vaca2|2025-12-12'] },
    { tipo: 'CDS', metodo: 'IA', raza: 'Nelore', numero: 18, claves: ['CDS|IA|vaca3|2025-12-14'] },
    { tipo: 'CDS', metodo: 'MN', raza: 'Nelore', numero: 4, claves: ['CDS|MN|vaca4|2025-11-01'] },
    { tipo: 'CDN', metodo: 'IA', raza: 'Nelore', numero: 12, claves: ['CDS|IA|vaca5|2025-12-12'] },
    { tipo: 'CDS', metodo: 'IA', raza: 'Nelore', numero: null, claves: ['CDS|IA|vaca6|2025-12-12'] },
  ];
  assert.equal(cdsDeNacimiento('CDS|IA|vaca2|2025-12-12', docs), 'IA-17');
  assert.equal(cdsDeNacimiento('CDS|IA|vaca3|2025-12-14', docs), 'IA-18');
  assert.equal(cdsDeNacimiento('CDS|IA|vaca4|2025-11-01', docs), 'MN-4', 'monta comunicada como MN');
  assert.equal(cdsDeNacimiento('CDS|IA|vaca5|2025-12-12', docs), '', 'una CDN no cuenta');
  assert.equal(cdsDeNacimiento('CDS|IA|vaca6|2025-12-12', docs), '', 'sin N.º');
  assert.equal(cdsDeNacimiento('', docs), '');
});

test('orden de la CDN: por N.º de CDS y por fecha de nacimiento', () => {
  const f = (n: string, cds: string) => ({ nacimiento: n, cds });
  const r = ordenarCdn([f('2026-09-27', 'IA-18'), f('2026-10-06', 'IA-17'), f('2026-09-20', 'IA-17'), f('2026-09-01', ''), f('2026-10-09', 'IA-18')]);
  assert.deepEqual(r.map((x) => x.nacimiento), ['2026-09-20', '2026-10-06', '2026-09-27', '2026-10-09', '2026-09-01']);
  assert.equal(numeroCds('IA 17'), 17);
});

test('RGN con las cifras que escribió el dueño (REI-41 → REI-42)', async () => {
  const { proponerRgns } = await import('../src/asocebu.ts');
  const filas = [{ clave: 'a', raza: 'Nelore' }, { clave: 'b', raza: 'Nelore' }, { clave: 'c', raza: 'Nelore' }];
  assert.deepEqual(proponerRgns(filas, { a: 'REI-41' }, ['REI-040']), { a: 'REI-41', b: 'REI-42', c: 'REI-43' });
  assert.deepEqual(proponerRgns(filas, {}, ['REIL-036', 'REI-099']), { a: 'REI-100', b: 'REI-101', c: 'REI-102' });
});
