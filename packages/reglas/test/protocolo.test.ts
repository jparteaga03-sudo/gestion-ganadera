import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { EvProt } from '../src/protocolo.ts';
import {
  PLANTILLAS, claveEtapa, compararDias, diaParaHoy, diasDePlantilla, embudoGrupos, eventosProtocoloManga, grupoDeDetalle, listaDelDia,
  porQueNoEsDelDia, protocoloDesdeExcel, protocolosActivos, situacionesDia0, textoProtocoloActivo,
} from '../src/protocolo.ts';
import type { Pasada } from '../src/jornada.ts';
import type { DiaPlan } from '../src/tipoTrabajo.ts';

const P = 'IATF N.º 8 (2026)';
let n = 0;
const ev = (animal: string, tipo: string, etapa: string, fecha: string, resultado: string, detalle = '', toro = ''): EvProt =>
  ({ id: 'e' + n++, animal, programa: P, tipo, titulo: tipo === 'inseminacion' ? `IATF · toro ${toro}` : `${P} · ${etapa}`, resultado, detalle, fecha, toro, vieneDe: null });

// Excel: grupo 1 (Día 0 19/10: a, b trabajadas, c refugada), grupo 2 (Día 0 20/10: d trabajada; a vino sin aplicar)
const excel: EvProt[] = [
  ev('a', 'protocolo', 'Día 0', '2026-10-19', 'Trabajada', 'Grupo 1 (rojo) · Calificación: Buena · Toro asignado: Tsunami', 'Tsunami'),
  ev('b', 'protocolo', 'Día 0', '2026-10-19', 'Trabajada', 'Grupo 1 (rojo) · Calificación: Regular'),
  ev('c', 'protocolo', 'Día 0', '2026-10-19', 'Refugada', 'Grupo 1 (rojo) · Calificación: Refugo · Motivo: Sin cuerpo lúteo'),
  ev('d', 'protocolo', 'Día 0', '2026-10-20', 'Trabajada', 'Grupo 2 (verde) · Calificación: Buena'),
  ev('a', 'protocolo', 'Día 0', '2026-10-20', 'Vino sin aplicar', 'Grupo 2 (verde) · Vino, pero se trabajó en otro grupo'),
  ev('e', 'protocolo', 'Día 0', '2026-10-20', 'No asistió', 'Grupo 2 (verde)'),
];

test('grupo del detalle', () => {
  assert.equal(grupoDeDetalle('Grupo 1 (rojo) · Calificación: Buena'), 'Grupo 1 (rojo)');
  assert.equal(grupoDeDetalle('Grupo 12'), 'Grupo 12');
  assert.equal(grupoDeDetalle('Calificación: Buena'), '');
});

test('un protocolo del Excel se arma por grupos con los días que faltan', () => {
  const r = protocoloDesdeExcel(P, 'IATF', excel);
  assert.deepEqual(r.protocolo.grupos, [{ nombre: 'Grupo 1 (rojo)', dia0: '2026-10-19' }, { nombre: 'Grupo 2 (verde)', dia0: '2026-10-20' }]);
  assert.deepEqual(r.dias.map((d) => `${d.fecha} ${d.detalle}`), [
    '2026-10-19 Día 0 · Grupo 1 (rojo)', '2026-10-20 Día 0 · Grupo 2 (verde)', '2026-10-27 Día 8 · Grupo 1 (rojo)',
    '2026-10-28 Día 8 · Grupo 2 (verde)', '2026-10-29 IATF (Día 10) · Grupo 1 (rojo)', '2026-10-30 IATF (Día 10) · Grupo 2 (verde)',
  ]);
  assert.equal(r.dias[2].trabajos[0].sub, 'preservicio');
  assert.equal(r.dias[2].trabajos[0].detalle, 'Día 8');
  assert.equal(r.dias[4].trabajos[0].sub, 'inseminacion');
  assert.deepEqual(r.animales.sort(), ['a', 'b', 'c', 'd', 'e']);
  // el de hoy (Día 8 del grupo 1)
  assert.equal(diaParaHoy(r.dias, '2026-10-27')!.detalle, 'Día 8 · Grupo 1 (rojo)');
  const hechos = new Set(['Día 0|Grupo 1 (rojo)', 'Día 0|Grupo 2 (verde)']);
  assert.equal(diaParaHoy(r.dias, '2026-10-26', hechos)!.detalle, 'Día 8 · Grupo 1 (rojo)', 'el próximo');
  assert.equal(diaParaHoy(r.dias, '2026-10-26')!.detalle, 'Día 0 · Grupo 2 (verde)', 'el atrasado sin hacer');
});

test('la lista de cada día y por qué una vaca no es del día', () => {
  const r = protocoloDesdeExcel(P, 'IATF', excel);
  const sit = situacionesDia0(excel, P);
  assert.equal(sit.get('a')!.grupo, 'Grupo 1 (rojo)', 'trabajada manda sobre «vino sin aplicar»');
  const d8g1 = r.dias[2].prot!;
  assert.deepEqual(listaDelDia(d8g1, r.animales, sit).sort(), ['a', 'b']);
  assert.deepEqual(listaDelDia(r.dias[3].prot!, r.animales, sit), ['d']);
  const miembros = new Set(r.animales);
  assert.equal(porQueNoEsDelDia('a', d8g1, miembros, sit, r.dias), '');
  assert.equal(porQueNoEsDelDia('d', d8g1, miembros, sit, r.dias), 'Es del Grupo 2 (verde): su Día 8 es el 28/10/2026');
  assert.equal(porQueNoEsDelDia('c', d8g1, miembros, sit, r.dias), 'Refugada en el Día 0 (Refugo): no sigue en el protocolo');
  assert.equal(porQueNoEsDelDia('e', d8g1, miembros, sit, r.dias), 'No pasó por el Día 0: no entró al protocolo');
  assert.equal(porQueNoEsDelDia('z', d8g1, miembros, sit, r.dias), 'No es de este protocolo');
});

const pasada = (id: string, jornadaId: string, animalId: string, orden: number, d: Partial<Pasada['datos']> = {}): Pasada =>
  ({ id, jornadaId, animalId, hora: '08:0' + orden, orden, datos: { leido: '', por: '', peso: null, cc: null, calif: null, nota: '', noTrab: null, fueraDeLista: false, ...d } });

test('lo de la manga queda en su día y grupo; las que no vinieron, «No asistió» al terminar', () => {
  const r = protocoloDesdeExcel(P, 'IATF', excel);
  const c = { id: 'c1', plan: { dias: r.dias, protocolo: r.protocolo } };
  const j = { id: 'j1', nombre: 'IATF 8 · Día 8 · Grupo 1', fecha: '2026-10-27', estado: 'abierta' as const, campanaId: 'c1', actividades: { protocolo: { campanaId: 'c1', ...r.dias[2].prot! } } };
  const pas = [pasada('p1', 'j1', 'a', 1, { obs: 'PERDIÓ IMPLANTE' }), pasada('p2', 'j1', 'd', 2, { fueraDeLista: true, noTrab: { motivo: 'No es de este grupo' } })];
  const miembros = r.animales.map((a) => ({ campanaId: 'c1', animalId: a }));
  let m = eventosProtocoloManga({ jornadas: [j], pasadas: pas, campanas: [c], miembros, base: excel, hoy: '2026-10-27' });
  assert.equal(m.length, 2, 'abierta: todavía sin «No asistió»');
  assert.equal(m[0].titulo, `${P} · Día 8`);
  assert.equal(m[0].resultado, 'Trabajada');
  assert.equal(m[0].detalle, 'Grupo 1 (rojo) · Observación: PERDIÓ IMPLANTE');
  assert.equal(m[1].resultado, 'Vino sin aplicar');
  m = eventosProtocoloManga({ jornadas: [{ ...j, estado: 'cerrada' }], pasadas: pas, campanas: [c], miembros, base: excel, hoy: '2026-10-27' });
  const na = m.filter((e) => e.resultado === 'No asistió');
  assert.deepEqual(na.map((e) => e.animal), ['b']);
  // comparar los días
  const cols = compararDias(r.dias, [...excel, ...m], '2026-10-27');
  const d0g1 = cols.find((x) => x.clave === 'Día 0|Grupo 1 (rojo)')!;
  assert.equal(d0g1.vinieron, 3); assert.equal(d0g1.trabajadas, 2); assert.equal(d0g1.refugadas, 1);
  assert.deepEqual(d0g1.refugo, { n: 1, pct: 33.3 });
  assert.deepEqual(d0g1.calif, { Buena: 1, Regular: 1, Refugo: 1 });
  const d0g2 = cols.find((x) => x.clave === 'Día 0|Grupo 2 (verde)')!;
  assert.equal(d0g2.enLista, 2, 'd y e (a es del grupo 1)'); assert.equal(d0g2.noAsistieron, 1); assert.equal(d0g2.sinAplicar, 0); assert.equal(d0g2.otroGrupo, 1);
  assert.deepEqual(d0g2.refugo, { n: 0, pct: 0 }, 'la que entró en otro grupo no es refugo');
  const d8 = cols.find((x) => x.clave === 'Día 8|Grupo 1 (rojo)')!;
  assert.equal(d8.estado, 'hoy'); assert.equal(d8.trabajadas, 1); assert.equal(d8.noAsistieron, 1);
  assert.equal(d8.otroGrupo, 1, 'd es del grupo 2'); assert.equal(d8.enLista, 2); assert.equal(d8.sinAplicar, 0);
  assert.equal(cols.find((x) => x.clave === 'Inseminación|Grupo 1 (rojo)')!.estado, 'pendiente');
  // embudo del grupo 1: 2 entraron, 1 vino al Día 8
  const emb = embudoGrupos(r.dias, [...excel, ...m], P);
  assert.equal(emb[0].entraron, 2);
  assert.deepEqual(emb[0].dias, [{ etapa: 'Día 8', fecha: '2026-10-27', trabajadas: 1, perdidas: 1 }]);
});

test('el Día 0 en la manga da el grupo; refugo y descarte no entran', () => {
  const dias = diasDePlantilla(PLANTILLAS.IATF, [{ nombre: 'Grupo 1', dia0: '2026-11-02' }, { nombre: 'Grupo 2', dia0: '2026-11-03' }], [{ etapa: 'Pre-servicio 1', dias: 7 }]);
  assert.deepEqual(dias.map((d) => `${d.fecha} ${d.detalle}`).slice(0, 3), ['2026-10-26 Pre-servicio 1', '2026-11-02 Día 0 · Grupo 1', '2026-11-03 Día 0 · Grupo 2']);
  const c = { id: 'c2', plan: { dias, protocolo: { tipo: 'IATF' as const, programa: 'IATF nueva', deExcel: false, grupos: [] } } };
  const j = { id: 'j0', nombre: 'Día 0 G1', fecha: '2026-11-02', estado: 'cerrada' as const, campanaId: 'c2', actividades: { protocolo: { campanaId: 'c2', ...dias[1].prot! } } };
  const pas = [pasada('q1', 'j0', 'x', 1, { calif: 'Buena', toro: 'Amoled' }), pasada('q2', 'j0', 'y', 2, { calif: 'Descarte', noTrab: { motivo: 'Vieja', refugo: true } })];
  const miembros = ['x', 'y', 'w'].map((a) => ({ campanaId: 'c2', animalId: a }));
  const m = eventosProtocoloManga({ jornadas: [j], pasadas: pas, campanas: [c], miembros, base: [], hoy: '2026-11-02' });
  const x = m.find((e) => e.animal === 'x')!;
  assert.equal(x.resultado, 'Trabajada'); assert.equal(x.detalle, 'Grupo 1 · Calificación: Buena · Toro asignado: Amoled'); assert.equal(x.toro, 'Amoled');
  assert.equal(m.find((e) => e.animal === 'y')!.resultado, 'Refugada');
  assert.equal(m.find((e) => e.animal === 'w')!.resultado, 'No asistió');
  const sit = situacionesDia0(m, 'IATF nueva');
  assert.equal(sit.get('x')!.grupo, 'Grupo 1');
  // la lista del Día 0 del grupo 2: la que ya entró en el grupo 1 no; la refugada sí puede entrar
  assert.deepEqual(listaDelDia(dias[2].prot!, ['x', 'y', 'w'], sit), ['y', 'w']);
  assert.equal(claveEtapa(dias[dias.length - 1].prot!), 'Inseminación|Grupo 2');
});

test('un día sin ninguna pasada no deja «No asistió»; dos campañas del mismo protocolo no repiten', () => {
  const r = protocoloDesdeExcel(P, 'IATF', excel);
  const c1 = { id: 'c1', plan: { dias: r.dias, protocolo: r.protocolo } };
  const c2 = { id: 'c2', plan: { dias: r.dias, protocolo: r.protocolo } };
  const vacia = { id: 'jv', nombre: 'IATF 8 · Día 8 · Grupo 2', fecha: '2026-10-20', estado: 'abierta' as const, campanaId: 'c1', actividades: { protocolo: { campanaId: 'c1', ...r.dias[3].prot! } } };
  const miembros = r.animales.flatMap((a) => [{ campanaId: 'c1', animalId: a }, { campanaId: 'c2', animalId: a }]);
  assert.equal(eventosProtocoloManga({ jornadas: [vacia], pasadas: [], campanas: [c1, c2], miembros, base: excel, hoy: '2026-10-27' }).length, 0);
  const j1 = { id: 'j1', nombre: 'D8 G1', fecha: '2026-10-27', estado: 'cerrada' as const, campanaId: 'c1', actividades: { protocolo: { campanaId: 'c1', ...r.dias[2].prot! } } };
  const j2 = { ...j1, id: 'j2', campanaId: 'c2', actividades: { protocolo: { campanaId: 'c2', ...r.dias[2].prot! } } };
  const m = eventosProtocoloManga({ jornadas: [j1, j2], pasadas: [pasada('p1', 'j1', 'a', 1)], campanas: [c1, c2], miembros, base: excel, hoy: '2026-10-27' });
  assert.deepEqual(m.filter((e) => e.resultado === 'No asistió').map((e) => e.animal), ['b'], 'una sola vez');
});

test('una vaca de otra tropa trabajada en el Día 0 fuera de la lista sigue en el protocolo (06/11/2026)', () => {
  // campaña de un solo grupo con a, b; «f» vino de otra tropa, se trabajó (Buena) fuera de la lista del día
  const evs: EvProt[] = [
    ev('a', 'protocolo', 'Día 0', '2026-10-28', 'Trabajada', 'Calificación: Buena'),
    ev('b', 'protocolo', 'Día 0', '2026-10-28', 'Trabajada', 'Calificación: Regular'),
    ev('f', 'protocolo', 'Día 0', '2026-10-28', 'Trabajada', 'Calificación: Buena · Fuera de la lista del día'),
    ev('g', 'protocolo', 'Día 0', '2026-10-28', 'Refugada', 'Calificación: Refugo · Fuera de la lista del día'),
  ];
  const sit = situacionesDia0(evs, P);
  const d8 = { etapa: 'Retiro de implantes (Día 8)', grupo: '', tipo: 'dia' as const };
  assert.deepEqual(listaDelDia(d8, ['a', 'b'], sit).sort(), ['a', 'b', 'f']);
  assert.equal(porQueNoEsDelDia('f', d8, new Set(['a', 'b']), sit, []), '');
  assert.equal(porQueNoEsDelDia('g', d8, new Set(['a', 'b']), sit, []), 'No es de este protocolo', 'la refugada de otra tropa no entra');
});

test('las pasadas que quedaron «No es de este día» y ahora sí son de la lista se corrigen todas (06/11/2026)', async () => {
  const { pasadasQueSonDelDia } = await import('../src/jornada.ts');
  const j = { id: 'j8', nombre: 'Día 8', fecha: '2026-11-05', tipo: 'otro', estado: 'abierta', campanaId: 'c', alcance: { lotes: [], animales: ['a', 'f', 'h'] },
    actividades: { trabajos: [{ id: 't1', clase: 'reproductivo', sub: 'preservicio', nombre: 'Día 8', datos: [] }] } } as never;
  const an = (id: string) => ({ id, eid: '', lote: 'X', estado: 'Activo' }) as never;
  const ps = [
    pasada('p1', 'j8', 'f', 1, { noTrab: { motivo: 'No es de este día: No es de este protocolo' }, fueraDeLista: true }),
    pasada('p2', 'j8', 'h', 2, { noTrab: { motivo: 'No es de este día: No es de este protocolo' }, fueraDeLista: true }),
    pasada('p3', 'j8', 'z', 3, { noTrab: { motivo: 'No es de este día: No es de este protocolo' }, fueraDeLista: true }),
    pasada('p4', 'j8', 'a', 4, { noTrab: { motivo: 'Enferma' } }),
  ];
  const r = pasadasQueSonDelDia([j], ps, [an('a'), an('f'), an('h'), an('z')]);
  assert.deepEqual(r.map((p) => p.id), ['p1', 'p2'], 'z sigue fuera de la lista; un «no trabajar» elegido a mano no se toca');
  assert.equal(r[0].datos.noTrab, null);
  assert.equal(r[0].datos.fueraDeLista, false);
  assert.deepEqual(r[0].datos.hechos, ['t1']);
});

test('las que entraron al Día 0 desde otra tropa se suman a la campaña (06/11/2026)', async () => {
  const { ajenasDelProtocolo } = await import('../src/protocolo.ts');
  const evs: EvProt[] = [
    ev('a', 'protocolo', 'Día 0', '2026-10-28', 'Trabajada', 'Calificación: Buena'),
    ev('f', 'protocolo', 'Día 0', '2026-10-28', 'Trabajada', 'Calificación: Buena · Fuera de la lista del día'),
    ev('g', 'protocolo', 'Día 0', '2026-10-28', 'Refugada', 'Calificación: Refugo · Fuera de la lista del día'),
  ];
  const c = { id: 'c', plan: { protocolo: { tipo: 'IATF' as const, programa: P, deExcel: false, grupos: [] } } };
  assert.deepEqual(ajenasDelProtocolo(c, ['a', 'b'], situacionesDia0(evs, P)), ['f']);
  assert.deepEqual(ajenasDelProtocolo({ id: 'x', plan: null }, ['a'], situacionesDia0(evs, P)), [], 'una campaña que no es protocolo no se toca');
});

test('tipo de semen: en el toro asignado, la pasada y el servicio (06/11/2026)', async () => {
  const { toroAsignado, semenDe, semenDelServicio } = await import('../src/toroAsignado.ts');
  const { eventosDePasada } = await import('../src/jornada.ts');
  assert.equal(semenDe('sexado'), 'Sexado');
  assert.equal(semenDe('', 'BRAVO SEXADO'), 'Sexado', 'del nombre del toro del Excel');
  assert.equal(semenDe(''), '');
  const t = toroAsignado([{ tipo: 'toro', texto: 'Coromandel', fecha: '2026-10-28', trabajo: 'Día 0', origen: 'Manga · Día 0', datos: { semen: 'Sexado' } }], [], { antesDe: '2026-11-07' });
  assert.equal(t?.semen, 'Sexado');
  assert.equal(toroAsignado([], [], { campana: 'Tsunami', campanaSemen: 'Convencional' })?.semen, 'Convencional');
  const j = { id: 'j', nombre: 'IATF', fecha: '2026-11-07', tipo: 'otro', estado: 'abierta', alcance: { lotes: [], animales: [] }, actividades: {} } as never;
  const evs = eventosDePasada(j, pasada('p', 'j', 'a', 1, { servicio: { toro: 'Coromandel', semen: 'Sexado' }, tecnico: 'Juan' }));
  const sv = evs.find((e) => e.tipo === 'servicio')!;
  assert.equal(sv.datos?.semen, 'Sexado');
  assert.match(sv.nota, /Semen sexado · Inseminó: Juan/);
  assert.equal(semenDelServicio({ detalle: 'Grupo 1 · Semen sexado · Inseminó: Juan' }), 'Sexado');
});

test('editar el plan de un protocolo: la etapa de cada día sigue a lo que se hace (10/11/2026, FIV N.º 9)', async () => {
  const { diaDeEtapa, protocoloDelPlan, ordenarDias, RETIRO_IMPLANTES } = await import('../src/protocolo.ts');
  const { nuevoTrabajo } = await import('../src/tipoTrabajo.ts');
  const prot = { tipo: 'FIV' as const, programa: 'FIV N°9 (GENEVITRO)', deExcel: false, grupos: [{ nombre: '', dia0: '2026-11-04' }] };
  const viejo = [
    diaDeEtapa({ etapa: 'Día 0', grupo: '', tipo: 'dia0' }, '2026-11-04'),
    diaDeEtapa({ etapa: RETIRO_IMPLANTES, grupo: '', tipo: 'dia' }, '2026-11-10'),
    diaDeEtapa({ etapa: 'Transferencia (Día 10)', grupo: '', tipo: 'transferencia' }, '2026-11-12'),
  ];
  // el retiro pasa al 12/11 (antes la transferencia) y la transferencia a un día nuevo, el 21/11; el 10/11 se quita
  const nuevo: (DiaPlan & { orig?: string })[] = [
    { ...viejo[0], orig: '2026-11-04' },
    { ...viejo[2], orig: '2026-11-12', trabajos: [{ ...nuevoTrabajo('reproductivo', 'preservicio'), detalle: '(RETIRO+1 ML BENZOATO DE ESTRADIOL+2 ML PROSTAGLANDINA' }] },
    { fecha: '2026-11-21', detalle: 'TRANSFERENCIA DE EMBRIONES', trabajos: [nuevoTrabajo('reproductivo', 'transferencia')] },
  ];
  const r = protocoloDelPlan(prot, viejo, nuevo, new Set(['Día 0|']));
  assert.deepEqual(r.errores, []);
  assert.deepEqual(ordenarDias(r.dias.filter((d) => d.prot)).map((d) => [d.fecha, d.prot!.etapa, d.prot!.tipo]), [
    ['2026-11-04', 'Día 0', 'dia0'],
    ['2026-11-12', 'Retiro de implantes (Día 8)', 'dia'],
    ['2026-11-21', 'Transferencia (Día 17)', 'transferencia'],
  ]);
  // el detalle que era el nombre de la etapa sigue al nuevo; lo escrito a mano se respeta
  assert.equal(r.dias[1].detalle, 'Retiro de implantes (Día 8)');
  assert.equal(r.dias[2].detalle, 'TRANSFERENCIA DE EMBRIONES');
  assert.equal(r.cambios.length, 2);

  // un día ya abierto en la manga no cambia de etapa
  const r2 = protocoloDelPlan(prot, viejo, [{ ...viejo[0], orig: '2026-11-04', trabajos: [nuevoTrabajo('reproductivo', 'preservicio')] }], new Set(['Día 0|']));
  assert.equal(r2.errores.length, 1);
  assert.equal(r2.dias[0].prot!.etapa, 'Día 0');

  // mover el Día 0 cambia el Día 0 del grupo; dos transferencias en el mismo grupo es un error
  const r3 = protocoloDelPlan(prot, viejo, [
    { ...viejo[0], fecha: '2026-11-05', orig: '2026-11-04' },
    { ...viejo[2], orig: '2026-11-12' },
    { fecha: '2026-11-21', detalle: '', trabajos: [nuevoTrabajo('reproductivo', 'transferencia')] },
  ]);
  assert.equal(r3.protocolo.grupos[0].dia0, '2026-11-05');
  assert.equal(r3.errores.length, 1);

  // un día sin trabajo del protocolo deja de serlo
  const r4 = protocoloDelPlan(prot, viejo, [{ ...viejo[0], orig: '2026-11-04' }, { ...viejo[1], orig: '2026-11-10', trabajos: [nuevoTrabajo('pesaje', 'pesaje')] }]);
  assert.equal(r4.dias[1].prot, null);
});

test('17/11/2026: la que falta a un día sale del protocolo; la que se trabajó en otro protocolo pasa a ese', async () => {
  const { fueraDelProtocolo } = await import('../src/protocolo.ts');
  const plan = (prog: string, d0: string): DiaPlan[] => diasDePlantilla([
    { etapa: 'Día 0', tipo: 'dia0', dias: 0 }, { etapa: 'Día 6', tipo: 'dia', dias: 6 }, { etapa: 'Retiro de implantes (Día 8)', tipo: 'dia', dias: 8 }, { etapa: 'Transferencia (Día 17)', tipo: 'transferencia', dias: 17 },
  ], [{ nombre: '', dia0: d0 }]).map((d) => ({ ...d, detalle: `${prog} ${d.detalle}` }));
  const dA = plan('A', '2026-11-08'), dB = plan('B', '2026-11-09');
  const cA = { id: 'cA', plan: { dias: dA, protocolo: { tipo: 'FIV' as const, programa: 'FIV A', deExcel: false, grupos: [{ nombre: '', dia0: '2026-11-08' }] } } };
  const cB = { id: 'cB', plan: { dias: dB, protocolo: { tipo: 'FIV' as const, programa: 'FIV B', deExcel: false, grupos: [{ nombre: '', dia0: '2026-11-09' }] } } };
  const jor = (id: string, c: typeof cA, d: DiaPlan, estado: 'abierta' | 'cerrada') => ({ id, nombre: id, fecha: d.fecha, estado, campanaId: c.id, actividades: { protocolo: { campanaId: c.id, ...d.prot! } } });
  const jornadas = [
    jor('A0', cA, dA[0], 'cerrada'), jor('B0', cB, dB[0], 'cerrada'), jor('A6', cA, dA[1], 'cerrada'), jor('B6', cB, dB[1], 'cerrada'),
    jor('A8', cA, dA[2], 'cerrada'), jor('ATE', cA, dA[3], 'cerrada'),
  ];
  const pasadas = [
    ...['a1', 'a2', 'a3', 'a4', 'a5'].map((a, i) => pasada('p0' + a, 'A0', a, i + 1, { calif: 'Buena' })),
    ...['b1', 'b2'].map((a, i) => pasada('q0' + a, 'B0', a, i + 1, { calif: 'Regular' })),
    pasada('p6a1', 'A6', 'a1', 1), pasada('p6a2', 'A6', 'a2', 2), pasada('p6a5', 'A6', 'a5', 3), // a3 y a4 faltaron
    pasada('q6b1', 'B6', 'b1', 1), pasada('q6b2', 'B6', 'b2', 2), pasada('q6a3', 'B6', 'a3', 3, { fueraDeLista: true }), // a3: «Trabajar de todos modos»
    pasada('p8a1', 'A8', 'a1', 1), pasada('p8a2', 'A8', 'a2', 2), pasada('p8a5', 'A8', 'a5', 3), pasada('p8a4', 'A8', 'a4', 4, { fueraDeLista: true, noTrab: { motivo: 'No es de este día' } }),
    pasada('pTa1', 'ATE', 'a1', 1, { transferencia: { embrion: 'E-1' } }), pasada('pTa5', 'ATE', 'a5', 2, { transferencia: { embrion: 'E-2' } }), // a2 faltó a la TE
  ];
  const miembros = [...['a1', 'a2', 'a3', 'a4', 'a5'].map((a) => ({ campanaId: 'cA', animalId: a })), ...['b1', 'b2'].map((a) => ({ campanaId: 'cB', animalId: a }))];
  const m = eventosProtocoloManga({ jornadas, pasadas, campanas: [cA, cB], miembros, base: [], hoy: '2026-11-26' });
  // a3 entra al Día 0 de B (con su calificación y la fecha de su Día 0) y en A queda «Pasó a otro protocolo»
  const d0a3 = m.find((e) => e.programa === 'FIV B' && e.animal === 'a3' && e.titulo.endsWith('Día 0'))!;
  assert.equal(d0a3.resultado, 'Trabajada'); assert.equal(d0a3.fecha, '2026-11-08');
  assert.match(d0a3.detalle, /Calificación: Buena · Día 0 en FIV A \(08\/11\/2026\): pasó a este protocolo el 15\/11\/2026/);
  assert.equal(m.find((e) => e.programa === 'FIV A' && e.animal === 'a3' && e.resultado === 'Pasó a otro protocolo')!.fecha, '2026-11-15');
  // «No asistió»: a4 al Día 6 (a3 no: se pasó), a2 a la transferencia; nadie más
  const na = m.filter((e) => e.resultado === 'No asistió').map((e) => `${e.animal} ${e.titulo}`).sort();
  assert.deepEqual(na, ['a2 FIV A · Transferencia', 'a4 FIV A · Día 6']);
  const evA = m.filter((e) => e.programa === 'FIV A');
  const sitA = situacionesDia0(evA, 'FIV A');
  const fuera = fueraDelProtocolo(evA, sitA);
  assert.deepEqual({ ...fuera.get('a4')!, animal: undefined }, { animal: undefined, motivo: 'noAsistio', desde: '2026-11-15', fecha: '2026-11-14', etapa: 'Día 6', servicio: false, destino: '' });
  assert.equal(fuera.get('a3')!.motivo, 'otroProtocolo'); assert.equal(fuera.get('a3')!.destino, 'FIV B'); assert.equal(fuera.get('a3')!.desde, '2026-11-09');
  assert.equal(fuera.get('a2')!.servicio, true, 'faltó a la transferencia: sin aviso de implante');
  // las listas: el retiro de A ya no tiene a a3 ni a a4; los días de B suman a a3
  const animA = miembros.filter((x) => x.campanaId === 'cA').map((x) => x.animalId);
  assert.deepEqual(listaDelDia(dA[1].prot!, animA, sitA, fuera, '2026-11-14').sort(), ['a1', 'a2', 'a4', 'a5'], 'el Día 6 de A: sin a3 (se pasó)');
  assert.deepEqual(listaDelDia(dA[2].prot!, animA, sitA, fuera, '2026-11-16').sort(), ['a1', 'a2', 'a5']);
  const evB = m.filter((e) => e.programa === 'FIV B');
  assert.deepEqual(listaDelDia(dB[2].prot!, ['b1', 'b2'], situacionesDia0(evB, 'FIV B'), undefined, '2026-11-17').sort(), ['a3', 'b1', 'b2']);
  assert.equal(porQueNoEsDelDia('a4', dA[2].prot!, new Set(animA), sitA, dA, fuera, '2026-11-16'), 'Salió del protocolo: no vino al Día 6 (14/11/2026)');
  assert.equal(porQueNoEsDelDia('a3', dA[2].prot!, new Set(animA), sitA, dA, fuera, '2026-11-16'), 'Pasó a FIV B el 15/11/2026 (Día 6)');
  // la comparación de A: el Día 6 cuenta 4 en la lista (sin a3), 3 vinieron, 1 no asistió y 1 pasó a otro protocolo
  const cols = compararDias(dA, evA, '2026-11-26');
  const c6 = cols.find((c) => c.etapa.etapa === 'Día 6')!;
  assert.deepEqual([c6.enLista, c6.vinieron, c6.noAsistieron, c6.pasaron], [4, 3, 1, 1]);
  const c8 = cols.find((c) => c.etapa.etapa.startsWith('Retiro'))!;
  assert.deepEqual([c8.enLista, c8.vinieron, c8.trabajadas, c8.otroGrupo, c8.pasaron], [3, 3, 3, 1, 0], 'a4 vino al retiro, pero ya no es del protocolo');
  // la comparación de B: a3 cuenta en su Día 0
  assert.equal(compararDias(dB, evB, '2026-11-26').find((c) => c.etapa.tipo === 'dia0')!.trabajadas, 3);
});

test('17/11/2026: la que entra al Día 0 de otro protocolo pocos días después se pasa a ese (sin aviso de implante)', async () => {
  const { fueraDelProtocolo } = await import('../src/protocolo.ts');
  const pasos = [{ etapa: 'Día 0', tipo: 'dia0' as const, dias: 0 }, { etapa: 'Día 6', tipo: 'dia' as const, dias: 6 }];
  const mk = (id: string, prog: string, d0: string) => ({ id, plan: { dias: diasDePlantilla(pasos, [{ nombre: '', dia0: d0 }]), protocolo: { tipo: 'IATF' as const, programa: prog, deExcel: false, grupos: [{ nombre: '', dia0: d0 }] } } });
  const cA = mk('cA', 'IATF A', '2026-11-08'), cB = mk('cB', 'IATF B', '2026-11-14');
  const jor = (id: string, c: ReturnType<typeof mk>, i: number) => ({ id, nombre: id, fecha: c.plan.dias[i].fecha, estado: 'cerrada' as const, campanaId: c.id, actividades: { protocolo: { campanaId: c.id, ...c.plan.dias[i].prot! } } });
  const pasadas = [pasada('1', 'A0', 'v', 1, { calif: 'Buena' }), pasada('2', 'A0', 'w', 2, { calif: 'Buena' }), pasada('3', 'B0', 'v', 1, { calif: 'Regular' }), pasada('4', 'A6', 'w', 1)];
  const m = eventosProtocoloManga({ jornadas: [jor('A0', cA, 0), jor('B0', cB, 0), jor('A6', cA, 1)], pasadas, campanas: [cA, cB], miembros: [{ campanaId: 'cA', animalId: 'v' }, { campanaId: 'cA', animalId: 'w' }], base: [], hoy: '2026-11-20' });
  const evA = m.filter((e) => e.programa === 'IATF A');
  const f = fueraDelProtocolo(evA, situacionesDia0(evA, 'IATF A'));
  assert.equal(f.get('v')!.motivo, 'otroProtocolo');
  assert.equal(f.get('v')!.destino, 'IATF B');
  assert.equal(evA.filter((e) => e.resultado === 'No asistió').length, 0, 'v no «no asistió» al Día 6 de A: se pasó a B');
});

// 25/11/2026: en qué protocolo sigue cada animal (dos FIV mezcladas)
const diaPA = (fecha: string, etapa: string, tipo: any, grupo = '') => ({ fecha, detalle: '', trabajos: [], prot: { etapa, tipo, grupo } });
const campPA = (id: string, nombre: string, prog: string, d0: string, tr: string) => ({ id, nombre, estado: 'abierta', plan: { protocolo: { tipo: 'FIV' as const, programa: prog, deExcel: false, grupos: [{ nombre: '', dia0: d0 }] }, dias: [diaPA(d0, 'Día 0', 'dia0'), diaPA(tr, 'Transferencia (Día 17)', 'transferencia')] } });
const evPA = (animal: string, programa: string, titulo: string, resultado: string, fecha: string, tipo = 'protocolo') => ({ id: animal + titulo + fecha, animal, programa, tipo, titulo, resultado, detalle: '', fecha, toro: '', vieneDe: null });
test('protocolosActivos: sigue en su protocolo hasta el servicio; sin las que salieron ni las servidas', () => {
  const c = [campPA('a', 'FIV 10', 'FIV 10', '2026-11-08', '2026-11-25'), campPA('b', 'FIV 11', 'FIV 11', '2026-11-09', '2026-11-26')];
  const m = [{ campanaId: 'a', animalId: 'v1' }, { campanaId: 'a', animalId: 'v2' }, { campanaId: 'a', animalId: 'v3' }, { campanaId: 'b', animalId: 'v4' }];
  const evs = [
    evPA('v1', 'FIV 10', 'FIV 10 · Día 0', 'Trabajada', '2026-11-08'),
    evPA('v2', 'FIV 11', 'FIV 11 · Día 0', 'Trabajada', '2026-11-09'),
    evPA('v3', 'FIV 10', 'FIV 10 · Día 0', 'Trabajada', '2026-11-08'),
    evPA('v3', 'FIV 10', 'FIV 10 · Día 6', 'No asistió', '2026-11-14'),
    evPA('v4', 'FIV 11', 'FIV 11 · Día 0', 'Trabajada', '2026-11-09'),
    evPA('v4', 'FIV 11', 'x', '', '2026-11-26', 'transferencia'),
  ];
  const r = protocolosActivos(c, m, evs, '2026-11-25');
  assert.equal(textoProtocoloActivo(r.get('v2')![0], '2026-11-25'), 'FIV 11 · Transferencia (Día 17) el 26/11/2026 (mañana)');
  assert.equal(r.get('v1')?.[0].nombre, 'FIV 10');
  assert.equal(r.get('v2')?.[0].nombre, 'FIV 11');
  assert.equal(r.get('v3'), undefined);
  assert.equal(r.get('v4'), undefined);
});
