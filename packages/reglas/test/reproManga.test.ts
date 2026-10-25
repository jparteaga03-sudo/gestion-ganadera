import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detallePendiente, pendienteConfirmacion, reproDeManga, textoPendiente } from '../src/reproManga.ts';

const t = (id: string, animalId: string, fecha: string, tipo: string, texto: string, datos?: Record<string, unknown>) =>
  ({ id, animalId, fecha, tipo, texto, resultado: '', trabajo: 'IATF piloto · día 3', origen: 'Manga · IATF piloto · día 3 · 08:00', datos });

test('la manga entra a la hoja de vida reproductiva con su trabajo', () => {
  const r = reproDeManga([
    t('1', 'a', '2026-10-03', 'servicio', 'Amoled', { tipo: 'inseminacion' }),
    t('2', 'a', '2026-11-10', 'diagnostico', 'Preñada'),
    t('3', 'b', '2026-10-03', 'servicio', 'E-12', { tipo: 'transferencia' }),
    t('4', 'c', '2026-11-10', 'diagnostico', 'Vacía'),
    t('5', 'a', '2026-10-03', 'peso', ''),
  ], () => 'IATF prueba piloto', [{ id: 'x1', animalId: 'c', fecha: '2026-09-01', tipo: 'inseminacion', toro: 'Futuro' }]);
  assert.equal(r.length, 4);
  const ia = r.find((e) => e.id === 'manga-1')!;
  assert.equal(ia.tipo, 'inseminacion'); assert.equal(ia.toro, 'Amoled'); assert.equal(ia.programa, 'IATF prueba piloto');
  const dg = r.find((e) => e.id === 'manga-2')!;
  assert.equal(dg.vieneDe, 'manga-1'); assert.equal(dg.resultado, 'Preñada'); assert.equal(dg.toro, 'Amoled');
  assert.equal(r.find((e) => e.id === 'manga-3')!.tipo, 'transferencia');
  assert.equal(r.find((e) => e.id === 'manga-4')!.vieneDe, 'x1', 'enlaza con el servicio del Excel');
});

test('pendiente de confirmación: servida sin diagnóstico, con fecha y días', () => {
  const ev = [{ tipo: 'inseminacion', fecha: '2026-10-03', resultado: 'Inseminada', toro: 'Amoled' }];
  const p = pendienteConfirmacion(ev, '2026-10-25')!;
  assert.deepEqual(p, { tipo: 'inseminacion', fecha: '2026-10-03', dias: 22, toro: 'Amoled' });
  assert.equal(textoPendiente(p), 'PENDIENTE DE CONFIRMACIÓN · inseminada el 03/10/2026 · hace 22 días');
  assert.equal(pendienteConfirmacion([...ev, { tipo: 'diagnostico', fecha: '2026-11-10', resultado: 'Preñada', toro: '' }], '2026-11-12'), null);
  assert.equal(pendienteConfirmacion(ev, '2027-08-01'), null, 'muy viejo');
  assert.equal(pendienteConfirmacion(ev, '2026-10-25', '2026-10-20'), null, 'parió después del servicio');
  assert.equal(pendienteConfirmacion([], '2026-10-25'), null);
  assert.equal(detallePendiente({ estadoRepro: 'Pendiente de confirmación', fechaServicio: '2026-10-03' }, '2026-10-25'), 'servida el 03/10/2026 · hace 22 días');
});
