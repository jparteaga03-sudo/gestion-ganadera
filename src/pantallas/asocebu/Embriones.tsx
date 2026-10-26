// Producción de embriones (FIV): una sesión por donante y toro, con la fecha de aspiración (OPU) y de FIV, las dosis, los
// embriones viables, transferidos, congelados y en stock, y cada receptora con su fecha. Es la base de la comunicación de
// servicio FIV. Las transferencias del Excel se pueden proponer como sesiones para completarlas.
import { useMemo, useState } from 'react';
import type { SesionEmbriones } from '../../../packages/reglas/src/asocebu.ts';
import { sesionesDeTransferencias } from '../../../packages/reglas/src/asocebu.ts';
import { leerFecha } from '../../../packages/reglas/src/campos.ts';
import { buscar } from '../../../packages/reglas/src/identificar.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import * as api from '../../datos/api.ts';
import type { SesionAso } from '../../datos/asocebu.ts';
import { filaSesion, guardar } from '../../datos/asocebu.ts';
import { ahoraLocal, nuevoId } from '../../datos/convertir.ts';
import { rgdParaGuardar } from '../../datos/toros.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import type { Ctx } from './comun.tsx';
import { identCorta } from './comun.tsx';

type Form = { id?: string; fechaOpu: string; fechaFiv: string; donante: string; toro: string; toroRgd: string; dosis: string; viables: string; transferidos: string; congelados: string; stock: string; receptoras: string; fechaTe: string; empresa: string; nota: string };
const vacio: Form = { fechaOpu: '', fechaFiv: '', donante: '', toro: '', toroRgd: '', dosis: '', viables: '', transferidos: '', congelados: '', stock: '', receptoras: '', fechaTe: '', empresa: '', nota: '' };
const entero = (t: string) => (t.trim() === '' ? null : Number.isInteger(Number(t.trim())) && Number(t.trim()) >= 0 ? Number(t.trim()) : NaN);

export function PestanaEmbriones({ ctx }: { ctx: Ctx }) {
  const { datos, aso } = ctx;
  const [form, setForm] = useState<Form | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const comunicadas = useMemo(() => new Set(aso.documentos.flatMap((d) => d.claves)), [aso.documentos]);
  const propuestas = useMemo(() => {
    const ya = new Set(aso.sesiones.map((s) => `${s.nota}|${s.donanteTxt.toUpperCase()}|${s.toro.toUpperCase()}`));
    return sesionesDeTransferencias(datos.eventos, datos.animales).filter((p) => !ya.has(`${p.nota}|${p.donanteTxt.toUpperCase()}|${p.toro.toUpperCase()}`));
  }, [datos.eventos, datos.animales, aso.sesiones]);
  const donanteDe = (s: SesionEmbriones) => { const d = ctx.porId.get(s.donanteId); return d ? identCorta(d) : s.donanteTxt; };

  const agregarPropuestas = async () => {
    try {
      await guardar('embriones_desde_excel', { insertar: { embriones_fiv: propuestas.map((p) => filaSesion({ ...p, toroRgd: ctx.toros.rgd(p.toro) }, ctx.equipo)) } });
      await ctx.recargarAso();
      await ctx.recargarDatos?.();
      setMsg({ ok: true, t: `Agregadas ${num(propuestas.length)} sesiones desde las transferencias del Excel. Complétales la fecha de aspiración (OPU), las dosis y los embriones.` });
    } catch (err) {
      setMsg({ ok: false, t: 'No se guardó: ' + api.textoError(err) });
    }
  };

  const editar = (s: SesionAso) => setForm({
    id: s.id, fechaOpu: fmt(s.fechaOpu), fechaFiv: fmt(s.fechaFiv), donante: donanteDe(s), toro: s.toro, toroRgd: s.toroRgd, dosis: s.dosis?.toString() ?? '', viables: s.viables?.toString() ?? '',
    transferidos: s.transferidos?.toString() ?? '', congelados: s.congelados?.toString() ?? '', stock: s.stock?.toString() ?? '',
    receptoras: s.receptoras.map((r) => identCorta(ctx.porId.get(r.animalId))).join(', '), fechaTe: fmt(s.receptoras[0]?.fecha ?? null), empresa: s.empresa, nota: s.nota,
  });

  const guardarForm = async () => {
    if (!form) return;
    const f = (t: string) => (t.trim() ? leerFecha(t) : null);
    const fo = f(form.fechaOpu), ff = f(form.fechaFiv), ft = f(form.fechaTe);
    if (fo === 'error' || ff === 'error' || ft === 'error') { setMsg({ ok: false, t: 'Las fechas van como dd/mm/aaaa.' }); return; }
    const ns = [form.dosis, form.viables, form.transferidos, form.congelados, form.stock].map(entero);
    if (ns.some((x) => Number.isNaN(x))) { setMsg({ ok: false, t: 'Dosis y embriones van en números enteros.' }); return; }
    const d = form.donante.trim() ? buscar(form.donante, datos.animales)[0]?.animal : undefined;
    const rec: { animalId: string; fecha: string | null }[] = [];
    for (const t of form.receptoras.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean)) {
      const a = buscar(t, datos.animales);
      if (a.length !== 1) { setMsg({ ok: false, t: `Receptora «${t}»: ${a.length ? 'hay varias con esa identificación' : 'no está en la base'}.` }); return; }
      rec.push({ animalId: a[0].animal.id, fecha: ft });
    }
    const s = {
      id: undefined, fechaOpu: fo, fechaFiv: ff, donanteId: d?.id ?? '', donanteTxt: d ? identCorta(d) : form.donante.trim(), toro: form.toro.trim(), toroRgd: form.toroRgd.trim() || ctx.toros.rgd(form.toro),
      dosis: ns[0], viables: ns[1], transferidos: ns[2] ?? rec.length, congelados: ns[3], stock: ns[4], receptoras: rec, empresa: form.empresa.trim(), nota: form.nota.trim(),
    };
    try {
      await guardar('embriones_sesion', { anular: form.id ? { embriones_fiv: [form.id] } : undefined, insertar: { embriones_fiv: [filaSesion(s, ctx.equipo)] } });
      // el RGD del toro queda en el catálogo de toros (así sale en la CDS y en la CDN de las crías)
      if (s.toro && form.toroRgd.trim()) {
        const cuandoT = ahoraLocal();
        const t = rgdParaGuardar(datos.toros, [{ nombre: s.toro, rgd: form.toroRgd }], ctx.equipo, cuandoT, nuevoId);
        if (t.cambios.length || t.nuevos.length) await api.guardarToros({ cuando: cuandoT, usuario: '', ...t });
      }
      await ctx.recargarAso();
      await ctx.recargarDatos?.(); // las receptoras quedan transferidas en su hoja de vida reproductiva
      setForm(null);
      setMsg({ ok: true, t: 'Sesión guardada.' });
    } catch (err) {
      setMsg({ ok: false, t: 'No se guardó: ' + api.textoError(err) });
    }
  };

  const campo = (k: keyof Form, t: string, ph = '') => (
    <label className="campo-editar"><span className="k">{t}</span><input type="text" value={form?.[k] ?? ''} placeholder={ph} onChange={(e) => { const v = e.currentTarget.value; setForm((x) => (x ? { ...x, [k]: v } : x)); }} /></label>
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="fila" style={{ gap: 8 }}>
        <button className="boton chico primario" onClick={() => setForm({ ...vacio })}>Nueva sesión de embriones…</button>
        {propuestas.length > 0 && <button className="boton chico" onClick={() => void agregarPropuestas()}>Proponer {num(propuestas.length)} sesiones desde las transferencias del Excel</button>}
      </div>
      {msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')} onClick={() => setMsg(null)}><span>{msg.t}</span></div>}
      {form && (
        <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2>{form.id ? 'Corregir la sesión' : 'Nueva sesión de embriones'}</h2>
          <div className="rejilla-editar">
            {campo('fechaOpu', 'Aspiración (OPU)', 'dd/mm/aaaa')}{campo('fechaFiv', 'FIV', 'dd/mm/aaaa')}{campo('donante', 'Donante', 'registro, chip o lomo')}
            {campo('toro', 'Toro')}{campo('toroRgd', 'RGD del toro')}{campo('dosis', 'Dosis usadas')}{campo('viables', 'Embriones viables')}
            {campo('transferidos', 'Transferidos')}{campo('congelados', 'Congelados')}{campo('stock', 'Stock a transferir')}{campo('empresa', 'Empresa')}{campo('fechaTe', 'Fecha de transferencia', 'dd/mm/aaaa')}
          </div>
          <label className="campo-editar ancho"><span className="k">Receptoras (separadas por coma: lomo, chip o últimos 4)</span><textarea rows={2} value={form.receptoras} onChange={(e) => { const v = e.currentTarget.value; setForm((x) => (x ? { ...x, receptoras: v } : x)); }} /></label>
          {campo('nota', 'Nota')}
          <div className="fila" style={{ gap: 8, justifyContent: 'flex-end' }}>
            <button className="boton" onClick={() => setForm(null)}>Cancelar</button>
            <button className="boton primario" onClick={() => void guardarForm()}>Guardar la sesión</button>
          </div>
        </div>
      )}
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2>Sesiones ({num(aso.sesiones.length)})</h2>
        <TablaDatos filas={aso.sesiones} clave={(s) => s.id} vacio="Todavía no hay sesiones de embriones anotadas." columnas={[
          { titulo: 'Aspiración', valor: (s) => s.fechaOpu ?? '', celda: (s) => (s.fechaOpu ? fmt(s.fechaOpu) : <span className="pill ambar">Falta</span>) },
          { titulo: 'FIV', valor: (s) => s.fechaFiv ?? '', celda: (s) => fmt(s.fechaFiv) },
          { titulo: 'Donante', valor: (s) => donanteDe(s) },
          { titulo: 'Toro', valor: (s) => s.toro },
          { titulo: 'Dosis', num: true, valor: (s) => s.dosis },
          { titulo: 'Viables', num: true, valor: (s) => s.viables },
          { titulo: 'Transferidos', num: true, valor: (s) => s.transferidos },
          { titulo: 'Congelados', num: true, valor: (s) => s.congelados },
          { titulo: 'Stock', num: true, valor: (s) => s.stock },
          { titulo: 'Receptoras', num: true, valor: (s) => s.receptoras.length },
          { titulo: 'Trabajo', valor: (s) => s.nota },
          { titulo: 'Comunicada', valor: (s) => (comunicadas.has(`FIV|${s.id}`) ? 'Sí' : '') },
          { titulo: '', sinFiltro: true, valor: () => '', celda: (s) => <button className="boton chico" onClick={() => editar(s)}>Corregir</button> },
        ]} />
      </div>
    </div>
  );
}
