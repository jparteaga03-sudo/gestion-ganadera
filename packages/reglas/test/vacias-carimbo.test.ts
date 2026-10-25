import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aplicaRepro, carimboDe, CAMPOS_ANIMAL, esVacia } from '../src/campos.ts';
import { carimboCelda } from '../src/importador.ts';
import { grupoRepro, interpretarPregunta, cumplePregunta } from '../src/preguntas.ts';

test('lactantes, destetes y machos nunca cuentan como vacías', () => {
  assert.equal(esVacia({ sexo: 'Hembra', categoria: 'Primípara', estadoRepro: 'Vacía' }), true);
  assert.equal(esVacia({ sexo: 'Hembra', categoria: 'Lactante', estadoRepro: 'Vacía' }), false);
  assert.equal(esVacia({ sexo: 'Hembra', categoria: 'Destete', estadoRepro: 'Vacía' }), false);
  assert.equal(esVacia({ sexo: 'Macho', categoria: 'Torillo', estadoRepro: 'Vacía' }), false);
  assert.equal(aplicaRepro({ sexo: 'Hembra', categoria: 'Nulípara' }), true);
  assert.equal(grupoRepro({ estadoRepro: 'Vacía', fechaServicio: null, sexo: 'Hembra', categoria: 'Destete' }), 'No aplica');
  assert.equal(grupoRepro({ estadoRepro: 'Vacía', fechaServicio: null, sexo: 'Hembra', categoria: 'Multípara' }), 'Vacía');
  const campo = CAMPOS_ANIMAL.find((c) => c.clave === 'estadoRepro')!;
  assert.match(campo.revisar!({ sexo: 'Hembra', categoria: 'Lactante', estadoRepro: 'Vacía', fechaServicio: null } as never, '2026-10-25')!.aviso!, /no lleva estado reproductivo/);
});

test('carimbo: columna, año de nacimiento, escrito a mano y en las preguntas', () => {
  assert.equal(carimboCelda('2022', null), 2022);
  assert.equal(carimboCelda('22', '2021-05-01'), 2022, 'la columna CARIMBO manda');
  assert.equal(carimboCelda('', '2024-08-15'), 2024);
  assert.equal(carimboCelda(null, null), null);
  assert.equal(carimboDe({ carimbo: null, nacimiento: '2025-01-02' }), 2025);
  const campo = CAMPOS_ANIMAL.find((c) => c.clave === 'carimbo')!;
  assert.deepEqual(campo.escribir('2019', {} as never).cambio, { carimbo: 2019 });
  assert.deepEqual(campo.escribir('19', {} as never).cambio, { carimbo: 2019 });
  assert.ok(campo.escribir('abc', {} as never).error);
  const it = interpretarPregunta('¿Cuántas vacas carimbo 2022 hay?', { hoy: '2026-10-25', lotes: [], productos: [] });
  assert.deepEqual(it.filtro.carimbos, ['2022']);
  const base = { estado: 'Activo', lote: 'X', categoria: 'Multípara', sexo: 'Hembra', raza: 'Nelore', estadoRepro: '', fechaServicio: null, partoProbable: null, tipoRegistro: '', funciones: [] };
  const x = { ultimaVez: null, productos: [], alertas: [] };
  assert.equal(cumplePregunta({ ...base, carimbo: 2022 }, it.filtro, x), true);
  assert.equal(cumplePregunta({ ...base, nacimiento: '2022-03-01' }, it.filtro, x), true);
  assert.equal(cumplePregunta({ ...base, carimbo: 2021 }, it.filtro, x), false);
  assert.deepEqual(interpretarPregunta('nacidas en 2024', { hoy: '2026-10-25', lotes: [], productos: [] }).filtro.carimbos, ['2024']);
});
