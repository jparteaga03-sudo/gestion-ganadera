// Hoja de pesos: se busca el animal por cualquier identificación y se ve su último peso con la ganancia diaria, su
// última calificación y todos sus pesos, condiciones corporales y calificaciones, lo más nuevo arriba.
import { useMemo, useState } from 'react';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import { num } from '../../util.ts';
import { ChipAnimal, coincideAnimal, puntajeAnimal } from '../Identidad.tsx';
import { Buscador, descripcionAnimal } from '../repro/comun.tsx';
import type { IndicePesos } from './comun.tsx';
import { HojaPesos, PesosDeAnimal, textoUltimoPeso } from './comun.tsx';

export function PestanaHoja({ datos, ix }: { datos: Datos; ix: IndicePesos }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const encontrados = useMemo(() => {
    if (!q.trim()) return [];
    return datos.animales.filter((a) => coincideAnimal(a, q))
      .sort((x, y) => puntajeAnimal(x, q) - puntajeAnimal(y, q) || Number(y.estado === 'Activo') - Number(x.estado === 'Activo'));
  }, [q, datos.animales]);
  const elegido = (sel && ix.porId.get(sel)) || (encontrados.length === 1 ? encontrados[0] : null);
  const suyos = elegido ? ix.porAnimal.get(elegido.id) ?? [] : [];
  const ultimoPesoTxt = textoUltimoPeso(suyos);
  const ultimaCalif = [...suyos].filter((e) => e.tipo === 'calificacion').sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? ''))[0];
  const ultimaCc = [...suyos].filter((e) => e.tipo === 'cc' && e.valor !== null).sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? ''))[0];
  const MAX = 60;
  return (
    <div className="repro-hoja">
      <div className="tarjeta repro-lista">
        <Buscador q={q} setQ={setQ} autoFocus />
        {!q.trim() && <p className="suave" style={{ margin: 0 }}>Escribe cualquier identificación del animal para ver su hoja de pesos.</p>}
        {q.trim() && !encontrados.length && <p className="muted" style={{ margin: 0 }}>Ningún animal coincide con «{q.trim()}».</p>}
        <div className="lista-animales">
          {encontrados.slice(0, MAX).map((a) => {
            const n = (ix.porAnimal.get(a.id) ?? []).filter((e) => e.tipo === 'peso').length;
            return (
              <button key={a.id} className={elegido?.id === a.id ? 'sel' : ''} onClick={() => setSel(a.id)}>
                <ChipAnimal a={a} sinLapiz />
                <span className="suave" style={{ textAlign: 'right' }}>{a.categoria}<br />{n ? `${num(n)} ${n === 1 ? 'peso' : 'pesos'}` : 'sin pesos'}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="tarjeta">
        {!elegido && <p className="muted" style={{ margin: 0 }}>Elige un animal de la lista.</p>}
        {elegido && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <h2><ChipAnimal a={elegido} grande /></h2>
              <span className="muted">{descripcionAnimal(elegido)}</span>
            </div>
            <div className="fila" style={{ gap: 6 }}>
              <span className={'etiqueta-estado ' + (elegido.estado === 'Activo' ? 'activo' : 'baja')}>{elegido.estado}</span>
              {ultimoPesoTxt && <span className="pill">Último peso: {ultimoPesoTxt}</span>}
              {ultimaCc && <span className="pill">CC {num(ultimaCc.valor ?? 0, 1).replace(',0', '')} ({fmt(ultimaCc.fecha)})</span>}
              {ultimaCalif && (
                <span className={'pill ' + (ultimaCalif.resultado === 'Refugada' ? 'rojo' : '')}>
                  {ultimaCalif.trabajo || 'Calificación'}: {ultimaCalif.texto.toLowerCase()}{ultimaCalif.nota ? ` · ${ultimaCalif.nota}` : ''}
                </span>
              )}
            </div>
            <PesosDeAnimal eventos={suyos} />
            <HojaPesos eventos={suyos} />
          </div>
        )}
      </div>
    </div>
  );
}
