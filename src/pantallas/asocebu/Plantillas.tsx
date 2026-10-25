// Plantillas oficiales y datos del criador. Las plantillas no vienen con la app: el dueño carga cada formulario una vez
// (guardado como .xlsx desde Excel) y la app lo llena conservando su formato.
import { useState } from 'react';
import { CODIGO_RAZA, CRIADOR, PLAZO_DIAS } from '../../../packages/reglas/src/asocebu.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import * as api from '../../datos/api.ts';
import { filaPlantilla, guardar } from '../../datos/asocebu.ts';
import { PLANTILLAS } from '../../datos/formulariosAsocebu.ts';
import { revisarPlantilla } from '../../datos/plantillaAsocebu.ts';
import type { Ctx } from './comun.tsx';

export function PestanaPlantillas({ ctx }: { ctx: Ctx }) {
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const cargar = async (clave: string, etiquetas: string[], f: File | undefined) => {
    if (!f) return;
    if (!/\.xlsx$/i.test(f.name)) { setMsg({ ok: false, t: `«${f.name}» no es .xlsx. Ábrelo en Excel y usa «Guardar como» → Libro de Excel (.xlsx).` }); return; }
    const bytes = new Uint8Array(await f.arrayBuffer());
    const faltan = revisarPlantilla(bytes, etiquetas);
    if (faltan.length) { setMsg({ ok: false, t: `«${f.name}» no parece ese formulario: no encontré ${faltan.join(', ')}.` }); return; }
    try {
      await guardar('asocebu_plantilla', { insertar: { asocebu_plantillas: [filaPlantilla(clave, f.name, bytes, ctx.equipo)] } });
      await ctx.recargarAso();
      setMsg({ ok: true, t: `Plantilla cargada: ${f.name}.` });
    } catch (err) {
      setMsg({ ok: false, t: 'No se guardó: ' + api.textoError(err) });
    }
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')} onClick={() => setMsg(null)}><span>{msg.t}</span></div>}
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2>Plantillas oficiales</h2>
        <span><strong>Tus formularios están en .xls: ábrelos en Excel, «Guardar como» → «Libro de Excel (.xlsx)» y cárgalos aquí una sola vez.</strong></span>
        <span className="suave">La plantilla queda guardada en esta computadora (no se sube a internet). Sin plantilla, la app igual arma la comunicación como un Excel simple con los mismos datos.</span>
        <table className="tabla-mini">
          <thead><tr><th>Formulario</th><th>Plantilla</th><th></th></tr></thead>
          <tbody>
            {PLANTILLAS.map((p) => {
              const c = ctx.aso.plantillas.find((x) => x.clave === p.clave);
              return (
                <tr key={p.clave}>
                  <td><strong>{p.t}</strong></td>
                  <td>{c ? <>{c.nombreArchivo} <span className="suave">· {fmt(c.creadoEn.slice(0, 10))}</span></> : <span className="pill ambar">falta</span>}</td>
                  <td><label className="boton chico" style={{ cursor: 'pointer' }}>{c ? 'Cambiar…' : 'Cargar…'}<input type="file" accept=".xlsx" style={{ display: 'none' }} aria-label={'Plantilla ' + p.clave} onChange={(e) => void cargar(p.clave, p.etiquetas, e.currentTarget.files?.[0])} /></label></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <h2>Datos fijos de cada formulario</h2>
        <span>Criador: <strong>{CRIADOR.nombre}</strong> · Cabaña: <strong>{CRIADOR.cabana}</strong> · Departamento: <strong>{CRIADOR.departamento}</strong> · Provincia: <strong>{CRIADOR.provincia}</strong></span>
        <span>Código por raza: {Object.entries(CODIGO_RAZA).map(([r, c]) => `${r} ${c}`).join(' · ')} · Categoría: <strong>{CRIADOR.categoria}</strong></span>
        <span>Plazos: comunicación de servicio <strong>{PLAZO_DIAS.CDS} días</strong> desde el servicio (en FIV, desde la transferencia) · comunicación de nacimiento <strong>{PLAZO_DIAS.CDN} días</strong> desde el primer ternero de la camada.</span>
        <span>Servicio con dos toros juntos: si uno es Carcaza, va Carcaza; en otros casos eliges el toro en la lista.</span>
        <span className="suave">«Control Asocebu» y el color van vacíos; la columna «OR» no se llena.</span>
      </div>
    </div>
  );
}
