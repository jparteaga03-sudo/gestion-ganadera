// ASOCEBÚ: comunicaciones de servicio y de nacimiento armadas por la app a partir de los servicios y nacimientos (solo
// padre y madre con registro), con su plazo (15 días la de servicio, 45 la de nacimiento) y su número correlativo; producción de embriones (FIV); estado de
// registro de cada animal (RGN y RGD con revisión); donantes con su puntaje; y las plantillas oficiales.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { agruparNacimientos, agruparServicios, nacimientosParaCdn, serviciosParaCds } from '../../packages/reglas/src/asocebu.ts';
import { indiceFamilia } from '../../packages/reglas/src/familia.ts';
import type { Datos, Pantalla } from '../App.tsx';
import * as api from '../datos/api.ts';
import type { DatosAsocebu } from '../datos/asocebu.ts';
import { leerAsocebu } from '../datos/asocebu.ts';
import { indiceToros } from '../datos/toros.ts';
import { num } from '../util.ts';
import type { Ctx } from './asocebu/comun.tsx';
import { PestanaNacimientos, PestanaServicios } from './asocebu/Comunicaciones.tsx';
import { PestanaDonantes } from './asocebu/Donantes.tsx';
import { PestanaEmbriones } from './asocebu/Embriones.tsx';
import { PestanaPlantillas } from './asocebu/Plantillas.tsx';
import { PestanaRegistros } from './asocebu/Registros.tsx';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
}

type Pestana = 'servicio' | 'nacimiento' | 'embriones' | 'registros' | 'donantes' | 'plantillas';
const PESTANAS: [Pestana, string][] = [
  ['servicio', 'Comunicaciones de servicio'], ['nacimiento', 'Comunicaciones de nacimiento'], ['embriones', 'Embriones (FIV)'],
  ['registros', 'Registros'], ['donantes', 'Donantes y genealogía'], ['plantillas', 'Plantillas y datos'],
];

export default function Asocebu({ datos, ir }: Props) {
  const [pestana, setPestana] = useState<Pestana>('servicio');
  const [aso, setAso] = useState<DatosAsocebu | null>(null);
  const [error, setError] = useState('');
  const recargarAso = useCallback(async () => {
    try { setAso(await leerAsocebu()); } catch (err) { setError(api.textoError(err)); }
  }, []);
  useEffect(() => { void recargarAso(); }, [recargarAso]);
  const porId = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);
  const familia = useMemo(() => indiceFamilia(datos.animales), [datos.animales]);
  const toros = useMemo(() => indiceToros(datos.toros), [datos.toros]);
  const plazos = useMemo(() => {
    if (!aso) return null;
    const hechas = new Set(aso.documentos.flatMap((d) => d.claves));
    const ya = new Set(datos.asocebu.map((r) => r.animalId).filter((x): x is string => !!x));
    const g = [
      ...agruparServicios(serviciosParaCds(datos.animales, datos.eventos, toros.rgd, hechas), datos.hoy).map((x) => x.plazo),
      ...agruparNacimientos(nacimientosParaCdn(datos.animales, datos.eventos, familia, toros.rgd, hechas, ya), datos.hoy).map((x) => x.plazo),
    ];
    return { vencidos: g.filter((p) => p.estado === 'vencido').length, porVencer: g.filter((p) => p.estado === 'por vencer').length, total: g.length };
  }, [aso, datos.animales, datos.eventos, datos.asocebu, datos.hoy, familia, toros]);

  if (!datos.animales.length) {
    return (
      <div className="pagina">
        <div className="tarjeta vacio">
          <h2>Todavía no hay animales</h2>
          <p className="muted" style={{ maxWidth: 560, margin: 0 }}>Importa tu Excel (y tu archivo de terneros de ASOCEBÚ): las comunicaciones salen de los servicios y nacimientos.</p>
          <button className="boton primario" onClick={() => ir('importar')}>Importar mi base de Excel</button>
        </div>
      </div>
    );
  }
  const ctx: Ctx | null = aso ? { datos, aso, recargarAso, equipo: { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' }, porId, familia, toros } : null;
  return (
    <div className="pagina">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <h1>ASOCEBÚ</h1>
        <span className="muted">Comunicaciones de servicio y de nacimiento armadas desde tus servicios y nacimientos (solo padre y madre con registro), con plazo de 15 días (servicio) y 45 días (nacimiento) y número correlativo; registros, donantes y embriones.</span>
      </div>
      {error && <div className="aviso error"><span>{error}</span></div>}
      {plazos && (plazos.vencidos > 0 || plazos.porVencer > 0) && (
        <div className={'aviso ' + (plazos.porVencer ? 'atencion' : 'error')}>
          <strong>{num(plazos.porVencer)} {plazos.porVencer === 1 ? 'comunicación vence' : 'comunicaciones vencen'} en 10 días o menos · {num(plazos.vencidos)} con el plazo ya vencido</strong>
          <span>De {num(plazos.total)} documentos por comunicar. Las vencidas suelen ser servicios de antes de usar la app: filtra por año en cada lista.</span>
        </div>
      )}
      <div className="pestanas" role="tablist">
        {PESTANAS.map(([p, t]) => <button key={p} role="tab" aria-selected={pestana === p} className={pestana === p ? 'activa' : ''} onClick={() => setPestana(p)}>{t}</button>)}
      </div>
      {!ctx && !error && <p className="muted">Cargando…</p>}
      {ctx && pestana === 'servicio' && <PestanaServicios ctx={ctx} />}
      {ctx && pestana === 'nacimiento' && <PestanaNacimientos ctx={ctx} />}
      {ctx && pestana === 'embriones' && <PestanaEmbriones ctx={ctx} />}
      {ctx && pestana === 'registros' && <PestanaRegistros ctx={ctx} />}
      {ctx && pestana === 'donantes' && <PestanaDonantes ctx={ctx} />}
      {ctx && pestana === 'plantillas' && <PestanaPlantillas ctx={ctx} />}
    </div>
  );
}
