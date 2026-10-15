import { useCallback, useEffect, useMemo, useState } from 'react';
import { alertasDe, contextoAlertas } from '../packages/reglas/src/alertas.ts';
import { hoyLocal } from '../packages/reglas/src/texto.ts';
import * as api from './datos/api.ts';
import { hayPendientes, useEdicion } from './planilla/edicion.ts';
import type { Animal, EventoRepro, Importacion, Info, RegistroAsocebuBD, Toro } from './datos/tipos.ts';
import Inicio from './pantallas/Inicio.tsx';
import Importar from './pantallas/Importar.tsx';
import Animales from './pantallas/Animales.tsx';
import Reproduccion from './pantallas/Reproduccion.tsx';

export type Pantalla = 'inicio' | 'animales' | 'reproduccion' | 'importar';

export interface Datos {
  info: Info | null;
  animales: Animal[];
  alertas: Map<string, string[]>;
  asocebu: RegistroAsocebuBD[];
  importaciones: Importacion[];
  /** Hoja de vida reproductiva (eventos vigentes). */
  eventos: EventoRepro[];
  toros: Toro[];
  hoy: string;
}

export default function App() {
  const [pantalla, setPantalla] = useState<Pantalla>('inicio');
  const [filtroAlerta, setFiltroAlerta] = useState('');
  const [info, setInfo] = useState<Info | null>(null);
  const [animales, setAnimales] = useState<Animal[]>([]);
  const [asocebu, setAsocebu] = useState<RegistroAsocebuBD[]>([]);
  const [importaciones, setImportaciones] = useState<Importacion[]>([]);
  const [eventos, setEventos] = useState<EventoRepro[]>([]);
  const [toros, setToros] = useState<Toro[]>([]);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);
  // los cambios de la planilla viven aquí: no se pierden al pasar a otra pantalla
  const edicion = useEdicion<Animal>();
  const pendientes = hayPendientes(edicion.ed);
  const hoy = hoyLocal();

  const recargar = useCallback(async () => {
    try {
      const [i, a, r, imp, ev, t] = await Promise.all([
        api.info(), api.animales(), api.registrosAsocebu(), api.importaciones(), api.eventosRepro(), api.toros(),
      ]);
      setInfo(i);
      setAnimales(a);
      setAsocebu(r);
      setImportaciones(imp);
      setEventos(ev);
      setToros(t);
      setError('');
    } catch (err) {
      setError(api.textoError(err));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        await api.respaldoDiario(hoyLocal());
      } catch (err) {
        console.warn('respaldo diario', err);
      }
      await recargar();
    })();
  }, [recargar]);

  // Las alertas se calculan con los datos actuales: siguen mientras su causa siga.
  const alertas = useMemo(() => {
    const ctx = contextoAlertas(animales, hoy);
    return new Map(animales.map((a) => [a.id, alertasDe(a, ctx, { incluirBaja: false })]));
  }, [animales, hoy]);

  const datos: Datos = { info, animales, alertas, asocebu, importaciones, eventos, toros, hoy };
  const ir = (p: Pantalla, alerta = '') => {
    setFiltroAlerta(alerta);
    setPantalla(p);
  };

  return (
    <div className="app">
      <header className="cabecera">
        <div className="marca">
          <Logo />
          <span>
            Gestión Ganadera <small>· Cabaña El Reino</small>
          </span>
        </div>
        <nav className="nav">
          {(['inicio', 'animales', 'reproduccion', 'importar'] as Pantalla[]).map((p) => (
            <button key={p} className={pantalla === p ? 'activo' : ''} onClick={() => ir(p)}>
              {{ inicio: 'Inicio', animales: 'Animales', reproduccion: 'Reproducción', importar: 'Importar' }[p]}
              {p === 'animales' && pendientes && <span className="marca-pendiente" title="Hay cambios sin guardar" />}
            </button>
          ))}
        </nav>
        <div className="espacio" />
        <span className="chip-version" title={info ? `Equipo ${info.dispositivoId}` : ''}>
          Versión de prueba {info?.version ?? ''}
          {api.enEscritorio ? '' : ' · navegador'}
        </span>
      </header>
      <main className="principal">
        {error && (
          <div className="pagina">
            <div className="aviso error">
              <strong>No se pudo leer la base de datos</strong>
              <span>{error}</span>
            </div>
          </div>
        )}
        {!cargando && pantalla === 'inicio' && <Inicio datos={datos} ir={ir} recargar={recargar} />}
        {!cargando && pantalla === 'reproduccion' && <Reproduccion datos={datos} ir={ir} recargar={recargar} />}
        {!cargando && pantalla === 'importar' && <Importar datos={datos} ir={ir} recargar={recargar} hayCambiosSinGuardar={pendientes} />}
        {!cargando && pantalla === 'animales' && (
          <Animales datos={datos} ir={ir} recargar={recargar} edicion={edicion} filtroAlertaInicial={filtroAlerta} />
        )}
      </main>
    </div>
  );
}

function Logo() {
  return (
    <svg width="26" height="26" viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#1F6B4A" />
      <path d="M12 18c4 6 9 8 14 8h12c5 0 10-2 14-8-1 8-6 13-11 14v12c0 6-4 10-9 10s-9-4-9-10V32c-5-1-10-6-11-14z" fill="#fff" />
      <circle cx="27" cy="38" r="2.4" fill="#1F6B4A" />
      <circle cx="37" cy="38" r="2.4" fill="#1F6B4A" />
    </svg>
  );
}
