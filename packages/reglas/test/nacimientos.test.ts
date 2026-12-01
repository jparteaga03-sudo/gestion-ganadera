import assert from 'node:assert/strict';
import { test } from 'node:test';
import { categoriaTrasParto, hijosRecientes, numeroPartos, leerPeso, nacidosPorMes, partosEsperados, pesoNacerPorRazaSexo, propuestaDelServicio, quedaAlPie, revisarParto, revisarTropasSeparadas } from '../src/nacimientos.ts';
import { pesoNacer } from '../src/importador.ts';

const cria = (x: Partial<{ ternero: string; eid: string; sexo: string; peso: string; viva: boolean; raza: string }> = {}) =>
  ({ ternero: 'T-100', eid: '', sexo: 'Hembra', peso: '32', viva: true, raza: 'Nelore', ...x });
const ex = { terneros: new Set(['T-5']), chips: new Set(['982000456570419']) };

test('revisión del parto como en el prototipo', () => {
  assert.deepEqual(revisarParto('Normal', [cria()], ex), []);
  assert.deepEqual(revisarParto('Normal', [cria({ ternero: '' })], ex), ['escribe el número de ternero.']);
  assert.match(revisarParto('Normal', [cria({ raza: 'Pendiente' })], ex)[0], /elige la raza de la cría/);
  assert.deepEqual(revisarParto('Normal', [cria({ viva: false, raza: 'Pendiente', ternero: '' })], ex), []);
  assert.match(revisarParto('Normal', [cria({ peso: '9' })], ex)[0], /entre 10 y 70/);
  assert.match(revisarParto('Normal', [cria({ ternero: 't-5' })], ex)[0], /T-5 ya existe/);
  assert.match(revisarParto('Mellizos', [cria(), cria()], ex)[0], /Cría 2: el número de ternero T-100 ya existe/);
  assert.match(revisarParto('Normal', [cria({ eid: '982000456570419' })], ex)[0], /ya es de otro animal/);
  assert.deepEqual(revisarParto('Mortinato', [cria({ viva: false, ternero: '', sexo: '', peso: '' })], ex), [], 'muerta sin número ni peso se puede');
  assert.deepEqual(revisarParto('Aborto', [], ex), []);
  assert.equal(leerPeso('32,5 kg'), 32.5);
  assert.equal(leerPeso(''), null);
});

test('la madre y las crías al pie', () => {
  assert.equal(categoriaTrasParto('Nulípara', 'Normal'), 'Primípara');
  assert.equal(categoriaTrasParto('Primípara', 'Mellizos'), 'Multípara');
  assert.equal(categoriaTrasParto('Multípara', 'Normal'), 'Multípara');
  assert.equal(categoriaTrasParto('Nulípara', 'Aborto'), 'Nulípara');
  assert.equal(quedaAlPie('LECHERIA', true), false, 'en lechería nunca al pie');
  assert.equal(quedaAlPie('VACAS CON CRÍA', true), true);
});

test('propuesta del último servicio y partos esperados', () => {
  const s = [
    { tipo: 'inseminacion', fecha: '2025-11-03', toro: 'Amoled', donante: '' },
    { tipo: 'transferencia', fecha: '2026-01-10', toro: 'Imperador', donante: 'AFSA-121' },
    { tipo: 'inseminacion', fecha: '2026-12-01', toro: 'Futuro', donante: '' },
  ];
  assert.deepEqual(propuestaDelServicio(s, '2026-10-20'), { padre: 'Imperador', metodo: 'FIV', donante: 'AFSA-121', fecha: '2026-01-10', raza: '' });
  assert.deepEqual(propuestaDelServicio(s.slice(0, 1), '2026-08-15'), { padre: 'Amoled', metodo: 'IA', donante: '', fecha: '2025-11-03', raza: '' });
  const a = (id: string, partoProbable: string | null, x = {}) => ({ id, partoProbable, fechaServicio: null, estado: 'Activo', sexo: 'Hembra', estadoRepro: 'Preñada', ...x });
  const r = partosEsperados([a('1', '2026-11-10'), a('2', '2027-03-01'), a('3', '2026-10-01'), a('4', '2026-11-01', { estado: 'Muerto' })], '2026-10-25', 30);
  assert.deepEqual(r.map((x) => [x.a.id, x.faltan]), [['3', -24], ['1', 16]]);
});

test('resúmenes y peso al nacer del Excel', () => {
  const p = (fecha: string, vivas: number, muertas: number) => ({ id: fecha, madreId: 'm', fecha, tipo: 'Normal', alPie: true, separado: false, padre: '', metodo: '', donante: '', nota: '',
    crias: [...Array(vivas).fill(true), ...Array(muertas).fill(false)].map((viva) => ({ animalId: '', ternero: '', eid: '', sexo: 'Hembra', peso: 30, viva, raza: 'Nelore' })) });
  assert.deepEqual(nacidosPorMes([p('2026-10-01', 1, 0), p('2026-10-20', 1, 1), p('2026-09-02', 0, 1)]), [
    { mes: '2026-10', partos: 2, vivas: 2, muertas: 1 }, { mes: '2026-09', partos: 1, vivas: 0, muertas: 1 },
  ]);
  assert.deepEqual(pesoNacerPorRazaSexo([{ raza: 'Nelore', sexo: 'Macho', pesoNacimiento: 34 }, { raza: 'Nelore', sexo: 'Macho', pesoNacimiento: 30 }, { raza: 'Gyr', sexo: 'Hembra', pesoNacimiento: null }]),
    [{ raza: 'Nelore', sexo: 'Macho', n: 2, promedio: 32, min: 30, max: 34 }]);
  assert.equal(pesoNacer(32), 32);
  assert.equal(pesoNacer('28,5'), 28.5);
  assert.equal(pesoNacer(0), null);
  assert.equal(pesoNacer('SIN DATO'), null);
});

test('categoría por número de partos (de ahora en adelante)', () => {
  assert.equal(categoriaTrasParto('Destete', 'Normal'), 'Primípara', 'una vaquilla que pare pasa a primípara');
  assert.equal(categoriaTrasParto('Nulípara', 'Normal', 2), 'Multípara', 'si la app ya le conoce otro parto');
  assert.equal(categoriaTrasParto('Primípara', 'Normal', 1), 'Multípara', 'el paso manda aunque falten hijos en el Excel');
  assert.equal(categoriaTrasParto('Toro', 'Normal'), 'Toro');
  assert.equal(categoriaTrasParto('Primípara', 'Aborto', 2), 'Primípara', 'un aborto no suma');
});

test('número de partos sin contar dos veces el mismo', () => {
  assert.equal(numeroPartos([]), 0);
  assert.equal(numeroPartos(['2024-08-01', '2024-08-01']), 1, 'mellizos = un parto');
  assert.equal(numeroPartos(['2023-07-10', '2024-08-01']), 2);
  assert.equal(numeroPartos(['2024-08-01'], [{ fecha: '2024-08-02', tipo: 'Normal' }]), 1, 'la cría del parto registrado es el mismo parto');
  assert.equal(numeroPartos(['2024-08-01'], [{ fecha: '2025-09-01', tipo: 'Mortinato' }, { fecha: '2026-03-01', tipo: 'Aborto' }]), 2);
  assert.equal(numeroPartos([null, '2024-08-01']), 2, 'un hijo sin fecha cuenta aparte');
});

test('25/11/2026: una FIV que pare 297 días después de la transferencia sigue siendo de ese embrión', () => {
  const s = [{ tipo: 'transferencia', fecha: '2026-02-01', toro: 'El Criador', donante: 'SAUS-M143', razaEsperada: 'Gyr' }];
  assert.deepEqual(propuestaDelServicio(s, '2026-11-25'), { padre: 'El Criador', metodo: 'FIV', donante: 'SAUS-M143', fecha: '2026-02-01', raza: 'Gyr' });
});

test('hijosRecientes: avisa del hijo de menos de 11 meses (madre repetida, 25/11/2026)', () => {
  const l = hijosRecientes([
    { id: 'a', texto: 'ternero 331', fecha: '2026-11-13' },
    { id: 'a', texto: 'ternero 331', fecha: '2026-11-13' },
    { id: 'b', texto: 'ternero 12', fecha: '2025-10-01' },
  ], '2026-11-06');
  assert.deepEqual(l.map((h) => [h.texto, h.dias]), [['ternero 331', 7]]);
});

test('separar la cría de la madre pide la tropa de cada una (27/11/2026)', () => {
  // al pie: no se pregunta
  assert.deepEqual(revisarTropasSeparadas(false, '', [cria()]), []);
  assert.deepEqual(revisarTropasSeparadas(true, '', [cria()]), ['Elige la tropa a la que va la madre.', 'Elige la tropa a la que va la cría.']);
  assert.deepEqual(revisarTropasSeparadas(true, 'LECHERIA', [{ ...cria(), lote: 'LACTANTES LECHERIA' }]), []);
  // mellizos: la muerta y la que no tiene número no van a ninguna tropa
  assert.deepEqual(revisarTropasSeparadas(true, 'LECHERIA', [cria(), { ...cria(), viva: false }, { ...cria(), ternero: '' }]), ['Elige la tropa a la que va la cría 1.']);
});
