import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CriaProd, EventoProd } from '../src/produccion.ts';
import { enRango, finDeCria, produccionPorToro, produccionPorTrabajo, toroQueCuenta } from '../src/produccion.ts';

const sv = (id: string, animalId: string, fecha: string, toro = 'Tsunami'): EventoProd => ({ id, animalId, programa: 'IATF N.º 1', tipo: 'inseminacion', resultado: 'Inseminada', toro, fecha, vieneDe: null });
const dg = (id: string, de: string, animalId: string, resultado: string): EventoProd => ({ id, animalId, programa: 'IATF N.º 1', tipo: 'diagnostico', resultado, toro: '', fecha: '2025-02-01', vieneDe: de });
const cria = (id: string, nacimiento: string, estado = 'Activo', categoria = 'Lactante', bajaFecha: string | null = null): CriaProd => ({ id, nacimiento, estado, categoria, bajaFecha });

test('producción real de un trabajo: preñadas, paridas, mal paridas, destete', () => {
  const evs = [
    sv('s1', 'v1', '2025-01-01'), dg('d1', 's1', 'v1', 'Preñada'),
    sv('s2', 'v2', '2025-01-01'), dg('d2', 's2', 'v2', 'Preñada'),
    sv('s3', 'v3', '2025-01-01'), dg('d3', 's3', 'v3', 'Preñada'),
    sv('s4', 'v4', '2025-01-01'), dg('d4', 's4', 'v4', 'Vacía'),
    sv('s5', 'v5', '2025-01-01'), dg('d5', 's5', 'v5', 'Preñada'),
    sv('s6', 'v6', '2025-01-01'),
    sv('s7', 'v7', '2025-01-01'), dg('d7', 's7', 'v7', 'Preñada'),
  ];
  const hijos: Record<string, CriaProd[]> = {
    v1: [cria('t1', '2025-10-10', 'Activo', 'Destete')],
    v2: [cria('t2', '2025-10-12', 'Muerto', 'Lactante', '2026-01-05')],
    v3: [cria('t3', '2025-10-11', 'Muerto', 'Lactante', '2025-10-11')],
    v5: [cria('t5', '2026-09-01')], // de otro servicio: no cuenta
    v6: [cria('t6', '2025-10-09', 'Activo', 'Lactante')],
  };
  const p = produccionPorTrabajo(evs, (id) => hijos[id] ?? [], '2026-05-01').get('IATF N.º 1')!;
  assert.deepEqual(
    { s: p.servidas, pr: p.prenadas, v: p.vacias, sd: p.sinDiagnostico, pa: p.paridas, mal: p.malParidas, de: p.destetaron, no: p.noDestetaron, la: p.lactando, pp: p.porParir, sp: p.sinParto },
    { s: 7, pr: 6, v: 1, sd: 0, pa: 3, mal: 1, de: 1, no: 1, la: 1, pp: 0, sp: 2 },
  );
});

test('fin de una cría y toros', () => {
  assert.equal(finDeCria(cria('a', '2025-01-01'), '2025-12-01'), 'desteto', 'más de 8 meses vivo');
  assert.equal(finDeCria(cria('a', '2025-11-01'), '2025-12-01'), 'lactando');
  assert.equal(toroQueCuenta('El Criador / Carcaza'), 'Carcaza');
  const t = produccionPorToro([sv('s1', 'v1', '2025-01-01', 'El Criador / Carcaza'), dg('d1', 's1', 'v1', 'Preñada'), sv('s2', 'v2', '2025-01-01', 'Carcaza')],
    [{ padre: 'Carcaza', estado: 'Activo', raza: 'Nelore' }, { padre: 'CARCAZA', estado: 'Muerto', raza: 'Nelore' }], (n) => n.toUpperCase());
  assert.deepEqual(t.get('CARCAZA'), { servicios: 2, prenadas: 1, hijosVivos: 1, hijosTotal: 2, raza: 'Nelore' });
  assert.equal(t.has('EL CRIADOR'), false);
  assert.equal(enRango('2025-01-01', '2025-02-01', '2025-01-15', null), true);
  assert.equal(enRango('2025-01-01', '2025-02-01', '2025-03-01', null), false);
});
