import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AnimalAso, EventoAso } from '../src/asocebu.ts';
import {
  agruparNacimientos, agruparServicios, calificarDonantes, enHojas, enlazarAdultas, estadoDelArchivo, estadosActuales, leerAdultasAsocebu, nacimientosParaCdn, nombreRepetido, plazoComunicacion, plazoDe, toroDeComunicacion,
  razaAsocebu, serviciosParaCds, siguienteNumero, tieneRegistro,
} from '../src/asocebu.ts';
import { indiceFamilia } from '../src/familia.ts';

const base: AnimalAso = {
  id: '', eid: '', eid4: '', lomo: '', ternero: '', rgn: '', rgd: '', la: '', areteA: '', tipoRegistro: 'Sin registro', raza: 'Nelore', sexo: 'Hembra', estado: 'Activo',
  categoria: 'Multípara', nacimiento: null, padre: '', donante: '', lote: '', madreEid: '', madreLid: '',
};
const A = (x: Partial<AnimalAso>): AnimalAso => ({ ...base, ...x });
const E = (x: Partial<EventoAso>): EventoAso => ({ id: '', animalId: '', tipo: 'inseminacion', fecha: null, titulo: 'IATF', resultado: '', toro: '', donante: '', programa: '', vieneDe: null, ...x });

const la = A({ id: 'v1', eid: '982000456570419', la: 'AF-2226', tipoRegistro: 'L.A.' });
const sinReg = A({ id: 'v2', eid: '982000456570427' });
const holstein = A({ id: 'v3', eid: '982000456571111', raza: 'Holstein', tipoRegistro: 'Holstein (ASOCRALE)', rgd: 'ASO-1' });
const criolla = A({ id: 'v4', eid: '982000456571112', raza: 'Criolla', la: 'X-1' });
const animales = [la, sinReg, holstein, criolla];
const eventos = [
  E({ id: 'e1', animalId: 'v1', fecha: '2026-03-19', toro: 'Carcaza', programa: 'IATF N.º 4' }),
  E({ id: 'e2', animalId: 'v2', fecha: '2026-03-19', toro: 'Carcaza' }),
  E({ id: 'e3', animalId: 'v3', fecha: '2026-03-20', toro: 'Bartolomeu' }),
  E({ id: 'e4', animalId: 'v4', fecha: '2026-03-20', toro: 'Bartolomeu' }),
  E({ id: 'e5', animalId: 'v1', fecha: '2026-04-25', toro: '' }),
  E({ id: 'd1', animalId: 'v1', tipo: 'diagnostico', fecha: '2026-04-30', resultado: 'Vacía', vieneDe: 'e1' }),
];

test('registro y raza del documento', () => {
  assert.equal(tieneRegistro(la), true);
  assert.equal(tieneRegistro(sinReg), false);
  assert.equal(tieneRegistro(A({ areteA: '1234-A' })), true);
  assert.deepEqual(['Nelore', 'Gyr', 'Holstein', 'Criolla de Gyr', 'Criolla'].map(razaAsocebu), ['Nelore', 'Gyr', 'Girolando', 'Gyr', '']);
});

test('CDS: solo matriz con registro y toro conocido, aunque haya salido vacía; lo comunicado ya no sale', () => {
  const s = serviciosParaCds(animales, eventos, (t) => (t === 'Carcaza' ? 'REI-1' : ''), new Set());
  assert.deepEqual(s.map((x) => [x.animalId, x.raza, x.toroRgd, x.diagnostico]), [['v1', 'Nelore', 'REI-1', 'Vacía'], ['v3', 'Girolando', '', '']]);
  const otra = serviciosParaCds(animales, eventos, () => '', new Set([s[0].clave]));
  assert.deepEqual(otra.map((x) => x.animalId), ['v3']);
  const g = agruparServicios(s, '2026-03-30');
  assert.equal(g.length, 2);
  assert.deepEqual([g[0].plazo.vence, g[0].plazo.estado, g[0].plazo.dias, g[0].plazo.plazo], ['2026-04-03', 'por vencer', 4, 15], 'servicio: 15 días');
  assert.equal(plazoDe('2026-03-19', '2026-06-01').estado, 'vencido');
  assert.deepEqual([plazoComunicacion('CDN', '2026-03-19', '2026-04-25').vence, plazoComunicacion('CDN', '2026-03-19', '2026-04-25').estado], ['2026-05-03', 'por vencer'], 'nacimiento: 45 días');
});

test('servicio con dos toros juntos: Carcaza manda; si no, elige el dueño', () => {
  assert.deepEqual(toroDeComunicacion('El Criador / Carcaza'), { toro: 'Carcaza', dosToros: [] });
  assert.deepEqual(toroDeComunicacion('Mr. Carcaza/El Criador'), { toro: 'Mr. Carcaza', dosToros: [] });
  assert.deepEqual(toroDeComunicacion('Delta EAO / Hungaro'), { toro: 'Delta EAO / Hungaro', dosToros: ['Delta EAO', 'Hungaro'] });
  assert.deepEqual(toroDeComunicacion('Delta EAO / Hungaro', 'hungaro'), { toro: 'Hungaro', dosToros: [] });
  assert.deepEqual(toroDeComunicacion('Bartolomeu'), { toro: 'Bartolomeu', dosToros: [] });
  const ev2 = [E({ id: 'x1', animalId: 'v1', fecha: '2026-03-19', toro: 'El Criador / Carcaza' }), E({ id: 'x2', animalId: 'v3', fecha: '2026-03-19', toro: 'Delta EAO / Hungaro' })];
  const s = serviciosParaCds(animales, ev2, (t) => (t === 'Carcaza' ? 'REI-1' : ''), new Set());
  assert.deepEqual(s.map((x) => [x.toro, x.toroRgd, x.dosToros.length, x.toroExcel]), [['Carcaza', 'REI-1', 0, 'El Criador / Carcaza'], ['Delta EAO / Hungaro', '', 2, 'Delta EAO / Hungaro']]);
  const g = agruparServicios(s, '2026-03-20');
  assert.deepEqual(g.map((x) => x.dosToros.length).sort(), [0, 2]);
  const elegido = serviciosParaCds(animales, ev2, () => '', new Set(), { 'DELTA EAO / HUNGARO': 'Hungaro' });
  assert.equal(elegido[1].toro, 'Hungaro');
});

test('CDN: padre y madre con registro (en FIV, la donante); camada y plazo desde el primer ternero', () => {
  const madre = A({ id: 'm', eid: '982000456570441', rgd: 'REI-77', tipoRegistro: 'Tradicional' });
  const donante = A({ id: 'd', eid: '982000456570442', rgd: 'AFSA-121', raza: 'Gyr', tipoRegistro: 'Tradicional' });
  const receptora = A({ id: 'r', eid: '982000456570443', lomo: '300' });
  const t1 = A({ id: 't1', eid: '982000456570501', categoria: 'Lactante', sexo: 'Macho', madreEid: '982000456570441', padre: 'Carcaza', nacimiento: '2026-12-28' });
  const t2 = A({ id: 't2', eid: '982000456570502', categoria: 'Lactante', raza: 'Gyr', madreEid: '982000456570443', donante: 'AFSA-121', padre: 'Bartolomeu', nacimiento: '2026-10-01' });
  const t3 = A({ id: 't3', eid: '982000456570503', categoria: 'Lactante', madreEid: '982000456570443', padre: 'Carcaza', nacimiento: '2026-10-01' });
  const t4 = A({ id: 't4', eid: '982000456570504', categoria: 'Lactante', madreEid: '982000456570441', padre: '', nacimiento: '2026-10-01' });
  const todos = [madre, donante, receptora, t1, t2, t3, t4];
  const ev = [E({ id: 's1', animalId: 'm', fecha: '2026-03-19', toro: 'Carcaza', programa: 'IATF N.º 4' })];
  const n = nacimientosParaCdn(todos, ev, indiceFamilia(todos), () => '', new Set(), new Set());
  assert.deepEqual(n.map((x) => [x.animalId, x.metodo, x.madreRgd, x.receptoraTxt, x.trabajo]).sort(), [['t1', 'IA', 'REI-77', '', 'IATF N.º 4'], ['t2', 'FIV', 'AFSA-121', '300', '']]);
  assert.equal(n.find((x) => x.animalId === 't1')!.claveServicio, 'CDS|IA|982000456570441|2026-03-19');
  const g = agruparNacimientos(n, '2027-01-02');
  assert.deepEqual(g.map((x) => [x.raza, x.metodo, x.filas.length, x.plazo.vence]).sort(), [['Gyr', 'FIV', 1, '2026-11-15'], ['Nelore', 'IA', 1, '2027-02-11']]);
  assert.equal(nacimientosParaCdn(todos, ev, indiceFamilia(todos), () => '', new Set(), new Set(['t1', 't2'])).length, 0, 'los que ya están en el archivo de ASOCEBÚ no salen');
});

test('numeración, hojas y nombres', () => {
  const docs = [{ tipo: 'CDS', metodo: 'IA', raza: 'Nelore', numero: 15 }, { tipo: 'CDS', metodo: 'IA', raza: 'Nelore', numero: 16 }, { tipo: 'CDS', metodo: 'IA', raza: 'Gyr', numero: 3 }];
  assert.equal(siguienteNumero(docs, 'CDS', 'IA', 'Nelore'), 17);
  assert.equal(siguienteNumero(docs, 'CDS', 'MN', 'Nelore'), null, 'el primero lo escribe el dueño');
  assert.deepEqual(enHojas([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.equal(nombreRepetido(' reino  tsunami', ['REINO TSUNAMI']), true);
  assert.equal(nombreRepetido('Reino Sol', ['REINO TSUNAMI']), false);
});

test('estado por etapa: el último vale; del archivo de terneros', () => {
  const e = (fecha: string, etapa: string, estado: string, creadoEn = fecha) => ({ animalId: 'a', etapa, estado, motivo: '', fecha, adn: '', observacion: '', origen: '', creadoEn });
  const m = estadosActuales([e('2026-10-01', 'RGN', 'Pendiente'), e('2026-10-20', 'RGN', 'Aceptado'), e('2026-10-21', 'RGD', ''), e('2026-10-05', 'RGD', 'Pendiente')]);
  assert.equal(m.get('a')!.RGN!.estado, 'Aceptado');
  assert.equal(m.get('a')!.RGD!.estado, 'Pendiente', 'una fila sin estado (solo ADN) no cambia el estado');
  assert.deepEqual(['REGISTRADO', 'PENDIENTE', 'DESCARTE', ''].map(estadoDelArchivo), ['Aceptado', 'Pendiente', 'Descartado', 'Pendiente']);
});

test('hoja ASOCEBÚ de adultas: por títulos, sin la información previa; la que no vino no tiene ADN', () => {
  const libro = {
    'OPU Y AC': [['EID', 'DONANTE']],
    'ASOCEBÚ': [
      [null, 'DONANTE'],
      [null, 'EID', 'RGN - RGD', 'INFORMACIÓN PREVIA A REVISIÓN', 'ESTADO DE REGISTRO', 'TOMA DE MUESTRA DE ADN ', 'OBSERVACIÓN'],
      [null, '982 000456571052', 'GRAH-858', '485-A', 'REGISTRADA', 'SI', 'EN ORDEN.'],
      [null, 0, 'AFSA-73', null, 'REGISTRADA', null, 'MUERTA'],
      [null, '82 000456588765', 'SAUS-K007', null, 'LIBRO ABIERTO', 'SI', 'REGISTRADA COMO LIBRO ABIERTO EN FECHA 13/08/2026'],
      [null, '982 000456571311', 'JR-2808', null, 'PENDIENTE LA', null, 'PARA POSIBLE LIBRO ABIERTO FUTURO.'],
      [1, null, 'HGA-3185', null, null, 'SI', '21/10/26'],
      [23, null, null, null, null, 'SI', '21/10/26'],
    ],
  };
  const r = leerAdultasAsocebu(libro)!;
  assert.equal(r.length, 5);
  assert.deepEqual(r.map((x) => [x.chip, x.registro, x.etapa, x.estado, x.adn]), [
    ['982000456571052', 'GRAH-858', 'RGD', 'Aceptado', 'Sí'], ['', 'AFSA-73', 'RGD', 'Aceptado', ''], ['982000456588765', 'SAUS-K007', 'LA', 'Aceptado', 'Sí'],
    ['982000456571311', 'JR-2808', 'LA', 'Pendiente', ''], ['', 'HGA-3185', '', '', 'No'],
  ]);
  assert.equal(r[2].fecha, '2026-08-13');
  assert.match(r[4].observacion, /No vino el 21\/10\/2026/);
  const an = [{ id: 'g', eid: '982000456571052', rgn: '', rgd: '', la: '', areteA: '', estado: 'Activo' }, { id: 'h', eid: '982000449613111', rgn: 'HGA-3185', rgd: 'HGA-3185', la: '', areteA: '', estado: 'Activo' }];
  assert.deepEqual(enlazarAdultas(r, an).map((x) => x.animalId), ['g', null, null, null, 'h']);
});

test('puntaje de donantes: percentiles dentro de la raza, solo con lo que tiene dato', () => {
  const c = calificarDonantes([
    { id: 'a', raza: 'Gyr', viables: [18, 12], transferidos: 10, prenadas: 5, lecheHijas: 12, gananciaHijos: null },
    { id: 'b', raza: 'Gyr', viables: [4], transferidos: 4, prenadas: 1, lecheHijas: null, gananciaHijos: null },
    { id: 'c', raza: 'Nelore', viables: [], transferidos: 0, prenadas: 0, lecheHijas: null, gananciaHijos: null },
  ]);
  const p = new Map(c.map((x) => [x.id, x.puntaje]));
  assert.equal(p.get('a'), 100);
  assert.equal(p.get('b'), 0);
  assert.equal(p.get('c'), null, 'sin datos no hay puntaje');
});
