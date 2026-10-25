// Trabajos ASOCEBÚ: el estado de registro de cada animal por etapa (RGN, RGD, L.A.) con su muestra de ADN, y la revisión
// (aceptado, descartado o pendiente con su motivo, por ejemplo hernia umbilical hasta que se opere). Todo ternero
// comunicado queda con RGN pendiente; el RGD, pendiente hasta que lo revise el técnico. La hoja «ASOCEBÚ» de
// TRABAJOS_DONANTES (adultas) se pasa una vez desde aquí.
import { useMemo, useState } from 'react';
import type { EtapaRegistro } from '../../../packages/reglas/src/asocebu.ts';
import { ESTADOS_REGISTRO, ETAPAS, enlazarAdultas, estadoDelArchivo, estadosActuales, leerAdultasAsocebu } from '../../../packages/reglas/src/asocebu.ts';
import { leerFecha } from '../../../packages/reglas/src/campos.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import * as api from '../../datos/api.ts';
import { filaEstado, guardar } from '../../datos/asocebu.ts';
import { leerLibro } from '../../importar/leerExcel.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { ChipAnimal, textoAnimal } from '../Identidad.tsx';
import type { Ctx } from './comun.tsx';

interface FilaRegistro {
  id: string;
  rgn: string;
  rgd: string;
  la: string;
  motivo: string;
  adn: string;
  observacion: string;
  ultima: string | null;
}

const ORIGEN_ADULTAS = 'Excel · TRABAJOS_DONANTES · ASOCEBÚ';
const NOMBRE_ETAPA: Record<string, string> = { RGN: 'RGN (nacimiento)', RGD: 'RGD (definitivo)', LA: 'L.A. (libro abierto)' };

export function PestanaRegistros({ ctx }: { ctx: Ctx }) {
  const { datos, aso } = ctx;
  const [revisar, setRevisar] = useState<string | null>(null);
  const [pasar, setPasar] = useState(false);
  const filas = useMemo((): FilaRegistro[] => {
    const act = estadosActuales(aso.estados);
    const ids = new Set<string>([...act.keys(), ...aso.estados.map((e) => e.animalId)]);
    const delArchivo = new Map<string, string>();
    for (const r of datos.asocebu) if (r.animalId) { ids.add(r.animalId); delArchivo.set(r.animalId, estadoDelArchivo(r.estadoRegistro)); }
    const adn = new Map<string, { adn: string; obs: string }>();
    for (const e of [...aso.estados].sort((a, b) => a.creadoEn.localeCompare(b.creadoEn))) {
      if (e.adn || e.observacion) adn.set(e.animalId, { adn: e.adn || adn.get(e.animalId)?.adn || '', obs: e.observacion || adn.get(e.animalId)?.obs || '' });
    }
    return [...ids].filter((id) => ctx.porId.has(id)).map((id) => {
      const x = act.get(id) ?? {};
      const ult = (['RGN', 'RGD', 'LA'] as EtapaRegistro[]).map((k) => x[k]).filter(Boolean).sort((a, b) => (b!.fecha ?? '').localeCompare(a!.fecha ?? ''))[0];
      return {
        id, rgn: x.RGN?.estado ?? delArchivo.get(id) ?? '', rgd: x.RGD?.estado ?? '', la: x.LA?.estado ?? '', motivo: ult?.motivo ?? '',
        adn: adn.get(id)?.adn ?? '', observacion: adn.get(id)?.obs ?? '', ultima: ult?.fecha ?? null,
      };
    });
  }, [aso.estados, datos.asocebu, ctx.porId]);
  const cuenta = (k: keyof FilaRegistro, v: string) => filas.filter((f) => f[k] === v).length;
  const clase = (v: string) => (v === 'Aceptado' ? 'resultado bien' : v === 'Descartado' ? 'resultado mal' : v === 'Pendiente' ? 'resultado falta' : '');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="rejilla">
        <div className="tarjeta dato"><span className="etiqueta">RGN</span><span className="valor">{num(cuenta('rgn', 'Pendiente'))}</span><span className="detalle">pendientes · {num(cuenta('rgn', 'Aceptado'))} aceptados · {num(cuenta('rgn', 'Descartado'))} descartados</span></div>
        <div className="tarjeta dato"><span className="etiqueta">RGD</span><span className="valor">{num(cuenta('rgd', 'Pendiente'))}</span><span className="detalle">pendientes · {num(cuenta('rgd', 'Aceptado'))} aceptados · {num(cuenta('rgd', 'Descartado'))} descartados</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Libro abierto</span><span className="valor">{num(cuenta('la', 'Aceptado'))}</span><span className="detalle">aceptadas · {num(cuenta('la', 'Pendiente'))} pendientes</span></div>
        <div className="tarjeta dato"><span className="etiqueta">Muestra de ADN</span><span className="valor">{num(cuenta('adn', 'Sí'))}</span><span className="detalle">con muestra · {num(cuenta('adn', 'No'))} sin muestra · {num(cuenta('adn', 'Pendiente'))} pendientes</span></div>
      </div>
      <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>Registros ({num(filas.length)})</h2>
          <button className="boton chico" onClick={() => setPasar(true)}>Pasar la hoja ASOCEBÚ de TRABAJOS_DONANTES…</button>
        </div>
        <TablaDatos filas={filas} clave={(f) => f.id} columnas={[
          { titulo: 'Animal', valor: (f) => textoAnimal(ctx.porId.get(f.id)!), celda: (f) => <ChipAnimal a={ctx.porId.get(f.id)!} /> },
          { titulo: 'Raza', valor: (f) => ctx.porId.get(f.id)?.raza ?? '' },
          { titulo: 'Categoría', valor: (f) => ctx.porId.get(f.id)?.categoria ?? '' },
          { titulo: 'RGN', valor: (f) => f.rgn, clase: (f) => clase(f.rgn) },
          { titulo: 'RGD', valor: (f) => f.rgd, clase: (f) => clase(f.rgd) },
          { titulo: 'L.A.', valor: (f) => f.la, clase: (f) => clase(f.la) },
          { titulo: 'Motivo', valor: (f) => f.motivo },
          { titulo: 'ADN', valor: (f) => f.adn },
          { titulo: 'Observación', valor: (f) => f.observacion },
          { titulo: 'Última revisión', valor: (f) => f.ultima ?? '', celda: (f) => fmt(f.ultima) },
          { titulo: '', sinFiltro: true, valor: () => '', celda: (f) => <button className="boton chico" onClick={() => setRevisar(f.id)}>Revisar…</button> },
        ]} />
        <span className="suave">El RGN sale de las comunicaciones de nacimiento que arma la app (pendiente hasta que se revise) y, para los terneros anteriores, de tu archivo de terneros de ASOCEBÚ. El RGD y el libro abierto, de las revisiones y de la hoja de adultas.</span>
      </div>
      {revisar && <Revisar ctx={ctx} animalId={revisar} cerrar={() => setRevisar(null)} />}
      {pasar && <PasarAdultas ctx={ctx} cerrar={() => setPasar(false)} />}
    </div>
  );
}

function Revisar({ ctx, animalId, cerrar }: { ctx: Ctx; animalId: string; cerrar: () => void }) {
  const a = ctx.porId.get(animalId)!;
  const [etapa, setEtapa] = useState<EtapaRegistro>('RGN');
  const [estado, setEstado] = useState('Aceptado');
  const [motivo, setMotivo] = useState('');
  const [fecha, setFecha] = useState(fmt(ctx.datos.hoy));
  const [msg, setMsg] = useState('');
  const historia = ctx.aso.estados.filter((e) => e.animalId === animalId).sort((x, y) => y.creadoEn.localeCompare(x.creadoEn));
  const guardarRev = async () => {
    const f = leerFecha(fecha);
    if (!f || f === 'error') { setMsg('Escribe la fecha como dd/mm/aaaa.'); return; }
    if (estado !== 'Aceptado' && !motivo.trim()) { setMsg('Escribe el motivo (por ejemplo: hernia umbilical, hasta que se opere).'); return; }
    try {
      await guardar('asocebu_revision', { insertar: { asocebu_estados: [filaEstado({ animalId, etapa, estado, motivo: motivo.trim(), fecha: f, adn: '', observacion: '', origen: 'Revisión en la app' }, ctx.equipo)] } });
      await ctx.recargarAso();
      cerrar();
    } catch (err) {
      setMsg('No se guardó: ' + api.textoError(err));
    }
  };
  return (
    <div className="dialogo-fondo" onMouseDown={cerrar}>
      <div className="dialogo" onMouseDown={(e) => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}><ChipAnimal a={a} grande sinLapiz /></h2>
        <span className="muted">{a.raza} · {a.categoria}</span>
        <div className="lotes-elegir">{ETAPAS.map((x) => <button key={x} className={etapa === x ? 'on' : ''} onClick={() => setEtapa(x)}>{NOMBRE_ETAPA[x]}</button>)}</div>
        <div className="lotes-elegir">{ESTADOS_REGISTRO.map((x) => <button key={x} className={estado === x ? 'on' : ''} onClick={() => setEstado(x)}>{x}</button>)}</div>
        <label className="campo-editar ancho"><span className="k">Motivo {estado === 'Aceptado' ? '(opcional)' : ''}</span><input type="text" value={motivo} onChange={(e) => setMotivo(e.currentTarget.value)} placeholder={estado === 'Pendiente' ? 'Hernia umbilical: pendiente hasta que se opere' : ''} /></label>
        <label className="campo-editar"><span className="k">Fecha de la revisión</span><input type="text" value={fecha} onChange={(e) => setFecha(e.currentTarget.value)} /></label>
        {historia.length > 0 && (
          <ul className="lista-simple">
            {historia.map((e) => <li key={e.id}><b>{fmt(e.fecha)}</b> · {e.etapa} {e.estado || '—'}{e.motivo ? ` (${e.motivo})` : ''}{e.adn ? ` · ADN ${e.adn}` : ''} · <span className="suave">{e.origen}</span></li>)}
          </ul>
        )}
        {msg && <div className="aviso error"><span>{msg}</span></div>}
        <div className="fila" style={{ justifyContent: 'flex-end', gap: 8 }}>
          <button className="boton" onClick={cerrar}>Cancelar</button>
          <button className="boton primario" onClick={() => void guardarRev()}>Guardar la revisión</button>
        </div>
      </div>
    </div>
  );
}

function PasarAdultas({ ctx, cerrar }: { ctx: Ctx; cerrar: () => void }) {
  const [leidas, setLeidas] = useState<ReturnType<typeof enlazarAdultas> | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const elegir = async (f: File | undefined) => {
    if (!f) return;
    try {
      const r = leerAdultasAsocebu(leerLibro(await f.arrayBuffer()));
      if (!r) { setMsg({ ok: false, t: 'Ese archivo no tiene la hoja ASOCEBÚ (con EID y ESTADO DE REGISTRO).' }); return; }
      setLeidas(enlazarAdultas(r, ctx.datos.animales));
      setMsg(null);
    } catch (err) {
      setMsg({ ok: false, t: 'No se pudo leer: ' + api.textoError(err) });
    }
  };
  const enlazadas = leidas?.filter((x) => x.animalId) ?? [];
  const guardarTodo = async () => {
    const filas = enlazadas.map((x) => filaEstado({ animalId: x.animalId!, etapa: x.etapa || 'RGD', estado: x.estado, motivo: '', fecha: x.fecha, adn: x.adn, observacion: x.observacion, origen: `${ORIGEN_ADULTAS} fila ${x.fila}` }, ctx.equipo));
    try {
      const r = await guardar('asocebu_pasar_adultas', { anular_origen: { tabla: 'asocebu_estados', origen: ORIGEN_ADULTAS }, insertar: { asocebu_estados: filas } });
      await ctx.recargarAso();
      setMsg({ ok: true, t: `Guardadas ${num(r.insertados)} filas.${r.anulados ? ` Las que se habían pasado antes (${num(r.anulados)}) quedaron reemplazadas.` : ''}` });
    } catch (err) {
      setMsg({ ok: false, t: 'No se guardó: ' + api.textoError(err) });
    }
  };
  const cnt = (k: (x: NonNullable<typeof leidas>[number]) => string) => (leidas ?? []).reduce((m, x) => { m[k(x) || '—'] = (m[k(x) || '—'] ?? 0) + 1; return m; }, {} as Record<string, number>);
  return (
    <div className="dialogo-fondo" onMouseDown={cerrar}>
      <div className="dialogo" style={{ width: 'min(860px, 100%)', maxHeight: '90vh', overflow: 'auto' }} onMouseDown={(e) => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}>Pasar la hoja ASOCEBÚ (adultas)</h2>
        <span className="muted">Elige tu archivo TRABAJOS_DONANTES. Se lee por títulos: EID, RGN - RGD, ESTADO DE REGISTRO, TOMA DE MUESTRA DE ADN y OBSERVACIÓN. «INFORMACIÓN PREVIA A REVISIÓN» no se usa: vale el registro real. Si la observación es solo una fecha, esa vaca no vino ese día y no tiene muestra de ADN.</span>
        <div className="caja-formulario"><input type="file" accept=".xlsx,.xls" onChange={(e) => void elegir(e.currentTarget.files?.[0])} /></div>
        {leidas && (
          <>
            <div className="rejilla">
              <div className="tarjeta dato"><span className="etiqueta">Filas</span><span className="valor">{num(leidas.length)}</span><span className="detalle">{num(enlazadas.length)} encontradas ({num(leidas.filter((x) => x.como === 'chip').length)} por chip, {num(leidas.filter((x) => x.como === 'registro').length)} por registro)</span></div>
              <div className="tarjeta dato"><span className="etiqueta">Estado</span><span className="detalle" style={{ fontSize: 14 }}>{Object.entries(cnt((x) => (x.etapa ? `${x.etapa} ${x.estado.toLowerCase()}` : 'sin estado'))).map(([k, v]) => `${k}: ${num(v)}`).join(' · ')}</span></div>
              <div className="tarjeta dato"><span className="etiqueta">ADN</span><span className="detalle" style={{ fontSize: 14 }}>{Object.entries(cnt((x) => x.adn)).map(([k, v]) => `${k}: ${num(v)}`).join(' · ')}</span></div>
            </div>
            <TablaDatos alto="300px" filas={leidas} clave={(x) => String(x.fila)} columnas={[
              { titulo: 'Fila', num: true, valor: (x) => x.fila },
              { titulo: 'Registro', valor: (x) => x.registro },
              { titulo: 'Animal', valor: (x) => (x.animalId ? textoAnimal(ctx.porId.get(x.animalId)!) : ''), celda: (x) => (x.animalId ? <ChipAnimal a={ctx.porId.get(x.animalId)!} sinLapiz /> : <span className="pill rojo">sin encontrar</span>) },
              { titulo: 'Estado', valor: (x) => (x.etapa ? `${x.etapa} ${x.estado}` : '') },
              { titulo: 'ADN', valor: (x) => x.adn },
              { titulo: 'Observación', valor: (x) => x.observacion },
            ]} />
          </>
        )}
        {msg && <div className={'aviso ' + (msg.ok ? 'ok' : 'error')}><span>{msg.t}</span></div>}
        <div className="fila" style={{ justifyContent: 'flex-end', gap: 8 }}>
          <button className="boton" onClick={cerrar}>Cerrar</button>
          {leidas && <button className="boton primario" onClick={() => void guardarTodo()}>Guardar {num(enlazadas.length)} en la app</button>}
        </div>
      </div>
    </div>
  );
}
