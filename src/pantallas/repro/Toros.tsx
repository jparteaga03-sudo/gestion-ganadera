// Catálogo de toros: raza (la de sus hijos), nombre, RGD, servicios, preñeces concebidas e hijos vivos en el hato.
// Toros con su RGD: el catálogo sale de tu Excel (los nombres de las columnas de IATF y acasalamiento); el RGD se
// anota aquí y desde entonces aparece junto al toro en todos los lugares (decisión del 15/10/2026).
import { useMemo, useState } from 'react';
import { esServicio } from '../../../packages/reglas/src/historial.ts';
import * as api from '../../datos/api.ts';
import { ahoraLocal } from '../../datos/convertir.ts';
import { toroKey } from '../../../packages/reglas/src/importador.ts';
import type { Animal, EventoRepro, Toro } from '../../datos/tipos.ts';
import { produccionPorToro } from '../../../packages/reglas/src/produccion.ts';
import { indiceFamilia } from '../../../packages/reglas/src/familia.ts';
import { diasEntre } from '../../../packages/reglas/src/texto.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { num } from '../../util.ts';

export function PestanaToros({ toros, eventos, animales, recargar }: { toros: Toro[]; eventos: EventoRepro[]; animales: Animal[]; recargar: () => Promise<void> }) {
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
  const prod = useMemo(() => {
    // el padre de cada cría: el anotado o, si falta, el toro del servicio de su madre 265 a 300 días antes del nacimiento
    const familia = indiceFamilia(animales);
    const servicios = new Map<string, EventoRepro[]>();
    for (const e of eventos) if (esServicio(e) && e.tipo !== 'aspiracion' && e.toro && e.fecha) servicios.set(e.animalId, [...(servicios.get(e.animalId) ?? []), e]);
    const hijos = animales.map((h) => {
      if (h.padre || !h.nacimiento) return h;
      const madre = familia.madreId.get(h.id);
      const sv = madre ? (servicios.get(madre) ?? []).find((e) => { const d = diasEntre(e.fecha!, h.nacimiento!); return d >= 265 && d <= 300; }) : undefined;
      return sv ? { ...h, padre: sv.toro } : h;
    });
    return produccionPorToro(eventos, hijos, toroKey);
  }, [eventos, animales]);
  const de = (t: Toro) => prod.get(t.clave) ?? prod.get(toroKey(t.nombre));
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
          <h2>Catálogo de toros</h2>
          <span className="muted">
            Preñeces concebidas = servicios con diagnóstico de preñada; en los servicios con dos toros cuenta el último (ej. «El Criador / Carcaza» → Carcaza). Hijos = animales con ese padre (anotado, o el toro del servicio de su madre 265 a 300 días antes de nacer). El RGD que anotes aquí aparece junto al toro en todos lados (tu Excel no lo trae).
            {sinRgd > 0 && ` Faltan ${num(sinRgd)}.`}
          </span>
        </div>
        <button className="boton primario chico" onClick={guardar} disabled={!cambios.length || guardando}>
          {guardando ? 'Guardando…' : cambios.length ? `Guardar ${num(cambios.length)} ${cambios.length === 1 ? 'cambio' : 'cambios'}` : 'Guardar'}
        </button>
      </div>
      {msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')}><span>{msg.t}</span></div>}
      <TablaDatos<Toro>
        filas={lista} clave={(t) => t.id} vacio="Todavía no hay toros: salen de tu Excel al importarlo."
        columnas={[
          { titulo: 'Toro', valor: (t) => t.nombre, celda: (t) => <strong>{t.nombre}</strong> },
          { titulo: 'Raza (de sus hijos)', valor: (t) => de(t)?.raza ?? '' },
          { titulo: 'Servicios', num: true, valor: (t) => de(t)?.servicios ?? usos.get(t.id) ?? t.veces },
          { titulo: 'Preñeces concebidas', num: true, valor: (t) => de(t)?.prenadas ?? 0, celda: (t) => <>{num(de(t)?.prenadas ?? 0)}{(de(t)?.servicios ?? 0) > 0 && <span className="suave"> {num((100 * (de(t)?.prenadas ?? 0)) / de(t)!.servicios)} %</span>}</> },
          { titulo: 'Hijos vivos en el hato', num: true, valor: (t) => de(t)?.hijosVivos ?? 0, clase: () => 'resultado ok' },
          { titulo: 'Hijos en total', num: true, valor: (t) => de(t)?.hijosTotal ?? 0 },
          {
            titulo: 'RGD', valor: (t) => valor(t).trim(),
            celda: (t) => (
              <input
                className={'entrada-rgd' + (valor(t).trim() ? '' : ' falta')}
                value={valor(t)}
                onChange={(e) => { const v = e.currentTarget.value; setRgd((x) => ({ ...x, [t.id]: v })); }}
                placeholder="Falta el RGD"
                aria-label={'RGD de ' + t.nombre}
              />
            ),
          },
        ]}
      />
    </div>
  );
}
