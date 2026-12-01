// PESAJES (reestructurado el 01/12/2026, pedido del dueño): solo los pesos corporales. Cinco apartados: PANEL, TRABAJOS
// DE PESAJE, HISTORIAL INDIVIDUAL, ANÁLISIS GRUPAL y REPORTES Y EXPORTACIONES. La condición corporal y la calificación
// del Día 0 siguen guardadas (las de siempre, en eventos_trabajo) pero son de REPRODUCCIÓN (submódulo «Día 0: calificación
// y condición corporal»); las asistencias, de ASISTENCIAS. Cada animal se compara solo con su propio peso anterior.
import { useState } from 'react';
import { fmt } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import { num } from '../util.ts';
import { AnalisisGrupal } from './pesajes/AnalisisGrupal.tsx';
import { usePesos } from './pesajes/base.ts';
import { HistorialIndividual } from './pesajes/HistorialIndividual.tsx';
import { PanelPesos } from './pesajes/PanelPesos.tsx';
import { ORIGEN_DESTETES, PasarPesos, esDesteteViejo } from './pesajes/Pasar.tsx';
import { estadosPlanes, tomarPlanPedido } from './pesajes/planesComun.ts';
import { Reportes } from './pesajes/Reportes.tsx';
import { TrabajosPesaje } from './pesajes/TrabajosPesaje.tsx';
import { BotonTrabajoAislado } from './aislados/AccionesAnimal.tsx';
import { competenciaDe } from '../datos/aislados.ts';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
  recargar: () => Promise<void>;
}

type Apartado = 'panel' | 'trabajos' | 'historial' | 'grupal' | 'reportes';
type Aviso = { ok: boolean; texto: string; ruta?: string };

export default function Pesajes({ datos, ir, recargar }: Props) {
  const [planPedido] = useState(() => tomarPlanPedido());
  const [apartado, setApartado] = useState<Apartado>(planPedido ? 'trabajos' : 'panel');
  const [abrirTrabajo, setAbrirTrabajo] = useState<{ n: string; k: number } | null>(null);
  const [pasar, setPasar] = useState<'' | 'inventario' | 'destetes'>('');
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const base = usePesos(datos);
  const planesTocan = estadosPlanes(datos).filter((x) => x.estado.nivel === 'atrasado' || x.estado.nivel === 'hoy');
  const imp = datos.importaciones.find((i) => i.id === datos.info?.ultimaImportacion?.id) ?? datos.importaciones[0] ?? null;

  if (!datos.animales.length) {
    return (
      <div className="pagina">
        <div className="tarjeta vacio">
          <h2>Todavía no hay animales</h2>
          <p className="muted" style={{ maxWidth: 560, margin: 0 }}>Importa tu Excel; después, en PESAJES, se registran y analizan los pesos.</p>
          <button className="boton primario" onClick={() => ir('importar')}>Importar mi base de Excel</button>
        </div>
      </div>
    );
  }
  const avisoCaja = aviso && (
    <div className={'aviso ' + (aviso.ok ? 'ok' : 'error')} onClick={() => setAviso(null)}>
      <strong>{aviso.texto}</strong>
      {aviso.ruta && <span className="ruta">Respaldo previo: {aviso.ruta}</span>}
    </div>
  );
  if (imp && pasar) {
    return (
      <div className="pagina ancha">
        {avisoCaja}
        <PasarPesos
          soloDestetes={pasar === 'destetes'} datos={datos} imp={imp}
          hayDatos={pasar === 'destetes' ? datos.trabajos.some((e) => e.origen.startsWith(ORIGEN_DESTETES) || esDesteteViejo(e.origen)) : datos.trabajos.some((e) => e.origen.startsWith('Excel'))}
          volver={() => setPasar('')}
          listo={async (r) => {
            await recargar();
            setPasar('');
            setAviso({ ok: true, texto: `Guardado: ${num(r.insertados)} datos de tu Excel.` + (r.anulados ? ` Lo pasado antes (${num(r.anulados)}) quedó anulado.` : ''), ruta: r.respaldo ?? undefined });
          }}
          fallo={(t) => setAviso({ ok: false, texto: 'No se guardó nada (la base quedó como estaba): ' + t })}
        />
      </div>
    );
  }
  const conPeso = new Set(base.validos.map((r) => r.animal)).size;
  const verTrabajo = (n: string) => { setAbrirTrabajo({ n, k: Date.now() }); setApartado('trabajos'); };
  return (
    <div className="pagina">
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h1>PESAJES</h1>
          <span className="muted">{num(base.validos.length)} pesos de {num(conPeso)} animales en {num(base.trabajos.filter((t) => t.pesados > 0).length)} trabajos{base.trabajos[0]?.fecha ? ` · el último el ${fmt(base.trabajos.find((t) => t.pesados > 0)?.fecha)}` : ''}.</span>
        </div>
        <div className="fila" style={{ gap: 8 }}>
          <BotonTrabajoAislado datos={datos} recargar={recargar} competencia={competenciaDe('pesajes')!} />
          {imp && (
            <select className="menu-chico" value="" aria-label="Pasar desde tus Excel de siempre" onChange={(e) => { const v = e.currentTarget.value as 'inventario' | 'destetes'; if (v) { setAviso(null); setPasar(v); } }}>
              <option value="">Tus Excel de siempre…</option>
              <option value="inventario">Volver a pasar los pesos del INVENTARIO GENERAL</option>
              <option value="destetes">Pasar el Excel de destetes</option>
            </select>
          )}
        </div>
      </div>
      {avisoCaja}
      {apartado !== 'trabajos' && planesTocan.map((x) => (
        <div key={x.plan.id} className={'aviso ' + (x.estado.nivel === 'atrasado' ? 'error' : 'atencion')}>
          <span><strong>Toca pesar «{x.plan.nombre}»</strong> · {x.estado.texto} · {num(x.plan.animales.length)} animales.</span>
          <div><button className="boton chico" onClick={() => setApartado('trabajos')}>Ver los planes de pesaje</button></div>
        </div>
      ))}
      <div className="pestanas" role="tablist">
        {([
          ['panel', 'Panel'],
          ['trabajos', `Trabajos de pesaje${base.trabajos.some((t) => t.estado === 'En preparación') ? ` (${base.trabajos.filter((t) => t.estado === 'En preparación').length} en preparación)` : ''}`],
          ['historial', 'Historial individual'],
          ['grupal', 'Análisis grupal'],
          ['reportes', 'Reportes y exportaciones'],
        ] as [Apartado, string][]).map(([p, t]) => (
          <button key={p} role="tab" aria-selected={apartado === p} className={apartado === p ? 'activa' : ''} onClick={() => { setAbrirTrabajo(null); setApartado(p); }}>{t}</button>
        ))}
      </div>
      {apartado === 'panel' && <PanelPesos datos={datos} base={base} abrirTrabajo={verTrabajo} />}
      {apartado === 'trabajos' && <TrabajosPesaje key={abrirTrabajo?.k ?? 0} datos={datos} base={base} recargar={recargar} ir={ir} planInicial={planPedido} trabajoInicial={abrirTrabajo?.n ?? null} />}
      {apartado === 'historial' && <HistorialIndividual datos={datos} base={base} />}
      {apartado === 'grupal' && <AnalisisGrupal datos={datos} base={base} />}
      {apartado === 'reportes' && <Reportes datos={datos} base={base} irHistorial={() => setApartado('historial')} />}
    </div>
  );
}
