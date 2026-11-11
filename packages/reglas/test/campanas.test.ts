import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gestacion, seleccionarPorTrabajos, trabajosElegibles } from '../src/campanas.ts';
import type { Pasada } from '../src/jornada.ts';

const pas = (id: string, jornadaId: string, animalId: string, noTrab: Pasada['datos']['noTrab'] = null): Pasada => ({
  id, jornadaId, animalId, hora: '10:00:00', orden: 1,
  datos: { leido: '', por: 'chip', peso: null, cc: null, calif: null, nota: '', noTrab, fueraDeLista: false },
});

test('trabajados y no trabajados: la sola asistencia no cuenta', () => {
  const ts = trabajosElegibles({
    jornadas: [{ id: 'j1', nombre: 'Pesaje · 15/08/2026', fecha: '2026-08-15', campanaId: 'c1' }],
    pasadas: [pas('p1', 'j1', 'a'), pas('p2', 'j1', 'b', { motivo: 'Enferma o en tratamiento' }), pas('p3', 'j1', 'c', { motivo: 'Sin cuerpo lúteo', refugo: true })],
    campanas: [{ id: 'c1', nombre: 'Destete 2026', desde: '2026-08-15' }],
    repro: [
      { animalId: 'a', programa: 'IATF N.º 8', tipo: 'inseminacion', resultado: '', fecha: '2026-10-06' },
      { animalId: 'b', programa: 'IATF N.º 8', tipo: 'protocolo', resultado: 'Vino sin aplicar', fecha: '2026-09-24' },
      { animalId: 'd', programa: 'IATF N.º 8', tipo: 'protocolo', resultado: 'No asistió', fecha: '2026-09-24' },
    ],
    sanidad: [{ animalId: 'b', trabajo: 'Vacuna aftosa · mayo 2026', fecha: '2026-05-10' }],
    trabajos: [
      { animalId: 'a', trabajo: 'Pesaje · 20/08/2026', tipo: 'peso', valor: 300, texto: '', fecha: '2026-08-20', pasadaId: '' },
      { animalId: 'b', trabajo: 'Pesaje · 20/08/2026', tipo: 'asistencia', valor: null, texto: '', fecha: '2026-08-20', pasadaId: '' },
    ],
  });
  const t = (k: string) => ts.find((x) => x.clave === k)!;
  assert.deepEqual([...t('j:j1').trabajados].sort(), ['a', 'c'], 'b vino y no se trabajó; c refugada sí se trabajó');
  assert.deepEqual([...t('j:j1').vinieron].sort(), ['a', 'b', 'c']);
  assert.deepEqual([...t('c:c1').trabajados].sort(), ['a', 'c'], 'la campaña junta sus jornadas');
  assert.deepEqual([...t('r:IATF N.º 8').trabajados], ['a']);
  assert.deepEqual([...t('p:Pesaje · 20/08/2026').trabajados], ['a']);
  assert.deepEqual([...t('s:Vacuna aftosa · mayo 2026').trabajados], ['b']);
  assert.equal(ts[0].clave, 'r:IATF N.º 8', 'lo más nuevo primero');
  const ids = ['a', 'b', 'c', 'd', 'e'];
  assert.deepEqual(seleccionarPorTrabajos(ids, [t('j:j1')], 'no'), ['b', 'd', 'e'], 'los no pesados el 15/08');
  assert.deepEqual(seleccionarPorTrabajos(ids, [t('j:j1'), t('s:Vacuna aftosa · mayo 2026')], 'trabajados'), ['a', 'b', 'c']);
  assert.deepEqual(seleccionarPorTrabajos(ids, [], 'no'), ids);
});

test('gestación y parto esperado', () => {
  assert.deepEqual(gestacion('2026-06-01', null, '2026-10-25'), { dias: 146, texto: '4 meses y 24 días', parto: '2027-03-18' });
  assert.equal(gestacion(null, '2027-01-10', '2026-10-25')!.parto, '2027-01-10');
  assert.equal(gestacion(null, null, '2026-10-25'), null);
});

test('cada trabajo va a su lista por tipo (v0.9.22)', async () => {
  const { tipoDeTrabajo } = await import('../src/campanas.ts');
  const { esDia8, RETIRO_IMPLANTES } = await import('../src/protocolo.ts');
  assert.equal(tipoDeTrabajo({ nombre: 'IATF N.º 8 · VACAS Y VAQUILLAS L.A.', modulo: 'Reproducción' }), 'IATF');
  assert.equal(tipoDeTrabajo({ nombre: 'FIV receptoras 2026', modulo: 'Reproducción' }), 'FIV');
  assert.equal(tipoDeTrabajo({ nombre: 'Aspiración 15/10/2026', modulo: 'Reproducción' }), 'Aspiraciones');
  assert.equal(tipoDeTrabajo({ nombre: 'Control 01/09/2026', modulo: 'Reproducción' }), 'Diagnósticos de preñez');
  assert.equal(tipoDeTrabajo({ nombre: 'Pesaje · 20/08/2026', modulo: 'Pesajes' }), 'Pesajes');
  assert.equal(tipoDeTrabajo({ nombre: 'Aftosa · 10/09/2026', modulo: 'Sanidad' }), 'Sanitarios');
  assert.equal(tipoDeTrabajo({ nombre: 'Control lechero · 28/10/2026', modulo: 'Producción lechera' }), 'Controles lecheros');
  assert.equal(tipoDeTrabajo({ nombre: 'Pesaje vaquillas bajo peso · 31/10/2026', modulo: 'Jornada' }), 'Pesajes');
  assert.equal(tipoDeTrabajo({ nombre: 'Aparte de toros · 01/11/2026', modulo: 'Jornada' }), 'Otras jornadas');
  assert.ok(esDia8('Día 8') && esDia8(RETIRO_IMPLANTES) && !esDia8('Día 0'));
});
