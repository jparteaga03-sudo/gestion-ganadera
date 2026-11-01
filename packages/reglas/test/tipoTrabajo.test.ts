import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Jornada, Pasada } from '../src/jornada.ts';
import { eventosDePasada, resumirJornada } from '../src/jornada.ts';
import { trabajosElegibles } from '../src/campanas.ts';
import {
  actividadesDeTrabajos, cargasDe, hechosAlPasar, nombreTrabajo, nuevoTrabajo, revisarTrabajos, sanidadDePasada, tipoDeTrabajos, trabajadaEn,
  trabajosDe, trabajosProgramados, tropaPorPeso,
} from '../src/tipoTrabajo.ts';

const dia0 = nuevoTrabajo('reproductivo', 'dia0', 'd0');
const vacuna = { ...nuevoTrabajo('sanitario', 'Vacuna', 'v1'), producto: { id: 'p-aftosa', nombre: 'Aftosa', tipo: 'Vacuna', dosis: '2 ml' } };
const pesaje = nuevoTrabajo('pesaje', 'pesaje', 'pe');
const ts = [dia0, vacuna, pesaje];
const j: Jornada = {
  id: 'j1', nombre: 'Día 0 + vacuna · 20/10/2026', tipo: tipoDeTrabajos(ts), fecha: '2026-10-20', actividades: actividadesDeTrabajos(ts),
  alcance: { lotes: [], animales: [] }, nota: '', estado: 'abierta', cerradaEn: null,
};
const pasada = (id: string, animalId: string, datos: Partial<Pasada['datos']> = {}): Pasada => ({
  id, jornadaId: 'j1', animalId, hora: '10:05:00', orden: 1,
  datos: { leido: '', por: 'chip', peso: null, cc: null, calif: null, nota: '', noTrab: null, fueraDeLista: false, ...datos },
});

test('varios trabajos: la manga carga la unión y guarda las casillas viejas', () => {
  const c = cargasDe(ts);
  assert.deepEqual([c.calif, c.toro, c.peso, c.cc, c.leche], [true, true, true, true, false]);
  assert.deepEqual([j.actividades.calif, j.actividades.peso, j.actividades.cc], [true, true, true]);
  assert.equal(j.tipo, 'Día 0 + 2');
  assert.equal(nombreTrabajo(vacuna), 'Vacuna · Aftosa');
  assert.equal(tipoDeTrabajos([pesaje]), 'Pesaje');
  assert.deepEqual(hechosAlPasar(ts), ['v1'], 'lo sanitario se marca solo al pasar');
});

test('las jornadas viejas (0.8) se leen como trabajos', () => {
  const viejo = trabajosDe({ tipo: 'Día 0', actividades: { calif: true, peso: true, cc: false } });
  assert.equal(viejo.length, 1);
  assert.deepEqual([viejo[0].clase, viejo[0].sub, viejo[0].datos], ['reproductivo', 'dia0', ['calif', 'toro', 'peso']]);
  assert.equal(trabajosDe({ tipo: 'Control lechero', actividades: { calif: false, peso: false, cc: false, leche: true } })[0].clase, 'leche');
  const asis = trabajosDe({ tipo: 'Asistencia', actividades: { calif: false, peso: false, cc: false } });
  assert.equal(asis[0].clase, 'asistencia');
  assert.equal(trabajosDe(j).length, 3, 'las nuevas traen sus trabajos');
});

test('lo sanitario de una pasada: solo lo marcado y si se trabajó', () => {
  const p = pasada('p1', 'a1', { hechos: ['v1'] });
  const s = sanidadDePasada(j, p, trabajosDe(j));
  assert.equal(s.length, 1);
  assert.deepEqual([s[0].tipo, s[0].productoId, s[0].producto, s[0].dosis, s[0].origen], ['aplicacion', 'p-aftosa', 'Aftosa', '2 ml', 'Manga · Día 0 + vacuna · 20/10/2026 · 10:05']);
  assert.equal(sanidadDePasada(j, pasada('p2', 'a1', { hechos: [] }), trabajosDe(j)).length, 0, 'desmarcada: no se aplicó');
  assert.equal(sanidadDePasada(j, pasada('p3', 'a1', { hechos: ['v1'], noTrab: { motivo: 'Enferma' } }), trabajosDe(j)).length, 0, 'no se trabajó');
  const trat = { ...nuevoTrabajo('sanitario', 'Tratamiento', 't1'), producto: { id: null, nombre: 'Oxitetraciclina', tipo: 'Tratamiento', dosis: '10 ml' } };
  assert.equal(sanidadDePasada(j, pasada('p4', 'a1', { hechos: ['t1'] }), [trat])[0].tipo, 'tratamiento');
});

test('servicio, diagnóstico, tropa y checks quedan en la hoja de vida', () => {
  const pre = { ...nuevoTrabajo('reproductivo', 'preservicio', 'pr'), detalle: 'Día 8' };
  const ins = nuevoTrabajo('reproductivo', 'inseminacion', 'in');
  const dg = nuevoTrabajo('reproductivo', 'diagnostico', 'dg');
  const div = { ...nuevoTrabajo('dividir', 'dividir', 'dv'), tropas: ['PESADOS', 'LIVIANOS'] };
  const jj: Jornada = { ...j, actividades: actividadesDeTrabajos([pre, ins, dg, div]) };
  const evs = eventosDePasada(jj, pasada('p1', 'a1', { hechos: ['pr'], servicio: { toro: 'Tsunami (RGD REI-5120)' }, diag: { resultado: 'Preñada' }, tropa: 'PESADOS' }));
  const tipos = evs.map((e) => `${e.tipo}:${e.texto}`);
  assert.ok(tipos.includes('servicio:Tsunami (RGD REI-5120)'));
  assert.ok(tipos.includes('diagnostico:Preñada'));
  assert.ok(tipos.includes('tropa:PESADOS'));
  assert.ok(tipos.includes('trabajo:Pre-servicio o día del protocolo · Día 8'));
  assert.equal(nombreTrabajo(pre), 'Pre-servicio o día del protocolo · Día 8');
  const r = resumirJornada(jj, [pasada('p1', 'a1', { hechos: ['pr'], servicio: { toro: 'X' }, diag: { resultado: 'Preñada' }, tropa: 'PESADOS' }), { ...pasada('p2', 'a2', { diag: { resultado: 'Vacía' }, tropa: 'LIVIANOS' }), orden: 2 }], [
    { id: 'a1', eid: '', eid4: '', lomo: '', ternero: '', numRegistro: '', areteA: '', estado: 'Activo', lote: 'A' },
    { id: 'a2', eid: '', eid4: '', lomo: '', ternero: '', numRegistro: '', areteA: '', estado: 'Activo', lote: 'A' },
  ]);
  assert.deepEqual(r.porTropa, { PESADOS: 1, LIVIANOS: 1 });
  assert.deepEqual(r.diag, { prenadas: 1, vacias: 1 });
  assert.deepEqual([r.porTrabajo.pr, r.porTrabajo.in, r.porTrabajo.dg, r.porTrabajo.dv], [1, 1, 2, 2]);
});

test('dividir tropas por rangos de peso', () => {
  const rangos = [{ desde: 200, hasta: 250, tropa: 'MEDIANOS' }, { desde: null, hasta: 200, tropa: 'LIVIANOS' }, { desde: 250, hasta: null, tropa: 'PESADOS' }];
  assert.equal(tropaPorPeso(rangos, 180), 'LIVIANOS');
  assert.equal(tropaPorPeso(rangos, 200), 'MEDIANOS', 'el «desde» se incluye');
  assert.equal(tropaPorPeso(rangos, 250), 'PESADOS');
  assert.equal(tropaPorPeso(rangos, null), null);
  assert.equal(tropaPorPeso([{ desde: 100, hasta: 150, tropa: 'X' }], 300), null);
  const div = { ...nuevoTrabajo('dividir', 'dividir', 'dv'), tropas: ['A'], rangos: [{ desde: 100, hasta: 220, tropa: 'A' }, { desde: 200, hasta: null, tropa: 'B' }] };
  assert.ok(revisarTrabajos([div]).some((e) => e.includes('se pisan')));
  assert.equal(cargasDe([div]).peso, true, 'con rangos se pide el peso');
  assert.ok(revisarTrabajos([nuevoTrabajo('sanitario', 'Vacuna', 'v')]).some((e) => e.includes('producto')));
  assert.deepEqual(revisarTrabajos([]), ['Elige al menos un trabajo.']);
});

test('«trabajado en» un trabajo de una jornada con varios', () => {
  assert.equal(trabajadaEn(vacuna, pasada('p', 'a', { hechos: ['v1'] }).datos), true);
  assert.equal(trabajadaEn(pesaje, pasada('p', 'a', { peso: 300 }).datos), true);
  assert.equal(trabajadaEn(pesaje, pasada('p', 'a', {}).datos), false);
  assert.equal(trabajadaEn(dia0, pasada('p', 'a', { calif: 'Refugo', noTrab: { motivo: 'Preñada', refugo: true } }).datos), true, 'el refugo se trabajó');
  assert.equal(trabajadaEn(dia0, pasada('p', 'a', { peso: 410, cc: 3 }).datos), false, 'Día 0: sin calificación no está hecho (01/11/2026)');
  const el = trabajosElegibles({
    jornadas: [{ id: 'j1', nombre: j.nombre, fecha: j.fecha, actividades: j.actividades }], campanas: [], repro: [], sanidad: [], trabajos: [],
    pasadas: [pasada('p1', 'a1', { hechos: ['v1'], peso: 300 }), pasada('p2', 'a2', { peso: 280 })],
  });
  const v = el.find((x) => x.clave === 'jt:j1:v1')!;
  assert.equal(v.nombre, 'Vacuna · Aftosa · Día 0 + vacuna · 20/10/2026');
  assert.deepEqual([...v.trabajados], ['a1']);
  assert.deepEqual([...el.find((x) => x.clave === 'jt:j1:pe')!.trabajados].sort(), ['a1', 'a2']);
  assert.ok(el.some((x) => x.clave === 'j:j1'), 'la jornada entera sigue');
});

test('trabajos ya programados: días de campañas sin jornada y recordatorios', () => {
  const pl = (f: string) => ({ fecha: f, detalle: '', trabajos: [nuevoTrabajo('pesaje', 'pesaje', 'x')] });
  const r = trabajosProgramados({
    hoy: '2026-10-20',
    campanas: [
      { id: 'c1', nombre: 'IATF', desde: '2026-10-10', estado: 'abierta', plan: { dias: [pl('2026-10-01'), pl('2026-10-18'), pl('2026-10-20'), pl('2026-10-28')] } },
      { id: 'c2', nombre: 'Destete', desde: '2026-11-01', estado: 'abierta', plan: null },
      { id: 'c3', nombre: 'Vieja', desde: '2026-01-01', estado: 'cerrada', plan: { dias: [pl('2026-10-25')] } },
    ],
    jornadas: [{ campanaId: 'c1', fecha: '2026-10-20' }],
    recordatorios: [{ id: 'r1', fecha: '2026-10-22', texto: 'Llega el semen', hecho: false }, { id: 'r2', fecha: '2026-10-23', texto: 'Hecho', hecho: true }],
  });
  assert.deepEqual(r.map((x) => x.clave), ['c:c1:2026-10-18', 'r:r1', 'c:c1:2026-10-28', 'c:c2']);
  assert.equal(r[0].detalle, 'Pesaje');
});
