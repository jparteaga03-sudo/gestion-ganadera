// SANIDAD con datos inventados: columnas reconocidas por título, fechas, prueba de brucelosis, TERNEROS y los cálculos
// del módulo (refuerzos, brucelosis, retiro).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Celda } from '../src/texto.ts';
import {
  COMO_ADAPTADOR, COMO_FECHA, COMO_NO, COMO_REPRO, CLAVE_PRUEBA_BRUCELOSIS, columnasSanitarias, edadCepa19, edadMeses, eleccionesConLoGuardado, enlazarTerneros,
  leerTerneros, refuerzos, resumirTrabajosSanidad, retirosVigentes, sanidadDelExcel, sinRecordatorio, ultimaPrueba,
} from '../src/sanidad.ts';

const F = (f: string) => ({ f });
// columnas: 0 EID · 1 IATF (no es sanitaria) · 2 RABIA · 3 muestra · 4 resultado · 5 FECHA DE TRABAJO · 6 ECOGRAFIA · 7 IVERMECTINA
// · 8 ADAPTADOR · 9 VIT Y MIN con año futuro · 10 TRATAMIENTO LEPTO (fecha en la celda) · 11 FECHA DE TRABAJO2 · 12 ALBENDAZOL
// · 13 BAÑO GARRAPATICIDA (parece sanitaria, producto desconocido)
const enc = {
  grupos: ['', 'IATFNo.9(2026)', '', 'TOMADEMUESTRADESANGRE "PRUEBABRUCELOSIS"', '', 'TRABAJODEVACUNACIÓN', '', '', '', '', '', '', '', ''] as Celda[],
  titulos: [
    'EID', 'INSEMINACION 02/10/26', 'VACUNARABIA\n(MAYO2026)', 'FECHADETOMADEMUESTRA', 'RESULTADO', 'FECHADETRABAJO', 'ECOGRAFIA', 'IVERMECTINA',
    'ADAPTADORMINYVIT', 'VITYMIN\n09/07/27\n(DONANTES)', 'TRATAMIENTOLEPTOSPIRA\n(FORTBIÓTICO)', 'FECHADETRABAJO2', 'ALBENDAZOL(SOLOTERNEROS)', 'BAÑO GARRAPATICIDA',
  ] as Celda[],
};
const fila = (clave: string, cel: Celda[]) => ({ clave, origen: cel });
const animales = [
  //                 EID  IATF  RAB  muestra                 res            FT                    eco      IVER ADAP VYM  LEPTO                 FT2            ALB              BAÑO
  fila('a1', ['1', '', '✔', '24/06/2026', 'NEGATIVO', '23/06/2026', 'PREÑADA', '✔', '✔', '✔', '05/08/2026', '30/07/2026', F('2026-02-08'), '']),
  fila('a2', ['2', '', '✔', F('2026-12-06'), 'BRUCELOSIS+', '24/06/2026', '', '✔', '✔', '', '05/08/2026', '', '✔', '✔']),
  fila('a3', ['3', '', '', F('2026-09-06'), 'NEGATIVO', F('2026-08-07'), 'VACIA', '✔', '✔', '20/07/2026', '✔', '30/07/2026', '02/08/2026', '']),
  fila('a4', ['4', '', '✔', 'PENDIENTE', '', '22/06/2026', '', 'PENDIENTE', '', '', '', '', '', '']),
  fila('a5', ['5', '', '', '23/06/2026', 'NEGATIVO', '', '', '', '', '', '', '31/07/2026', '✔', '']),
];
const hoy = '2026-10-14';

test('reconoce las columnas por su título, no por su posición', () => {
  const cols = columnasSanitarias(enc, 1, hoy);
  const por = Object.fromEntries(cols.map((c) => [c.letra, c]));
  assert.equal(por.B, undefined, 'la inseminación no es sanitaria');
  assert.equal(por.C.sugerido, 'VAC-RABIA');
  assert.equal(por.C.fechaTitulo, '2026-05-01');
  assert.equal(por.C.fechaTituloAprox, true, 'el título solo dice el mes');
  assert.equal(por.D.sugerido, CLAVE_PRUEBA_BRUCELOSIS);
  assert.equal(por.D.resultadoCol, 4);
  assert.equal(por.E, undefined, 'RESULTADO va con la toma de muestra');
  assert.equal(por.F.sugerido, COMO_FECHA);
  assert.equal(por.G.sugerido, COMO_REPRO);
  assert.equal(por.H.sugerido, 'DESP-IVERMECTINA');
  assert.equal(por.H.fechaCol, 5);
  assert.equal(por.I.sugerido, COMO_ADAPTADOR);
  assert.equal(por.J.fechaTitulo, '2026-07-09', '«09/07/27» en 2026 es de este año');
  assert.equal(por.J.anioCorregido, true);
  assert.equal(por.J.donantes, true);
  assert.equal(por.K.sugerido, 'TRAT-FORTBIOTICO', 'TRATAMIENTO LEPTOSPIRA no es la vacuna');
  assert.equal(por.M.fechaCol, 11);
  assert.equal(por.N.sugerido, COMO_NO, 'parece sanitaria pero no se sabe el producto: el dueño elige');
  // la misma planilla con una columna nueva en el medio: todo se corre, pero se reconoce igual
  const corrida = { grupos: ['', '', ...enc.grupos.slice(1)], titulos: ['EID', 'ARETE ASOCEBÚ', ...enc.titulos.slice(1)] };
  const c2 = columnasSanitarias(corrida, 1, hoy);
  assert.equal(c2.find((c) => c.sugerido === 'DESP-IVERMECTINA')!.letra, 'I');
  assert.equal(c2.find((c) => c.sugerido === 'DESP-IVERMECTINA')!.clave, cols.find((c) => c.sugerido === 'DESP-IVERMECTINA')!.clave, 'la elección se recuerda por el título');
});

test('pasa cada celda con su fecha y corrige día y mes invertidos', () => {
  const r = sanidadDelExcel(enc, animales, { hoy, inicio: 1 });
  const de = (a: string, p: string) => r.eventos.filter((e) => e.animal === a && e.producto === p);
  // rabia: solo el mes
  assert.deepEqual(de('a1', 'VAC-RABIA').map((e) => [e.fecha, e.fechaAprox, e.trabajo]), [['2026-05-01', true, 'Vacuna antirrábica · mayo 2026']]);
  // prueba: fecha de la muestra (invertida en el futuro y lejos del resto) y resultado
  assert.equal(de('a2', CLAVE_PRUEBA_BRUCELOSIS)[0].fecha, '2026-06-12');
  assert.equal(de('a2', CLAVE_PRUEBA_BRUCELOSIS)[0].resultado, 'Positivo');
  assert.equal(de('a3', CLAVE_PRUEBA_BRUCELOSIS)[0].fecha, '2026-06-09', '06/09 guardado al revés es 09/06');
  assert.equal(de('a4', CLAVE_PRUEBA_BRUCELOSIS).length, 0, 'PENDIENTE: no se tomó la muestra');
  assert.equal(r.info[r.columnas.find((c) => c.letra === 'D')!.clave].resultados.Negativo, 3);
  // jornada: la FECHA DE TRABAJO de cada animal (la de a3 estaba guardada como 07/08: es 08/07)
  assert.equal(de('a3', 'DESP-IVERMECTINA')[0].fecha, '2026-07-08');
  assert.equal(de('a1', 'DESP-IVERMECTINA')[0].trabajo, 'Jornada sanitaria · junio 2026');
  assert.equal(de('a4', 'DESP-IVERMECTINA').length, 0, 'PENDIENTE no es aplicado');
  // Adaptador: dos productos con una marca
  assert.equal(de('a1', 'VIT-ADAPTADOR-MIN').length, 2, 'la jornada y las donantes');
  assert.equal(de('a1', 'VIT-ADAPTADOR-VIT').length, 2);
  // VIT Y MIN de donantes: la fecha propia de la celda gana a la del título
  assert.ok(de('a3', 'VIT-ADAPTADOR-MIN').some((e) => e.fecha === '2026-07-20'));
  assert.ok(de('a1', 'VIT-ADAPTADOR-MIN').some((e) => e.fecha === '2026-07-09' && e.trabajo === 'Adaptador Min y Vit · donantes · 09/07/2026'));
  // tratamiento con fecha en la celda; un ✔ sin fecha queda con la más común de la columna (aprox.)
  assert.equal(de('a1', 'TRAT-FORTBIOTICO')[0].fecha, '2026-08-05');
  assert.equal(de('a1', 'TRAT-FORTBIOTICO')[0].tipo, 'tratamiento');
  assert.equal(de('a1', 'TRAT-FORTBIOTICO')[0].motivo, 'Leptospirosis');
  assert.deepEqual([de('a3', 'TRAT-FORTBIOTICO')[0].fecha, de('a3', 'TRAT-FORTBIOTICO')[0].fechaAprox], ['2026-08-05', true], 'su FECHA DE TRABAJO es de otra jornada');
  // albendazol: fecha de Excel invertida (08/02 → 02/08) corregida con la FECHA DE TRABAJO2 como referencia
  assert.equal(de('a1', 'DESP-ALBENDAZOL')[0].fecha, '2026-08-02');
  // sin FECHA DE TRABAJO2: la más común de la jornada (aprox.)
  assert.deepEqual([de('a2', 'DESP-ALBENDAZOL')[0].fecha, de('a2', 'DESP-ALBENDAZOL')[0].fechaAprox], ['2026-07-30', true]);
  // la columna sin producto conocido no se pasa hasta que se elija uno
  assert.equal(r.eventos.filter((e) => e.origen.includes('GARRAPAT')).length, 0);
  const conElegido = sanidadDelExcel(enc, animales, {
    hoy, inicio: 1, elecciones: { [r.columnas.find((c) => c.letra === 'N')!.clave]: { como: 'DESP-IVERMECTINA', repetir: 90 } },
  });
  const baño = conElegido.eventos.filter((e) => e.origen.includes('GARRAPAT'));
  assert.equal(baño.length, 1);
  assert.equal(baño[0].repetirDias, 90, 'cuándo volver a aplicar se guarda con cada aplicación');
  assert.equal(r.info[r.columnas.find((c) => c.letra === 'F')!.clave].invertidas, 1);
  // volver a pasar: lo contestado después en Refuerzos (guardado en la base) se conserva
  const iver = r.columnas.find((c) => c.letra === 'H')!.clave;
  const el = eleccionesConLoGuardado(r, {}, new Map([['Jornada sanitaria · junio 2026|DESP-IVERMECTINA', 60]]));
  assert.deepEqual(el[iver], { como: 'DESP-IVERMECTINA', repetir: 60 });
  assert.equal(Object.keys(el).length, 1);
  assert.equal(r.info[r.columnas.find((c) => c.letra === 'H')!.clave].sinAplicar, 1);
});

test('hoja TERNEROS: se une por N.º de ternero y raza, y no repite lo que ya está en el inventario', () => {
  const libro = {
    TERNEROS: [
      ['REGISTRO DE PARTOS'],
      ['TERNERO \nN°', 'RAZA', 'SEXO', 'VACUNAS, DESPARACITACIONES Y SUPLEMENTACIONES', null],
      [null, null, null, 'RABIA (MAYO/2026)', 'IVERMECTINA\n(JUNIO/2026)'],
      ['01', 'NELORE', 'HEMBRA', '✔', '✔'],
      ['02', 'GIROLANDO', 'MACHO', '✔', ''],
      ['03', 'GYR', 'HEMBRA', '✔', ''],
      ['04', 'NELORE', 'HEMBRA', '', '✔'],
    ] as Celda[][],
  };
  const p = leerTerneros(libro, hoy)!;
  assert.deepEqual(p.columnas.map((c) => [c.letra, c.sugerido, c.fechaTitulo]), [['D', 'VAC-RABIA', '2026-05-01'], ['E', 'DESP-IVERMECTINA', '2026-06-01']]);
  const base = [
    { clave: 't1', ternero: 'T-001', raza: 'Nelore' }, { clave: 't2', ternero: '2', raza: 'Girolando' }, { clave: 'x3', ternero: '3', raza: 'Nelore' },
    { clave: 't4', ternero: '4', raza: 'Nelore' },
  ];
  const enlace = enlazarTerneros(p, base);
  assert.equal(enlace.get(4)!.clave, 't1');
  assert.equal(enlace.get(6)!.clave, null, 'el 3 de la base es Nelore, no Gyr');
  // t4 ya tiene la ivermectina de la jornada en el inventario
  const inv = { grupos: ['', 'J'], titulos: ['EID', 'FECHADETRABAJO', 'IVERMECTINA'] as Celda[] } as { grupos: Celda[]; titulos: Celda[] };
  const anim = [fila('t1', ['1', '24/06/2026', '']), fila('t2', ['2', '', '']), fila('t4', ['4', '24/06/2026', '✔']), fila('t9', ['9', '22/09/2026', '✔'])];
  const cols = columnasSanitarias(inv, 1, hoy);
  const r = sanidadDelExcel(inv, anim, { hoy, inicio: 1, terneros: { p, enlace }, elecciones: { [cols[1].clave]: { como: 'DESP-IVERMECTINA', repetir: 90 } } });
  const rab = r.eventos.filter((e) => e.producto === 'VAC-RABIA');
  assert.deepEqual(rab.map((e) => e.animal).sort(), ['t1', 't2']);
  const iver = r.eventos.filter((e) => e.producto === 'DESP-IVERMECTINA');
  assert.deepEqual(iver.map((e) => [e.animal, e.trabajo]).sort(), [['t1', 'Jornada sanitaria · junio 2026'], ['t4', 'Jornada sanitaria · junio 2026'], ['t9', 'Jornada sanitaria · junio 2026']]);
  assert.equal(iver.find((e) => e.animal === 't1')!.fecha, '2026-06-24', 'se une a la jornada con su fecha más común');
  const ci = r.info[p.columnas[1].clave];
  assert.equal(ci.repetidos, 1);
  assert.deepEqual(iver.map((e) => e.repetirDias), [90, 90, 90], 'un trabajo y producto tiene una sola respuesta: la de la columna del INVENTARIO');
  assert.equal(ci.repetirDe, 'INVENTARIO GENERAL · columna C');
  assert.deepEqual(r.info[cols[0].clave].lejanas, [{ fecha: '2026-09-22', n: 1 }], 'una fecha lejos de las demás se muestra para revisarla');
  assert.equal(r.info[p.columnas[0].clave].sinAnimal, 1);
});

test('refuerzos, sin recordatorio, brucelosis, edad y retiro', () => {
  const ev = (id: string, animal: string, fecha: string, producto: string, trabajo: string, repetirDias: number | null, tipo = 'aplicacion', resultado = '') =>
    ({ id, animal, fecha, fechaAprox: false, tipo, producto, trabajo, resultado, repetirDias });
  const evs = [
    ev('1', 'a', '2026-06-24', 'IVER', 'Jornada junio', 90), ev('2', 'b', '2026-06-25', 'IVER', 'Jornada junio', 90),
    ev('3', 'c', '2026-06-25', 'IVER', 'Jornada junio', 90), ev('4', 'b', '2026-09-22', 'IVER', 'Pre-servicio', null),
    ev('5', 'a', '2026-06-24', 'CLOS', 'Jornada junio', null), ev('6', 'a', '2026-06-12', 'PB', 'Muestreo', null, 'prueba', 'Negativo'),
    ev('7', 'a', '2026-10-01', 'PB', 'Muestreo 2', null, 'prueba', 'Positivo'), ev('8', 'd', '2026-10-10', 'FORT', 'Tratamiento', null, 'tratamiento'),
  ];
  const g = refuerzos(evs, (a) => a !== 'c');
  assert.equal(g.length, 1);
  assert.deepEqual(g[0].pendientes, ['a'], 'b lo recibió otra vez y c tiene baja');
  assert.equal(g[0].yaRecibieron, 1);
  assert.equal(g[0].conBaja, 1);
  assert.equal(g[0].toca, '2026-09-22');
  assert.deepEqual(sinRecordatorio(evs).map((x) => x.trabajo + '|' + x.producto).sort(), ['Jornada junio|CLOS', 'Muestreo 2|PB', 'Muestreo|PB', 'Pre-servicio|IVER', 'Tratamiento|FORT']);
  assert.equal(ultimaPrueba(evs).get('a')!.resultado, 'Positivo', 'manda la última prueba');
  const t = resumirTrabajosSanidad(evs);
  assert.equal(t[0].nombre, 'Muestreo');
  assert.deepEqual(t.find((x) => x.nombre === 'Jornada junio')!.porProducto, [{ producto: 'IVER', animales: 3 }, { producto: 'CLOS', animales: 1 }]);
  assert.equal(edadMeses('2026-07-15', '2026-10-14'), 2);
  assert.equal(edadCepa19('2026-07-14', '2026-10-14'), 'de3a8');
  assert.equal(edadCepa19('2026-01-10', '2026-10-14'), 'mas8');
  assert.equal(edadCepa19(null, '2026-10-14'), 'sinFecha');
  const ret = retirosVigentes(evs, (p) => (p === 'FORT' ? { leche: 4, carne: 28 } : p === 'IVER' ? { leche: null, carne: 35 } : undefined), '2026-10-14');
  assert.deepEqual(ret.map((r) => [r.animal, r.producto, r.leche, r.carne]), [['d', 'FORT', '2026-10-14', '2026-11-07'], ['b', 'IVER', null, '2026-10-27']]);
});
