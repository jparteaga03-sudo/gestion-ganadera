import { test } from 'node:test';
import assert from 'node:assert/strict';
import { revisarPorGestacion, textoErrorGestacion } from '../src/revisionRepro.ts';

const ev = (id: string, animal: string, tipo: string, fecha: string, resultado = '', toro = '') => ({ id, animal, tipo, fecha, resultado, toro });

test('23/11/2026: la gestación palpada corrige diagnósticos imposibles y enlaza la preñez a su servicio', () => {
  const evs = [
    // …0883: IATF de diciembre, «preñada» en enero, y palpada el 19/11 con 260 días → concepción 04/03 (sin servicio)
    ev('a1', 'v0883', 'inseminacion', '2025-12-09', 'Inseminada', 'El Criador'), ev('a2', 'v0883', 'diagnostico', '2026-01-13', 'Preñada'),
    // …6059: «vacía» (aborto) el 01/09 con 260 días el 19/11 → imposible
    ev('b1', 'v6059', 'control', '2026-09-01', 'Vacía'),
    // otra: palpada 150 días, con una IA que cuadra y otra IA cuando ya estaba preñada
    ev('c1', 'v3', 'inseminacion', '2026-06-20', 'Inseminada', 'Tsunami'), ev('c2', 'v3', 'inseminacion', '2026-09-01', 'Inseminada', 'Otro'),
    // y una que perdió de verdad una preñez antes de volver a preñarse: el «preñada» viejo no es error
    ev('d1', 'v4', 'inseminacion', '2025-11-01', 'Inseminada'), ev('d2', 'v4', 'diagnostico', '2025-12-10', 'Preñada'), ev('d3', 'v4', 'diagnostico', '2026-01-20', 'Vacía'),
  ];
  const palp = [
    { id: 'p1', animal: 'v0883', fecha: '2026-11-19', dias: 260 }, { id: 'p2', animal: 'v6059', fecha: '2026-11-19', dias: 260 },
    { id: 'p3', animal: 'v3', fecha: '2026-11-15', dias: 150 }, { id: 'p4', animal: 'v4', fecha: '2026-11-19', dias: 260 },
  ];
  const r = revisarPorGestacion(evs, palp, new Map());
  assert.deepEqual(r.errores.map((x) => [x.evento.id, x.que]).sort(), [['a2', 'prenada'], ['b1', 'vacia']]);
  const pre = new Map(r.prenadas.map((x) => [x.animal, x]));
  assert.equal(pre.get('v0883')!.concepcion, '2026-03-04');
  assert.equal(pre.get('v0883')!.servicio, null, 'sin servicio que cuadre: monta natural');
  assert.equal(pre.get('v3')!.servicio?.id, 'c1');
  assert.deepEqual(r.imposibles.map((x) => x.servicio.id), ['c2']);
  assert.match(textoErrorGestacion(r.errores.find((x) => x.evento.id === 'b1')!), /Se anotó vacía el 01\/09\/2026.*260 días.*04\/03\/2026/);
  // si parió entre la concepción y la palpación, no se toca nada
  const r2 = revisarPorGestacion(evs, palp, new Map([['v6059', ['2026-08-01']]]));
  assert.equal(r2.errores.some((x) => x.evento.id === 'b1'), false);
});

test('23/11/2026 (punto 8): el tipo del protocolo de la campaña manda sobre el nombre del trabajo', async () => {
  const { tipoDePrograma } = await import('../src/historial.ts');
  const ev = (tipo: string, tipoProt?: 'IATF' | 'FIV') => ({ id: 'x', animal: 'a', programa: 'FIN N°11 (FERTILIZA)', tipo, titulo: 'Día 0', resultado: 'Trabajada', toro: '', donante: '', sexoFeto: '', fecha: '2026-11-08', vieneDe: null, tipoProt });
  assert.equal(tipoDePrograma('FIN N°11 (FERTILIZA)', [ev('protocolo')]), 'IATF', 'sin la campaña, por el nombre no se sabe');
  assert.equal(tipoDePrograma('FIN N°11 (FERTILIZA)', [ev('protocolo', 'FIV')]), 'FIV');
});
