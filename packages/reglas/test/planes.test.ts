import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PlanPesaje } from '../src/planes.ts';
import { estadoPlan, evolucionPlan, fechasQueVienen, planesQueTocan, porAnimalPlan, saludPlan, sesionesPlan } from '../src/planes.ts';
import { CAPAS_CAL, atencion, itemsAsocebuHechos, itemsControlesHechos, itemsPartosRegistrados, itemsPesajesHechos, itemsPlanes, itemsPorDia, itemsReproHecha, itemsSanidadHecha } from '../src/calendario.ts';
import type { CapaCal } from '../src/calendario.ts';

const plan = (x: Partial<PlanPesaje> = {}): PlanPesaje => ({
  id: 'p1', nombre: 'Destetes cada 15 días', frecuencia: 15, desde: '2026-09-01', hasta: null, peso: true, cc: true, nota: '', seleccion: '', estado: 'activo',
  animales: ['a', 'b', 'c', 'd', 'e'], ...x,
});
const peso = (animalId: string, fecha: string, valor: number) => ({ animalId, fecha, tipo: 'peso', valor });
const cc = (animalId: string, fecha: string, valor: number) => ({ animalId, fecha, tipo: 'cc', valor });

const datos = [
  // antes del plan: no cuenta
  peso('a', '2026-08-20', 150),
  // sesión 1 en dos días seguidos
  peso('a', '2026-09-01', 160), peso('b', '2026-09-01', 170), cc('a', '2026-09-01', 3), cc('b', '2026-09-01', 3.5),
  peso('c', '2026-09-02', 180), peso('d', '2026-09-02', 150),
  // sesión 2
  peso('a', '2026-09-16', 166), peso('b', '2026-09-16', 172), peso('c', '2026-09-16', 189), cc('a', '2026-09-16', 3.5), cc('b', '2026-09-16', 3.5),
  // sesión 3
  peso('a', '2026-10-01', 175), peso('b', '2026-10-01', 170), peso('d', '2026-10-01', 165), peso('e', '2026-10-01', 140),
  // un animal de otro grupo, y un dato suelto de un solo animal (menos del 20 %: no es una sesión del grupo)
  peso('z', '2026-09-10', 300), peso('a', '2026-09-24', 170),
];

test('sesiones del plan: días seguidos se juntan, lo de antes y lo de otros no cuenta', () => {
  const s = sesionesPlan(plan(), datos);
  assert.deepEqual(s.map((x) => [x.fecha, x.hasta, x.pesos.size]), [['2026-09-01', '2026-09-02', 4], ['2026-09-16', '2026-09-16', 3], ['2026-10-01', '2026-10-01', 4]]);
  assert.equal(s[0].cc.get('b'), 3.5);
  // lo anotado desde el mismo plan cuenta aunque sean pocos animales
  const suelto = [peso('a', '2026-10-20', 180)];
  assert.equal(sesionesPlan(plan(), suelto).length, 0);
  assert.equal(sesionesPlan(plan(), [{ ...suelto[0], trabajo: 'Destetes cada 15 días · 20/10/2026' }]).length, 1);
});

test('próxima fecha, atrasado y aviso', () => {
  const s = sesionesPlan(plan(), datos);
  const e = estadoPlan(plan(), s, '2026-10-25');
  assert.equal(e.proxima, '2026-10-16');
  assert.equal(e.nivel, 'atrasado');
  assert.match(e.texto, /atrasado 9 días/);
  assert.equal(estadoPlan(plan(), s, '2026-10-14').nivel, 'pronto');
  assert.equal(estadoPlan(plan(), s, '2026-10-16').nivel, 'hoy');
  assert.equal(estadoPlan(plan(), s, '2026-10-02').nivel, 'al-dia');
  assert.equal(estadoPlan(plan(), [], '2026-08-30').proxima, '2026-09-01', 'sin pesajes todavía: toca el inicio');
  assert.equal(estadoPlan(plan(), [], '2026-10-25').nivel, 'hoy', 'el inicio ya pasó y no se pesó: toca hoy (no «atrasado 300 días»)');
  assert.equal(estadoPlan(plan({ estado: 'terminado' }), s, '2026-10-25').nivel, 'terminado');
  assert.equal(estadoPlan(plan({ hasta: '2026-10-10' }), s, '2026-10-25').nivel, 'terminado');
  assert.deepEqual(fechasQueVienen(plan(), estadoPlan(plan(), s, '2026-10-25'), '2026-11-20', '2026-10-25'), ['2026-10-16', '2026-10-31', '2026-11-15']);
  // muy atrasado: la atrasada y después solo las que vienen desde hoy
  assert.deepEqual(fechasQueVienen(plan(), estadoPlan(plan(), s, '2026-12-20'), '2027-01-20', '2026-12-20'), ['2026-10-16', '2026-12-30', '2027-01-14']);
  const lista = [{ plan: plan(), estado: estadoPlan(plan(), s, '2026-10-25') }, { plan: plan({ id: 'p2' }), estado: estadoPlan(plan(), s, '2026-10-02') }];
  assert.deepEqual(planesQueTocan(lista).map((x) => x.plan.id), ['p1']);
});

test('evolución del grupo: promedios y ganancias sobre los mismos animales', () => {
  const ev = evolucionPlan(sesionesPlan(plan(), datos));
  assert.equal(ev.length, 3);
  assert.equal(ev[0].promedioPeso, 165);
  assert.equal(ev[0].promedioCc, 3.25);
  assert.equal(ev[0].vsAnterior, null);
  // sesión 2: a +6, b +2, c +9 (15 días) → 5,67 kg; 0,378 kg/día
  assert.equal(ev[1].vsAnterior?.animales, 3);
  assert.equal(ev[1].vsAnterior?.kg, 5.67);
  assert.equal(ev[1].vsAnterior?.gdp, 0.378);
  assert.equal(ev[1].ccVsAnterior, 0.25);
  // sesión 3 contra la 2: a +9, b -2 → 3,5 kg; contra el inicio: a +15, b 0, d +15 (30 días) → 10 kg; 0,333 kg/día
  assert.equal(ev[2].vsAnterior?.kg, 3.5);
  assert.equal(ev[2].vsInicio?.animales, 3);
  assert.equal(ev[2].vsInicio?.kg, 10);
  assert.equal(ev[2].vsInicio?.gdp, 0.333);
  // filtrando por fechas, el inicio es la primera sesión del período
  const f = evolucionPlan(sesionesPlan(plan(), datos), '2026-09-10', null);
  assert.equal(f.length, 2);
  assert.equal(f[0].vsAnterior, null);
  assert.equal(f[1].vsInicio?.kg, 3.5);
});

test('detalle por animal: primer y último peso y ganancia diaria', () => {
  const l = porAnimalPlan(plan().animales, sesionesPlan(plan(), datos));
  const a = l.find((x) => x.animalId === 'a')!;
  assert.deepEqual([a.primero?.valor, a.ultimo?.valor, a.kg, a.dias, a.gdp, a.pesajes], [160, 175, 15, 30, 0.5, 3]);
  assert.equal(a.ultimaCc?.valor, 3.5);
  const e = l.find((x) => x.animalId === 'e')!;
  assert.equal(e.ultimo, null, 'un solo peso: sin ganancia');
  assert.equal(e.gdp, null);
});

test('mortalidad desde el inicio y animales enfermos en la etapa', () => {
  const animales = [
    { id: 'a', estado: 'Activo', bajaFecha: null }, { id: 'b', estado: 'Muerto', bajaFecha: '2026-09-20' }, { id: 'c', estado: 'Muerto', bajaFecha: null },
    { id: 'd', estado: 'Vendido', bajaFecha: '2026-10-05' }, { id: 'e', estado: 'Muerto', bajaFecha: '2026-08-01' },
  ];
  const sanidad = [
    { animalId: 'a', fecha: '2026-09-05', tipo: 'tratamiento', resultado: '' }, { animalId: 'a', fecha: '2026-09-06', tipo: 'tratamiento', resultado: '' },
    { animalId: 'd', fecha: '2026-09-10', tipo: 'prueba', resultado: 'Positivo', producto: 'Brucelosis' }, { animalId: 'b', fecha: '2026-09-10', tipo: 'prueba', resultado: 'Negativo' },
    { animalId: 'b', fecha: '2026-08-10', tipo: 'tratamiento', resultado: '' }, { animalId: 'x', fecha: '2026-09-10', tipo: 'tratamiento', resultado: '' },
  ];
  const s = saludPlan(plan(), animales, sanidad, '2026-10-25');
  assert.deepEqual(s.muertos, ['b', 'c'], 'la que murió antes del inicio no cuenta');
  assert.equal(s.mortalidad, 0.4);
  assert.deepEqual(s.otrasBajas, ['d']);
  assert.deepEqual(s.enfermos.sort(), ['a', 'd']);
  assert.equal(s.pctEnfermos, 0.4);
  assert.deepEqual([s.tratamientos, s.positivos], [2, 1]);
  assert.deepEqual(s.porProducto, [['Tratamiento', 1], ['Brucelosis', 1]]);
});

const todas = new Set<CapaCal>(CAPAS_CAL.map((c) => c.k));

test('calendario: lo que ya se hizo sale como hecho, y los planes con lo que toca', () => {
  const san = itemsSanidadHecha([
    { animalId: 'a', fecha: '2026-10-01', tipo: 'aplicacion', producto: 'Aftosa', trabajo: 'Vacunación oct' },
    { animalId: 'b', fecha: '2026-10-01', tipo: 'aplicacion', producto: 'Aftosa', trabajo: 'Vacunación oct' },
    { animalId: 'b', fecha: '2026-10-01', tipo: 'aplicacion', producto: 'Ivermectina', trabajo: 'Vacunación oct' },
    { animalId: 'c', fecha: null, tipo: 'aplicacion', producto: 'Aftosa', trabajo: 'x' },
  ]);
  assert.equal(san.length, 1);
  assert.equal(san[0].hecho, true);
  assert.equal(san[0].titulo, 'Aplicación · Vacunación oct');
  assert.match(san[0].detalle, /^2 animales · Aftosa, Ivermectina/);
  const pes = itemsPesajesHechos([
    { animalId: 'a', fecha: '2026-10-02', tipo: 'peso', trabajo: 'Pesaje destetes' }, { animalId: 'a', fecha: '2026-10-02', tipo: 'cc', trabajo: 'Pesaje destetes' },
    { animalId: 'b', fecha: '2026-10-02', tipo: 'asistencia', trabajo: 'Pesaje destetes' },
  ]);
  assert.deepEqual(pes.map((i) => [i.titulo, i.detalle, i.ir]), [['Pesaje destetes', '1 pesado · 1 con CC', 'pesajes']]);
  assert.equal(itemsPesajesHechos([{ animalId: 'a', fecha: '2026-10-02', tipo: 'peso', trabajo: 'Destetes recría' }])[0].titulo, 'Pesaje · Destetes recría');
  assert.equal(itemsReproHecha([{ animalId: 'a', fecha: '2026-09-01', programa: 'IATF 1', etapa: 'Día 0' }, { animalId: 'b', fecha: '2026-09-01', programa: 'IATF 1', etapa: 'Día 0' }])[0].detalle, '2 animales');
  assert.equal(itemsPartosRegistrados([{ fecha: '2026-10-03', crias: 1 }, { fecha: '2026-10-03', crias: 2 }])[0].titulo, '2 partos registrados');
  assert.equal(itemsControlesHechos([{ animalId: 'a', fecha: '2026-10-04', trabajo: 'Control oct' }])[0].detalle, '1 vaca controlada · Control oct');
  const aso = itemsAsocebuHechos([{ id: 'd1', tipo: 'CDS', numero: 12, titulo: 'IA Nelore', fecha: null, creadoEn: '2026-10-05T09:00:00', filas: 3 }]);
  assert.deepEqual([aso[0].fecha, aso[0].titulo, aso[0].hecho], ['2026-10-05', 'Comunicación de servicio N.º 12', true]);
  const pl = itemsPlanes([{ id: 'p1', nombre: 'Destetes', frecuencia: 15, animales: 5, hechas: [{ fecha: '2026-10-01', pesados: 4, conCc: 0 }], tocan: ['2026-10-16', '2026-10-31'] }]);
  assert.deepEqual(pl.map((i) => [i.fecha, !!i.hecho]), [['2026-10-01', true], ['2026-10-16', false], ['2026-10-31', false]]);
  // lo hecho no pide atención; el plan atrasado sí
  const at = atencion([...san, ...pes, ...pl], '2026-10-25', 7, todas);
  assert.deepEqual(at.map((a) => [a.item.id, a.nivel]), [['pl:p1:2026-10-16', 'rojo'], ['pl:p1:2026-10-31', 'ambar']]);
  // en el mes salen juntos lo pasado y lo que viene
  const dia = itemsPorDia([...san, ...pl], '2026-10-01', '2026-10-31', todas);
  assert.equal(dia.get('2026-10-01')?.length, 2);
});
