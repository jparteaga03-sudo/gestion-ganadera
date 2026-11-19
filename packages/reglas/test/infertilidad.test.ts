import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { EvInf } from '../src/infertilidad.ts';
import { abortosDetectados, candidatasAutomaticas, infertilidad } from '../src/infertilidad.ts';

let n = 0;
const ev = (animal: string, tipo: string, fecha: string, resultado = '', vieneDe: string | null = null, id = 'e' + n++): EvInf => ({ id, animal, tipo, fecha, resultado, vieneDe, programa: 'P', toro: '' });

test('preñada y después vacía, sin parto en el medio, es un aborto', () => {
  const evs = [
    ev('a', 'inseminacion', '2026-01-10', 'Inseminada', null, 's1'),
    ev('a', 'diagnostico', '2026-02-20', 'Preñada', 's1'),
    ev('a', 'control', '2026-06-01', 'Vacía'),
    // b: preñada y parió (la cría está anotada): el vacío después del parto no es aborto
    ev('b', 'inseminacion', '2025-01-10', 'Inseminada'),
    ev('b', 'diagnostico', '2025-02-20', 'Preñada'),
    ev('b', 'control', '2025-11-20', 'Vacía'),
    // c: preñada y vacía mucho después (el parto no está anotado): no se cuenta como aborto
    ev('c', 'inseminacion', '2025-01-10', 'Inseminada'),
    ev('c', 'diagnostico', '2025-02-20', 'Preñada'),
    ev('c', 'control', '2026-01-15', 'Vacía'),
  ];
  const nac = new Map([['b', ['2025-10-20']]]);
  const r = abortosDetectados(evs, nac);
  assert.deepEqual(r.map((x) => [x.animal, x.fecha, x.servicio?.id ?? null]), [['a', '2026-06-01', 's1']]);
});

test('dos abortos o tres servicios seguidos sin ternero = candidata a descarte', () => {
  const evs = [
    // d: dos abortos anotados
    ev('d', 'control', '2025-05-01', 'Aborto'),
    ev('d', 'control', '2026-04-01', 'Aborto (detectado)'),
    // e: tres servicios improductivos seguidos (vacía, re-servida, vacía) y uno sin datos todavía
    ev('e', 'inseminacion', '2025-03-01', 'Inseminada', null, 'x1'), ev('e', 'diagnostico', '2025-04-10', 'Vacía', 'x1'),
    ev('e', 'inseminacion', '2025-05-01', 'Inseminada', null, 'x2'),
    ev('e', 'inseminacion', '2025-06-01', 'Inseminada', null, 'x3'), ev('e', 'diagnostico', '2025-07-10', 'Vacía', 'x3'),
    ev('e', 'inseminacion', '2026-10-20', 'Inseminada', null, 'x4'),
    // f: dos vacías y después parió: la racha se corta
    ev('f', 'inseminacion', '2024-03-01', 'Inseminada', null, 'y1'), ev('f', 'diagnostico', '2024-04-10', 'Vacía', 'y1'),
    ev('f', 'inseminacion', '2024-05-01', 'Inseminada', null, 'y2'), ev('f', 'diagnostico', '2024-06-10', 'Vacía', 'y2'),
    ev('f', 'inseminacion', '2024-07-01', 'Inseminada', null, 'y3'), ev('f', 'diagnostico', '2024-08-10', 'Preñada', 'y3'),
    ev('f', 'inseminacion', '2025-06-01', 'Inseminada', null, 'y4'), ev('f', 'diagnostico', '2025-07-10', 'Vacía', 'y4'),
    // g: preñada ahora: no es candidata aunque antes falló dos veces
    ev('g', 'inseminacion', '2026-01-01', 'Inseminada', null, 'z1'), ev('g', 'diagnostico', '2026-02-10', 'Vacía', 'z1'),
    ev('g', 'inseminacion', '2026-03-01', 'Inseminada', null, 'z2'), ev('g', 'diagnostico', '2026-04-10', 'Vacía', 'z2'),
    ev('g', 'inseminacion', '2026-05-01', 'Inseminada', null, 'z3'), ev('g', 'diagnostico', '2026-06-10', 'Preñada', 'z3'),
  ];
  const info = infertilidad(evs, new Map([['f', ['2025-04-10']]]), [], '2026-10-27');
  assert.deepEqual(info.get('d')!.abortos, ['2025-05-01', '2026-04-01']);
  assert.deepEqual(info.get('e')!.racha, ['2025-03-01', '2025-05-01', '2025-06-01']);
  assert.deepEqual(info.get('f')!.racha, ['2025-06-01'], 'parió: se corta');
  assert.equal(info.get('g')?.racha.length ?? 0, 0);
  const c = candidatasAutomaticas(info, () => true);
  assert.deepEqual(c.map((x) => x.animalId).sort(), ['d', 'e']);
  assert.equal(c.find((x) => x.animalId === 'd')!.motivo, '2 abortos (01/05/2025, 01/04/2026)');
  assert.equal(c.find((x) => x.animalId === 'e')!.motivo, '3 servicios seguidos sin ternero (01/03/2025, 01/05/2025, 01/06/2025)');
});

test('19/11/2026: la vaca con parto atrasado que el veterinario palpa vacía en la manga suma un aborto', () => {
  const evs = [
    ev('g', 'transferencia', '2026-02-01', 'Transferida', null, 'g1'),
    ev('g', 'diagnostico', '2026-03-08', 'Preñada', 'g1'),
    { ...ev('g', 'diagnostico', '2026-11-16', 'Vacía'), origen: 'Manga · Asistencia · 16/11/2026 · 14:47' },
    // h: el mismo vacío tardío, pero del Excel: puede ser un parto sin anotar (no se cuenta)
    ev('h', 'transferencia', '2026-02-01', 'Transferida', null, 'h1'),
    ev('h', 'diagnostico', '2026-03-08', 'Preñada', 'h1'),
    ev('h', 'diagnostico', '2026-11-16', 'Vacía'),
  ];
  const r = abortosDetectados(evs, new Map());
  assert.deepEqual(r.map((x) => [x.animal, x.fecha, x.servicio?.id ?? null]), [['g', '2026-11-16', 'g1']]);
});
