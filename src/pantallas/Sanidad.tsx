// SANIDAD: lo aplicado a cada animal (vacunas, desparasitaciones, vitaminas o minerales, tratamientos y pruebas), lo que
// toca volver a aplicar, brucelosis, retiro de leche y carne y los productos. En la versión 0.4 sale de tu Excel (se pasa
// una vez, columna por columna); con la jornada de trabajo se agregará desde la manga y los trabajos aislados.
import { useMemo, useState } from 'react';
import { fmt } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import { num } from '../util.ts';
import { PestanaBrucelosis } from './sanidad/Brucelosis.tsx';
import { indiceSanidad } from './sanidad/comun.tsx';
import { PestanaHoja } from './sanidad/Hoja.tsx';
import type { PestanaSan } from './sanidad/Panel.tsx';
import { PestanaPanel } from './sanidad/Panel.tsx';
import { PasarSanidad } from './sanidad/Pasar.tsx';
import { PestanaProductos } from './sanidad/Productos.tsx';
import { PestanaRefuerzos } from './sanidad/Refuerzos.tsx';
import { PestanaRetiro } from './sanidad/Retiro.tsx';
import { PestanaTrabajos } from './sanidad/Trabajos.tsx';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
  recargar: () => Promise<void>;
}

type Aviso = { ok: boolean; texto: string; ruta?: string };

export default function Sanidad({ datos, ir, recargar }: Props) {
  const [pestana, setPestana] = useState<PestanaSan>('panel');
  const [pasar, setPasar] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const ix = useMemo(() => indiceSanidad(datos), [datos.animales, datos.productos, datos.sanidad]);
  const imp = datos.importaciones.find((i) => i.id === datos.info?.ultimaImportacion?.id) ?? datos.importaciones[0] ?? null;
  const delExcel = useMemo(() => datos.sanidad.filter((e) => e.origen.startsWith('Excel')).length, [datos.sanidad]);

  if (!datos.animales.length) {
    return (
      <div className="pagina">
        <div className="tarjeta vacio">
          <h2>Todavía no hay animales</h2>
          <p className="muted" style={{ maxWidth: 560, margin: 0 }}>
            Importa tu Excel: después, en SANIDAD, se pasan las vacunas, desparasitaciones, vitaminas, tratamientos y la prueba de brucelosis.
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

  if (imp && (pasar || !datos.sanidad.length)) {
    return (
      <div className="pagina ancha">
        {avisoCaja}
        <PasarSanidad
          datos={datos} imp={imp} hayEventos={delExcel > 0} volver={datos.sanidad.length ? () => setPasar(false) : undefined}
          listo={async (r) => {
            await recargar();
            setPasar(false);
            setPestana('panel');
            setAviso({
              ok: true,
              texto: `Guardado: ${num(r.insertados)} aplicaciones, tratamientos y pruebas.` + (r.productosNuevos ? ` ${num(r.productosNuevos)} productos nuevos en Productos.` : '') +
                (r.anulados ? ` Lo que se había pasado antes (${num(r.anulados)}) quedó anulado.` : ''),
              ruta: r.respaldo ?? undefined,
            });
          }}
          fallo={(t) => setAviso({ ok: false, texto: 'No se guardó nada (la base quedó como estaba): ' + t })}
        />
      </div>
    );
  }

  const animales = new Set(datos.sanidad.map((e) => e.animalId)).size;
  const sinRetiro = datos.productos.filter((p) => p.tipo !== 'Prueba' && (p.retiroLeche === null || p.retiroCarne === null)).length;
  return (
    <div className="pagina">
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h1>SANIDAD</h1>
          <span className="muted">
            {num(datos.sanidad.length)} aplicaciones, tratamientos y pruebas de {num(animales)} animales{imp ? `, de tu Excel importado el ${fmt(imp.fecha)}` : ''}.
          </span>
        </div>
        <button className="boton chico" onClick={() => { setAviso(null); setPasar(true); }}>Volver a pasar lo sanitario del Excel…</button>
      </div>
      {avisoCaja}
      <div className="pestanas" role="tablist">
        {([
          ['panel', 'Panel'],
          ['trabajos', 'Trabajos sanitarios'],
          ['refuerzos', 'Refuerzos'],
          ['brucelosis', 'Brucelosis'],
          ['retiro', 'Tratamientos y retiro'],
          ['productos', sinRetiro ? `Productos · faltan ${num(sinRetiro)} retiros` : 'Productos'],
          ['hoja', 'Hoja de vida sanitaria'],
        ] as [PestanaSan, string][]).map(([p, t]) => (
          <button key={p} role="tab" aria-selected={pestana === p} className={pestana === p ? 'activa' : ''} onClick={() => setPestana(p)}>{t}</button>
        ))}
      </div>
      {pestana === 'panel' && <PestanaPanel datos={datos} ix={ix} ir={setPestana} />}
      {pestana === 'trabajos' && <PestanaTrabajos datos={datos} ix={ix} />}
      {pestana === 'refuerzos' && <PestanaRefuerzos datos={datos} ix={ix} recargar={recargar} />}
      {pestana === 'brucelosis' && <PestanaBrucelosis datos={datos} ix={ix} />}
      {pestana === 'retiro' && <PestanaRetiro datos={datos} ix={ix} irProductos={() => setPestana('productos')} />}
      {pestana === 'productos' && <PestanaProductos datos={datos} recargar={recargar} />}
      {pestana === 'hoja' && <PestanaHoja datos={datos} ix={ix} />}
    </div>
  );
}
