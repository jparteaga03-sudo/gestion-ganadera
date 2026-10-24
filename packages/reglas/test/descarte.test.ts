import assert from 'node:assert/strict';
import { test } from 'node:test';
import { candidatasDescarte } from '../src/descarte.ts';

const ev = (animalId: string, fecha: string, texto: string, nota = '', tipo = 'calificacion') => ({ animalId, fecha, texto, nota, tipo, trabajo: 'Día 0 · ' + fecha });

test('candidatas: la última calificación es Descarte y el animal sigue activo', () => {
  const eventos = [
    ev('a', '2026-10-19', 'Descarte', 'Vieja o sin dientes'),
    ev('b', '2026-05-01', 'Descarte', 'Repetidora (no preña)'),
    ev('b', '2026-10-19', 'Buena'),
    ev('c', '2026-10-19', 'Descarte', ''),
    ev('d', '2026-10-19', 'Descarte', 'Problema de patas'),
    ev('a', '2026-10-19', '412', '', 'peso'),
  ];
  const r = candidatasDescarte(eventos, (id) => id !== 'd');
  assert.deepEqual(r.map((c) => [c.animalId, c.motivo]).sort(), [['a', 'Vieja o sin dientes'], ['c', 'Sin motivo']]);
});
