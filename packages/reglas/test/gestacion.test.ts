// Gestación: lo que estima el veterinario al palpar y el servicio que preñó a la vaca.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerGestacion, prenezActual, servicioEstimado, textoGestacion } from '../src/gestacion.ts';
import { cambiosReproDeJornada, eventosDePasada } from '../src/jornada.ts';
import type { Jornada, Pasada } from '../src/jornada.ts';

test('leer la gestación en meses o días', () => {
  assert.deepEqual(leerGestacion('5'), { ok: true, dias: 152 });
  assert.deepEqual(leerGestacion('5,5'), { ok: true, dias: 167 });
  assert.deepEqual(leerGestacion('150 d'), { ok: true, dias: 150 });
  assert.deepEqual(leerGestacion('8 meses'), { ok: true, dias: 243 });
  assert.equal(leerGestacion('12').ok, false);
  assert.equal(leerGestacion('abc').ok, false);
  assert.equal(servicioEstimado('2026-10-26', 152), '2026-05-27');
  assert.equal(textoGestacion(152), '5 meses');
});

const ev = (id: string, tipo: string, fecha: string, resultado = '', vieneDe: string | null = null, toro = '') => ({ id, tipo, fecha, resultado, vieneDe, toro, programa: 'IATF N.º 3 (2026)' });

test('el servicio que la preñó: estimada, ficha o hoja de vida', () => {
  // sin ficha: el servicio con diagnóstico de preñez
  const evs = [ev('s1', 'inseminacion', '2026-02-23', 'Inseminada', null, 'El Criador'), ev('d1', 'diagnostico', '2026-03-30', 'Preñada', 's1')];
  const p = prenezActual({ fechaServicio: null, partoProbable: null }, evs, '2026-10-26')!;
  assert.equal(p.servicio, '2026-02-23');
  assert.equal(p.parto, '2026-12-03');
  assert.equal(p.metodo, 'IATF');
  assert.equal(p.toro, 'El Criador');
  assert.equal(p.fuente, 'servicio');
  assert.equal(p.dias, 245);
  // una vacía después: ese servicio no la preñó
  assert.equal(prenezActual({ fechaServicio: null, partoProbable: null }, [ev('s1', 'inseminacion', '2026-02-23'), ev('d1', 'diagnostico', '2026-04-01', 'Vacía')], '2026-10-26'), null);
  // la ficha manda y toma el método del servicio de ese día
  const f = prenezActual({ fechaServicio: '2026-02-24', partoProbable: null }, evs, '2026-10-26')!;
  assert.equal(f.fuente, 'ficha');
  assert.equal(f.metodo, 'IATF');
  // la estimación del veterinario manda sobre todo
  const e = prenezActual({ fechaServicio: null, partoProbable: null }, evs, '2026-10-26', { estimada: { palpacion: '2026-10-26', dias: 152 } })!;
  assert.equal(e.servicio, '2026-05-27');
  assert.equal(e.fuente, 'estimada');
});

const j: Jornada = { id: 'j', nombre: 'Palpación', tipo: 'Diagnóstico', fecha: '2026-10-26', actividades: { calif: false, peso: false, cc: false }, alcance: { lotes: [], animales: [] }, nota: '', estado: 'abierta', cerradaEn: null };
const pas = (id: string, diag: Pasada['datos']['diag']): Pasada => ({ id, jornadaId: 'j', animalId: id, hora: '09:00:00', orden: 1, datos: { leido: '', por: '', peso: null, cc: null, calif: null, nota: '', noTrab: null, fueraDeLista: false, diag } });

test('la gestación estimada queda en el diagnóstico y al terminar da la fecha de servicio y el parto', () => {
  const e = eventosDePasada(j, pas('a', { resultado: 'Preñada', dias: 152 })).find((x) => x.tipo === 'diagnostico')!;
  assert.equal(e.valor, 152);
  assert.equal(e.datos?.servicioEstimado, '2026-05-27');
  const c = cambiosReproDeJornada('2026-10-26', [pas('a', { resultado: 'Preñada', dias: 152 }), pas('b', { resultado: 'Preñada' })], () => ({ estadoRepro: 'Preñada', fechaServicio: null }),
    (id) => (id === 'b' ? { tipo: 'inseminacion', fecha: '2025-01-10' } : null));
  assert.deepEqual(c.find((x) => x.animalId === 'a'), { animalId: 'a', estadoRepro: 'Preñada', fechaServicio: '2026-05-27', partoProbable: '2027-03-06', que: 'preñada' });
  // un servicio de hace casi dos años no explica la preñez de hoy
  assert.equal(c.find((x) => x.animalId === 'b')!.fechaServicio, null);
});

test('horario de las pasadas: horas escritas a mano', async () => {
  const { enHorario, leerHora } = await import('../src/jornada.ts');
  assert.equal(leerHora('8'), '08:00');
  assert.equal(leerHora('12.30'), '12:30');
  assert.equal(leerHora('25:00'), null);
  assert.equal(leerHora(''), '');
  assert.ok(enHorario('09:13:05', '', '12:00'));
  assert.ok(!enHorario('12:00:30', '', '11:59'));
  assert.ok(enHorario('12:00:30', '12:00', ''));
});
