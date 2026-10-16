// Brucelosis: muestreos con su resultado, positivas (decisión del 16/10/2026: se separan en un lote aislado y se venden
// o sacrifican cuanto antes) y terneras sin la vacuna cepa 19 según su edad.
import { useMemo, useState } from 'react';
import { resumirTrabajosSanidad, ultimaPrueba } from '../../../packages/reglas/src/sanidad.ts';
import { diasEntre, fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import { excelLista, nombreArchivo } from '../../datos/exportarSanidad.ts';
import { num } from '../../util.ts';
import { ChipAnimal, coincideAnimal } from '../Identidad.tsx';
import { Buscador, rango } from '../repro/comun.tsx';

const pct = (n: number, d: number) => (d ? num((100 * n) / d, 1) + ' %' : '—');
import type { IndiceSanidad } from './comun.tsx';
import { BotonExcel, enOrdeno, esLoteAislado, esPruebaBrucelosis, ternerasSinCepa19 } from './comun.tsx';

const EDADES: [string, string][] = [['de3a8', 'De 3 a 8 meses'], ['menos3', 'Menores de 3 meses'], ['mas8', 'Pasaron los 8 meses'], ['sinFecha', 'Sin fecha de nacimiento']];

export function PestanaBrucelosis({ datos, ix }: { datos: Datos; ix: IndiceSanidad }) {
  const hoy = datos.hoy;
  const [verTer, setVerTer] = useState('de3a8');
  const [q, setQ] = useState('');
  const c = useMemo(() => {
    const pruebas = ix.resumen.filter((r) => esPruebaBrucelosis(ix, r.e));
    const ultima = ultimaPrueba(pruebas);
    const positivas = [...ultima.values()].filter((e) => e.resultado === 'Positivo')
      .map((e) => ({ e, a: ix.porId.get(e.animal), actual: ix.esActual(e.animal), dias: e.fecha ? diasEntre(e.fecha, hoy) : null }))
      .sort((x, y) => Number(y.actual) - Number(x.actual) || (y.dias ?? 0) - (x.dias ?? 0));
    const muestreos = resumirTrabajosSanidad(pruebas).reverse();
    return { positivas, muestreos, terneras: ternerasSinCepa19(datos.animales, ix, hoy) };
  }, [datos.animales, ix, hoy]);
  const porSalir = c.positivas.filter((p) => p.actual);
  const salieron = c.positivas.length - porSalir.length;
  const aisladas = porSalir.filter((p) => esLoteAislado(p.a?.lote ?? '')).length;
  const ordeno = porSalir.filter((p) => enOrdeno(p.a)).length;
  const ult = c.muestreos[0];
  const totalUlt = ult?.pruebas ? Object.values(ult.pruebas).reduce((a, b) => a + b, 0) : 0;
  const ter = c.terneras.sin.filter((t) => t.edad === verTer && (!q.trim() || coincideAnimal(t.a, q))).sort((x, y) => (y.meses ?? -1) - (x.meses ?? -1));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="rejilla">
        <div className="tarjeta dato"><span className="etiqueta">Último muestreo</span><span className="valor">{num(totalUlt)}</span>
          <span className="detalle">{ult ? `${ult.nombre} · ${rango(ult.desde, ult.hasta)}` : 'sin muestreos'}</span></div>
        <div className="tarjeta dato rojo"><span className="etiqueta">Positivas</span><span className="valor">{num(c.positivas.length)}</span>
          <span className="detalle">{ult?.pruebas ? `${pct(ult.pruebas.Positivo ?? 0, totalUlt)} del último muestreo` : ''}</span></div>
        <div className="tarjeta dato rojo"><span className="etiqueta">Por salir (venta o sacrificio)</span><span className="valor">{num(porSalir.length)}</span>
          <span className="detalle">{salieron ? `${num(salieron)} ya salieron (se ven, no cuentan)` : 'ninguna salió todavía'}</span></div>
        <div className="tarjeta dato"><span className="etiqueta">En el lote aislado</span><span className="valor">{num(aisladas)} de {num(porSalir.length)}</span>
          <span className="detalle">{porSalir.length - aisladas ? `${num(porSalir.length - aisladas)} fuera del lote: moverlas` : 'todas separadas'}</span></div>
        <div className="tarjeta dato rojo"><span className="etiqueta">Positivas en ordeño</span><span className="valor">{num(ordeno)}</span>
          <span className="detalle">en tu Excel, EN PRODUCCIÓN</span></div>
      </div>

      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="fila" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <h2>Positivas</h2>
          <BotonExcel armar={() => ({
            nombre: nombreArchivo('Brucelosis · positivas y terneras sin cepa 19', hoy),
            datos: excelLista([
              {
                nombre: 'Positivas', titulos: ['Positiva desde', 'Días', 'En el lote aislado', 'En ordeño', 'Situación'],
                filas: c.positivas.map((p) => ({ a: p.a, resto: [{ fecha: p.e.fecha }, p.dias ?? '', esLoteAislado(p.a?.lote ?? '') ? 'SI' : 'NO', enOrdeno(p.a) ? 'SI' : 'NO', p.actual ? 'Por salir' : 'Salió' ] })),
              },
              ...EDADES.map(([k, t]) => ({
                nombre: 'Sin cepa 19 · ' + t, titulos: ['Nacimiento', 'Meses'],
                filas: c.terneras.sin.filter((x) => x.edad === k).map((x) => ({ a: x.a, resto: [{ fecha: x.a.nacimiento }, x.meses ?? ''] })),
              })),
            ]),
          })} />
        </div>
        <div className="aviso info"><span>Toda positiva se separa en un lote aislado y se vende o sacrifica cuanto antes (decisión del 16/10/2026). La baja (venta o sacrificio) se registra en JORNADA DE TRABAJO; mientras tanto, en la planilla de Animales (Estado).</span></div>
        <table className="tabla compacta">
          <thead><tr><th>Animal</th><th>Categoría</th><th>Lote</th><th>Positiva desde</th><th>Situación</th></tr></thead>
          <tbody>
            {c.positivas.map((p) => (
              <tr key={p.e.id}>
                <td>{p.a ? <ChipAnimal a={p.a} /> : '—'}</td>
                <td>{p.a?.categoria}{enOrdeno(p.a) && <div><span className="pill rojo">EN ORDEÑO: revisa su leche</span></div>}</td>
                <td>{p.a?.lote}<div className={esLoteAislado(p.a?.lote ?? '') ? 'ok-txt' : 'error-txt'}>{esLoteAislado(p.a?.lote ?? '') ? '✔ aislada' : '✘ fuera del lote aislado: moverla'}</div></td>
                <td>{fmt(p.e.fecha)}{p.dias !== null && <div className={p.actual && p.dias > 60 ? 'error-txt' : 'suave'}>hace {num(p.dias)} días</div>}</td>
                <td className={'resultado ' + (p.actual ? 'mal' : 'gris')}>{p.actual ? 'Por salir' : `Salió (${p.a?.estado ?? ''})`}</td>
              </tr>
            ))}
            {!c.positivas.length && <tr><td colSpan={5} className="muted">Ninguna positiva en la última prueba de cada animal.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h2>Terneras sin la vacuna cepa 19</h2>
          <span className="muted">Lactantes y destetes hembra en el hato, sin la vacuna de brucelosis cepa 19 ({num(c.terneras.vacunadas)} ya vacunadas). Se vacunan de 3 a 8 meses, una sola vez.</span>
        </div>
        <div className="rejilla">
          {EDADES.map(([k, t]) => (
            <button key={k} className={'tarjeta dato tile' + (verTer === k ? ' sel' : '') + (k === 'de3a8' ? ' rojo' : '')} onClick={() => setVerTer(k)}>
              <span className="etiqueta">{t}</span>
              <span className="valor">{num(c.terneras.sin.filter((x) => x.edad === k).length)}</span>
              <span className="detalle">{k === 'de3a8' ? 'pendientes: programar la vacunación' : k === 'menos3' ? 'les tocará' : k === 'mas8' ? 'sin vacuna: revisar' : 'no se puede calcular la edad'}</span>
            </button>
          ))}
        </div>
        <div style={{ maxWidth: 460 }}><Buscador q={q} setQ={setQ} /></div>
        <table className="tabla compacta">
          <thead><tr><th>Animal</th><th>Raza</th><th>Nacimiento</th><th className="num">Meses</th><th>Lote</th></tr></thead>
          <tbody>
            {ter.map((x) => (
              <tr key={x.a.id}>
                <td><ChipAnimal a={x.a} /></td><td>{x.a.raza}{x.a.grado ? ' ' + x.a.grado : ''}</td><td>{fmt(x.a.nacimiento)}</td>
                <td className="num">{x.meses ?? '—'}</td><td>{x.a.lote}</td>
              </tr>
            ))}
            {!ter.length && <tr><td colSpan={5} className="muted">Ninguna.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2>Muestreos</h2>
        <table className="tabla compacta">
          <thead><tr><th>Muestreo</th><th>Fechas</th><th className="num">Muestras</th><th>Resultados</th></tr></thead>
          <tbody>
            {c.muestreos.map((m) => {
              const tot = m.pruebas ? Object.values(m.pruebas).reduce((a, b) => a + b, 0) : 0;
              return (
                <tr key={m.nombre}>
                  <td><strong>{m.nombre}</strong></td><td>{rango(m.desde, m.hasta)}</td><td className="num">{num(tot)}</td>
                  <td>{m.pruebas ? Object.entries(m.pruebas).map(([k, n]) => `${k} ${num(n)} (${pct(n, tot)})`).join(' · ') : ''}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <span className="suave">El próximo muestreo se programa en JORNADA DE TRABAJO («toma de muestra»); el resultado del laboratorio se carga cuando llega.</span>
      </div>
    </div>
  );
}
