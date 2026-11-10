import { test } from 'node:test';
import assert from 'node:assert/strict';
import { marcasDescarte } from '../src/descarte.ts';
import { candidatasAutomaticas, infertilidad } from '../src/infertilidad.ts';
import type { EvVenta, HoyVaca, MarcaDescarte, PartoVenta } from '../src/venta.ts';
import { esMotivoReproductivo, esTorillo, refugadasDesde, situacionDescartes, tipoProtocolo } from '../src/venta.ts';

const HOY = '2026-11-10';
const ev = (animalId: string, tipo: string, fecha: string, resultado: string, programa = '', titulo = '', detalle = ''): EvVenta =>
  ({ animalId, tipo, fecha, resultado, programa, titulo: titulo || (programa ? `${programa} · Día 0` : tipo), detalle });
const marca = (animalId: string, motivo: string, fecha = '2026-09-01', automatica = false): MarcaDescarte => ({ animalId, fecha, trabajo: 'Día 0', motivo, automatica });
const vacia: HoyVaca = { prenada: false, pendiente: false, servicio: null, partoEsperado: null };

test('motivos reproductivos', () => {
  for (const m of ['Repetidora (no preña)', '2 abortos', 'Anestro profundo', 'Ovarios inactivos', 'Metritis', 'Cérvix torcido', 'Canal estrecho', 'Problema de útero o vagina', '3 servicios seguidos sin ternero']) assert.ok(esMotivoReproductivo(m), m);
  for (const m of ['Baja producción', 'Temperamento peligroso', 'Mala habilidad materna', 'Problema de patas', 'Vieja o sin dientes', 'Ubre dañada o mastitis']) assert.ok(!esMotivoReproductivo(m), m);
});

test('descartes: en protocolo, vacía, preñada, liberada por parto y motivo no reproductivo', () => {
  const marcas = [
    marca('a', 'Temperamento peligroso'), // entró al Día 0 hace 5 días: en protocolo
    marca('b', 'Repetidora (no preña)'), // inseminada y sin diagnóstico: en protocolo
    marca('c', 'Repetidora (no preña)'), // inseminada y vacía: vuelve a la venta
    marca('d', 'Anestro profundo'), // preñada: no se vende
    marca('e', 'Metritis', '2025-10-01'), // parió un ternero vivo: sale
    marca('f', 'Baja producción', '2025-10-01'), // parió, pero el motivo no es reproductivo: vuelve a la venta
    marca('g', 'Repetidora (no preña)'), // entró al Día 0 hace 40 días y nunca se sirvió
    marca('h', 'Repetidora (no preña)'), // entró al Día 0 y no se inseminó (motivo)
    marca('i', 'Canal estrecho'), // sin nada después: lista para venta
    marca('j', 'Metritis', '2025-10-01'), // parió un ternero muerto: sigue
  ];
  const evs = [
    ev('a', 'protocolo', '2026-11-05', 'Trabajada', 'IATF N.º 12'),
    ev('b', 'protocolo', '2026-10-20', 'Trabajada', 'IATF N.º 10'), ev('b', 'inseminacion', '2026-10-30', 'Inseminada', 'IATF N.º 10'),
    ev('c', 'protocolo', '2026-09-10', 'Trabajada', 'IATF N.º 8'), ev('c', 'inseminacion', '2026-09-20', 'Inseminada', 'IATF N.º 8'), ev('c', 'diagnostico', '2026-10-25', 'Vacía', 'IATF N.º 8'),
    ev('d', 'transferencia', '2026-09-15', 'Transferida', 'FIV N.º 7'), ev('d', 'diagnostico', '2026-10-20', 'Preñada', 'FIV N.º 7'),
    ev('g', 'calificacion', '2026-10-01', 'Entra al servicio', 'Día 0 · 01/10/2026'),
    ev('h', 'protocolo', '2026-11-01', 'Trabajada', 'IATF N.º 11'), ev('h', 'protocolo', '2026-11-08', 'Vino sin aplicar', 'IATF N.º 11', 'IATF N.º 11 · Inseminación', 'Motivo: Sin celo / no respondió'),
  ];
  const partos = new Map<string, PartoVenta[]>([['e', [{ fecha: '2026-07-01', vivo: true }]], ['f', [{ fecha: '2026-07-01', vivo: true }]], ['j', [{ fecha: '2026-07-01', vivo: false }]]]);
  const hoy = (id: string): HoyVaca => (id === 'b' ? { ...vacia, pendiente: true, servicio: '2026-10-30' } : id === 'd' ? { prenada: true, pendiente: false, servicio: '2026-09-15', partoEsperado: '2027-06-18' } : vacia);
  const r = situacionDescartes(marcas, evs, partos, hoy, HOY);
  const est = Object.fromEntries(r.descartes.map((c) => [c.animalId, c.estado]));
  assert.deepEqual(est, { a: 'protocolo', b: 'protocolo', c: 'venta', d: 'prenada', f: 'venta', g: 'venta', h: 'venta', i: 'venta', j: 'venta' });
  assert.deepEqual(r.liberadas.map((l) => l.animalId), ['e']);
  const de = (id: string) => r.descartes.find((c) => c.animalId === id)!;
  assert.match(de('a').detalle, /Entró al protocolo el 05\/11\/2026/);
  assert.equal(de('a').programa, 'IATF N.º 12');
  assert.match(de('b').detalle, /Inseminada el 30\/10\/2026: falta el diagnóstico/);
  assert.match(de('c').detalle, /vacía el 25\/10\/2026/);
  assert.equal(de('d').partoEsperado, '2027-06-18');
  assert.match(de('f').detalle, /Parió el 01\/07\/2026 \(ternero vivo\)/);
  assert.ok(!de('f').reproductivo);
  assert.match(de('g').detalle, /no tiene servicio anotado/);
  assert.match(de('h').detalle, /no se sirvió el 08\/11\/2026 \(Sin celo/);
  assert.match(de('j').detalle, /ternero muerto/);
  // el dueño dice que el motivo de f sí es reproductivo: el parto la saca
  const r2 = situacionDescartes(marcas, evs, partos, hoy, HOY, new Map([['f', true], ['e', false]]));
  assert.deepEqual(r2.liberadas.map((l) => l.animalId), ['f']);
  assert.equal(r2.descartes.find((c) => c.animalId === 'e')?.estado, 'venta');
  assert.ok(r2.descartes.find((c) => c.animalId === 'e')?.claseManual);
});

test('preñada después de la marca y después parió: con motivo no reproductivo vuelve a la venta', () => {
  const evs = [ev('k', 'inseminacion', '2025-10-10', 'Inseminada', 'IATF N.º 3'), ev('k', 'diagnostico', '2025-11-20', 'Preñada', 'IATF N.º 3')];
  const r = situacionDescartes([marca('k', 'Mala habilidad materna', '2025-10-01')], evs, new Map([['k', [{ fecha: '2026-07-20', vivo: true }]]]), () => vacia, HOY);
  assert.equal(r.descartes[0].estado, 'venta');
  assert.equal(r.liberadas.length, 0);
});

test('marcas de descarte: una calificación posterior no la saca; «Ya no es descarte» sí', () => {
  const cal = (animalId: string, texto: string, fecha: string, nota = '') => ({ animalId, tipo: 'calificacion', texto, nota, fecha, trabajo: 'Día 0' });
  const evs = [cal('a', 'Descarte', '2026-09-01', 'Repetidora'), cal('a', 'Buena', '2026-10-20'), cal('a', 'Servida', '2026-10-30'), cal('b', 'Descarte', '2026-09-01', 'Vieja')];
  assert.deepEqual(marcasDescarte(evs, () => true).map((c) => c.animalId).sort(), ['a', 'b']);
  assert.deepEqual(marcasDescarte(evs, () => true, new Map([['b', '2026-11-01']])).map((c) => c.animalId), ['a']);
  assert.deepEqual(marcasDescarte(evs, (id) => id !== 'a').map((c) => c.animalId), ['b']);
});

test('candidata automática que preñó sigue marcada hasta que nazca su ternero', () => {
  const e = (tipo: string, fecha: string, resultado: string, id: string, vieneDe: string | null = null) => ({ id, animal: 'v', tipo, fecha, resultado, vieneDe, programa: '', toro: '' });
  const evs = [
    e('inseminacion', '2025-01-01', 'Inseminada', 's1'), e('diagnostico', '2025-02-10', 'Vacía', 'd1', 's1'),
    e('inseminacion', '2025-03-01', 'Inseminada', 's2'), e('diagnostico', '2025-04-10', 'Vacía', 'd2', 's2'),
    e('inseminacion', '2025-05-01', 'Inseminada', 's3'), e('diagnostico', '2025-06-10', 'Vacía', 'd3', 's3'),
    e('inseminacion', '2026-03-01', 'Inseminada', 's4'), e('diagnostico', '2026-04-10', 'Preñada', 'd4', 's4'),
  ];
  const info = infertilidad(evs, new Map(), [], HOY);
  assert.equal(info.get('v')!.racha.length, 0, 'la preñez corta la racha');
  const c = candidatasAutomaticas(info, () => true);
  assert.equal(c.length, 1);
  assert.match(c[0].motivo, /3 servicios seguidos sin ternero/);
  // nació el ternero de esa preñez: ya no es candidata
  const info2 = infertilidad(evs, new Map([['v', ['2026-12-08']]]), [], '2026-12-20');
  assert.equal(candidatasAutomaticas(info2, () => true).length, 0);
});

test('refugadas desde una fecha: motivo, IATF o FIV, sin preñadas, una por día y lo que pasó después', () => {
  const evs = [
    ev('a', 'protocolo', '2026-10-20', 'Refugada', 'IATF N.º 10', '', 'Grupo 1 · Calificación: Refugo · Motivo: Metritis'),
    ev('a', 'calificacion', '2026-10-20', 'Refugada', 'Día 0 IATF', '', 'Calificación: Refugo · Motivo: Metritis'),
    ev('a', 'protocolo', '2026-11-05', 'Trabajada', 'FIV N.º 9'),
    ev('b', 'protocolo', '2026-10-21', 'Refugada', 'FIV N.º 9', '', 'Calificación: Refugo · Motivo: Cérvix torcido'),
    ev('c', 'protocolo', '2026-10-21', 'Refugada', 'FIV N.º 9', '', 'Calificación: Preñada'), // refugada por preñez: no
    ev('d', 'protocolo', '2026-10-21', 'Refugada', 'FIV N.º 9', '', 'Calificación: Refugo · Motivo: Anestro profundo'), // hoy preñada: no
    ev('e', 'protocolo', '2026-08-01', 'Refugada', 'IATF N.º 6', '', 'Motivo: Metritis'), // antes de la fecha
    ev('f', 'protocolo', '2026-11-09', 'Vino sin aplicar', 'FIV N.º 9', 'FIV N.º 9 · Transferencia', 'Motivo: Sin cuerpo lúteo'),
    ev('g', 'protocolo', '2026-10-22', 'Trabajada', 'IATF N.º 10'),
  ];
  const r = refugadasDesde(evs, '2026-09-01', { activo: () => true, prenada: (id) => id === 'd' });
  assert.deepEqual(r.map((x) => [x.animalId, x.tipo, x.etapa, x.motivo]), [
    ['f', 'FIV', 'Transferencia', 'Sin cuerpo lúteo'],
    ['b', 'FIV', 'Día 0', 'Cérvix torcido'],
    ['a', 'IATF', 'Día 0', 'Metritis'],
  ]);
  assert.equal(r.find((x) => x.animalId === 'a')!.despues, 'Entró a FIV N.º 9 el 05/11/2026');
  assert.equal(tipoProtocolo('Transferencia de embriones'), 'FIV');
  assert.equal(tipoProtocolo('Programa 3', new Map([['Programa 3', 'IATF']])), 'IATF');
});

test('torillos: activos con categoría Torillo', () => {
  assert.ok(esTorillo({ categoria: 'Torillo', estado: 'Activo' }));
  assert.ok(!esTorillo({ categoria: 'Toro', estado: 'Activo' }));
  assert.ok(!esTorillo({ categoria: 'Torillo', estado: 'Vendido' }));
});
