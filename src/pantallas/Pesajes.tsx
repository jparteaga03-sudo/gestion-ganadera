// PESAJES: los pesos de cada animal (con la ganancia diaria), la condición corporal y la calificación para el servicio
// del Día 0 (Buena, Regular, Refugo, Preñada). En la versión 0.4.1 salen de tu Excel (se pasan una vez, columna por
// columna, con la fecha de cada pesaje); con JORNADA DE TRABAJO (0.5) se agregarán desde la manga.
import { useMemo, useState } from 'react';
import { fmt } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import { num } from '../util.ts';
import { indicePesos } from './pesajes/comun.tsx';
import { PestanaDia0 } from './pesajes/Dia0.tsx';
import { PestanaHoja } from './pesajes/Hoja.tsx';
import type { PestanaPes } from './pesajes/Panel.tsx';
import { PestanaPanel } from './pesajes/Panel.tsx';
import { PasarPesos } from './pesajes/Pasar.tsx';
import { PestanaTrabajos } from './pesajes/Trabajos.tsx';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
  recargar: () => Promise<void>;
}

type Aviso = { ok: boolean; texto: string; ruta?: string };

export default function Pesajes({ datos, ir, recargar }: Props) {
  const [pestana, setPestana] = useState<PestanaPes>('panel');
  const [pasar, setPasar] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const ix = useMemo(() => indicePesos(datos), [datos.animales, datos.trabajos]);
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
        <button className="boton chico" onClick={() => { setAviso(null); setPasar(true); }}>Volver a pasar los pesos del Excel…</button>
      </div>
      {avisoCaja}
      <div className="pestanas" role="tablist">
        {([
          ['panel', 'Panel'],
          ['trabajos', 'Pesajes'],
          ['dia0', 'Día 0 · calificación'],
          ['hoja', 'Hoja de pesos'],
        ] as [PestanaPes, string][]).map(([p, t]) => (
          <button key={p} role="tab" aria-selected={pestana === p} className={pestana === p ? 'activa' : ''} onClick={() => setPestana(p)}>{t}</button>
        ))}
      </div>
      {pestana === 'panel' && <PestanaPanel datos={datos} ix={ix} ir={setPestana} />}
      {pestana === 'trabajos' && <PestanaTrabajos datos={datos} ix={ix} />}
      {pestana === 'dia0' && <PestanaDia0 datos={datos} ix={ix} />}
      {pestana === 'hoja' && <PestanaHoja datos={datos} ix={ix} />}
    </div>
  );
}
