import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reconocerColumnasPegadas, unirFilas } from '../src/pegado.ts';
import { CAMPOS_ANIMAL } from '../src/campos.ts';

const destinos = CAMPOS_ANIMAL.map((c) => ({ clave: c.clave, titulo: c.titulo }));

test('reconoce los títulos de tu Excel y los de la app', () => {
  const t = ['NUM', 'EID', 'LID', 'TERNERO N°', 'ARETE ASOCEBÚ (GIROLANDO)', 'RGN', 'RGD', 'REGISTRO L.A.', 'RAZA', 'PESO AL NACIMIENTO', 'GENERO', 'Funciones', 'FECHA PROBABE DE PARTO'];
  assert.deepEqual(reconocerColumnasPegadas(t, destinos), [null, 'eid', 'lomo', 'ternero', 'areteA', 'rgn', 'rgd', 'la', 'raza', null, 'sexo', 'funciones', 'partoProbable']);
  assert.deepEqual(reconocerColumnasPegadas(['RAZA', 'RAZA'], destinos), ['raza', null]);
});

const A = [
  { id: 'a', eid: '982000000012345', eid4: '', lomo: '1-101', ternero: '', raza: 'Nelore' },
  { id: 'b', eid: '', eid4: '4321', lomo: '', ternero: '', raza: 'Girolando' },
  { id: 'c', eid: '', eid4: '', lomo: '', ternero: '297', raza: 'Nelore' },
  { id: 'd', eid: '', eid4: '', lomo: '', ternero: '0297', raza: 'Girolando' },
  { id: 'e', eid: '', eid4: '', lomo: '144', ternero: '231', raza: 'Nelore' },
  { id: 'f', eid: '', eid4: '', lomo: '144', ternero: '', raza: 'Criolla' },
];

test('une cada fila con su animal por chip, chip perdido, ternero (con raza) o lomo', () => {
  const dest = ['eid', 'lomo', 'ternero', 'raza'];
  const filas = [
    ['982 000000012345', '', '', 'NELORE'],
    ['4321', '', '', 'GIROLANDO'],
    ['', '', '297', 'GIROLANDO'],
    ['', '', '297', ''],
    ['', '144', '231', 'NELORE'],
    ['', '144', '', ''],
    ['', '', '', ''],
    ['982000000000000', '', '', ''],
  ];
  const r = unirFilas(filas, dest, A);
  assert.deepEqual(r.map((x) => x.animal?.id ?? null), ['a', 'b', 'd', null, 'e', null, null]);
  assert.equal(r[3].candidatos, 2, 'ternero 297 repetido sin raza: hay que elegir');
  assert.equal(r[5].candidatos, 2, 'lomo 144 repetido');
  assert.equal(r[6].candidatos, 0, 'chip que no está en la app');
  assert.equal(r[0].por, 'chip');
  assert.equal(r[1].por, 'últimos 4 del chip');
  assert.equal(r[4].por, 'N.º de ternero');
});
