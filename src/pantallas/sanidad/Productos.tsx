// Productos sanitarios: nombre, tipo, laboratorio, dosis y retiro de leche y de carne (de la etiqueta). Se editan en la
// tabla y se guardan juntos; cada cambio queda en el historial de cambios.
import { useMemo, useState } from 'react';
import { TIPOS_PRODUCTO } from '../../../packages/reglas/src/sanidad.ts';
import { normTitulo } from '../../../packages/reglas/src/columnas.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { ahoraLocal, nuevoId } from '../../datos/convertir.ts';
import type { ProductoSanitario } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';

type Editable = Pick<ProductoSanitario, 'nombre' | 'tipo' | 'laboratorio' | 'dosis' | 'nota'> & { retiroLeche: string; retiroCarne: string };
const COL: Record<keyof Editable, string> = {
  nombre: 'nombre', tipo: 'tipo', laboratorio: 'laboratorio', dosis: 'dosis', nota: 'nota', retiroLeche: 'retiro_leche', retiroCarne: 'retiro_carne',
};
const aTexto = (n: number | null) => (n === null ? '' : String(n));
const aNumero = (s: string) => (s.trim() === '' ? null : Math.max(0, Math.round(Number(s))));

export function PestanaProductos({ datos, recargar }: { datos: Datos; recargar: () => Promise<void> }) {
  const [cambios, setCambios] = useState<Record<string, Partial<Editable>>>({});
  const [nuevo, setNuevo] = useState({ nombre: '', tipo: 'Tratamiento' });
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const usos = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of datos.sanidad) m.set(e.productoId, (m.get(e.productoId) ?? 0) + 1);
    return m;
  }, [datos.sanidad]);
  const valor = (p: ProductoSanitario, k: keyof Editable): string => {
    const c = cambios[p.id]?.[k];
    if (c !== undefined) return String(c);
    if (k === 'retiroLeche') return aTexto(p.retiroLeche);
    if (k === 'retiroCarne') return aTexto(p.retiroCarne);
    return String(p[k] ?? '');
  };
  const poner = (id: string, k: keyof Editable, v: string) => setCambios((c) => ({ ...c, [id]: { ...c[id], [k]: v } }));
  const nCambios = Object.values(cambios).filter((c) => Object.keys(c).length).length;
  const invalido = Object.values(cambios).some((c) => ['retiroLeche', 'retiroCarne'].some((k) => {
    const v = c[k as keyof Editable];
    return v !== undefined && String(v).trim() !== '' && !(Number(v) >= 0);
  }));

  async function guardar() {
    setGuardando(true);
    setMsg(null);
    try {
      const lista = Object.entries(cambios).map(([id, c]) => {
        const p = datos.productos.find((x) => x.id === id)!;
        const despues: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(c) as [keyof Editable, string][]) {
          const nuevoV = k === 'retiroLeche' || k === 'retiroCarne' ? aNumero(v) : v.trim();
          const antes = k === 'retiroLeche' ? p.retiroLeche : k === 'retiroCarne' ? p.retiroCarne : p[k];
          if (nuevoV !== antes) despues[COL[k]] = nuevoV;
        }
        return { id, despues };
      }).filter((x) => Object.keys(x.despues).length);
      const r = await api.guardarProductos({ cuando: ahoraLocal(), usuario: '', nuevos: [], cambios: lista });
      await recargar();
      setCambios({});
      setMsg({ ok: true, t: `Guardado: ${num(r.cambiados)} ${r.cambiados === 1 ? 'producto' : 'productos'}.` });
    } catch (err) {
      setMsg({ ok: false, t: 'No se guardó nada: ' + api.textoError(err) });
    } finally {
      setGuardando(false);
    }
  }

  async function agregar() {
    const nombre = nuevo.nombre.trim();
    if (!nombre) return;
    setMsg(null);
    try {
      const clave = 'MANUAL-' + normTitulo(nombre).replace(/ /g, '-');
      const cuando = ahoraLocal();
      await api.guardarProductos({
        cuando, usuario: '', cambios: [],
        nuevos: [{ id: nuevoId(), cabana_id: datos.info?.cabanaId ?? 'el-reino', clave, nombre, tipo: nuevo.tipo, laboratorio: '', dosis: '', retiro_leche: null, retiro_carne: null, nota: '', creado_en: cuando, creado_por: '', dispositivo_id: datos.info?.dispositivoId ?? '', anulado: 0 }],
      });
      await recargar();
      setNuevo({ nombre: '', tipo: nuevo.tipo });
      setMsg({ ok: true, t: `Producto agregado: ${nombre}.` });
    } catch (err) {
      setMsg({ ok: false, t: 'No se agregó: ' + api.textoError(err) });
    }
  }

  const productos = [...datos.productos].sort((a, b) => TIPOS_PRODUCTO.indexOf(a.tipo as never) - TIPOS_PRODUCTO.indexOf(b.tipo as never) || a.nombre.localeCompare(b.nombre));
  const celda = (p: ProductoSanitario, k: keyof Editable, ancho: number, tipo: 'text' | 'number' = 'text') => {
    const v = valor(p, k);
    const falta = (k === 'retiroLeche' || k === 'retiroCarne') && v === '' && p.tipo !== 'Prueba';
    return (
      <input
        className={'entrada-tabla' + (falta ? ' falta' : '') + (cambios[p.id]?.[k] !== undefined ? ' cambiada' : '')} type={tipo} min={0} style={{ width: ancho }}
        value={v} placeholder={falta ? 'falta' : ''} onChange={(e) => poner(p.id, k, e.currentTarget.value)} aria-label={`${COL[k]} de ${p.nombre}`}
      />
    );
  };
  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <h2>Productos</h2>
        <span className="muted">
          Los días de retiro son los de la etiqueta: escribe 0 si el producto no tiene retiro; en blanco = falta anotarlo. Con el retiro, la app sabe hasta
          cuándo no va la leche de una vaca en ordeño ni la carne de un animal tratado. «Cuándo volver a aplicar» no va aquí: se pregunta al crear cada trabajo.
        </span>
      </div>
      {msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')} onClick={() => setMsg(null)}><span>{msg.t}</span></div>}
      <div className="tabla-productos">
        <TablaDatos
          filas={productos} clave={(p) => p.id} vacio="Los productos aparecen al pasar lo sanitario de tu Excel."
          columnas={[
            { titulo: 'Producto', valor: (p) => valor(p, 'nombre'), celda: (p) => celda(p, 'nombre', 190) },
            {
              titulo: 'Tipo', valor: (p) => valor(p, 'tipo'),
              celda: (p) => (
                <select value={valor(p, 'tipo')} onChange={(e) => poner(p.id, 'tipo', e.currentTarget.value)} aria-label={`Tipo de ${p.nombre}`}>
                  {TIPOS_PRODUCTO.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              ),
            },
            { titulo: 'Laboratorio', valor: (p) => valor(p, 'laboratorio'), celda: (p) => celda(p, 'laboratorio', 110) },
            { titulo: 'Dosis · vía', valor: (p) => valor(p, 'dosis'), celda: (p) => celda(p, 'dosis', 130) },
            { titulo: 'Retiro leche (días)', valor: (p) => valor(p, 'retiroLeche'), celda: (p) => celda(p, 'retiroLeche', 70, 'number') },
            { titulo: 'Retiro carne (días)', valor: (p) => valor(p, 'retiroCarne'), celda: (p) => celda(p, 'retiroCarne', 70, 'number') },
            { titulo: 'Nota', valor: (p) => valor(p, 'nota'), celda: (p) => celda(p, 'nota', 150) },
            { titulo: 'Usado', valor: (p) => usos.get(p.id) ?? 0, celda: (p) => num(usos.get(p.id) ?? 0), num: true },
          ]}
        />
      </div>
      <div className="fila" style={{ gap: 8, alignItems: 'center' }}>
        <button className="boton primario" onClick={guardar} disabled={!nCambios || guardando || invalido}>
          {guardando ? 'Guardando…' : nCambios ? `Guardar cambios (${num(nCambios)})` : 'Guardar cambios'}
        </button>
        {nCambios > 0 && <button className="boton" onClick={() => setCambios({})} disabled={guardando}>Deshacer</button>}
        {invalido && <span className="error-txt">Los días de retiro son un número (0 o más).</span>}
      </div>
      <div className="caja-formulario">
        <strong>Agregar un producto</strong>
        <div className="fila" style={{ gap: 8, alignItems: 'center' }}>
          <input className="entrada-tabla" style={{ width: 260 }} placeholder="Nombre (por ejemplo, Oxitetraciclina LA)" value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.currentTarget.value })} aria-label="Nombre del producto nuevo" />
          <select value={nuevo.tipo} onChange={(e) => setNuevo({ ...nuevo, tipo: e.currentTarget.value })} aria-label="Tipo del producto nuevo">
            {TIPOS_PRODUCTO.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <button className="boton chico" onClick={agregar} disabled={!nuevo.nombre.trim()}>Agregar</button>
        </div>
        <span className="suave">Se usará al registrar trabajos en la manga o trabajos aislados.</span>
      </div>
    </div>
  );
}
