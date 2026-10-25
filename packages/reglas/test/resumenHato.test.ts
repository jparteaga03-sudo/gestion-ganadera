import assert from 'node:assert/strict';
import { test } from 'node:test';
import { claseRepro, esVientre, pct, resumirHato, titulo } from '../src/resumenHato.ts';
import type { AnimalResumen } from '../src/resumenHato.ts';

let n = 0;
const a = (x: Partial<AnimalResumen>): AnimalResumen => ({
  id: 'a' + ++n, sexo: 'Hembra', categoria: 'Multípara', lote: 'L1', estado: 'Activo', estadoRepro: '', partoProbable: null, nacimiento: null,
  pesoNacimiento: null, padre: '', raza: 'Nelore', funciones: [], bajaFecha: null, carimbo: null, ...x,
});

test('clase reproductiva y vientres', () => {
  assert.equal(claseRepro('Preñada (IATF)'), 'IATF');
  assert.equal(claseRepro('Preñada (FIV)'), 'FIV');
  assert.equal(claseRepro('Preñada (TE)'), 'FIV');
  assert.equal(claseRepro('Preñada'), 'Otra');
  assert.equal(claseRepro('Pendiente de confirmación'), 'Pendiente');
  assert.equal(claseRepro('Vacía'), 'Vacía');
  assert.equal(claseRepro(''), 'Sin diagnóstico');
  assert.equal(esVientre({ sexo: 'Hembra', categoria: 'Destete' }), false);
  assert.equal(esVientre({ sexo: 'Hembra', categoria: 'Nulípara' }), true);
  assert.equal(esVientre({ sexo: 'Macho', categoria: 'Toro' }), false);
  assert.equal(titulo('EL CRIADOR'), 'El Criador');
  assert.equal(pct(0.2704), '27,0 %');
});

test('resumen del hato: lotes, estado reproductivo, nacimientos, partos y bajas', () => {
  const madre = a({ lote: 'MAT', estadoRepro: 'Vacía', funciones: ['Donante'] });
  const l = [
    a({ lote: 'MAT', estadoRepro: 'Preñada (IATF)', partoProbable: '2026-11-03' }),
    a({ lote: 'MAT', estadoRepro: 'Preñada (FIV)', partoProbable: '2026-10-20' }),
    a({ lote: 'MAT', estadoRepro: 'Preñada', partoProbable: null }),
    a({ lote: 'MAT', estadoRepro: 'Pendiente de confirmación' }),
    madre,
    a({ lote: 'L1', categoria: 'Destete', estadoRepro: 'Vacía' }), // una destete nunca es vacía
    a({ lote: 'L1', sexo: 'Macho', categoria: 'Lactante', nacimiento: '2026-10-05', pesoNacimiento: 30, padre: 'EL CRIADOR' }),
    a({ lote: 'L1', sexo: 'Hembra', categoria: 'Lactante', nacimiento: '2026-10-05', pesoNacimiento: 34, padre: 'DELTA EAO' }),
    a({ lote: 'L1', categoria: 'Lactante', nacimiento: '2026-10-20', estado: 'Muerto', bajaFecha: '2026-10-21' }),
    a({ lote: 'L1', estado: 'Vendido', bajaFecha: '2026-03-01' }),
    a({ lote: 'L1', categoria: 'Primípara', estadoRepro: '' }),
  ];
  const r = resumirHato(l, '2026-10-24', { madreDe: (id) => (id === l[6].id ? madre : undefined) });
  assert.equal(r.total, 9);
  assert.equal(r.vientres, 6);
  assert.deepEqual(r.repro, { IATF: 1, FIV: 1, Otra: 1, Pendiente: 1, 'Vacía': 1, 'Sin diagnóstico': 1 });
  assert.equal(r.prenadas, 3);
  const mat = r.lotes.find((x) => x.lote === 'MAT')!;
  assert.deepEqual([mat.total, mat.iatf, mat.fiv, mat.otra, mat.pendiente, mat.vacias, mat.otros], [5, 1, 1, 1, 1, 1, 0]);
  const l1 = r.lotes.find((x) => x.lote === 'L1')!;
  assert.equal(l1.vacias, 0, 'la destete «vacía» va a otros');
  assert.equal(l1.otros, 4);
  assert.equal(r.nacimientos.n, 3);
  assert.equal(r.nacimientos.muertos, 1);
  assert.equal(r.nacimientos.porDia[4], 2);
  assert.equal(r.nacimientos.porDia.length, 31);
  assert.deepEqual(r.nacimientos.peso, { promedio: 32, min: 30, max: 34, n: 2 });
  assert.deepEqual(r.nacimientos.madres[0], ['sin madre en la app', 2]);
  assert.ok(r.nacimientos.madres.some(([k]) => k === 'donantes'));
  assert.ok(r.nacimientos.toros.some(([k]) => k === 'El Criador'));
  assert.deepEqual(r.partos30, { n: 1, iatf: 1, fiv: 0, otra: 0 });
  assert.deepEqual(r.partosPorMes, [{ clave: 'cumplida', n: 1 }, { clave: '2026-11', n: 1 }, { clave: 'sin fecha', n: 1 }]);
  assert.deepEqual(r.bajasAnio, { anio: '2026', muertes: 1, ventas: 1, descartes: 0, mortalidad: 1 / 11 });
});
