import assert from 'node:assert/strict';
import { test } from 'node:test';
import { corregirTransferencia, escritosEnTransferencias, esSexado, sinSexado } from '../src/acasalamientos.ts';

test('acasalamientos: agrupa lo escrito y corrige el mismo toro escrito de dos maneras de una vez', () => {
  const l = [
    { embrion: 'CHRG-05 x DORITOS SEX' }, { embrion: 'CHRG-05 x DORITOS SEX' }, { embrion: 'ROI-141 x DORITOS' },
    { embrion: 'CHRG-24 x Koringa' }, { embrion: 'CHRG-24 x KORINGA' }, { embrion: 'x', donante: 'YNH-7126', toro: 'JANGADEIRO' },
  ];
  const e = escritosEnTransferencias(l);
  assert.deepEqual(e.toros.map((t) => [t.texto, t.n]), [['DORITOS SEX', 2], ['KORINGA', 2], ['DORITOS', 1], ['JANGADEIRO', 1]]);
  assert.equal(e.donantes.find((d) => d.texto === 'CHRG-24')!.n, 2);
  assert.ok(esSexado('DORITOS SEX'));
  assert.equal(sinSexado('DORITOS SEX'), 'DORITOS');
  const toros = new Map([[e.toros.find((t) => t.texto === 'DORITOS SEX')!.clave, { nombre: 'DORITOS', semen: 'Sexado' as const }]]);
  const donantes = new Map([[e.donantes.find((d) => d.texto === 'YNH-7126')!.clave, { registro: 'YNH-7126', nombre: 'ESTRELLA DE OTRA CABAÑA', raza: 'Nelore' }]]);
  assert.deepEqual(corregirTransferencia(l[0], toros, donantes), { embrion: 'CHRG-05 x DORITOS', donante: 'CHRG-05', toro: 'DORITOS', semen: 'Sexado' });
  assert.equal(corregirTransferencia(l[2], toros, donantes), null); // solo separar las casillas no es un cambio
  assert.deepEqual(corregirTransferencia(l[5], toros, donantes), { embrion: 'YNH-7126 x JANGADEIRO', donante: 'YNH-7126', toro: 'JANGADEIRO', donanteNombre: 'ESTRELLA DE OTRA CABAÑA', razaDonante: 'Nelore' });
  assert.equal(corregirTransferencia({ embrion: 'A-1 x B', donante: 'A-1', toro: 'B' }, new Map(), new Map()), null);
});
