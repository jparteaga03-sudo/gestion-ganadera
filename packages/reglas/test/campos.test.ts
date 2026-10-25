import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAMPO_POR_CLAVE, CAMPOS_ANIMAL, esTituloConocido, leerFecha, funcionesSugeridas, identificacionDe, pareceTitulo, revisarIdentificacion } from '../src/campos.ts';
import type { AnimalCampos, ClaveCampo } from '../src/campos.ts';

const vacio: AnimalCampos = {
  eid: '', eid4: '', lomo: '', ternero: '', rgn: '', rgd: '', la: '', areteA: '', raza: 'Pendiente', mocho: false, grado: '', sexo: '',
  nacimiento: null, categoria: 'Por definir', lote: '', funciones: [], estado: 'Activo', madreEid: '', madreLid: '', donante: '', padre: '',
  estadoRepro: '', fechaServicio: null, partoProbable: null, nota: '',
};
const esc = (k: ClaveCampo, t: string, a: Partial<AnimalCampos> = {}) => CAMPO_POR_CLAVE.get(k)!.escribir(t, { ...vacio, ...a });

test('chip: 15 números, 4 números van al arete del chip perdido, el resto es error', () => {
  assert.deepEqual(esc('eid', '982 000000012345').cambio, { eid: '982000000012345', eid4: '' });
  const r = esc('eid', '4321');
  assert.deepEqual(r.cambio, { eid: '', eid4: '4321' });
  assert.ok(r.aviso);
  assert.ok(esc('eid', '98200000001234').error);
});

test('raza como en tu Excel', () => {
  assert.deepEqual(esc('raza', 'GIROLANDO').cambio, { raza: 'Girolando' });
  assert.deepEqual(esc('raza', 'HOLANDO').cambio, { raza: 'Holstein' });
  assert.deepEqual(esc('raza', 'NELORE MOCHO').cambio, { raza: 'Nelore', mocho: true });
  assert.deepEqual(esc('raza', 'criolla de gyr').cambio, { raza: 'Criolla de Gyr' });
  assert.equal(esc('raza', '').cambio?.raza, 'Pendiente');
  assert.ok(esc('raza', 'AF-1234').error, 'un registro L.A. no es una raza');
});

test('sexo, categoría y estado', () => {
  assert.deepEqual(esc('sexo', 'HEMBRA').cambio, { sexo: 'Hembra' });
  assert.deepEqual(esc('sexo', 'm').cambio, { sexo: 'Macho' });
  assert.ok(esc('sexo', 'ACTIVO').error);
  assert.deepEqual(esc('categoria', 'PRIMIPARA').cambio, { categoria: 'Primípara' });
  assert.deepEqual(esc('categoria', 'DONANTE').cambio, { categoria: 'Multípara', funciones: ['Donante'] });
  assert.deepEqual(esc('estado', 'ENPRODUCCIÓN').cambio, { estado: 'Activo' }, 'ESTADO ya no marca el ordeño (24/10/2026)');
  assert.ok(esc('estado', 'HEMBRA').error);
});

test('registros y arete ASOCEBÚ', () => {
  assert.deepEqual(esc('rgn', 'prb-0019').cambio, { rgn: 'PRB-0019' });
  assert.deepEqual(esc('rgn', '9001-A').cambio, { rgn: '', areteA: '9001-A' });
  assert.deepEqual(esc('areteA', '9005A').cambio, { areteA: '9005-A' });
  assert.ok(esc('areteA', 'PRBL-0125').error);
  const rev = CAMPO_POR_CLAVE.get('areteA')!.revisar!;
  assert.ok(rev({ ...vacio, areteA: '9005-A', raza: 'Nelore' }, '2026-10-14')?.error);
  assert.equal(rev({ ...vacio, areteA: '9005-A', raza: 'Girolando' }, '2026-10-14'), null);
});

test('fechas pegadas de Excel', () => {
  assert.equal(leerFecha('06/01/2027'), '2027-01-06');
  assert.equal(leerFecha('6/1/27'), '2027-01-06');
  assert.equal(leerFecha('2027-01-06'), '2027-01-06');
  assert.equal(leerFecha('6-ene-27'), '2027-01-06');
  assert.equal(leerFecha('46393'), '2027-01-06');
  assert.equal(leerFecha(''), null);
  assert.equal(leerFecha('31/02/2026'), 'error');
  assert.equal(leerFecha('PENDIENTE'), 'error');
  const rev = CAMPO_POR_CLAVE.get('partoProbable')!.revisar!;
  assert.equal(rev({ ...vacio, fechaServicio: '2026-03-29', partoProbable: '2027-01-06' }, '2026-10-14'), null);
  assert.ok(rev({ ...vacio, fechaServicio: '2026-03-29', partoProbable: '2027-06-01' }, '2026-10-14')?.aviso);
});

test('funciones', () => {
  assert.deepEqual(esc('funciones', 'vientre · donante').cambio, { funciones: ['Vientre', 'Donante'] });
  assert.deepEqual(esc('funciones', 'Ordeño, Vientre').cambio, { funciones: ['Ordeño', 'Vientre'] });
  assert.ok(esc('funciones', 'Lechera').error);
  assert.deepEqual(funcionesSugeridas({ categoria: 'Multípara', lote: 'COMERCIALES RECEPTORAS FIV', estado: 'Activo', sexo: 'Hembra' }), ['Receptora']);
  assert.deepEqual(funcionesSugeridas({ categoria: 'Primípara', lote: 'L.A. VACIAS', estado: 'Activo', sexo: 'Hembra' }), ['Vientre']);
  assert.deepEqual(funcionesSugeridas({ categoria: 'Lactante', lote: 'RECEPTORAS FICTICIAS', estado: 'Activo', sexo: 'Hembra' }), [], 'la cría nacida en la tropa de receptoras no es receptora');
});

test('identificación y títulos', () => {
  assert.equal(identificacionDe({ ...vacio, eid4: '4321' }), 'arete del chip …4321');
  assert.equal(identificacionDe({ ...vacio, lomo: '1-101' }), 'lomo 1-101');
  assert.ok(revisarIdentificacion(vacio)?.error);
  assert.ok(pareceTitulo('RAZA', CAMPO_POR_CLAVE.get('raza')!));
  assert.ok(pareceTitulo('RECEPTORA O MADRE NATURAL\n(EID)', CAMPO_POR_CLAVE.get('madreEid')!));
  assert.ok(!pareceTitulo('GIROLANDO', CAMPO_POR_CLAVE.get('raza')!));
  assert.ok(!pareceTitulo('EID', CAMPO_POR_CLAVE.get('raza')!), 'un título de otra columna no cuenta');
  assert.ok(pareceTitulo('GENERO', CAMPO_POR_CLAVE.get('sexo')!));
  assert.ok(esTituloConocido('ARETE ASOCEBÚ (GIROLANDO)'));
  assert.ok(!esTituloConocido('982000000012345'));
});

test('orden de las columnas igual al INVENTARIO GENERAL del 14/10', () => {
  assert.deepEqual(CAMPOS_ANIMAL.slice(0, 8).map((c) => c.titulo), ['Chip (EID)', 'Lomo (LID)', 'N.º ternero', 'Arete ASOCEBÚ', 'RGN', 'RGD', 'Registro L.A.', 'Raza']);
  const i = CAMPOS_ANIMAL.findIndex((c) => c.clave === 'categoria');
  assert.deepEqual(CAMPOS_ANIMAL.slice(i, i + 12).map((c) => c.clave),
    ['categoria', 'lote', 'madreEid', 'madreLid', 'donante', 'padre', 'estado', 'sexo', 'nota', 'partoProbable', 'fechaServicio', 'estadoRepro']);
});
