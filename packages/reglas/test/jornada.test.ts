import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AnimalJornada, Jornada, Pasada } from '../src/jornada.ts';
import { CALIF_OPCIONES, califConMotivo, enLista, eventosDePasada, leerLectura, leerNumero, nombreJornada, pesoRaro, resumirJornada } from '../src/jornada.ts';

const an = (id: string, extra: Partial<AnimalJornada> = {}): AnimalJornada => ({ id, eid: '98200045657' + id.padStart(4, '0'), eid4: '', lomo: '', ternero: '', numRegistro: '', areteA: '', estado: 'Activo', lote: 'L.A. VACIAS', ...extra });
const animales = [an('0419'), an('0427', { lomo: '2-100' }), an('0437', { lote: 'COMERCIALES VACIAS' }), an('0444', { estado: 'Muerto', lomo: '2-100' }), an('0455', { eid: '', eid4: '0455', ternero: '188' })];
const j: Jornada = { id: 'j1', nombre: 'Día 0 L.A. VACIAS · 20/10/2026', tipo: 'Día 0', fecha: '2026-10-20', actividades: { calif: true, peso: true, cc: true }, alcance: { lotes: ['L.A. VACIAS'], animales: [] }, nota: '', estado: 'abierta', cerradaEn: null };
const pasada = (id: string, animalId: string, orden: number, datos: Partial<Pasada['datos']> = {}): Pasada => ({
  id, jornadaId: 'j1', animalId, hora: '10:0' + orden + ':00', orden,
  datos: { leido: '', por: 'chip', peso: null, cc: null, calif: null, nota: '', noTrab: null, fueraDeLista: false, ...datos },
});

test('la lista de la jornada: activos del lote (o elegidos a mano)', () => {
  assert.equal(enLista(j, animales[0]), true);
  assert.equal(enLista(j, animales[2]), false, 'otro lote');
  assert.equal(enLista(j, animales[3]), false, 'muerto');
  assert.equal(enLista({ alcance: { lotes: [], animales: ['0437'] } }, animales[2]), true);
  assert.equal(enLista({ alcance: { lotes: [], animales: [] } }, animales[2]), true, 'sin alcance = todos los activos');
  assert.equal(nombreJornada('Día 0', '2026-10-20', ['L.A. VACIAS']), 'Día 0 L.A. VACIAS · 20/10/2026');
  assert.equal(nombreJornada('Pesaje', '2026-10-20', ['A', 'B']), 'Pesaje · 20/10/2026');
});

test('lo que llega por la casilla: chip del bastón, 4 números, lomo, calificación', () => {
  const l1 = leerLectura('982000456570419', animales, { calif: true });
  assert.equal(l1.tipo, 'animal');
  if (l1.tipo === 'animal') assert.deepEqual([l1.animal.id, l1.por], ['0419', 'chip']);
  const l2 = leerLectura('0455', animales, { calif: true });
  assert.equal(l2.tipo === 'animal' && l2.animal.id, '0455', 'arete del chip perdido');
  const l3 = leerLectura('2-100', animales, { calif: true });
  assert.equal(l3.tipo === 'animal' && l3.animal.id, '0427', 'lomo repetido con un muerto: el activo');
  assert.deepEqual(leerLectura('2', animales, { calif: true }), { tipo: 'calif', calif: 'Regular' });
  assert.deepEqual(leerLectura('4', animales, { calif: true }), { tipo: 'calif', calif: 'Descarte' });
  assert.equal(leerLectura('2', animales, { calif: false }).tipo, 'ninguno', 'sin calificación, «2» es una búsqueda');
  assert.equal(leerLectura('999999999999999', animales, { calif: true }).tipo, 'ninguno');
  assert.equal(leerLectura('  ', animales, { calif: true }).tipo, 'vacio');
});

test('números escritos a mano y el aviso del 15 %', () => {
  assert.deepEqual(leerNumero('412', [20, 1300]), { ok: true, v: 412 });
  assert.deepEqual(leerNumero('3,5', [1, 5]), { ok: true, v: 3.5 });
  assert.deepEqual(leerNumero('3.25', [1, 5]), { ok: true, v: 3.3 });
  assert.deepEqual(leerNumero('', [1, 5]), { ok: true, v: null });
  assert.equal(leerNumero('982000456570419', [20, 1300]).ok, false);
  assert.equal((leerNumero('982000456570419', [20, 1300]) as { chip: boolean }).chip, true);
  assert.equal(leerNumero('7', [20, 1300]).ok, false);
  assert.equal(leerNumero('abc', [20, 1300]).ok, false);
  assert.equal(pesoRaro({ fecha: '2026-10-01', valor: 400, trabajo: '', aprox: false }, 470), true);
  assert.equal(pesoRaro({ fecha: '2026-10-01', valor: 400, trabajo: '', aprox: false }, 440), false);
  assert.equal(pesoRaro(null, 440), false);
});

test('lo que deja cada pasada en la hoja de vida', () => {
  const buena = eventosDePasada(j, pasada('p1', '0419', 1, { peso: 412, cc: 3.5, calif: 'Buena' }));
  assert.deepEqual(buena.map((e) => [e.tipo, e.valor, e.texto, e.resultado]), [['asistencia', null, '', 'Vino'], ['peso', 412, '', ''], ['cc', 3.5, '', ''], ['calificacion', null, 'Buena', 'Entra al servicio']]);
  assert.equal(buena[0].origen, 'Manga · Día 0 L.A. VACIAS · 20/10/2026 · 10:01');
  assert.equal(buena[0].trabajo, j.nombre);
  const refugo = eventosDePasada(j, pasada('p2', '0427', 2, { peso: 380, calif: 'Refugo', noTrab: { motivo: 'Sin cuerpo lúteo', refugo: true } }));
  assert.deepEqual(refugo.map((e) => [e.tipo, e.resultado, e.nota]), [['asistencia', 'Vino', ''], ['peso', '', ''], ['calificacion', 'Refugada', 'Sin cuerpo lúteo']]);
  const escapo = eventosDePasada(j, pasada('p3', '0437', 3, { noTrab: { motivo: 'Se escapó de la manga', escapo: true } }));
  assert.deepEqual(escapo.map((e) => [e.tipo, e.resultado, e.nota]), [['asistencia', 'Se pasó', 'Se escapó de la manga']]);
  const enferma = eventosDePasada(j, pasada('p4', '0455', 4, { peso: 300, noTrab: { motivo: 'Enferma o en tratamiento' } }));
  assert.deepEqual(enferma.map((e) => [e.tipo, e.resultado]), [['asistencia', 'Vino sin aplicar']], 'no trabajada: no se guarda el peso');
  const descarte = eventosDePasada(j, pasada('p5', '0419', 5, { peso: 410, calif: 'Descarte', noTrab: { motivo: 'Vieja o sin dientes', refugo: true } }));
  assert.deepEqual(descarte.map((e) => [e.tipo, e.texto, e.resultado, e.nota]), [['asistencia', '', 'Vino', ''], ['peso', '', '', ''], ['calificacion', 'Descarte', 'Descarte', 'Vieja o sin dientes']]);
  assert.deepEqual(CALIF_OPCIONES, ['Buena', 'Regular', 'Refugo', 'Descarte']);
  assert.deepEqual(CALIF_OPCIONES.map(califConMotivo), [false, false, true, true]);
});

test('resumen en tiempo real: en lista, vinieron, faltan, por calificación y por lote', () => {
  const ps = [
    pasada('p1', '0419', 1, { peso: 412, cc: 3.5, calif: 'Buena' }),
    pasada('p2', '0427', 2, { noTrab: { motivo: 'Se escapó de la manga', escapo: true } }),
    pasada('p3', '0427', 3, { peso: 380, calif: 'Regular' }),
    pasada('p4', '0437', 4, { peso: 300, calif: 'Refugo', noTrab: { motivo: 'Preñada', refugo: true }, fueraDeLista: true }),
  ];
  const r = resumirJornada(j, ps, animales);
  assert.equal(r.enLista, 3, '0419, 0427 y 0455 (el muerto y el de otro lote no)');
  assert.equal(r.vinieron, 3);
  assert.deepEqual(r.faltan, ['0455']);
  // Día 0 (28/10/2026): solo Buena y Regular son trabajadas; la refugada va aparte
  assert.equal(r.trabajadas, 2, 'la última pasada de 0427 fue trabajada (Regular); 0437 refugada');
  assert.deepEqual(r.refugadasLista, [{ animalId: '0437', motivo: 'Preñada' }]);
  assert.equal(r.noTrabajadas, 0);
  assert.equal(r.refugadas, 1);
  assert.equal(r.fueraDeLista, 1);
  assert.deepEqual(r.porCalif, { Buena: 1, Regular: 1, Refugo: 1 });
  assert.deepEqual(r.motivosPorCalif, { Refugo: { Preñada: 1 } });
  const r2 = resumirJornada(j, [...ps, pasada('p5', '0455', 5, { calif: 'Descarte', noTrab: { motivo: 'Repetidora (no preña)', refugo: true } }), pasada('p6', '0419', 6, { calif: 'Descarte', noTrab: { motivo: '', refugo: true } })], animales);
  assert.equal(r2.descartes, 2);
  assert.deepEqual(r2.porCalif, { Regular: 1, Refugo: 1, Descarte: 2 }, 'cuenta la última pasada de cada animal');
  assert.deepEqual(r2.motivosPorCalif, { Refugo: { Preñada: 1 }, Descarte: { 'Repetidora (no preña)': 1, 'Sin motivo': 1 } });
  assert.deepEqual([r.pesados, r.promedio], [3, 364]);
  // el que vino de otra tropa (fuera de lista) cuenta en su tropa (v0.9.8)
  assert.deepEqual(r.porLote, [{ lote: 'L.A. VACIAS', enLista: 3, vinieron: 2 }, { lote: 'COMERCIALES VACIAS', enLista: 0, vinieron: 1 }]);
});

test('control lechero y toro asignado: lo que queda en la hoja de vida y el resumen', () => {
  const jl: Jornada = { ...j, id: 'j2', tipo: 'Control lechero', actividades: { calif: false, peso: false, cc: false, leche: true } };
  const p1 = { ...pasada('l1', '0419', 1, { leche: { am: 6.5, pm: 4 } }), jornadaId: 'j2' };
  const p2 = { ...pasada('l2', '0427', 2, { leche: { am: null, pm: null, seca: true } }), jornadaId: 'j2' };
  assert.deepEqual(eventosDePasada(jl, p1).map((e) => [e.tipo, e.valor, e.texto, e.datos]), [['asistencia', null, '', undefined], ['leche', 10.5, 'En producción', { am: 6.5, pm: 4 }]]);
  assert.deepEqual(eventosDePasada(jl, p2).map((e) => [e.tipo, e.valor, e.texto]), [['asistencia', null, ''], ['leche', 0, 'Seca']]);
  assert.deepEqual(resumirJornada(jl, [p1, p2], animales).leche, { enProduccion: 1, secas: 1, litros: 10.5, promedio: 10.5 });
  const opu = eventosDePasada({ ...j, actividades: { calif: false, peso: false, cc: false, opu: true } }, pasada('o1', '0419', 1, { opu: { aspirados: 24, viables: 18 } }));
  assert.deepEqual(opu.map((e) => [e.tipo, e.valor, e.datos]), [['asistencia', null, undefined], ['aspiracion', 18, { aspirados: 24, viables: 18 }]]);
  const t = eventosDePasada(j, pasada('p9', '0419', 9, { calif: 'Buena', toro: 'Tsunami (RGD REI-5120)' }));
  assert.deepEqual(t.filter((e) => e.tipo === 'toro').map((e) => [e.texto, e.resultado]), [['Tsunami (RGD REI-5120)', 'Asignado']]);
});

test('un animal que pasó y después murió queda en la historia pero no cuenta', () => {
  const ps = [pasada('p1', '0419', 1, { peso: 400, calif: 'Buena' }), pasada('p2', '0444', 2, { peso: 500, calif: 'Buena' })];
  const r = resumirJornada(j, ps, animales);
  assert.deepEqual(r.conBaja, ['0444']);
  assert.equal(r.vinieron, 1);
  assert.equal(r.trabajadas, 1);
  assert.equal(r.pesados, 1);
  assert.equal(r.promedio, 400);
  assert.deepEqual(r.porCalif, { Buena: 1 });
});

test('17 y 19/11/2026: con la lista elegida (OPU de donantes), trabajadas = las de la lista que vinieron', async () => {
  const { nuevoTrabajo } = await import('../src/tipoTrabajo.ts');
  const opu = { ...nuevoTrabajo('reproductivo', 'aspiracion'), id: 'opu' };
  const check = { ...opu, id: 'opuc', datos: [] }; // aspiración con «solo el check»
  for (const t of [opu, check]) {
    const jo: Jornada = { id: 'jo', nombre: 'OPU', tipo: 'Aspiración', fecha: '2026-11-16', actividades: { calif: false, peso: false, cc: false, trabajos: [t] }, alcance: { lotes: [], animales: ['0419', '0427'] }, nota: '', estado: 'abierta', cerradaEn: null };
    const p = (id: string, a: string, o: number, d: Partial<Pasada['datos']> = {}) => ({ ...pasada(id, a, o, d), jornadaId: 'jo' });
    const ps = [
      p('o1', '0419', 1, t.datos.length ? { opu: { aspirados: 12, viables: 8 } } : { hechos: ['opuc'] }),
      p('o2', '0427', 2, t.datos.length ? {} : { hechos: ['opuc'] }), // de la lista, sin ovocitos todavía (con el check, ya está)
      p('o3', '0437', 3, { fueraDeLista: true, hechos: t.datos.length ? [] : ['opuc'] }), // antes de la 0.9.34 el ✓ se ponía solo
      p('o4', '0455', 4, { fueraDeLista: true, hechos: [], hechosAMano: true }), // desde la 0.9.34: nada solo
    ];
    const r = resumirJornada(jo, ps, animales);
    assert.equal(r.vinieron, 4);
    assert.equal(r.vinieronDeLista, 2);
    // 19/11/2026: en la aspiración, trabajada = de la lista y vino (los ovocitos se anotan después)
    assert.equal(r.trabajadas, 2, t.id);
    assert.equal(r.soloVinieron, 2, t.id);
    const { eventosDePasada } = await import('../src/jornada.ts');
    assert.equal(eventosDePasada(jo, ps[1]).filter((e) => e.tipo === 'aspiracion').length, 1, 'la de la lista sin ovocitos queda aspirada');
    assert.equal(eventosDePasada(jo, ps[2]).filter((e) => e.tipo === 'aspiracion').length, 0, 'la de fuera de la lista, no');
    assert.equal(r.porTrabajo[t.id], r.trabajadas);
  }
});

test('19/11/2026: el trabajo aislado no suma en «trabajadas», queda en la hoja de vida y se detalla aparte', async () => {
  const { nuevoTrabajo, pasadaConTrabajo } = await import('../src/tipoTrabajo.ts');
  const { aisladosDeJornada, cambiosReproDeJornada, eventosDePasada } = await import('../src/jornada.ts');
  const dia = { ...nuevoTrabajo('reproductivo', 'preservicio'), id: 'd6' };
  const jp: Jornada = { id: 'jp', nombre: 'Día 6 · FIV', tipo: 'Reproductivo', fecha: '2026-11-17', actividades: { calif: false, peso: false, cc: false, trabajos: [dia] }, alcance: { lotes: [], animales: ['0419'] }, nota: '', estado: 'abierta', cerradaEn: null };
  const palp = { ...nuevoTrabajo('reproductivo', 'diagnostico'), id: 'x1' };
  const p = (id: string, a: string, o: number, d: Partial<Pasada['datos']> = {}) => ({ ...pasada(id, a, o, d), jornadaId: 'jp' });
  const diag = { resultado: 'Vacía' as const, metodo: 'Palpación rectal' as const, fecha: '2026-11-17' };
  const ps = [
    p('a', '0419', 1, { hechos: ['d6'] }), // de la lista, trabajada
    // de otra tropa: no se trabaja en la jornada («No es de este día») pero se palpa como trabajo aislado
    p('b', '0437', 2, { fueraDeLista: true, noTrab: { motivo: 'No es de este día' }, extras: [palp], diag }),
    // el caso de la piloto: sin «No trabajar» (antes el aislado lo quitaba), sin ✓ del día y con la palpación aislada
    p('c', '0427', 3, { fueraDeLista: true, hechos: [], extras: [palp], diag }),
  ];
  const r = resumirJornada(jp, ps, animales);
  assert.equal(r.trabajadas, 1, 'solo la de la lista');
  assert.deepEqual(r.diag, { prenadas: 0, vacias: 0 }, 'el diagnóstico aislado no cuenta en la jornada');
  assert.equal(pasadaConTrabajo(jp, ps[2].datos), false);
  const evs = eventosDePasada(jp, ps[1]);
  assert.deepEqual(evs.map((e) => [e.tipo, e.resultado]), [['asistencia', 'Vino sin aplicar'], ['diagnostico', 'Vacía']], 'lo del aislado queda aunque no se trabajó');
  const ais = aisladosDeJornada(jp, ps);
  assert.deepEqual(ais.map((x) => [x.animalId, x.trabajo, x.detalle, x.soloAislado]), [['0437', 'Diagnóstico de preñez', 'Vacía · palpación rectal', true], ['0427', 'Diagnóstico de preñez', 'Vacía · palpación rectal', true]]);
  const cr = cambiosReproDeJornada('2026-11-17', ps, () => ({ estadoRepro: 'Preñada (FIV)', fechaServicio: '2026-02-01' }));
  assert.deepEqual(cr.map((c) => [c.animalId, c.estadoRepro]), [['0437', 'Vacía'], ['0427', 'Vacía']], 'la palpación aislada cambia el estado al terminar');
});

test('19/11/2026: despacho de animales: las bajas de la jornada se cuentan (las que subieron al camión)', async () => {
  const { nuevoTrabajo } = await import('../src/tipoTrabajo.ts');
  const venta = { ...nuevoTrabajo('baja', 'venta'), id: 'v' };
  const jv: Jornada = { id: 'jv', nombre: 'Despacho', tipo: 'Baja', fecha: '2026-11-19', actividades: { calif: false, peso: true, cc: false, trabajos: [venta] }, alcance: { lotes: [], animales: [] }, nota: '', estado: 'abierta', cerradaEn: null };
  const p = (id: string, a: string, o: number, d: Partial<Pasada['datos']> = {}) => ({ ...pasada(id, a, o, d), jornadaId: 'jv' });
  const an2 = [...animales.map((a) => (a.id === '0419' || a.id === '0427' ? { ...a, estado: 'Vendido' } : a))];
  const r = resumirJornada(jv, [p('a', '0419', 1, { baja: 'Vendido', peso: 300 }), p('b', '0427', 2, { baja: 'Vendido', peso: 280 }), p('c', '0444', 3)], an2);
  assert.deepEqual(r.bajas.map((b) => [b.animalId, b.tipo, b.peso]), [['0419', 'Vendido', 300], ['0427', 'Vendido', 280]]);
  assert.equal(r.vinieron, 2, 'las vendidas hoy cuentan; la muerta de antes no');
  assert.deepEqual(r.conBaja, ['0444']);
});

test('23/11/2026: transferencia con donante y toro, el mismo acasalamiento sigue, REFUGO cuenta y el servicio va con el día real', async () => {
  const { nuevoTrabajo } = await import('../src/tipoTrabajo.ts');
  const { embrionDe, transferenciaAnterior, eventosDePasada, cambiosReproDeJornada, diaDePasada } = await import('../src/jornada.ts');
  const { partesEmbrion } = await import('../src/reproManga.ts');
  const te = { ...nuevoTrabajo('reproductivo', 'transferencia'), id: 'te' };
  const jt: Jornada = { id: 'jt', nombre: 'FIV · Transferencia · 20/11/2026', tipo: 'Reproductivo', fecha: '2026-11-20', actividades: { calif: false, peso: false, cc: false, trabajos: [te] }, alcance: { lotes: [], animales: [] }, nota: '', estado: 'abierta', cerradaEn: null };
  const p = (id: string, a: string, o: number, d: Partial<Pasada['datos']> = {}) => ({ ...pasada(id, a, o, d), jornadaId: 'jt', creadoEn: '2026-11-21T10:46:00' });
  const x = embrionDe('ROI-697', 'KORINGA');
  assert.deepEqual(x, { embrion: 'ROI-697 × KORINGA', donante: 'ROI-697', toro: 'KORINGA' });
  assert.deepEqual(partesEmbrion('AFSA-198 x KORINGA'), { donante: 'AFSA-198', toro: 'KORINGA' });
  const ps = [p('a', '0419', 1, { transferencia: x }), p('b', '0427', 2, { noTrab: { motivo: 'Refugo en la transferencia', refugo: true } })];
  assert.deepEqual(transferenciaAnterior(ps), x);
  const ev = eventosDePasada(jt, ps[0]).find((e) => e.tipo === 'servicio')!;
  assert.equal(ev.fecha, '2026-11-21', 'el día en que pasó la vaca');
  assert.deepEqual(ev.datos, { tipo: 'transferencia', donante: 'ROI-697', toro: 'KORINGA' });
  assert.equal(diaDePasada({}, jt), '2026-11-20');
  const r = resumirJornada(jt, ps, animales);
  assert.equal(r.refugadas, 1);
  assert.deepEqual(r.refugadasLista, [{ animalId: '0427', motivo: 'Sin motivo' }]);
  const cr = cambiosReproDeJornada('2026-11-20', ps, () => ({ estadoRepro: 'Vacía', fechaServicio: null }));
  assert.deepEqual(cr.map((c) => [c.animalId, c.fechaServicio]), [['0419', '2026-11-21']]);
});

test('potencial maternal y trabajos aislados fuera de la manga (27/11/2026)', async () => {
  const { quitarAislado, pasadaFueraConAlgo, POR_FUERA_DE_MANGA } = await import('../src/jornada.ts');
  const { nuevoTrabajo } = await import('../src/tipoTrabajo.ts');
  const ubre = { ...nuevoTrabajo('reproductivo', 'ubre', 't-ubre'), nombre: 'Potencial maternal: Mala' };
  const pal = nuevoTrabajo('reproductivo', 'diagnostico', 't-diag');
  const fuera: Jornada = { ...j, id: 'jf', nombre: 'Trabajos aislados · 27/11/2026', tipo: 'Trabajos aislados', fecha: '2026-11-27', actividades: { calif: false, peso: false, cc: false, trabajos: [], fueraDeManga: true }, alcance: { lotes: [], animales: [] }, estado: 'cerrada' };
  const p = { ...pasada('pf', '0419', 1, { por: POR_FUERA_DE_MANGA, extras: [ubre, pal], ubre: { calif: 'Mala', nota: 'pezones ciegos' }, diag: { resultado: 'Vacía', metodo: 'Palpación rectal', fecha: '2026-11-26' } }), jornadaId: 'jf' };
  const evs = eventosDePasada(fuera, p);
  // fuera de la manga no hay asistencia; lo anotado sí va a la hoja de vida
  assert.equal(evs.some((e) => e.tipo === 'asistencia'), false);
  assert.deepEqual(evs.filter((e) => e.tipo === 'potencialMaternal').map((e) => [e.texto, e.nota, e.fecha]), [['Mala', 'pezones ciegos', '2026-11-27']]);
  assert.deepEqual(evs.filter((e) => e.tipo === 'diagnostico').map((e) => [e.texto, e.fecha]), [['Vacía', '2026-11-26']]);
  // en una jornada de la manga, la pasada sigue dejando su asistencia
  assert.equal(eventosDePasada(j, pasada('pm', '0419', 1, { ubre: { calif: 'Buena' }, extras: [ubre] })).some((e) => e.tipo === 'asistencia'), true);
  // quitar el aislado quita lo que dejó; sin nada, la pasada fuera de la manga se anula
  const sinUbre = { ...p.datos, ...quitarAislado(p.datos, 't-ubre') };
  assert.equal(sinUbre.ubre, null);
  assert.equal(sinUbre.diag?.resultado, 'Vacía');
  const vacia = { ...sinUbre, ...quitarAislado(sinUbre, 't-diag') };
  assert.equal(vacia.diag, null);
  assert.equal(pasadaFueraConAlgo(vacia), false);
  assert.equal(pasadaFueraConAlgo({ ...vacia, descarte: { motivo: 'Ubre dañada o mastitis' } }), true);
});
