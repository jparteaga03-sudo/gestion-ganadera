import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toroAsignado } from '../src/toroAsignado.ts';
import { candidatasDescarte, eventosDescarte } from '../src/descarte.ts';
import { eventosDePasada } from '../src/jornada.ts';
import type { Jornada } from '../src/jornada.ts';

const tr = (tipo: string, texto: string, fecha: string, origen = 'Manga · Día 0') => ({ tipo, texto, fecha, trabajo: 'Día 0', origen });
const rp = (tipo: string, toro: string, fecha: string, titulo = 'IATF N.º 8 · Día 0') => ({ tipo, toro, fecha, titulo, programa: 'IATF N.º 8' });

test('toro asignado: el más nuevo después del último servicio; la campaña manda; vacío = quitado', () => {
  assert.equal(toroAsignado([], [rp('protocolo', 'Jambu', '2026-10-20')], { antesDe: '2026-10-30' })?.toro, 'Jambu');
  assert.equal(toroAsignado([tr('toro', 'DC10', '2026-10-25', 'Manga · Reproducción › Toros asignados')], [rp('protocolo', 'Jambu', '2026-10-20')], { antesDe: '2026-10-30' })?.origen, 'Reproducción');
  // ya inseminada después de la asignación: se usó
  assert.equal(toroAsignado([], [rp('protocolo', 'Jambu', '2026-10-20'), rp('inseminacion', 'Jambu', '2026-10-30', 'IATF')], { antesDe: '2026-11-15' }), null);
  // el mismo día de la inseminación (todavía sin servicio anterior) se ve
  assert.equal(toroAsignado([], [rp('protocolo', 'Jambu', '2026-10-20')], { antesDe: '2026-10-30' })?.toro, 'Jambu');
  assert.equal(toroAsignado([tr('toro', 'DC10', '2026-10-21'), tr('toro', '', '2026-10-22')], [], { antesDe: '2026-10-30' }), null);
  assert.equal(toroAsignado([], [rp('protocolo', 'Jambu', '2026-10-20')], { antesDe: '2026-10-30', campana: 'Tsunami' })?.toro, 'Tsunami');
});

test('candidatas a descarte: del Excel (resultado final), de la manga, y salen al volver a servicio', () => {
  const evs = eventosDescarte(
    [{ animalId: 'b', tipo: 'calificacion', texto: 'Descarte', nota: 'Vieja', fecha: '2026-10-26', trabajo: 'Palpación' }],
    [
      { animalId: 'a', tipo: 'protocolo', fecha: '2026-10-20', detalle: 'Grupo 2 (azul) · Calificación: Refugo · Resultado final: Descarte · Motivo: Utero infantil', programa: 'IATF N.º 8', titulo: 'IATF N.º 8 · Día 0' },
      { animalId: 'c', tipo: 'protocolo', fecha: '2026-05-01', detalle: 'Resultado final: Descarte · Motivo: Anestro', programa: 'IATF N.º 6', titulo: 'IATF N.º 6 · Día 0' },
      { animalId: 'c', tipo: 'inseminacion', fecha: '2026-06-01', detalle: '', programa: 'IATF N.º 7', titulo: 'IATF' },
    ],
  );
  const c = candidatasDescarte(evs, () => true);
  assert.deepEqual(c.map((x) => [x.animalId, x.motivo]), [['b', 'Vieja'], ['a', 'Utero infantil']]);
});

test('marcar en la manga como candidata a descarte deja la calificación Descarte con su motivo', () => {
  const j: Jornada = { id: 'j', nombre: 'Palpación', tipo: 'Diagnóstico', fecha: '2026-10-26', actividades: { calif: false, peso: false, cc: false }, alcance: { lotes: [], animales: [] }, nota: '', estado: 'abierta', cerradaEn: null };
  const evs = eventosDePasada(j, { id: 'p', jornadaId: 'j', animalId: 'a', hora: '09:00:00', orden: 1, datos: { leido: '', por: '', peso: null, cc: null, calif: null, nota: '', noTrab: null, fueraDeLista: false, descarte: { motivo: 'Repetidora' } } });
  const d = evs.find((e) => e.tipo === 'calificacion')!;
  assert.equal(d.texto, 'Descarte');
  assert.equal(d.nota, 'Repetidora');
});
