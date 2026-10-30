// Hoja de vida sanitaria: se busca el animal por cualquier identificación y se ve todo lo aplicado, los tratamientos y
// las pruebas, con lo que importa hoy arriba (brucelosis, cepa 19, retiro y refuerzos pendientes).
import { CasosDelAnimal } from './Casos.tsx';
import { useMemo, useState } from 'react';
import { edadCepa19, edadMeses, refuerzos, ultimaPrueba } from '../../../packages/reglas/src/sanidad.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import { num } from '../../util.ts';
import { ChipAnimal, coincideAnimal, puntajeAnimal } from '../Identidad.tsx';
import { Buscador, descripcionAnimal } from '../repro/comun.tsx';
import type { IndiceSanidad } from './comun.tsx';
import { HojaSanitaria, enOrdeno, esLoteAislado, esPruebaBrucelosis, esVacunaBrucelosis, relativo, retirosHoy } from './comun.tsx';

export function PestanaHoja({ datos, ix }: { datos: Datos; ix: IndiceSanidad }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const hoy = datos.hoy;
  const encontrados = useMemo(() => {
    if (!q.trim()) return [];
    return datos.animales.filter((a) => coincideAnimal(a, q))
      .sort((x, y) => puntajeAnimal(x, q) - puntajeAnimal(y, q) || Number(y.estado === 'Activo') - Number(x.estado === 'Activo'));
  }, [q, datos.animales]);
  const elegido = (sel && ix.porId.get(sel)) || (encontrados.length === 1 ? encontrados[0] : null);
  const estado = useMemo(() => {
    if (!elegido) return null;
    const suyos = ix.resumen.filter((r) => r.animal === elegido.id);
    const prueba = ultimaPrueba(suyos.filter((r) => esPruebaBrucelosis(ix, r.e))).get(elegido.id);
    const vacunada = suyos.some((r) => esVacunaBrucelosis(ix, r.e));
    const ternera = elegido.sexo === 'Hembra' && (elegido.categoria === 'Lactante' || elegido.categoria === 'Destete');
    const ret = retirosHoy(ix, hoy).filter((r) => r.animal === elegido.id);
    const pend = refuerzos(suyos, ix.esActual).filter((g) => g.pendientes.length);
    return { prueba, vacunada, ternera, ret, pend };
  }, [elegido, ix, hoy]);
  const MAX = 60;
  return (
    <div className="repro-hoja">
      <div className="tarjeta repro-lista">
        <Buscador q={q} setQ={setQ} autoFocus />
        {!q.trim() && <p className="suave" style={{ margin: 0 }}>Escribe cualquier identificación del animal para ver su hoja de vida sanitaria.</p>}
        {q.trim() && !encontrados.length && <p className="muted" style={{ margin: 0 }}>Ningún animal coincide con «{q.trim()}».</p>}
        <div className="lista-animales">
          {encontrados.slice(0, MAX).map((a) => {
            const n = ix.porAnimal.get(a.id)?.length ?? 0;
            return (
              <button key={a.id} className={elegido?.id === a.id ? 'sel' : ''} onClick={() => setSel(a.id)}>
                <ChipAnimal a={a} sinLapiz />
                <span className="suave" style={{ textAlign: 'right' }}>{a.categoria}<br />{n ? `${num(n)} ${n === 1 ? 'registro' : 'registros'}` : 'sin registros'}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="tarjeta">
        {!elegido && <p className="muted" style={{ margin: 0 }}>Elige un animal de la lista.</p>}
        {elegido && estado && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <h2><ChipAnimal a={elegido} grande /></h2>
              <span className="muted">{descripcionAnimal(elegido)}</span>
            </div>
            <div className="fila" style={{ gap: 6 }}>
              <span className={'etiqueta-estado ' + (elegido.estado === 'Activo' ? 'activo' : 'baja')}>{elegido.estado}</span>
              {estado.prueba && (
                <span className={'pill ' + (estado.prueba.resultado === 'Positivo' ? 'rojo' : '')}>
                  Brucelosis: {estado.prueba.resultado.toLowerCase()} ({fmt(estado.prueba.fecha)})
                  {estado.prueba.resultado === 'Positivo' && (esLoteAislado(elegido.lote) ? ' · En el lote aislado' : ' · ¡fuera del lote aislado!')}
                </span>
              )}
              {estado.ternera && (
                <span className={'pill ' + (estado.vacunada ? '' : edadCepa19(elegido.nacimiento, hoy) === 'de3a8' ? 'rojo' : 'ambar')}>
                  Cepa 19: {estado.vacunada ? 'vacunada' : `falta${elegido.nacimiento ? ` (${edadMeses(elegido.nacimiento, hoy)} meses)` : ''}`}
                </span>
              )}
              {enOrdeno(elegido) && <span className="pill por">En ordeño</span>}
              {estado.ret.map((r) => (
                <span key={r.evento} className="pill rojo">
                  {ix.nombre(r.producto)}: {[r.leche && `leche hasta ${fmt(r.leche)}`, r.carne && `carne hasta ${fmt(r.carne)}`].filter(Boolean).join(' · ')}
                </span>
              ))}
              {estado.pend.map((g) => (
                <span key={g.trabajo + g.producto} className={'pill ' + (g.toca && g.toca <= hoy ? 'ambar' : '')}>
                  Volver a aplicar {ix.nombre(g.producto)}: {fmt(g.toca)} ({relativo(g.toca, hoy)})
                </span>
              ))}
            </div>
            <CasosDelAnimal datos={datos} animalId={elegido.id} />
            <HojaSanitaria eventos={ix.porAnimal.get(elegido.id) ?? []} nombre={ix.nombre} />
          </div>
        )}
      </div>
    </div>
  );
}
