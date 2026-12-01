import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AnimalAso, EventoAso } from '../src/asocebu.ts';
import {
  agruparNacimientos, agruparServicios, calificarDonantes, enHojas, enlazarAdultas, estadoDelArchivo, estadosActuales, leerAdultasAsocebu, nacimientosParaCdn, nombreRepetido, plazoComunicacion, plazoDe, toroDeComunicacion,
  razaAsocebu, serviciosParaCds, serviciosSinToro, siguienteNumero, tieneRegistro, proponerRgns, siguienteRgn, rgnRepetidos, leerRgn, servicioDelTernero,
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
  const t4 = A({ id: 't4', eid: '982000456570504', categoria: 'Lactante', madreEid: '982000456570441', padre: '', nacimiento: '2026-03-01' });
  const todos = [madre, donante, receptora, t1, t2, t3, t4];
  const ev = [E({ id: 's1', animalId: 'm', fecha: '2026-03-19', toro: 'Carcaza', programa: 'IATF N.º 4' })];
  const n = nacimientosParaCdn(todos, ev, indiceFamilia(todos), () => '', new Set(), new Set());
  // t3: madre comercial (sin registro) → no va; t4: sin padre conocido → no va (25/11/2026); la receptora, últimos 4 del chip
  assert.deepEqual(n.map((x) => [x.animalId, x.metodo, x.madreRgd, x.receptoraTxt, x.trabajo, x.problemas.join()]).sort(), [['t1', 'IA', 'REI-77', '', 'IATF N.º 4', ''], ['t2', 'FIV', 'AFSA-121', '0443', '', '']]);
  assert.equal(n.find((x) => x.animalId === 't1')!.claveServicio, 'CDS|IA|982000456570441|2026-03-19');
  const g = agruparNacimientos(n, '2027-01-02');
  assert.deepEqual(g.map((x) => [x.raza, x.metodo, x.filas.length, x.plazo.vence]).sort(), [['Gyr', 'FIV', 1, '2026-11-15'], ['Nelore', 'IA', 1, '2027-02-11']]);
  assert.equal(nacimientosParaCdn(todos, ev, indiceFamilia(todos), () => '', new Set(), new Set(['t1', 't2', 't4'])).length, 0, 'los que ya están en el archivo de ASOCEBÚ no salen');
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

// ---------------------------------------------------------------- marcadas, revisión en bloque y manga
import { esMarcada, revisionEnBloque, situacionAsocebu, tituloMarcada, ETAPA_MARCA, ETAPA_ARETE } from '../src/asocebu.ts';
import type { EstadoRegistro } from '../src/asocebu.ts';

const Es = (x: Partial<EstadoRegistro>): EstadoRegistro => ({ animalId: 'a', etapa: 'RGN', estado: '', motivo: '', fecha: null, adn: '', observacion: '', origen: '', creadoEn: '2026-10-01 10:00:00', ...x });

test('una comunicación marcada como enviada no arma documento y solo cuenta en la numeración si tiene N.º', () => {
  assert.equal(esMarcada({ datos: { marcada: true } }), true);
  assert.equal(esMarcada({ datos: {} }), false);
  const docs = [
    { tipo: 'CDS', metodo: 'IA', raza: 'Nelore', numero: null },
    { tipo: 'CDS', metodo: 'IA', raza: 'Nelore', numero: 41 },
  ];
  assert.equal(siguienteNumero(docs, 'CDS', 'IA', 'Nelore'), 42);
  assert.equal(siguienteNumero([docs[0]], 'CDS', 'IA', 'Nelore'), null);
  assert.equal(tituloMarcada('CDS', 'IA', 'Nelore', 'Carcaza · marzo 2026', 12, null), 'Marcada como enviada · CDS IA · Nelore · Carcaza · marzo 2026 (12)');
  assert.equal(tituloMarcada('CDN', 'FIV', 'Gyr', '', 3, 7), 'Marcada como enviada · CDN FIV N.º 7 · Gyr (3)');
});

test('la revisión en bloque salta a quienes ya tienen ese estado y no repite', () => {
  const act = estadosActuales([Es({ animalId: 'a', estado: 'Aceptado' }), Es({ animalId: 'b', estado: 'Pendiente' })]);
  const r = revisionEnBloque(['a', 'b', 'c', 'b'], 'RGN', 'Aceptado', act);
  assert.deepEqual(r.cambian, ['b', 'c']);
  assert.deepEqual(r.yaEstaban, ['a']);
});

test('la manga de ASOCEBÚ muestra lo que le falta a cada animal', () => {
  const vaca = { raza: 'Nelore', categoria: 'Multípara', rgn: 'REI 120', rgd: '', la: '', areteA: '' };
  // con RGN y adulta: le toca la inspección para RGD y la muestra de ADN
  let s = situacionAsocebu(vaca, []);
  assert.deepEqual(s.pendientes.map((p) => p.k), ['INSPECCION', 'ADN']);
  // RGD pendiente con motivo y ADN ya tomado
  s = situacionAsocebu(vaca, [Es({ etapa: 'RGD', estado: 'Pendiente', motivo: 'hernia umbilical' }), Es({ etapa: 'RGD', adn: 'Sí', creadoEn: '2026-10-02 10:00:00' })]);
  assert.deepEqual(s.pendientes.map((p) => p.texto), ['Inspección RGD pendiente (hernia umbilical)']);
  // RGD aceptado: falta la marca de fuego; con la marca, nada
  s = situacionAsocebu(vaca, [Es({ etapa: 'RGD', estado: 'Aceptado' })]);
  assert.deepEqual(s.pendientes.map((p) => p.k), ['MARCA']);
  s = situacionAsocebu(vaca, [Es({ etapa: 'RGD', estado: 'Aceptado' }), Es({ etapa: ETAPA_MARCA, estado: 'Hecha' })]);
  assert.equal(s.pendientes.length, 0);
  assert.equal(s.marca, true);
  // aceptado en la hoja de adultas del Excel: la marca ya está hecha
  assert.equal(situacionAsocebu(vaca, [Es({ etapa: 'RGD', estado: 'Aceptado', origen: 'Excel · TRABAJOS_DONANTES · ASOCEBÚ fila 3' })]).pendientes.length, 0);
  // Girolando sin arete ASOCEBÚ; con el arete anotado en la manga ya no falta
  const giro = { ...vaca, raza: 'Girolando 3/4', categoria: 'Lactante', rgn: 'REIG 5' };
  assert.deepEqual(situacionAsocebu(giro, [Es({ estado: 'Pendiente' })]).pendientes.map((p) => p.k), ['RGN', 'ADN', 'ARETE']);
  assert.equal(situacionAsocebu(giro, [Es({ estado: 'Aceptado' }), Es({ etapa: ETAPA_ARETE, observacion: '1234-A' })]).arete, '1234-A');
  // descartado: no se le pide nada; sin registro ni revisiones: ajeno
  assert.equal(situacionAsocebu(vaca, [Es({ etapa: 'RGD', estado: 'Descartado' })]).pendientes.length, 0);
  assert.equal(situacionAsocebu({ ...vaca, rgn: '' }, []).ajeno, true);
});

test('CDN: los 14 terneros de una IATF quedan todos (ninguno se pierde sin aviso)', () => {
  const madres = Array.from({ length: 14 }, (_, i) => A({ id: 'm' + i, eid: '9820004565710' + String(10 + i), la: 'AF-' + (2200 + i), tipoRegistro: 'L.A.' }));
  // otra adulta con los mismos últimos 4 del chip que la madre 0 (madre ambigua), sin servicio en esa fecha
  const gemela = A({ id: 'g', eid: '982000999991010', la: 'AF-9999', tipoRegistro: 'L.A.' });
  const ev = madres.map((m, i) => E({ id: 's' + i, animalId: m.id, fecha: '2025-11-03', toro: i % 2 ? 'Delta EAO' : 'El Criador / Delta EAO', programa: 'IATF N.º 2 (2026)' }));
  const nac = (i: number) => (i === 7 ? '2026-07-20' : i === 8 ? '2026-08-30' : '2026-08-12'); // 7 prematuro (259 días), 8 tardío (300)
  const terneros = madres.map((m, i) => A({
    id: 't' + i, eid: '9820004565720' + String(10 + i), categoria: 'Lactante', sexo: i % 2 ? 'Macho' : 'Hembra', nacimiento: nac(i),
    madreEid: i === 0 ? '1010' : m.eid, padre: i === 3 ? '' : i % 2 ? 'Delta EAO' : 'El Criador / Delta EAO', raza: i === 5 ? 'Pendiente' : 'Nelore',
    estado: i === 9 ? 'Muerto' : 'Activo',
  }));
  terneros[12] = { ...terneros[12], madreEid: '982000000000000' }; // madre que no está en la base
  const todos = [...madres, gemela, ...terneros];
  const n = nacimientosParaCdn(todos, ev, indiceFamilia(todos), () => '', new Set(), new Set(), '2026-10-25');
  assert.equal(n.length, 14, 'los 14 terneros están');
  const p = new Map(n.map((x) => [x.animalId, x.problemas.join(' · ')]));
  assert.equal(p.get('t0'), '', 'madre ambigua por los últimos 4: se resuelve con el servicio');
  assert.equal(p.get('t3'), '', 'sin padre en el inventario: el toro del servicio de su madre');
  assert.equal(n.find((x) => x.animalId === 't3')!.padre, 'Delta EAO');
  assert.equal(p.get('t5'), 'Raza pendiente');
  assert.match(p.get('t9')!, /murió/);
  assert.match(p.get('t12')!, /no se encontró la madre \(chip 982000000000000\)/);
  const g = agruparNacimientos(n, '2026-10-25');
  const iatf = g.find((x) => x.trabajo === 'IATF N.º 2 (2026)')!;
  assert.equal(iatf.filas.length, 14, 'el prematuro, el tardío y el de madre no encontrada van con su camada');
  assert.equal(n.find((x) => x.animalId === 't1')!.padre, 'Delta EAO');
  // sin hoy: también los viejos; con hoy, solo los últimos 12 meses
  assert.equal(nacimientosParaCdn(todos, ev, indiceFamilia(todos), () => '', new Set(), new Set(), '2027-12-01').length, 0);
});

test('RGN correlativos por serie (REI, REIG, REIL independientes)', () => {
  assert.deepEqual(leerRgn('REIL-036'), { prefijo: 'REIL', n: 36, cifras: 3 });
  assert.equal(leerRgn('REI-A-9'), null, 'un RGD no es RGN');
  assert.equal(siguienteRgn('REIL', ['REIL-036', 'REIL-104', 'REIG-500', 'REI-A-9']), 'REIL-105');
  assert.equal(siguienteRgn('REI', ['REIL-036']), null);
  const filas = [{ clave: 'a', raza: 'Nelore' }, { clave: 'b', raza: 'Girolando' }, { clave: 'c', raza: 'Nelore' }, { clave: 'd', raza: 'Girolando' }, { clave: 'e', raza: 'Gyr' }];
  const p = proponerRgns(filas, { a: 'REI-200' }, ['REIL-104', 'REIG-31']);
  assert.deepEqual(p, { a: 'REI-200', b: 'REIL-105', c: 'REI-201', d: 'REIL-106', e: 'REIG-32' }, 'con las cifras del ejemplo (REIG-31 → REIG-32)');
  const p2 = proponerRgns(filas, { a: 'REI-200', d: 'REIL-300' }, ['REIL-104', 'REIG-31']);
  assert.equal(p2.d, 'REIL-300');
  assert.equal(p2.b, 'REIL-105');
  const rep = rgnRepetidos({ a: 'REI-200', c: 'rei 200', e: 'REIG-031' }, new Map([['REIG-31', 'la vaca …1234']]));
  assert.deepEqual(rep, { a: 'repetido en esta lista', c: 'repetido en esta lista', e: 'ya lo tiene la vaca …1234' });
  assert.equal(servicioDelTernero([{ fecha: '2025-11-03' }, { fecha: '2025-12-20' }], '2026-08-12')!.fecha, '2025-11-03');
});

test('CDS de una IATF en varios grupos (v0.9.22): una fila por vaca con su fecha, un documento por toro y fecha (v0.9.28)', () => {
  const vs = ['a', 'b', 'c', 'd'].map((x, i) => A({ id: x, eid: `98200045657000${i}`, rgd: `REI-${i}`, tipoRegistro: 'Tradicional' }));
  const ev = [
    E({ id: 'manga-1', animalId: 'a', fecha: '2026-10-29', toro: 'Carcaza', programa: 'IATF N.º 8' }), // grupo 1
    E({ id: 'manga-2', animalId: 'b', fecha: '2026-10-30', toro: 'Carcaza', programa: 'IATF N.º 8' }), // grupo 2
    E({ id: 'x2', animalId: 'b', fecha: '2026-10-30', toro: 'Carcaza', programa: 'IATF N.º 8 (Excel)' }), // lo mismo en el Excel
    E({ id: 'manga-3', animalId: 'c', fecha: '2026-11-02', toro: 'Carcaza', programa: 'IATF N.º 8' }), // grupo 3, otro mes
    E({ id: 'manga-4', animalId: 'd', fecha: '2026-10-29', toro: '', programa: 'IATF N.º 8' }), // sin toro anotado
  ];
  const s = serviciosParaCds(vs, ev, () => 'REI-1', new Set());
  assert.deepEqual(s.map((x) => [x.animalId, x.fecha]), [['a', '2026-10-29'], ['b', '2026-10-30'], ['c', '2026-11-02']], 'cada vaca una vez, con su fecha');
  const g = agruparServicios(s, '2026-11-03');
  assert.deepEqual(g.map((x) => [x.mes, x.filas.length, x.desde]).sort(), [['2026-10', 1, '2026-10-29'], ['2026-10', 1, '2026-10-30'], ['2026-11', 1, '2026-11-02']]);
  assert.deepEqual(serviciosSinToro(vs, ev), [{ animalId: 'd', fecha: '2026-10-29', programa: 'IATF N.º 8' }]);
});

test('CDS de IA: una por fecha de servicio y un solo grupo por toro aunque venga «(sin RGD)» (v0.9.28)', () => {
  const v5 = A({ id: 'v5', eid: '982000456570499', rgd: 'REI-9', tipoRegistro: 'Tradicional' });
  const ev = [
    E({ id: 'a', animalId: 'v1', fecha: '2026-10-29', toro: 'Jambu FIV da Garoupa' }),
    E({ id: 'b', animalId: 'v5', fecha: '2026-10-29', toro: 'Jambu FIV da Garoupa (sin RGD)' }),
    E({ id: 'c', animalId: 'v1', fecha: '2026-10-30', toro: 'JAMBU FIV DA GAROUPA' }),
  ];
  const rgd = (t: string) => (t.toUpperCase().startsWith('JAMBU') && !t.includes('(') ? 'AGJZ-878' : '');
  const s = serviciosParaCds([...animales, v5], ev, rgd, new Set(), {}, () => 'Jambu FIV da Garoupa');
  assert.deepEqual(s.map((x) => [x.toro, x.toroRgd]), [['Jambu FIV da Garoupa', 'AGJZ-878'], ['Jambu FIV da Garoupa', 'AGJZ-878'], ['Jambu FIV da Garoupa', 'AGJZ-878']]);
  const g = agruparServicios(s, '2026-11-01');
  assert.deepEqual(g.map((x) => [x.fecha, x.filas.length, x.toroRgd]), [['2026-10-29', 2, 'AGJZ-878'], ['2026-10-30', 1, 'AGJZ-878']]);
});

test('25/11/2026: la CDS FIV sale de las transferencias (por trabajo y raza del embrión) y la CDN encuentra su N.º', async () => {
  const { transferenciasParaCds, cdsDeNacimiento } = await import('../src/asocebu.ts');
  const an = (id: string, eid: string, raza: string, rgd = '') => ({ id, eid, eid4: '', ternero: '', lomo: '', rgd, la: '', rgn: rgd, areteA: '', tipoRegistro: '', raza, sexo: 'Hembra', categoria: 'Multípara', estado: 'Activo', padre: '', donante: '', madreEid: '', madreLid: '', nacimiento: null, nombre: '' });
  const animales = [an('d', '982000000000001', 'Nelore', 'SAUS-M143'), an('r1', '982000000000011', 'Gyr'), an('r2', '982000000000012', 'Gyr'), an('r3', '982000000000013', 'Gyr')];
  const te = (id: string, animalId: string, fecha: string, toro: string, donante = 'SAUS-M143') => ({ id, animalId, tipo: 'transferencia', fecha, titulo: '', resultado: 'Transferida', toro, donante, programa: 'FIV N°9 (GENEVITRO)', vieneDe: null });
  const ev = [te('1', 'r1', '2026-11-21', 'El Criador'), te('2', 'r2', '2026-11-21', 'EL CRIADOR (RGD X-1)'), te('3', 'r3', '2026-11-21', ''), te('1b', 'r1', '2026-11-21', 'El Criador')];
  const g = transferenciasParaCds(animales as never, ev, new Set(), '2026-11-25', () => 'Nelore');
  assert.equal(g.length, 1);
  assert.equal(g[0].raza, 'Nelore', 'la raza del embrión es la de la donante, no la de la receptora');
  assert.deepEqual(g[0].pares.map((p) => [p.donante, p.toro, p.receptoras.length]), [['SAUS-M143', 'El Criador', 2], ['SAUS-M143', '', 1]]);
  assert.equal(g[0].sinToro, 1);
  const claves = g[0].pares.flatMap((p) => p.receptoras.map((r) => r.clave));
  assert.equal(transferenciasParaCds(animales as never, ev, new Set(claves), '2026-11-25', () => 'Nelore').length, 0, 'ya comunicada');
  // 01/12/2026: la raza del embrión es la del toro × la donante; sin la raza del toro no se asume nada
  const sinRaza = transferenciasParaCds(animales as never, ev, new Set(), '2026-11-25');
  assert.deepEqual(sinRaza.map((x) => x.raza), ['Por definir']);
  assert.match(sinRaza[0].faltan!.join(' · '), /Falta la raza del toro El Criador/);
  const gyr = [an('dg', '982000000000002', 'Gyr', 'REIG-1'), ...animales];
  const ev2 = [te('5', 'r1', '2026-11-21', 'HOLSTEIN X', 'REIG-1'), te('6', 'r2', '2026-11-21', 'GYR Y', 'REIG-1')];
  const g2 = transferenciasParaCds(gyr as never, ev2, new Set(), '2026-11-25', (t) => (t.startsWith('HOLSTEIN') ? 'Holstein' : 'Gyr'));
  assert.deepEqual(g2.map((x) => [x.raza, x.pares.map((p) => p.toro).join()]).sort(), [['Girolando', 'HOLSTEIN X'], ['Gyr', 'GYR Y']]);
  assert.equal(cdsDeNacimiento('CDS|FIV|982000000000011|2026-11-21', [{ tipo: 'CDS', metodo: 'FIV', raza: 'Nelore', numero: 4, claves } as never]), 'FIV-4');
});

test('25/11/2026: padre o madre «PENDIENTE» / «DESCONOCIDO» = no se sabe: no va a la CDN', async () => {
  const { nacimientosParaCdn, sinDato } = await import('../src/asocebu.ts');
  assert.equal(sinDato(' Pendiente '), '');
  assert.equal(sinDato('DESCONOCIDO'), '');
  assert.equal(sinDato('S/D'), '');
  assert.equal(sinDato('Mayo'), 'Mayo');
  const madre = A({ id: 'm', eid: '982000456570441', rgd: 'GRAH-801', raza: 'Girolando', tipoRegistro: 'Tradicional' });
  const t1 = A({ id: 't1', eid: '982000456570601', categoria: 'Lactante', raza: 'Girolando', madreEid: '982000456570441', padre: 'PENDIENTE', nacimiento: '2026-08-18' });
  const t2 = A({ id: 't2', eid: '982000456570602', categoria: 'Lactante', raza: 'Girolando', madreEid: 'PENDIENTE', padre: 'PENDIENTE', nacimiento: '2026-08-18' });
  const t3 = A({ id: 't3', eid: '982000456570603', categoria: 'Lactante', raza: 'Girolando', madreEid: 'PENDIENTE', padre: 'Mayo', nacimiento: '2026-08-18' });
  const todos = [madre, t1, t2, t3];
  const fuera: string[] = [];
  const n = nacimientosParaCdn(todos, [], indiceFamilia(todos), () => '', new Set(), new Set(), undefined, (id, m) => fuera.push(`${id}: ${m}`));
  assert.deepEqual(n.map((x) => x.animalId), []);
  assert.deepEqual(fuera.sort(), ['t1: toro desconocido (sin padre no se presenta a ASOCEBÚ)', 't2: madre desconocida (sin madre no se presenta a ASOCEBÚ)', 't3: madre desconocida (sin madre no se presenta a ASOCEBÚ)']);
});

test('25/11/2026: dos crías de la misma receptora a una semana: se avisa; la de receptora sin donante no va y dice qué falta', async () => {
  const { nacimientosParaCdn } = await import('../src/asocebu.ts');
  const donante = A({ id: 'd', eid: '982000456570442', rgd: 'SAUS-K007', raza: 'Nelore', tipoRegistro: 'Tradicional' });
  const rec = A({ id: 'r', eid: '982000456570955', lomo: '564', raza: 'Criolla' });
  const t319 = A({ id: 't319', ternero: '319', eid: '', categoria: 'Lactante', raza: 'Gyr', madreEid: '982000456570955', padre: '', nacimiento: '2026-11-06' });
  const t331 = A({ id: 't331', ternero: '331', eid: '', categoria: 'Lactante', raza: 'Nelore', madreEid: '982000456570955', donante: 'SAUS-K007', padre: 'El Criador', nacimiento: '2026-11-13' });
  const todos = [donante, rec, t319, t331];
  const ev = [E({ id: 's', animalId: 'r', tipo: 'transferencia', fecha: '2026-02-01', toro: 'El Criador', donante: 'SAUS-K007', programa: 'FIV N.º 6 (2026)' })];
  const fuera: string[] = [];
  const n = nacimientosParaCdn(todos, ev, indiceFamilia(todos), () => '', new Set(), new Set(), undefined, (id, m) => fuera.push(`${id}: ${m}`));
  assert.deepEqual(n.map((x) => [x.animalId, x.problemas.join()]), [['t331', 'su madre también parió al ternero 319 el 06/11/2026: revisa cuál es la madre de cada uno']]);
  assert.match(fuera[0], /^t319: falta la donante: su madre …0955 es receptora/);
});

test('25/11/2026: en FIV va el registro de la donante aunque la receptora sea L.A.; en IATF el de la madre', async () => {
  const { nacimientosParaCdn } = await import('../src/asocebu.ts');
  const donante = A({ id: 'd', eid: '982000456570442', rgd: 'REIG-900', rgn: 'REIG-900', raza: 'Gyr', tipoRegistro: 'Tradicional' });
  const rec = A({ id: 'r', eid: '982000456571111', la: 'LA-55', raza: 'Gyr' });
  const vaca = A({ id: 'v', eid: '982000456572222', la: 'LA-77', raza: 'Gyr' });
  const tf = A({ id: 'tf', ternero: '400', eid: '', categoria: 'Lactante', raza: 'Gyr', madreEid: '982000456571111', padre: 'Koringa', nacimiento: '2026-11-10' });
  const ti = A({ id: 'ti', ternero: '401', eid: '', categoria: 'Lactante', raza: 'Gyr', madreEid: '982000456572222', padre: 'Koringa', nacimiento: '2026-11-10' });
  const todos = [donante, rec, vaca, tf, ti];
  const ev = [
    E({ id: 's1', animalId: 'r', tipo: 'transferencia', fecha: '2026-02-01', toro: 'Koringa', donante: 'REIG-900', programa: 'FIV N.º 6' }),
    E({ id: 's2', animalId: 'v', tipo: 'inseminacion', fecha: '2026-01-25', toro: 'Koringa', programa: 'IATF N.º 3' }),
  ];
  const n = nacimientosParaCdn(todos, ev, indiceFamilia(todos), () => '', new Set(), new Set());
  const f = new Map(n.map((x) => [x.animalId, x]));
  assert.equal(f.get('tf')!.madreId, 'd');
  assert.equal(f.get('tf')!.metodo, 'FIV');
  assert.equal(f.get('tf')!.receptoraTxt, '1111');
  assert.equal(f.get('ti')!.madreId, 'v');
  assert.equal(f.get('ti')!.receptoraTxt, '');
});
