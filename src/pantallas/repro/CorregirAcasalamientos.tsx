// Corregir los acasalamientos (donante × toro) de las transferencias de un trabajo FIV, de una sola vez (pedido del
// 25/11/2026). Cada toro y cada donante escritos se corrigen una vez y se aplica a todas las transferencias que los
// tienen: el mismo toro escrito de dos maneras («DORITOS» y «DORITOS SEX»), toros que no estaban en el catálogo (se
// agregan con su RGD) y donantes de otras cabañas (nombre y raza del embrión). El lápiz de cada fila sigue siendo para
// el animal; esto es para el trabajo.
import { useMemo, useState } from 'react';
import type { CorreccionDonante, CorreccionToro, TransferenciaPasada } from '../../../packages/reglas/src/acasalamientos.ts';
import { claveDonante, claveToro, corregirTransferencia, escritosEnTransferencias, esSexado, partesDe, sinSexado } from '../../../packages/reglas/src/acasalamientos.ts';
import { RAZAS_APP } from '../../../packages/reglas/src/campos.ts';
import type { Jornada, Pasada } from '../../../packages/reglas/src/jornada.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { ahoraLocal, datosPasada, nuevoId } from '../../datos/convertir.ts';
import { registroDe } from '../../datos/identidad.ts';
import { donanteDe } from '../../datos/proporcionCria.ts';
import { buscarToro, rgdParaGuardar } from '../../datos/toros.ts';
import { torosAlCatalogo } from '../../datos/torosCatalogo.ts';
import { num } from '../../util.ts';

/** El trabajo de REPRODUCCIÓN de una jornada (el del protocolo, si no el de la campaña o la jornada), como en App. */
export function programaDeJornada(datos: Pick<Datos, 'campanas'>, j: Jornada): string {
  const c = j.campanaId ? datos.campanas.find((x) => x.id === j.campanaId) : undefined;
  return c?.plan?.protocolo?.programa ?? c?.nombre ?? j.nombre;
}

/** Las pasadas con transferencia de un trabajo (con su jornada). */
export function transferenciasDelTrabajo(datos: Pick<Datos, 'campanas' | 'jornadas' | 'pasadas'>, programa: string): { p: Pasada; j: Jornada }[] {
  const js = new Map(datos.jornadas.filter((j) => programaDeJornada(datos, j) === programa).map((j) => [j.id, j]));
  return datos.pasadas.filter((p) => js.has(p.jornadaId) && p.datos.transferencia?.embrion?.trim()).map((p) => ({ p, j: js.get(p.jornadaId)! }));
}

const equipoDe = (datos: Datos) => ({ cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' });

export function BotonCorregirAcasalamientos({ datos, programa, recargar }: { datos: Datos; programa: string; recargar: () => Promise<void> }) {
  const [abierto, setAbierto] = useState(false);
  const n = useMemo(() => transferenciasDelTrabajo(datos, programa).length, [datos.jornadas, datos.pasadas, datos.campanas, programa]);
  if (!n) return null;
  return (
    <>
      <button type="button" className="boton chico" onClick={() => setAbierto(true)}>Corregir donantes y toros de las {num(n)} transferencias…</button>
      {abierto && <CorregirAcasalamientos datos={datos} programa={programa} recargar={recargar} cerrar={() => setAbierto(false)} />}
    </>
  );
}

interface FormToro { nombre: string; semen: CorreccionToro['semen']; rgd: string }
interface FormDonante { registro: string; nombre: string; raza: string }

export function CorregirAcasalamientos({ datos, programa, recargar, cerrar }: { datos: Datos; programa: string; recargar: () => Promise<void>; cerrar: () => void }) {
  const lista = useMemo(() => transferenciasDelTrabajo(datos, programa), [datos.jornadas, datos.pasadas, datos.campanas, programa]);
  const escritos = useMemo(() => escritosEnTransferencias(lista.map((x) => x.p.datos.transferencia as TransferenciaPasada)), [lista]);
  const toros = datos.toros.filter((t) => !t.quitado);
  // lo que ya tiene cada forma escrita (semen y datos de la donante anotados antes)
  const previo = (k: string, de: (t: TransferenciaPasada) => string | undefined, clave: (t: TransferenciaPasada) => string): string =>
    lista.map((x) => x.p.datos.transferencia as TransferenciaPasada).map((t) => (clave(t) === k ? de(t) ?? '' : '')).find(Boolean) ?? '';
  const claveT = (t: TransferenciaPasada) => claveToro(partesDe(t).toro);
  const claveD = (t: TransferenciaPasada) => claveDonante(partesDe(t).donante);
  // lo que se propone para cada forma escrita (sin «SEX»: va como semen sexado; con el nombre y el RGD del catálogo)
  const defToro = (t: { clave: string; texto: string }): FormToro => {
    const sugerido = esSexado(t.texto) ? sinSexado(t.texto) : t.texto;
    const cat = buscarToro(toros, sugerido);
    const semen = (previo(t.clave, (x) => x.semen, claveT) as FormToro['semen']) || (esSexado(t.texto) ? 'Sexado' : '');
    return { nombre: cat?.nombre || sugerido, semen, rgd: cat?.rgd ?? '' };
  };
  const defDon = (d: { clave: string; texto: string }): FormDonante => ({ registro: d.texto, nombre: previo(d.clave, (x) => x.donanteNombre, claveD), raza: previo(d.clave, (x) => x.raza, claveD) });
  const [fToros0, setFToros] = useState<Record<string, FormToro>>({});
  const [fDon0, setFDon] = useState<Record<string, FormDonante>>({});
  // lo tocado a mano + lo propuesto para el resto (después de guardar, lo escrito cambia y se propone de nuevo)
  const fToros: Record<string, FormToro> = Object.fromEntries(escritos.toros.filter((t) => t.clave).map((t) => [t.clave, fToros0[t.clave] ?? defToro(t)]));
  const fDon: Record<string, FormDonante> = Object.fromEntries(escritos.donantes.filter((d) => d.clave).map((d) => [d.clave, fDon0[d.clave] ?? defDon(d)]));
  const [guardando, setGuardando] = useState('');
  const [aviso, setAviso] = useState('');

  const cambiosToro = new Map<string, CorreccionToro>(Object.entries(fToros).map(([k, f]) => [k, { nombre: f.nombre.trim(), semen: f.semen }]));
  const cambiosDon = new Map<string, CorreccionDonante>(Object.entries(fDon).map(([k, f]) => [k, { registro: f.registro.trim(), nombre: f.nombre.trim(), raza: f.raza }]));
  const nuevas = lista.map((x) => ({ ...x, t: corregirTransferencia(x.p.datos.transferencia as TransferenciaPasada, cambiosToro, cambiosDon) })).filter((x) => x.t);
  const rgdNuevos = Object.values(fToros).filter((f) => f.nombre.trim() && f.rgd.trim() && (buscarToro(toros, f.nombre)?.rgd ?? '') !== f.rgd.trim().toUpperCase());
  const torosFuera = [...new Set(Object.values(fToros).map((f) => f.nombre.trim()).filter((n) => n && !buscarToro(toros, n)))];

  const guardar = async () => {
    setAviso('');
    try {
      const eq = equipoDe(datos);
      // 1. el catálogo: toros que no estaban (con su RGD si se escribió) y RGD que faltaban
      if (rgdNuevos.length || torosFuera.length) {
        setGuardando('Guardando los toros en el catálogo…');
        const cuando = ahoraLocal();
        const r = rgdParaGuardar(toros, rgdNuevos.map((f) => ({ nombre: f.nombre.trim(), rgd: f.rgd })), eq, cuando, nuevoId);
        if (r.cambios.length || r.nuevos.length) await api.guardarToros({ cuando, usuario: '', cambios: r.cambios, nuevos: r.nuevos.map((x) => ({ ...x, origen: `Corrección de acasalamientos · ${programa}` })) });
        const yaConRgd = new Set(rgdNuevos.map((f) => f.nombre.trim().toUpperCase()));
        await torosAlCatalogo(toros, torosFuera.filter((n) => !yaConRgd.has(n.toUpperCase())), eq, `Corrección de acasalamientos · ${programa}`);
      }
      // 2. cada transferencia que cambia
      let k = 0;
      for (const x of nuevas) {
        k++;
        setGuardando(`Guardando ${num(k)} de ${num(nuevas.length)} transferencias…`);
        await api.guardarPasada(datosPasada(x.j, { ...x.p, datos: { ...x.p.datos, transferencia: x.t } }, eq));
      }
      await recargar();
      setFToros({});
      setFDon({});
      setGuardando('');
      setAviso(`Listo: ${num(nuevas.length)} transferencias corregidas${torosFuera.length ? ` y ${num(torosFuera.length)} ${torosFuera.length === 1 ? 'toro agregado' : 'toros agregados'} al catálogo` : ''}.`);
    } catch (err) {
      setGuardando('');
      setAviso('No se pudo guardar: ' + api.textoError(err));
    }
  };

  const ponerToro = (k: string, c: Partial<FormToro>) => setFToros((f) => {
    const nuevo = { ...(f[k] ?? fToros[k]), ...c };
    // al elegir un toro del catálogo se trae su RGD
    if (c.nombre !== undefined) { const t = buscarToro(toros, c.nombre); if (t?.rgd) nuevo.rgd = t.rgd; }
    return { ...f, [k]: nuevo };
  });

  return (
    <div className="dialogo-fondo" onMouseDown={cerrar}>
      <div className="dialogo corregir-acasalamientos" style={{ width: 'min(1100px, 100%)', maxHeight: '92vh', overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h2 style={{ margin: 0 }}>Corregir donantes y toros · {programa}</h2>
            <span className="muted">{num(lista.length)} transferencias anotadas en la manga. Corrige cada toro y cada donante una sola vez: se cambia en todas las transferencias que lo tienen.</span>
          </div>
          <button type="button" className="boton chico" onClick={cerrar}>Cerrar</button>
        </div>

        <span className="etiqueta-seccion">Toros (padre del embrión)</span>
        <table className="tabla-mini">
          <thead><tr><th>Escrito así</th><th className="num">Transferencias</th><th>Toro correcto</th><th>Semen</th><th>RGD</th><th>Catálogo</th></tr></thead>
          <tbody>
            {escritos.toros.map((t) => {
              const f = fToros[t.clave];
              if (!f) return <tr key="sin"><td className="suave">Sin toro</td><td className="num">{num(t.n)}</td><td colSpan={4} className="suave">Escribe el acasalamiento en la manga (✎ de la pasada) o corrige la donante abajo.</td></tr>;
              const cat = buscarToro(toros, f.nombre);
              return (
                <tr key={t.clave}>
                  <td><strong>{t.formas.join(' · ')}</strong></td>
                  <td className="num">{num(t.n)}</td>
                  <td><input list="toros-corregir" value={f.nombre} onChange={(e) => ponerToro(t.clave, { nombre: e.currentTarget.value })} aria-label={`Toro correcto para ${t.texto}`} /></td>
                  <td>
                    <select value={f.semen} onChange={(e) => ponerToro(t.clave, { semen: e.currentTarget.value as FormToro['semen'] })} aria-label={`Semen de ${t.texto}`}>
                      <option value="">Sin dato</option><option value="Convencional">Convencional</option><option value="Sexado">Sexado</option>
                    </select>
                  </td>
                  <td><input value={f.rgd} placeholder="RGD del toro" onChange={(e) => ponerToro(t.clave, { rgd: e.currentTarget.value })} aria-label={`RGD de ${f.nombre}`} style={{ maxWidth: 140 }} /></td>
                  <td>{cat ? <span className="ok-txt">En el catálogo{cat.rgd ? '' : ' (sin RGD)'}</span> : <span className="ambar-txt">Se agrega al catálogo</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <datalist id="toros-corregir">{toros.map((t) => <option key={t.id} value={t.nombre} label={t.rgd ? `${t.nombre} (RGD ${t.rgd})` : t.nombre} />)}</datalist>

        <span className="etiqueta-seccion">Donantes (madre del embrión)</span>
        <table className="tabla-mini">
          <thead><tr><th>Escrita así</th><th className="num">Transferencias</th><th>Registro correcto</th><th>En tu hato</th><th>Nombre (si es de otra cabaña)</th><th>Raza del embrión</th></tr></thead>
          <tbody>
            {escritos.donantes.map((d) => {
              const f = fDon[d.clave];
              if (!f) return <tr key="sin"><td className="suave">Sin donante</td><td className="num">{num(d.n)}</td><td colSpan={4} className="suave">Sin donante no va en la comunicación de servicio FIV.</td></tr>;
              const a = f.registro.trim() ? donanteDe(f.registro, datos.animales) : undefined;
              return (
                <tr key={d.clave}>
                  <td><strong>{d.formas.join(' · ')}</strong></td>
                  <td className="num">{num(d.n)}</td>
                  <td><input value={f.registro} onChange={(e) => { const v = e.currentTarget.value; setFDon((x) => ({ ...x, [d.clave]: { ...(x[d.clave] ?? fDon[d.clave]), registro: v } })); }} aria-label={`Registro correcto de ${d.texto}`} style={{ maxWidth: 140 }} /></td>
                  <td>{a ? <span className="ok-txt">Sí: …{a.eid.slice(-4) || a.lomo} · {a.raza}{registroDe(a) ? ` · ${registroDe(a)}` : ''}</span> : <span className="ambar-txt">No: de otra cabaña</span>}</td>
                  <td>{a ? <span className="suave">—</span> : <input value={f.nombre} placeholder="Nombre de la donante" onChange={(e) => { const v = e.currentTarget.value; setFDon((x) => ({ ...x, [d.clave]: { ...(x[d.clave] ?? fDon[d.clave]), nombre: v } })); }} aria-label={`Nombre de ${d.texto}`} />}</td>
                  <td>
                    {a ? <span className="suave">{a.raza}</span> : (
                      <select value={f.raza} onChange={(e) => { const v = e.currentTarget.value; setFDon((x) => ({ ...x, [d.clave]: { ...(x[d.clave] ?? fDon[d.clave]), raza: v } })); }} aria-label={`Raza del embrión de ${d.texto}`}>
                        <option value="">Sin dato</option>
                        {RAZAS_APP.filter((r) => r !== 'Pendiente').map((r) => <option key={r} value={r}>{r}</option>)}
                      </select>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="fila" style={{ gap: 10, alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          {aviso && <span className={aviso.startsWith('Listo') ? 'ok-txt' : 'rojo-txt'}>{aviso}</span>}
          {guardando && <span className="suave">{guardando}</span>}
          <span className="suave">{nuevas.length ? `Cambian ${num(nuevas.length)} de ${num(lista.length)} transferencias` : 'Nada para cambiar todavía'}{torosFuera.length ? ` · ${num(torosFuera.length)} ${torosFuera.length === 1 ? 'toro nuevo' : 'toros nuevos'} para el catálogo` : ''}{rgdNuevos.length ? ` · ${num(rgdNuevos.length)} RGD para el catálogo` : ''}.</span>
          <button type="button" className="boton primario" disabled={!!guardando || (!nuevas.length && !rgdNuevos.length && !torosFuera.length)} onClick={() => void guardar()}>Guardar las correcciones</button>
        </div>
      </div>
    </div>
  );
}
