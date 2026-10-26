// Historial reproductivo leído del Excel (datos inventados con la misma forma que la base de la cabaña).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Celda } from '../src/texto.ts';
import { historialDelExcel, ordenarEventos, resumirProgramas, type AnimalHistorial } from '../src/historial.ts';

// columnas: 0 = EID, 1 = REGISTRO, 2 = ESTADO REPRODUCTIVO; los trabajos empiezan en la 3
const grupos: string[] = [];
const titulos: string[] = [];
function grupo(g: string, cols: string[]): number {
  const i = titulos.length;
  cols.forEach((t, k) => {
    grupos.push(k === 0 ? g : '');
    titulos.push(t);
  });
  return i;
}
grupos.push('', '', '');
titulos.push('EID', 'RGD', 'ESTADO REPRODUCTIVO');
const PESO = grupo('PESAJE DE VAQUILLAS', ['PESAJE\n20/08/262']);
const IATF1 = grupo('IATFNo.1(2026)', ['Inicioprotocolo21/10/25', 'Inseminacion03/11/25', 'Conf.Preñez']);
const IATF5 = grupo('IATFNo.5(2026)', ['InicioIATFGYR', 'Inseminación23/4/26', 'Conf.Preñez27/5/26']);
const IATF7 = grupo('IATFNo.7(2026)', ['PROT.IATFDIA1(27/5)', 'PROT.IATFDIA2(4/6)', 'INSEMINACIÓN(6/6)', 'CONF.PREÑEZ(10/07/2026)']);
const FIV6 = grupo('FIVNo.62026', ['FIV25/01/26', 'TRANSF.\n01/02/26', 'SEXAJE01/02/26']);
const ACAS6 = grupo('ACASALAMIENTO', ['MADREDONANTE2', 'TORO']);
const FIV7 = grupo('FIVNo.72026', ['TRANSF.10/03/26', 'Conf.Preñez4', 'Sexoembrion']);
const ACAS7 = grupo('ACASALAMIENTO', ['MADREDONANTE3', 'TORO2']);
const CTRL = grupo('CONTROL REPRODUCTIVO\nSEPTIEMBRE 2026', ['ESTADO REPROD.\nPREVIO A CONTROL', 'EST.REPR.2']);
const DIAG = grupo('DIAGNÓSTICOREPRODUCTIVO', ['GYRYLECHERAS(27/5)', 'OBSERVACIÓN']);
const IATF8 = grupo('IATF N°8 - VACAS Y VAQUILLAS L.A.', ['PRE-SERVICIO\nDIA 1\n24/9/26', 'PRE-SERVICIO\nDIA 2\n6/10/262', 'Column9', 'VACUNA RABIA (MAYO 2026)', 'PESO RARO']);
const ECO = grupo('TRABAJO DE ECOGRAFIA, VACUNACIÓN Y DESPARASITACIÓN', ['FECHA DE TRABAJO', 'ECOGRAFIA', 'IVERMECTINA']);
// protocolo de receptoras dentro de la FIV: pre-servicio, Día 0, Día 8 y transferencia
const FIV9 = grupo('FIVNo.92026', ['PRE-SERVICIO\nDIA 1\n01/08/26', 'DIA 0 (05/08/26)', 'DIA 8 (13/08/26)', 'TRANSF. 22/08/26', 'Conf.Preñez']);

const F = (f: string) => ({ f });
function animal(clave: string, rgd: string, estadoRepro: string, celdas: Record<number, Celda>, extra: Partial<AnimalHistorial> = {}): AnimalHistorial {
  const origen: Celda[] = Array(titulos.length).fill(null);
  origen[0] = '982000' + clave.padStart(9, '0');
  origen[1] = rgd;
  origen[2] = estadoRepro;
  for (const [k, v] of Object.entries(celdas)) origen[Number(k)] = v;
  return { clave, origen, estado: 'Activo', estadoRepro, fechaServicio: null, partoProbable: null, rgn: '', rgd, la: '', ...extra };
}

const A = [
  // IATF 1 con diagnóstico sin fecha (se calcula), IATF 5 sin fecha de inicio, IATF 7 con fechas sin año
  animal('1', 'PRBD-0001', 'Preñada (IATF)', {
    [PESO]: 300,
    [IATF1]: '✔', [IATF1 + 1]: 'MAYO', [IATF1 + 2]: 'VACIA',
    [IATF5]: '✔', [IATF5 + 1]: 'MagnusMaxima', [IATF5 + 2]: 'VACIA',
    [IATF7]: '✔', [IATF7 + 1]: '✔', [IATF7 + 2]: 'criador/carcaza', [IATF7 + 3]: 'PREÑADA',
    [IATF8]: '✔', [IATF8 + 1]: 'FALTÓ', [IATF8 + 3]: '✔', [IATF8 + 4]: 'raro',
  }),
  // receptora FIV 6: el resultado está escrito en la columna de la transferencia; acasalamiento con donante de la cabaña
  animal('2', '', 'Preñada (FIV)', {
    [FIV6]: '✔', [FIV6 + 1]: 'Preñada', [FIV6 + 2]: 'Hembra', [ACAS6]: 'PRBD-0003', [ACAS6 + 1]: 'TSUNAMI',
    [CTRL]: 'PREÑADAFIV', [CTRL + 1]: 'PR',
  }),
  // la donante (por su registro)
  animal('3', 'PRBD-3', 'Vacía', { [ECO]: F('2026-01-07'), [ECO + 1]: 'VACIA', [ECO + 2]: '✔' }),
  // receptora FIV 7 vacía, con sexo «Vacia» que no es sexo; control «PR(AL PARIR)»
  animal('4', '', 'Vacía', {
    [FIV7]: '✔', [FIV7 + 1]: 'vacia', [FIV7 + 2]: 'Vacia', [ACAS7]: 'EXT-99', [ACAS7 + 1]: 'BARTOLOMEU',
    [CTRL + 1]: 'VACIA',
  }),
  // preñada sin ningún servicio: punto de partida, con lo que dice el inventario
  animal('5', '', 'Preñada (IATF)', { [DIAG]: 'PREÑADA', [DIAG + 1]: '3MESES', [ECO]: F('2026-06-24'), [ECO + 1]: 'PREÑADA' }, { partoProbable: '2027-01-10' }),
  // preñada con servicio pero vacía después: también punto de partida
  animal('6', '', 'Preñada (IATF)', { [IATF5]: '✔', [IATF5 + 1]: 'Coromandel', [IATF5 + 2]: 'PREÑADA', [CTRL + 1]: 'VACIA' }),
  // diagnóstico que no se entiende
  animal('7', '', 'Vacía', { [FIV7]: '✔', [FIV7 + 1]: true }),
  // fechas de trabajo de la ecografía para que la mediana sea de junio
  animal('8', '', 'Vacía', { [ECO]: F('2026-06-22'), [ECO + 1]: 'VACIA' }),
  animal('9', '', 'Vacía', { [ECO]: F('2026-06-23'), [ECO + 1]: 'VACIA' }),
  // asistencias del protocolo: ASISTENCIA = vino sin aplicar; PENDIENTE y FALTÓ = era del trabajo y no vino
  animal('10', '', 'Vacía', { [IATF8]: 'ASISTENCIA' }),
  animal('11', '', 'Vacía', { [IATF8]: 'PENDIENTE', [IATF8 + 1]: 'SE PASÓ' }),
  animal('12', '', 'Vacía', { [IATF7]: '✔', [IATF7 + 1]: '✔', [IATF7 + 2]: 'FALTÓ' }),
  animal('13', '', 'Vacía', { [FIV7]: 'ASISTENCIA' }),
  // refugo: en el Día 0 de la IATF (ASISTENCIA) y en la FIV de receptoras (REFUGO en el Día 0, ASISTENCIA en la transferencia)
  animal('17', '', 'Vacía', { [IATF7]: 'ASISTENCIA' }),
  animal('14', '', 'Preñada (FIV)', { [FIV9]: '✔', [FIV9 + 1]: '✔', [FIV9 + 2]: '✔', [FIV9 + 3]: '✔', [FIV9 + 4]: 'PREÑADA' }),
  animal('15', '', 'Vacía', { [FIV9]: '✔', [FIV9 + 1]: 'REFUGO' }),
  animal('16', '', 'Vacía', { [FIV9]: '✔', [FIV9 + 1]: '✔', [FIV9 + 2]: '✔', [FIV9 + 3]: 'ASISTENCIA' }),
];

const toros = { MAYO: 'Mayo', MAGNUS: 'Magnus', CRIADOR: 'El Criador', CARCAZA: 'Carcaza', TSUNAMI: 'Tsunami', BARTOLOMEU: 'Bartolomeu', COROMANDEL: 'Coromandel' };
const h = historialDelExcel({ grupos, titulos }, A, { hoy: '2026-10-14', inicio: 3, toros });
const de = (clave: string) => ordenarEventos(h.eventos.filter((e) => e.animal === clave));

test('IATF: fechas del título, fechas calculadas y toros del catálogo', () => {
  const e = de('1');
  const ia1 = e.find((x) => x.programa === 'IATF N.º 1 (2026)' && x.tipo === 'inseminacion')!;
  assert.equal(ia1.fecha, '2025-11-03');
  assert.equal(ia1.toro, 'Mayo');
  const dx1 = e.find((x) => x.programa === 'IATF N.º 1 (2026)' && x.tipo === 'diagnostico')!;
  assert.equal(dx1.resultado, 'Vacía');
  assert.equal(dx1.fecha, '2025-12-08', 'inseminación + 35 días');
  assert.ok(dx1.fechaAprox);
  assert.equal(h.eventos[dx1.vieneDe!], ia1, 'el diagnóstico viene de la inseminación');
  const d0 = e.find((x) => x.programa === 'IATF N.º 5 (2026)' && x.tipo === 'protocolo')!;
  assert.equal(d0.fecha, '2026-04-13', 'sin fecha de inicio: inseminación − 10 días');
  assert.ok(d0.fechaAprox);
  assert.equal(e.find((x) => x.programa === 'IATF N.º 5 (2026)' && x.tipo === 'inseminacion')!.toro, 'Magnus');
  const ia7 = e.find((x) => x.programa === 'IATF N.º 7 (2026)' && x.tipo === 'inseminacion')!;
  assert.equal(ia7.fecha, '2026-06-06', 'fecha sin año: año de otra columna del bloque');
  assert.equal(ia7.toro, 'El Criador / Carcaza');
  assert.equal(e.filter((x) => x.programa === 'IATF N.º 7 (2026)' && x.tipo === 'protocolo').map((x) => x.fecha).join(), '2026-05-27,2026-06-04');
});

test('pre-servicio: asistencia de cada fecha; vacunas y columnas vacías no son de reproducción', () => {
  const pre = de('1').filter((x) => x.tipo === 'preservicio');
  assert.deepEqual(pre.map((x) => [x.fecha, x.resultado]), [['2026-09-24', 'Trabajada'], ['2026-10-06', 'No asistió']]);
  assert.equal(pre[0].programa, 'IATF N.º 8 · VACAS Y VAQUILLAS L.A.');
  assert.equal(pre[0].titulo, 'IATF N.º 8 · VACAS Y VAQUILLAS L.A. · Pre-servicio día 1');
  assert.deepEqual(h.sinUsar.map((x) => x.titulo), ['PESO RARO'], 'la vacuna no se marca; la columna desconocida sí');
});

test('FIV: transferencia con acasalamiento, donante enlazada por registro, sexo solo en preñadas', () => {
  const tr = de('2').find((x) => x.tipo === 'transferencia')!;
  assert.equal(tr.fecha, '2026-02-01');
  assert.equal(tr.donante, 'PRBD-0003');
  assert.equal(tr.donanteAnimal, '3', 'PRBD-0003 = PRBD-3');
  assert.equal(tr.toro, 'Tsunami');
  const dx = de('2').find((x) => x.tipo === 'diagnostico')!;
  assert.equal(dx.resultado, 'Preñada', 'resultado escrito en la columna de la transferencia');
  assert.equal(dx.sexoFeto, 'Hembra');
  assert.equal(dx.fecha, '2026-03-08');
  assert.ok(dx.fechaAprox);
  const dx4 = de('4').find((x) => x.tipo === 'diagnostico')!;
  assert.equal(dx4.resultado, 'Vacía');
  assert.equal(dx4.sexoFeto, '');
  assert.equal(de('4').find((x) => x.tipo === 'transferencia')!.donanteAnimal, '', 'donante de afuera');
});

test('control, diagnóstico con observación y ecografía con la fecha de cada animal', () => {
  const c = de('2').find((x) => x.tipo === 'control')!;
  assert.equal(c.programa, 'Control reproductivo · septiembre 2026');
  assert.equal(c.fecha, '2026-09-01');
  assert.ok(c.fechaAprox);
  assert.equal(c.resultado, 'Preñada');
  assert.match(c.detalle, /Antes del control: PREÑADAFIV/);
  const d = de('5').find((x) => x.programa.startsWith('Diagnóstico reproductivo'))!;
  assert.equal(d.fecha, '2026-05-27');
  assert.match(d.detalle, /3MESES/);
  assert.equal(de('5').find((x) => x.titulo.startsWith('Ecografía'))!.fecha, '2026-06-24');
  assert.equal(de('3').find((x) => x.titulo.startsWith('Ecografía'))!.fecha, '2026-07-01', 'día y mes invertidos se corrigen');
});

test('punto de partida: preñadas sin un servicio que explique la preñez', () => {
  const pp = h.eventos.filter((e) => e.tipo === 'punto_partida').map((e) => e.animal).sort();
  assert.deepEqual(pp, ['5', '6']);
  assert.equal(h.puntosDePartida, 2);
  const e5 = h.eventos.find((e) => e.tipo === 'punto_partida' && e.animal === '5')!;
  assert.equal(e5.fecha, '2026-10-14');
  assert.match(e5.detalle, /sin fecha de servicio · parto probable 10\/01\/2027/);
});

test('resumen por programa y valores que no se entienden', () => {
  const p = h.programas.find((x) => x.nombre === 'IATF N.º 5 (2026)')!;
  assert.equal(p.servidas, 2);
  assert.equal(p.prenadas, 1);
  assert.equal(p.vacias, 1);
  assert.deepEqual(p.porToro.map((t) => [t.nombre, t.prenadas, t.servidas]).sort(), [['Coromandel', 1, 1], ['Magnus', 0, 1]]);
  const f6 = h.programas.find((x) => x.nombre === 'FIV N.º 6 (2026)')!;
  assert.equal(f6.tipo, 'FIV');
  assert.deepEqual(f6.sexos, { hembra: 1, macho: 0 });
  assert.deepEqual(f6.porDonante, [{ nombre: 'PRBD-0003', servidas: 1, prenadas: 1 }]);
  assert.ok(f6.columnas.some((c) => c.includes('MADREDONANTE2')), 'el acasalamiento es parte de la FIV');
  assert.deepEqual(h.valoresRaros, [{ columna: `${String.fromCharCode(65 + FIV7 + 1)} · Conf.Preñez4`, valor: 'True', n: 1 }]);
  assert.equal(de('7').filter((x) => x.tipo === 'diagnostico').length, 0, 'lo que no se entiende no se guarda como resultado');
});

test('asistencias: ✔ trabajada, ASISTENCIA vino sin aplicar, FALTÓ y PENDIENTE = no asistió', () => {
  assert.deepEqual(de('10').map((x) => [x.tipo, x.resultado]), [['preservicio', 'Vino sin aplicar']]);
  assert.deepEqual(de('11').map((x) => x.resultado), ['No asistió', 'Se pasó']);
  // FALTÓ en la columna de la inseminación: no hay servicio ni diagnóstico
  const e12 = de('12');
  assert.equal(e12.filter((x) => x.tipo === 'inseminacion').length, 0);
  assert.deepEqual(e12.map((x) => [x.titulo, x.resultado]).pop(), ['IATF N.º 7 (2026) · Inseminación', 'No asistió']);
  // ASISTENCIA en la transferencia: no se transfirió
  assert.deepEqual(de('13').map((x) => [x.tipo, x.titulo, x.resultado]), [['protocolo', 'FIV N.º 7 (2026) · Transferencia', 'Vino sin aplicar']]);
  assert.equal(h.valoresRaros.length, 1, 'ninguna asistencia queda como valor raro');
});

test('IATF en curso: asistencia día por día y sin servicios todavía', () => {
  const p8 = h.programas.find((x) => x.nombre === 'IATF N.º 8 · VACAS Y VAQUILLAS L.A.')!;
  assert.equal(p8.enCurso, 'Pre-servicio: todavía no llegó al Día 0');
  assert.equal(p8.animales, 2, 'la que vino sin aplicar no es del programa');
  assert.equal(p8.sinAplicar, 1);
  assert.deepEqual(p8.asistencia, [
    { etiqueta: 'Pre-servicio día 1', fecha: '2026-09-24', trabajadas: 1, sinAplicar: 1, refugadas: 0, noAsistieron: 1, sePaso: 0 },
    { etiqueta: 'Pre-servicio día 2', fecha: '2026-10-06', trabajadas: 0, sinAplicar: 0, refugadas: 0, noAsistieron: 1, sePaso: 1 },
  ]);
  const p7 = h.programas.find((x) => x.nombre === 'IATF N.º 7 (2026)')!;
  assert.equal(p7.enCurso, '', 'terminó: tiene diagnóstico y pasaron más de 60 días');
  assert.deepEqual(p7.asistencia.map((d) => [d.etiqueta, d.fecha, d.trabajadas, d.noAsistieron]), [
    ['Día 0', '2026-05-27', 2, 0], ['Día 8', '2026-06-04', 2, 0], ['Inseminación', '2026-06-06', 1, 1],
  ]);
  // con los eventos guardados (sin la información del bloque del Excel) da lo mismo
  const guardados = h.eventos.map((e, k) => ({ ...e, id: String(k), vieneDe: e.vieneDe === null ? null : String(e.vieneDe) }));
  const r8 = resumirProgramas(guardados, undefined, '2026-10-15').find((x) => x.nombre === p8.nombre)!;
  assert.equal(r8.tipo, 'IATF');
  assert.equal(r8.enCurso, p8.enCurso);
  assert.deepEqual(r8.asistencia, p8.asistencia);
  assert.equal(resumirProgramas(guardados, undefined, '2027-03-01').find((x) => x.nombre === p8.nombre)!.enCurso, '', 'más de 60 días sin trabajos: ya no está en curso');
});

test('refugo: en el Día 0 de la IATF y en el Día 0 y la transferencia de las receptoras', () => {
  const p7 = h.programas.find((x) => x.nombre === 'IATF N.º 7 (2026)')!;
  assert.deepEqual(p7.refugo, { dia0: { fecha: '2026-05-27', refugadas: 1, vinieron: 3 }, transferencia: null });
  assert.equal(p7.animales, 2, 'la refugada en el Día 0 no es del programa');
  const f9 = h.programas.find((x) => x.nombre === 'FIV N.º 9 (2026)')!;
  assert.equal(f9.tipo, 'FIV');
  assert.deepEqual(f9.refugo, {
    dia0: { fecha: '2026-08-05', refugadas: 1, vinieron: 3 },
    transferencia: { fecha: '2026-08-22', refugadas: 1, vinieron: 2 },
  });
  assert.deepEqual(f9.asistencia.map((d) => d.etiqueta), ['Pre-servicio día 1', 'Día 0', 'Día 8', 'Transferencia']);
  assert.equal(f9.servidas, 1);
  assert.deepEqual(de('15').map((x) => [x.titulo, x.resultado]), [['FIV N.º 9 (2026) · Pre-servicio día 1', 'Trabajada'], ['FIV N.º 9 (2026) · Día 0', 'Refugada']]);
  assert.equal(de('16').filter((x) => x.tipo === 'transferencia').length, 0, 'refugada en la transferencia: no se transfirió');
  // una FIV sin Día 0 en el Excel no tiene refugo del Día 0
  assert.equal(h.programas.find((x) => x.nombre === 'FIV N.º 6 (2026)')!.refugo.dia0, null);
});

test('lo guardado antes como «Faltó» o «Pendiente» se cuenta y se muestra como «No asistió»', async () => {
  const { textoResultado, asistenciaPorDia } = await import('../src/historial.ts');
  assert.equal(textoResultado('Faltó'), 'No asistió');
  assert.equal(textoResultado('Pendiente'), 'No asistió');
  assert.equal(textoResultado('Preñada'), 'Preñada');
  const ev = (r: string) => ({ id: r, animal: r, programa: 'P', tipo: 'preservicio', titulo: 'P · Pre-servicio', resultado: r, toro: '', donante: '', sexoFeto: '', fecha: '2026-10-01', vieneDe: null });
  const [d] = asistenciaPorDia([ev('Faltó'), ev('Pendiente'), ev('No asistió'), ev('Trabajada')]);
  assert.equal(d.noAsistieron, 3);
  assert.equal(d.trabajadas, 1);
});

test('IATF en varios grupos (Día 0 en tres fechas): cada animal con el Día 0 de su grupo, Día 8 e IATF calculados', () => {
  const G: string[] = ['', '', ''];
  const T: string[] = ['EID', 'RGD', 'ESTADO REPRODUCTIVO'];
  const cols = ['PRE-SERVICIO\nDIA 1\n24/9/26', 'DIA 0 19/10/26 GRUPO 1 (ROJO)', 'CALIFICACIÓN/REFUGO/DESCARTE', 'DIA 8\nRETIRO DE IMPLANTES', 'DIA 10\nINSEMINACIÓN',
    'DIA 0 20/10/26 GRUPO 2 (AZUL)', 'CALIFICACIÓN/REFUGO/DESCARTE2', 'DIA 8\nRETIRO DE IMPLANTES2', 'DIA 10\nINSEMINACIÓN2',
    'RESULTADO FINAL DE LOS 3 DIAS', 'CONFIRMACIÓN DE PREÑEZ (3 GRUPOS)', 'MOTIVO U OBSERVACIÓN', 'PESO', 'CONDICIÓN CORPORAL', 'TORO ASIGNADO PARA LA INSEMINACIÓN'];
  cols.forEach((c, k) => { G.push(k === 0 ? 'IATF N°8 - VACAS Y VAQUILLAS L.A.' : ''); T.push(c); });
  const fila = (clave: string, v: Record<number, Celda>): AnimalHistorial => {
    const origen: Celda[] = Array(T.length).fill(null);
    for (const [k, x] of Object.entries(v)) origen[3 + Number(k)] = x;
    return { clave, origen, estado: 'Activo', estadoRepro: 'Vacía', fechaServicio: null, partoProbable: null, rgn: '', rgd: '', la: '' };
  };
  const B = [
    fila('a', { 0: '✔', 1: '✔', 2: 'BUENA', 3: '✔', 14: 'JAMBU' }), // grupo 1, con Día 8
    fila('b', { 0: '✔', 2: 'ASISTENCIA', 5: '✔', 6: 'REGULAR', 14: 'JAMBU' }), // vino el 19 y se trabajó el 20
    fila('c', { 0: '✔', 6: 'REFUGO', 9: 'DESCARTE', 11: 'UTERO INFANTIL' }), // refugada en el grupo 2
  ];
  const r = historialDelExcel({ grupos: G, titulos: T }, B, { hoy: '2026-10-26', inicio: 3, toros: { JAMBU: 'Jambu' } });
  const ev = (c: string) => ordenarEventos(r.eventos.filter((e) => e.animal === c));
  const d0a = ev('a').find((e) => e.titulo.endsWith('Día 0'))!;
  assert.equal(d0a.fecha, '2026-10-19');
  assert.equal(d0a.toro, 'Jambu');
  assert.match(d0a.detalle, /Grupo 1 \(rojo\) · Calificación: Buena/);
  const d8a = ev('a').find((e) => e.titulo.endsWith('Día 8'))!;
  assert.equal(d8a.fecha, '2026-10-27', 'Día 8 = Día 0 + 8');
  assert.ok(d8a.fechaAprox);
  const b = ev('b').filter((e) => e.titulo.endsWith('Día 0'));
  assert.deepEqual(b.map((e) => [e.fecha, e.resultado]), [['2026-10-19', 'Vino sin aplicar'], ['2026-10-20', 'Trabajada']]);
  const c = ev('c').find((e) => e.titulo.endsWith('Día 0'))!;
  assert.equal(c.resultado, 'Refugada');
  assert.match(c.detalle, /Resultado final: Descarte · Motivo: UTERO INFANTIL/);
  const p = r.programas[0];
  assert.deepEqual(p.asistencia.filter((d) => d.etiqueta === 'Día 0').map((d) => [d.fecha, d.trabajadas]), [['2026-10-19', 1], ['2026-10-20', 1]]);
  assert.deepEqual(p.refugo.dia0, { fecha: '2026-10-19', refugadas: 1, vinieron: 3 }, 'cada animal cuenta una vez');
  assert.equal(r.sinUsar.length, 0);
});
