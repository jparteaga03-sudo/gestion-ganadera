import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REGLAS_BASE, alertasVacunas, esDeRegla, estadoVacuna, evaluarReglas, reglaAFila, reglaDeFila, tienePalabra, textoRegla, validarRegla } from '../src/vacunasObligatorias.ts';

const hoy = '2026-10-25';
const R = (id: string) => REGLAS_BASE.find((r) => r.id === id)!;
const A = (id: string, nacimiento: string | null, sexo = 'Hembra', categoria = 'Lactante', estado = 'Activo') => ({ id, estado, sexo, categoria, raza: 'Nelore', nacimiento });
const ap = (animalId: string, fecha: string | null, producto: string, tipoProducto = 'Vacuna') => ({ animalId, fecha, producto, tipoProducto });

test('productos por palabras, sin tildes ni mayúsculas, y palabras cortas enteras', () => {
  assert.equal(esDeRegla(R('regla-brucelosis-c19'), ap('x', null, 'Vacuna Brucelosis Cepa 19')), true);
  assert.equal(esDeRegla(R('regla-brucelosis-c19'), ap('x', null, 'Brucelosis RB51')), false, 'RB51 no es B19');
  assert.equal(esDeRegla(R('regla-brucelosis-rb51'), ap('x', null, 'Brucelosis RB-51')), true);
  assert.equal(esDeRegla(R('regla-clostridiales'), ap('x', null, 'Polivalente Clostridial (Mancha y Gangrena)')), true);
  assert.equal(esDeRegla(R('regla-rabia'), ap('x', null, 'RABIA PARESIANTE')), true);
  assert.equal(tienePalabra('VAC IBR-DVB', 'ibr'), true);
  assert.equal(tienePalabra('FIBRA', 'ibr'), false);
  assert.equal(tienePalabra('Leptospirosis', 'lepto'), true);
});

test('calendario de la cabaña: series de dosis, vencidas, ya y próximas', () => {
  const hato = [
    A('t1', '2026-08-10'), // 2 meses y medio: clostridiales ya (2–3 meses)
    A('t2', '2026-07-01', 'Macho'), // 3 meses 24 días: clostridiales vencida (ventana hasta 31/10? no: hasta 3 meses = 31/10 → ya); rabia ya
    A('t3', '2026-05-01', 'Hembra'), // 5 meses: B19 ya; clostridiales con 1.ª dosis el 01/09 → refuerzo 22/09–01/10 vencido
    A('t4', '2025-12-01', 'Hembra', 'Destete'), // 10 meses sin B19: B19 fuera de edad; RB51 ya
    A('t5', '2025-12-01', 'Hembra', 'Destete'), // con B19: RB51 no le toca
    A('v1', '2020-01-01', 'Hembra', 'Multípara'), // rabia completa en 2025 → anual vencida
    A('m1', '2026-06-01', 'Macho'), // macho: B19 nunca
  ];
  const aps = [
    ap('t3', '2026-09-01', 'Clostridial polivalente'),
    ap('t5', '2026-07-01', 'Vacuna brucelosis cepa 19'),
    ap('v1', '2025-03-01', 'Rabia paresiante'), ap('v1', '2025-04-01', 'Rabia paresiante'),
  ];
  const rs = evaluarReglas(REGLAS_BASE, hato, aps, hoy);
  const de = (id: string) => rs.find((r) => r.regla.id === id)!;
  const clos = de('regla-clostridiales');
  assert.deepEqual(clos.ya.map((x) => x.a.id).sort(), ['t1', 't2']);
  // m1 (4 meses y 24 días) se pasó de la ventana de 2 a 3 meses: vencida, más atrasada que el refuerzo de t3
  assert.deepEqual(clos.vencidas.map((x) => [x.a.id, x.dosis, x.atraso]), [['m1', 0, 25], ['t3', 1, 24]]);
  assert.ok(clos.fuera.some((x) => x.a.id === 'v1'), 'una vaca adulta sin registro de la 1.ª dosis no alerta (fuera de la edad)');
  const b19 = de('regla-brucelosis-c19');
  assert.deepEqual(b19.ya.map((x) => x.a.id), ['t3']);
  assert.ok(b19.fuera.some((x) => x.a.id === 't4'), 'pasada la edad no alerta');
  assert.ok(!b19.ya.concat(b19.pronto, b19.fuera).some((x) => x.a.sexo === 'Macho'), 'no vacunar machos');
  const rb = de('regla-brucelosis-rb51');
  assert.deepEqual(rb.ya.map((x) => x.a.id).sort(), ['t4', 'v1']);
  const rab = de('regla-rabia');
  assert.deepEqual(rab.vencidas[0] && [rab.vencidas[0].a.id, rab.vencidas[0].dosisTxt, rab.vencidas[0].atraso], ['v1', 'Refuerzo', 207]);
  const al = alertasVacunas(rs);
  assert.equal(al[0].nivel, 'vencida');
  assert.ok(al.findIndex((x) => x.nivel === 'ya') > al.findIndex((x) => x.nivel === 'vencida'));
  assert.ok(al.some((x) => x.texto === 'Tienes 1 ternera a la que ya le puedes aplicar la vacuna de brucelosis cepa 19.'));
  assert.ok(al.some((x) => x.texto === '1 animal necesita el refuerzo de rabia (venció hace 207 días).'), al.map((x) => x.texto).join('\n'));
  assert.ok(al.some((x) => x.texto === '3 terneros necesitan la vacuna de rabia (la más atrasada venció hace 178 días).'), al.map((x) => x.texto).join('\n'));
  assert.ok(al.some((x) => x.texto === '1 ternero necesita el refuerzo de clostridiales (venció hace 24 días).'));
  assert.ok(al.some((x) => x.texto === 'Tienes 2 terneros a los que ya les puedes aplicar la vacuna de clostridiales.'));
});

test('vacuna reproductiva: antes del servicio programado o a la edad de servicio', () => {
  const r = R('regla-reproductiva');
  const nul = A('n1', '2025-01-01', 'Hembra', 'Nulípara'); // 21 meses, sin servicio programado
  assert.equal(estadoVacuna(r, nul, [], hoy).estado, 'ya');
  const joven = A('n2', '2025-06-10', 'Hembra', 'Nulípara'); // 16 meses: cumple 18 el 10/12/2026, aviso 60 días antes = 11/10 → ya
  assert.equal(estadoVacuna(r, joven, [], hoy).estado, 'ya');
  const nina = A('n3', '2025-09-01', 'Hembra', 'Nulípara'); // 13 meses
  assert.equal(estadoVacuna(r, nina, [], hoy).estado, 'alDia');
  // con servicio programado el 15/12: 1.ª dosis 16/10 a 15/11 → ya
  const servicios = new Map([['n3', '2026-12-15'], ['v1', '2027-03-01']]);
  assert.deepEqual([estadoVacuna(r, nina, [], hoy, { servicios }).estado, estadoVacuna(r, nina, [], hoy, { servicios }).hasta], ['ya', '2026-11-15']);
  // 2.ª dosis 21–35 días después de la 1.ª
  assert.equal(estadoVacuna(r, nul, ['2026-10-01'], hoy).estado, 'ya');
  assert.equal(estadoVacuna(r, nul, ['2026-10-20'], hoy).estado, 'pronto');
  // refuerzo: antes del servicio programado si llega antes que el anual
  const vaca = A('v1', '2019-01-01', 'Hembra', 'Multípara');
  assert.equal(estadoVacuna(r, vaca, ['2026-05-01', '2026-06-01'], hoy).estado, 'alDia');
  const x = estadoVacuna(r, vaca, ['2026-05-01', '2026-06-01'], hoy, { servicios: new Map([['v1', '2026-12-01']]) });
  assert.deepEqual([x.estado, x.desde, x.hasta], ['ya', '2026-10-02', '2026-11-01']);
  assert.equal(estadoVacuna(r, A('t', '2026-01-01', 'Hembra', 'Lactante'), [], hoy).estado, 'alDia', 'a 60 días de los 18 meses recién le toca');
  assert.equal(evaluarReglas([r], [A('t', '2026-01-01', 'Hembra', 'Lactante')], [], hoy)[0].universo, 0);
});

test('textos, validación y filas de la base', () => {
  assert.equal(textoRegla(R('regla-brucelosis-c19')), 'Solo hembras (no vacunar machos) · Dosis única: 3 a 8 meses');
  assert.equal(textoRegla(R('regla-rabia')), 'Machos y hembras · 1.ª dosis: 3 a 4 meses; Refuerzo: 30 a 45 días después · luego cada año');
  for (const r of REGLAS_BASE) {
    assert.deepEqual(validarRegla(r), [], r.id);
    assert.deepEqual(reglaDeFila({ id: r.id, ...reglaAFila(r) }), r, r.id);
  }
  assert.ok(validarRegla({ ...R('regla-rabia'), palabras: [] }).length);
  assert.ok(REGLAS_BASE.every((r) => !r.porConfirmar), 'confirmadas por el veterinario');
  assert.equal(REGLAS_BASE.length, 5);
});

test('vacunadas antes de los registros: la serie se toma como hecha', () => {
  const clos = REGLAS_BASE.find((r) => r.id === 'regla-clostridiales')!;
  const rabia = REGLAS_BASE.find((r) => r.id === 'regla-rabia')!;
  const vaca = A('v', '2019-01-01', 'Hembra', 'Multípara');
  assert.equal(estadoVacuna(clos, vaca, ['2026-08-01'], hoy).estado, 'alDia', 'una dosis de adulta en el trabajo del hato no pide refuerzo');
  assert.equal(estadoVacuna(rabia, vaca, ['2026-08-01'], hoy).estado, 'alDia');
  const r = estadoVacuna(rabia, vaca, ['2025-06-01'], hoy);
  assert.deepEqual([r.estado, r.dosisTxt, r.atraso], ['vencida', 'Refuerzo', 146], 'el anual sí');
  assert.equal(estadoVacuna(clos, A('t', '2026-06-01'), ['2026-08-01'], hoy).estado, 'vencida', 'una ternera sí necesita su refuerzo');
  assert.equal(estadoVacuna(clos, A('x', null, 'Hembra', 'Multípara'), [], hoy).estado, 'fuera', 'adulta sin fecha: pasó la edad de ternera');
  assert.equal(estadoVacuna(clos, A('y', null, 'Hembra', 'Lactante'), [], hoy).estado, 'sinFecha');
  assert.equal(estadoVacuna(clos, A('z', null, 'Hembra', 'Multípara'), ['2026-08-01'], hoy).estado, 'alDia', 'adulta sin fecha con una dosis: serie hecha');
  const al = alertasVacunas(evaluarReglas([rabia], [vaca, A('v2', '2018-01-01', 'Macho', 'Toro')], [{ animalId: 'v', fecha: '2025-06-01', producto: 'RABIA', tipoProducto: '' }, { animalId: 'v2', fecha: '2025-07-01', producto: 'RABIA', tipoProducto: '' }], hoy));
  assert.equal(al[0].texto, '2 animales necesitan el refuerzo de rabia (la más atrasada venció hace 146 días).');
});
