// PESAJES: los pesos de cada animal (con la ganancia diaria), la condición corporal y la calificación para el servicio
// del Día 0 (Buena, Regular, Refugo, Preñada). En la versión 0.4.1 salen de tu Excel (se pasan una vez, columna por
// columna, con la fecha de cada pesaje) y de la manga (JORNADA DE TRABAJO, desde la 0.5.0). Desde la 0.9: los PLANES DE
// PESAJE (un grupo que se pesa cada tantos días, con su tablero) y los paneles se filtran por fechas y por trabajo.
import { TIPOS_FUERA_DE_PESAJES } from '../../packages/reglas/src/pesajes.ts';
import { useMemo, useState } from 'react';
import { fmt, sumarDias, toDate } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import { num } from '../util.ts';
import { indicePesos } from './pesajes/comun.tsx';
import { PestanaDia0 } from './pesajes/Dia0.tsx';
import { PestanaHoja } from './pesajes/Hoja.tsx';
import type { PestanaPes } from './pesajes/Panel.tsx';
import { PestanaPanel } from './pesajes/Panel.tsx';
import { ORIGEN_DESTETES, PasarPesos, esDesteteViejo } from './pesajes/Pasar.tsx';
import { PestanaTrabajos } from './pesajes/Trabajos.tsx';
import { PestanaPlanes } from './pesajes/Planes.tsx';
import { estadosPlanes, tomarPlanPedido } from './pesajes/planesComun.ts';
import { BotonTrabajoAislado } from './aislados/AccionesAnimal.tsx';
import { competenciaDe } from '../datos/aislados.ts';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
  recargar: () => Promise<void>;
}

type Aviso = { ok: boolean; texto: string; ruta?: string };

export default function Pesajes({ datos, ir, recargar }: Props) {
  const [planPedido] = useState(() => tomarPlanPedido());
  const [pestana, setPestana] = useState<PestanaPes>(planPedido ? 'planes' : 'panel');
  const [pasar, setPasar] = useState(false);
  const [pasarDest, setPasarDest] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  // filtro de los paneles por fechas y por trabajo
  const [desdeTxt, setDesdeTxt] = useState('');
  const [hastaTxt, setHastaTxt] = useState('');
  const [trabajoF, setTrabajoF] = useState('');
  const desdeF = desdeTxt.trim() ? toDate(desdeTxt.trim()) : null;
  const hastaF = hastaTxt.trim() ? toDate(hastaTxt.trim()) : null;
  const hayFiltro = !!(desdeF || hastaF || trabajoF);
  const nombresTrabajo = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of datos.trabajos) {
      if (TIPOS_FUERA_DE_PESAJES.has(e.tipo) || !e.trabajo) continue;
      if ((m.get(e.trabajo) ?? '') < (e.fecha ?? '')) m.set(e.trabajo, e.fecha ?? '');
      else if (!m.has(e.trabajo)) m.set(e.trabajo, '');
    }
    return [...m.entries()].sort((a, b) => b[1].localeCompare(a[1]) || a[0].localeCompare(b[0])).map(([t]) => t);
  }, [datos.trabajos]);
  const datosF = useMemo(() => (!hayFiltro ? datos : {
    ...datos,
    trabajos: datos.trabajos.filter((e) => (!trabajoF || e.trabajo === trabajoF) && (!desdeF || (!!e.fecha && e.fecha >= desdeF)) && (!hastaF || (!!e.fecha && e.fecha <= hastaF))),
  }), [datos, hayFiltro, trabajoF, desdeF, hastaF]);
  const ix = useMemo(() => indicePesos(datosF), [datosF.animales, datosF.trabajos]);
  const planesTocan = useMemo(() => estadosPlanes(datos).filter((x) => x.estado.nivel === 'atrasado' || x.estado.nivel === 'hoy'), [datos.planes, datos.trabajos, datos.hoy]);
  const rangoRapido = (dias: number | null) => { setHastaTxt(''); setDesdeTxt(dias === null ? '' : fmt(sumarDias(datos.hoy, -dias))); };
  const imp = datos.importaciones.find((i) => i.id === datos.info?.ultimaImportacion?.id) ?? datos.importaciones[0] ?? null;
  const delExcel = useMemo(() => datos.trabajos.filter((e) => e.origen.startsWith('Excel')).length, [datos.trabajos]);

  if (!datos.animales.length) {
    return (
      <div className="pagina">
        <div className="tarjeta vacio">
          <h2>Todavía no hay animales</h2>
          <p className="muted" style={{ maxWidth: 560, margin: 0 }}>
            Importa tu Excel: después, en PESAJES, se pasan los pesos, la condición corporal y la calificación del Día 0.
          </p>
          <button className="boton primario" onClick={() => ir('importar')}>Importar mi base de Excel</button>
        </div>
      </div>
    );
  }
  if (imp && !imp.versionApp) {
    return (
      <div className="pagina">
        <div className="aviso error">
          <strong>Primero vuelve a importar tu Excel.</strong>
          <span>Estos datos se importaron con la versión 0.1, que leía las columnas por su posición.</span>
          <div><button className="boton chico" onClick={() => ir('importar')}>Importar de nuevo</button></div>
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

  if (imp && pasarDest) {
    return (
      <div className="pagina ancha">
        {avisoCaja}
        <PasarPesos
          soloDestetes datos={datos} imp={imp} hayDatos={datos.trabajos.some((e) => e.origen.startsWith(ORIGEN_DESTETES) || esDesteteViejo(e.origen))} volver={() => setPasarDest(false)}
          listo={async (r) => {
            await recargar();
            setPasarDest(false);
            setPestana('panel');
            setAviso({ ok: true, texto: `Guardado: ${num(r.insertados)} pesos y asistencias de tu Excel de destetes.` + (r.anulados ? ` Lo pasado antes de ese archivo (${num(r.anulados)}) quedó anulado.` : ''), ruta: r.respaldo ?? undefined });
          }}
          fallo={(t) => setAviso({ ok: false, texto: 'No se guardó nada (la base quedó como estaba): ' + t })}
        />
      </div>
    );
  }

  if (imp && (pasar || !datos.trabajos.length)) {
    return (
      <div className="pagina ancha">
        {avisoCaja}
        <PasarPesos
          datos={datos} imp={imp} hayDatos={delExcel > 0} volver={datos.trabajos.length ? () => setPasar(false) : undefined}
          listo={async (r) => {
            await recargar();
            setPasar(false);
            setPestana('panel');
            setAviso({
              ok: true,
              texto: `Guardado: ${num(r.insertados)} pesos, condiciones corporales, calificaciones y asistencias.` +
                (r.anulados ? ` Lo que se había pasado antes (${num(r.anulados)}) quedó anulado.` : ''),
              ruta: r.respaldo ?? undefined,
            });
          }}
          fallo={(t) => setAviso({ ok: false, texto: 'No se guardó nada (la base quedó como estaba): ' + t })}
        />
      </div>
    );
  }

  const animales = new Set(datos.trabajos.map((e) => e.animalId)).size;
  const pesos = datos.trabajos.filter((e) => e.tipo === 'peso').length;
  return (
    <div className="pagina">
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h1>PESAJES</h1>
          <span className="muted">
            {num(pesos)} pesos y {num(datos.trabajos.length - pesos)} condiciones corporales, calificaciones y asistencias de {num(animales)} animales
            {imp ? `, de tu Excel importado el ${fmt(imp.fecha)}` : ''}.
          </span>
        </div>
        <div className="fila" style={{ gap: 8 }}>
          <BotonTrabajoAislado datos={datos} recargar={recargar} competencia={competenciaDe('pesajes')!} />
          <button className="boton chico" onClick={() => { setAviso(null); setPasar(true); }}>Volver a pasar los pesos del Excel…</button>
          <button className="boton chico" onClick={() => { setAviso(null); setPasarDest(true); }}>Pasar el Excel de destetes…</button>
        </div>
      </div>
      {avisoCaja}
      {pestana !== 'planes' && planesTocan.map((x) => (
        <div key={x.plan.id} className={'aviso ' + (x.estado.nivel === 'atrasado' ? 'error' : 'atencion')}>
          <span><strong>Toca pesar «{x.plan.nombre}»</strong> · {x.estado.texto} · {num(x.plan.animales.length)} animales.</span>
          <div><button className="boton chico" onClick={() => setPestana('planes')}>Ver los planes de pesaje</button></div>
        </div>
      ))}
      <div className="pestanas" role="tablist">
        {([
          ['panel', 'Panel'],
          ['trabajos', 'Pesajes'],
          ['planes', `Planes de pesaje${planesTocan.length ? ` (${planesTocan.length})` : ''}`],
          ['dia0', 'Día 0 · Calificación'],
          ['hoja', 'Hoja de pesos'],
        ] as [PestanaPes, string][]).map(([p, t]) => (
          <button key={p} role="tab" aria-selected={pestana === p} className={pestana === p ? 'activa' : ''} onClick={() => setPestana(p)}>{t}</button>
        ))}
      </div>
      {pestana !== 'planes' && (
        <div className="tarjeta selector-trabajo filtro-pesajes">
          <label className="campo-selector fila-corta"><span>Desde</span><input type="text" value={desdeTxt} onChange={(e) => setDesdeTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Pesajes desde" style={{ height: 36, width: 130, fontFamily: 'var(--mono)' }} /></label>
          <label className="campo-selector fila-corta"><span>Hasta</span><input type="text" value={hastaTxt} onChange={(e) => setHastaTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Pesajes hasta" style={{ height: 36, width: 130, fontFamily: 'var(--mono)' }} /></label>
          <span className="lotes-elegir" style={{ alignSelf: 'flex-end' }}>
            {([[30, '30 días'], [90, '90 días'], [365, '1 año'], [null, 'Todo']] as [number | null, string][]).map(([d, t]) => (
              <button key={t} type="button" className={(d === null ? !desdeTxt && !hastaTxt : desdeF === sumarDias(datos.hoy, -d) && !hastaTxt) ? 'on' : ''} onClick={() => rangoRapido(d)}>{t}</button>
            ))}
          </span>
          <label className="campo-selector fila-corta" style={{ flex: '1 1 260px' }}>
            <span>Trabajo</span>
            <select value={trabajoF} onChange={(e) => setTrabajoF(e.currentTarget.value)} aria-label="Filtrar por trabajo">
              <option value="">Todos los trabajos</option>
              {nombresTrabajo.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          {hayFiltro && <button className="boton chico" style={{ alignSelf: 'flex-end' }} onClick={() => { setDesdeTxt(''); setHastaTxt(''); setTrabajoF(''); }}>Quitar filtros</button>}
          <span className="suave" style={{ alignSelf: 'center', flexBasis: '100%' }}>
            {(desdeTxt.trim() && !desdeF) || (hastaTxt.trim() && !hastaF) ? 'Escribe las fechas como dd/mm/aaaa.' : hayFiltro ? `Mostrando ${num(datosF.trabajos.length)} de ${num(datos.trabajos.length)} datos (pesos, CC, calificaciones y asistencias).` : 'Filtra los paneles por fechas y por trabajo.'}
          </span>
        </div>
      )}
      {pestana === 'panel' && <PestanaPanel datos={datosF} ix={ix} ir={setPestana} />}
      {pestana === 'trabajos' && <PestanaTrabajos key={trabajoF} datos={datosF} ix={ix} />}
      {pestana === 'planes' && <PestanaPlanes datos={datos} recargar={recargar} abrirInicial={planPedido} />}
      {pestana === 'dia0' && <PestanaDia0 datos={datosF} ix={ix} />}
      {pestana === 'hoja' && <PestanaHoja datos={datosF} ix={ix} />}
    </div>
  );
}
