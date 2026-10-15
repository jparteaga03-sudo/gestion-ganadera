// Toros con su RGD: el catálogo sale de tu Excel (los nombres de las columnas de IATF y acasalamiento); el RGD se
// anota aquí y desde entonces aparece junto al toro en todos los lugares (decisión del 15/10/2026).
import { useMemo, useState } from 'react';
import { esServicio } from '../../../packages/reglas/src/historial.ts';
import * as api from '../../datos/api.ts';
import { ahoraLocal } from '../../datos/convertir.ts';
import { toroKey } from '../../../packages/reglas/src/importador.ts';
import type { EventoRepro, Toro } from '../../datos/tipos.ts';
import { num } from '../../util.ts';

export function PestanaToros({ toros, eventos, recargar }: { toros: Toro[]; eventos: EventoRepro[]; recargar: () => Promise<void> }) {
  const [rgd, setRgd] = useState<Record<string, string>>({});
  const [guardando, setGuardando] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const usos = useMemo(() => {
    const m = new Map<string, number>();
    const porClave = new Map(toros.map((t) => [t.clave, t.id]));
    const porNombre = new Map(toros.map((t) => [t.nombre.toUpperCase(), t.id]));
    for (const e of eventos) {
      if (!esServicio(e) || !e.toro) continue;
      for (const n of e.toro.split(' / ')) {
        const id = porClave.get(toroKey(n)) ?? porNombre.get(n.trim().toUpperCase());
        if (id) m.set(id, (m.get(id) ?? 0) + 1);
      }
    }
    return m;
  }, [toros, eventos]);
  const valor = (t: Toro) => rgd[t.id] ?? t.rgd;
  const cambios = toros.filter((t) => (rgd[t.id] ?? t.rgd).trim() !== t.rgd).map((t) => ({ id: t.id, rgd: (rgd[t.id] ?? '').trim() }));
  const lista = [...toros].sort((a, b) => Number(!!a.rgd) - Number(!!b.rgd) || (usos.get(b.id) ?? b.veces) - (usos.get(a.id) ?? a.veces) || a.nombre.localeCompare(b.nombre));
  const sinRgd = toros.filter((t) => !t.rgd).length;
  async function guardar() {
    setGuardando(true);
    setMsg(null);
    try {
      const r = await api.guardarToros({ cuando: ahoraLocal(), usuario: '', cambios });
      await recargar();
      setRgd({});
      setMsg({ ok: true, t: `Guardado: ${num(r.cambiados)} ${r.cambiados === 1 ? 'toro' : 'toros'} con su RGD. Cada cambio quedó registrado con su valor anterior.` });
    } catch (err) {
      setMsg({ ok: false, t: 'No se guardó nada: ' + api.textoError(err) });
    } finally {
      setGuardando(false);
    }
  }
  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="fila" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h2>Toros y su RGD</h2>
          <span className="muted">
            El RGD que anotes aquí aparece junto al toro en todos lados: hoja de vida, trabajos y Excel. Tu Excel no trae el RGD de los toros.
            {sinRgd > 0 && ` Faltan ${num(sinRgd)}.`}
          </span>
        </div>
        <button className="boton primario chico" onClick={guardar} disabled={!cambios.length || guardando}>
          {guardando ? 'Guardando…' : cambios.length ? `Guardar ${num(cambios.length)} ${cambios.length === 1 ? 'cambio' : 'cambios'}` : 'Guardar'}
        </button>
      </div>
      {msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')}><span>{msg.t}</span></div>}
      <div className="tabla-caja" style={{ flex: 'none' }}>
        <table className="tabla compacta">
          <thead><tr><th>Toro</th><th className="num">Servicios en tu Excel</th><th>RGD</th></tr></thead>
          <tbody>
            {lista.map((t) => (
              <tr key={t.id}>
                <td><strong>{t.nombre}</strong></td>
                <td className="num">{num(usos.get(t.id) ?? t.veces)}</td>
                <td>
                  <input
                    className={'entrada-rgd' + (valor(t).trim() ? '' : ' falta')}
                    value={valor(t)}
                    onChange={(e) => { const v = e.currentTarget.value; setRgd((x) => ({ ...x, [t.id]: v })); }}
                    placeholder="Falta el RGD"
                    aria-label={'RGD de ' + t.nombre}
                  />
                </td>
              </tr>
            ))}
            {!lista.length && <tr><td colSpan={3} className="muted">Todavía no hay toros: salen de tu Excel al importarlo.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
