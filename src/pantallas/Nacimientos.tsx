// NACIMIENTOS (boceto esNac del lienzo): partos esperados, registrar un parto (madre, fecha, tipo, cada cría con N.º de
// ternero, chip, sexo, peso al nacer, viva o muerta; padre y método propuestos del último servicio; al pie de la madre o
// separada para llevar la madre a lechería), historial de partos y resúmenes (nacidos por mes, peso al nacer por raza y
// sexo). Al guardar, cada cría con número o chip nace en la app con su madre, padre y tropa; la madre pasa a vacía con
// un parto más (Nulípara → Primípara → Multípara).
import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { RAZAS_APP, funcionesSugeridas, identificacionDe, leerFecha, tipoRegistroDe } from '../../packages/reglas/src/campos.ts';
import { claveRegistro, esLoteLecheria, indiceFamilia } from '../../packages/reglas/src/familia.ts';
import type { CriaForm, CriaParto, Parto } from '../../packages/reglas/src/nacimientos.ts';
import {
  PARTO_SIN_VIVAS, TIPOS_PARTO, categoriaTrasParto, leerPeso, numeroPartos, partosEsperados, pesoNacerPorRazaSexo, propuestaDelServicio, quedaAlPie, revisarParto,
} from '../../packages/reglas/src/nacimientos.ts';
import { fmt } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import * as api from '../datos/api.ts';
import { cambiosParaGuardar, datosPartoNuevo, nuevoId } from '../datos/convertir.ts';
import { excelLista, nombreArchivo } from '../datos/exportarSanidad.ts';
import type { Animal } from '../datos/tipos.ts';
import { num, ordenarConteo } from '../util.ts';
import TablaDatos from '../componentes/TablaDatos.tsx';
import { Dibujo } from '../componentes/Dibujos.tsx';
import { ChipAnimal, coincideAnimal, conBaja, puntajeAnimal, registroDe, textoAnimal } from './Identidad.tsx';
import { Buscador } from './repro/comun.tsx';
import { BotonExcel } from './sanidad/comun.tsx';
import { donanteDe, proporcionDeCria, razasPorToro } from '../datos/proporcionCria.ts';
import PartosPendientes from './nacimientos/Pendientes.tsx';
import Cumplimiento from './nacimientos/Cumplimiento.tsx';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
  recargar: () => Promise<void>;
  /** «cumplimiento» o «atrasadas» (desde INICIO): abre esa pestaña. */
  vistaInicial?: string;
}

type Pestana = 'esperados' | 'cumplimiento' | 'registrar' | 'historial' | 'resumen';
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const mesTxt = (k: string) => `${MESES[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`;
const kg = (v: number | null | undefined) => (v === null || v === undefined ? '' : `${num(v, 1).replace(',0', '')} kg`);
const criaVacia = (raza: string, viva = true): CriaForm => ({ ternero: '', eid: '', sexo: '', peso: '', viva, raza });
const equipoDe = (datos: Datos) => ({ cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' });

export default function Nacimientos({ datos, ir, recargar, vistaInicial }: Props) {
  const [pestana, setPestana] = useState<Pestana>(vistaInicial === 'cumplimiento' || vistaInicial === 'atrasadas' ? 'cumplimiento' : 'esperados');
  const [plazo, setPlazo] = useState<number | null>(null);
  const [madreId, setMadreId] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ ok: boolean; t: string } | null>(null);
  const hoy = datos.hoy;
  const porId = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);
  const esp30 = useMemo(() => partosEsperados(datos.animales, hoy, 30).filter((x) => x.faltan >= 0).length, [datos.animales, hoy]);
  const esp60 = useMemo(() => partosEsperados(datos.animales, hoy, 60).filter((x) => x.faltan >= 0).length, [datos.animales, hoy]);
  const atrasados = useMemo(() => partosEsperados(datos.animales, hoy, 0).filter((x) => x.faltan < 0).length, [datos.animales, hoy]);
  const anio = hoy.slice(0, 4);
  const partosAnio = datos.partos.filter((p) => p.fecha.startsWith(anio));
  const conPeso = datos.animales.filter((a) => a.pesoNacimiento !== null && a.pesoNacimiento !== undefined);
  const pesoProm = conPeso.length ? conPeso.reduce((x, a) => x + (a.pesoNacimiento ?? 0), 0) / conPeso.length : null;
  const madre = madreId ? porId.get(madreId) ?? null : null;

  if (!datos.animales.length) {
    return (
      <div className="pagina">
        <div className="tarjeta vacio">
          <h2>Todavía no hay animales</h2>
          <p className="muted" style={{ maxWidth: 560, margin: 0 }}>Importa tu Excel: después registras aquí cada parto.</p>
          <button className="boton primario" onClick={() => ir('importar')}>Importar mi base de Excel</button>
        </div>
      </div>
    );
  }

  const registrar = (id: string) => { setMadreId(id); setAviso(null); setPestana('registrar'); };
  return (
    <div className="pagina">
      <div className="cabecera-sub" style={{ '--color': '#C2477E' } as CSSProperties}>
        <span className="portada"><Dibujo nombre="parto" tam={40} /></span>
        <div className="titulos">
          <h1>NACIMIENTOS</h1>
          <span className="muted">Partos pendientes, cumplimiento de partos (de las que debían parir, cuántas parieron, abortaron o siguen sin parto), registro de cada parto y el historial. Parto probable = servicio + 290 días (283 desde la transferencia).</span>
        </div>
        <div className="acciones-sub">
          <button className="boton chico primario" onClick={() => { setMadreId(null); setPestana('registrar'); }}>+ Registrar un parto</button>
        </div>
      </div>
      {aviso && <div className={'aviso ' + (aviso.ok ? 'ok' : 'error')} onClick={() => setAviso(null)}><span>{aviso.t}</span></div>}

      <div className="rejilla">
        <button className="tarjeta dato tile" onClick={() => { setPlazo(30); setPestana('esperados'); }}><span className="etiqueta">Partos en 30 días</span><span className="valor">{num(esp30)}</span><span className="detalle">{atrasados ? `${num(atrasados)} con la fecha ya pasada (sin registrar)` : 'según la fecha probable de parto'}</span></button>
        <button className="tarjeta dato tile" onClick={() => { setPlazo(60); setPestana('esperados'); }}><span className="etiqueta">Partos en 60 días</span><span className="valor">{num(esp60)}</span><span className="detalle">Preñadas con parto probable</span></button>
        <button className="tarjeta dato tile" onClick={() => setPestana('historial')}><span className="etiqueta">Partos registrados en {anio}</span><span className="valor">{num(partosAnio.length)}</span><span className="detalle">{num(partosAnio.reduce((x, p) => x + p.crias.filter((c) => c.viva).length, 0))} crías vivas · {num(partosAnio.reduce((x, p) => x + p.crias.filter((c) => !c.viva).length, 0))} muertas</span></button>
        <button className="tarjeta dato tile" onClick={() => setPestana('resumen')}><span className="etiqueta">Peso al nacer</span><span className="valor">{pesoProm === null ? '—' : kg(Math.round(pesoProm * 10) / 10)}</span><span className="detalle">Promedio de {num(conPeso.length)} animales con peso al nacer</span></button>
      </div>

      <div className="pestanas" role="tablist">
        {([['esperados', 'Partos pendientes'], ['cumplimiento', 'Cumplimiento de partos'], ['registrar', 'Registrar un parto'], ['historial', 'Historial de partos'], ['resumen', 'Nacidos y peso al nacer']] as [Pestana, string][]).map(([p, t]) => (
          <button key={p} role="tab" aria-selected={pestana === p} className={pestana === p ? 'activa' : ''} onClick={() => setPestana(p)}>{t}</button>
        ))}
      </div>

      {pestana === 'esperados' && <PartosPendientes datos={datos} dias={plazo} setDias={setPlazo} registrar={registrar} />}

      {pestana === 'cumplimiento' && <Cumplimiento datos={datos} registrar={registrar} recargar={recargar} avisar={(ok, t) => setAviso({ ok, t })} inicial={vistaInicial === 'atrasadas' ? 'atrasadas' : undefined} />}

      {pestana === 'registrar' && !madre && <ElegirMadre datos={datos} elegir={registrar} />}
      {pestana === 'registrar' && madre && (
        <FormParto
          key={madre.id} datos={datos} madre={madre} cambiarMadre={() => setMadreId(null)}
          guardado={async (t) => { await recargar(); setMadreId(null); setAviso({ ok: true, t }); setPestana('historial'); }}
          fallo={(t) => setAviso({ ok: false, t })}
        />
      )}

      {pestana === 'historial' && <HistorialPartos datos={datos} porId={porId} recargar={recargar} avisar={(ok, t) => setAviso({ ok, t })} />}
      {pestana === 'resumen' && <Resumen datos={datos} />}
    </div>
  );
}

function ElegirMadre({ datos, elegir }: { datos: Datos; elegir: (id: string) => void }) {
  const [q, setQ] = useState('');
  const lista = useMemo(() => {
    if (!q.trim()) return [];
    return datos.animales.filter((a) => a.sexo !== 'Macho' && !conBaja(a) && coincideAnimal(a, q)).sort((x, y) => puntajeAnimal(x, q) - puntajeAnimal(y, q)).slice(0, 40);
  }, [q, datos.animales]);
  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 760 }}>
      <h2>¿Qué vaca parió?</h2>
      <Buscador q={q} setQ={setQ} autoFocus placeholder="Busca a la madre: chip, últimos 4, lomo, registro o N.º de ternero · O lee el chip con el bastón" />
      {q.trim() && !lista.length && <p className="muted" style={{ margin: 0 }}>Ninguna hembra activa coincide con «{q.trim()}».</p>}
      <div className="lista-animales">
        {lista.map((a) => (
          <button key={a.id} onClick={() => elegir(a.id)}>
            <ChipAnimal a={a} sinLapiz />
            <span className="suave" style={{ textAlign: 'right' }}>{a.raza} · {a.categoria}<br />{a.estadoRepro || 'sin estado'}{a.partoProbable ? ` · Parto ${fmt(a.partoProbable)}` : ''}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function FormParto({ datos, madre, cambiarMadre, guardado, fallo }: {
  datos: Datos; madre: Animal; cambiarMadre: () => void; guardado: (t: string) => Promise<void>; fallo: (t: string) => void;
}) {
  const hoy = datos.hoy;
  const servicios = useMemo(() => datos.eventos.filter((e) => e.animalId === madre.id).map((e) => ({ tipo: e.tipo, fecha: e.fecha, toro: e.toro, donante: e.donante })), [datos.eventos, madre.id]);
  const [fechaTxt, setFechaTxt] = useState(fmt(hoy));
  const fecha = (() => { const f = leerFecha(fechaTxt); return f && f !== 'error' ? f : null; })();
  const prop = useMemo(() => propuestaDelServicio(servicios, fecha ?? hoy), [servicios, fecha, hoy]);
  const donanteAnimal = useMemo(() => (prop.donante ? datos.animales.find((a) => [a.rgn, a.rgd, a.la, a.areteA].filter(Boolean).some((r) => claveRegistro(r) === claveRegistro(prop.donante))) : undefined), [prop.donante, datos.animales]);
  const razaProp = (donanteAnimal?.raza || madre.raza || 'Pendiente');
  const [tipo, setTipo] = useState('Normal');
  const [crias, setCrias] = useState<CriaForm[]>([criaVacia(razaProp)]);
  const [padre, setPadre] = useState(prop.padre);
  const [metodo, setMetodo] = useState(prop.metodo);
  const [donante, setDonante] = useState(prop.donante);
  const lecheria = esLoteLecheria(madre.lote);
  const [alPie, setAlPie] = useState(!lecheria);
  const lotes = useMemo(() => [...new Set(datos.animales.filter((a) => !conBaja(a)).map((a) => a.lote).filter(Boolean))].sort(), [datos.animales]);
  const [lote, setLote] = useState(madre.lote);
  const [nota, setNota] = useState('');
  const [errores, setErrores] = useState<string[]>([]);
  const [guardando, setGuardando] = useState(false);
  const opcionesToro = useMemo(() => datos.toros.filter((t) => !t.quitado).map((t) => t.nombre).sort(), [datos.toros]);
  // v0.9.28: proporción racial esperada (Girolando): el toro del catálogo y la madre genética (en FIV, la donante)
  const proporcion = useMemo(() => proporcionDeCria(metodo === 'FIV' && donante.trim() ? donanteDe(donante, datos.animales) : madre, padre, datos.toros, razasPorToro(datos.animales)), [metodo, donante, padre, madre, datos.animales, datos.toros]);

  const elegirTipo = (t: string) => {
    setTipo(t);
    if (t === 'Mellizos' && crias.length < 2) setCrias([...crias, criaVacia(razaProp)]);
    if (t === 'Aborto' || t === 'Mortinato') setCrias(crias.map((c) => ({ ...c, viva: false })));
    if ((t === 'Normal' || t === 'Asistido (distócico)' || t === 'Cesárea') && crias.length === 0) setCrias([criaVacia(razaProp)]);
  };
  const cambiarCria = (i: number, c: Partial<CriaForm>) => setCrias(crias.map((x, j) => (j === i ? { ...x, ...c } : x)));

  const guardar = async () => {
    const existentes = {
      terneros: new Set(datos.animales.map((a) => a.ternero.trim().toUpperCase()).filter(Boolean)),
      chips: new Set(datos.animales.map((a) => a.eid).filter(Boolean)),
    };
    const errs = revisarParto(tipo, crias, existentes);
    if (!fecha) errs.unshift('Escribe la fecha del parto como dd/mm/aaaa.');
    else if (fecha > hoy) errs.unshift('La fecha del parto no puede ser futura.');
    setErrores(errs);
    if (errs.length) return;
    const fechaP = fecha!;
    const queda = quedaAlPie(madre.lote, alPie);
    let fila = Math.max(0, ...datos.animales.map((a) => a.fila));
    const nuevos: Animal[] = [];
    const criasP: CriaParto[] = crias.map((c) => {
      const ternero = c.ternero.trim().toUpperCase();
      const eid = c.eid.replace(/\s/g, '');
      const peso = leerPeso(c.peso);
      const pesoOk = peso === null || Number.isNaN(peso) ? null : peso;
      if (!ternero && !eid) return { animalId: '', ternero: '', eid: '', sexo: c.sexo, peso: pesoOk, viva: c.viva, raza: c.raza };
      fila += 1;
      const base = {
        id: nuevoId(), importacionId: '', fila, identificacion: '', eid, eid4: '', lomo: '', ternero, raza: c.raza || madre.raza, mocho: false,
        grado: proporcion.grado, sexo: c.sexo, categoria: 'Lactante', funciones: [] as string[], lote: lote || madre.lote, estado: c.viva ? 'Activo' : 'Muerto',
        rgn: '', rgd: '', la: '', tipoRegistro: '', numRegistro: '', resultadoAsocebu: '', areteA: '',
        madreEid: madre.eid, madreLid: madre.lomo, madre: `${identificacionDe(madre)}${registroDe(madre) ? ' · ' + registroDe(madre) : ''}`,
        donante: metodo === 'FIV' ? donante : '', padre, estadoRepro: '', fechaServicio: null, partoProbable: null, ultimoTrabajo: null,
        nacimiento: fechaP, nota: `Nacido el ${fmt(fechaP)} · Parto ${tipo.toLowerCase()}${crias.length > 1 ? ' · Mellizo' : ''}${queda ? '' : ' · Separado de la madre'}`,
        baja: '', bajaFecha: c.viva ? null : fechaP, bajaFechaAprox: false, bajaCausa: c.viva ? '' : tipo === 'Aborto' ? 'ABORTO' : 'NACIÓ MUERTO',
        bajaDestino: '', bajaComprador: '', bajaPeso: null, bajaPrecio: null, pesoNacimiento: pesoOk, separadoMadre: !queda, carimbo: Number(fechaP.slice(0, 4)),
        alertasImportacion: [], origen: [],
      } as Animal;
      const t = tipoRegistroDe(base);
      const a: Animal = { ...base, identificacion: identificacionDe(base), tipoRegistro: t.tipo, numRegistro: t.num, funciones: c.viva ? funcionesSugeridas(base) : [] };
      nuevos.push(a);
      return { animalId: a.id, ternero, eid, sexo: c.sexo, peso: pesoOk, viva: c.viva, raza: a.raza };
    });
    // Categoría por número de partos, de ahora en adelante: lo que la app ya sabe de ella más este parto.
    const familia = indiceFamilia(datos.animales);
    const porIdF = new Map(datos.animales.map((a) => [a.id, a]));
    const hijos = (familia.hijosParidos.get(madre.id) ?? []).map((id) => porIdF.get(id)?.nacimiento ?? null);
    const partosAhora = numeroPartos(hijos, [...datos.partos.filter((p) => p.madreId === madre.id), { fecha: fechaP, tipo }]);
    const categoriaNueva = categoriaTrasParto(madre.categoria, tipo, partosAhora);
    const cambioMadre: Partial<Animal> = { estadoRepro: 'Vacía', fechaServicio: null, partoProbable: null, categoria: categoriaNueva };
    const parto: Parto = {
      id: nuevoId(), madreId: madre.id, fecha: fechaP, tipo, crias: criasP, alPie: queda, separado: !queda, padre, metodo, donante: metodo === 'FIV' ? donante : '', nota: nota.trim(),
      categoriaAntes: madre.categoria, categoriaDespues: categoriaNueva,
    };
    setGuardando(true);
    try {
      await api.guardarCambios(cambiosParaGuardar(new Map([[madre.id, madre]]), new Map([[madre.id, cambioMadre]]), nuevos, new Set(), hoy, equipoDe(datos)));
      await api.guardarParto(datosPartoNuevo(parto, equipoDe(datos)));
      const vivas = criasP.filter((c) => c.viva).length;
      await guardado(`Parto registrado (${tipo.toLowerCase()}): ${num(vivas)} ${vivas === 1 ? 'cría viva' : 'crías vivas'}${criasP.length > vivas ? `, ${num(criasP.length - vivas)} muerta(s)` : ''}. ${nuevos.length ? `Ya ${nuevos.length === 1 ? 'está' : 'están'} en ANIMALES, en la tropa ${lote || madre.lote}. ` : ''}La madre pasa a vacía (${categoriaNueva}${categoriaNueva !== madre.categoria ? `, antes ${madre.categoria || 'sin categoría'}` : ''}, ${num(partosAhora)} ${partosAhora === 1 ? 'parto' : 'partos'}).${queda ? '' : ' Las crías quedan separadas de la madre.'}`);
    } catch (err) {
      fallo('No se guardó el parto: ' + api.textoError(err));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="tarjeta form-parto" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <div>
          <span className="etiqueta-seccion">Madre</span>
          <h2 style={{ margin: '2px 0' }}><ChipAnimal a={madre} grande sinLapiz /></h2>
          <span className="muted">{[madre.raza, madre.categoria, `tropa ${madre.lote}`, madre.estadoRepro, madre.fechaServicio ? `servicio ${fmt(madre.fechaServicio)}` : '', madre.partoProbable ? `parto probable ${fmt(madre.partoProbable)}` : ''].filter(Boolean).join(' · ')}</span>
        </div>
        <button className="boton chico" onClick={cambiarMadre}>Cambiar de madre</button>
      </div>

      <div className="rejilla-editar">
        <label className="campo-editar"><span className="k">Fecha del parto</span><input type="text" value={fechaTxt} onChange={(e) => setFechaTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa" aria-label="Fecha del parto" /></label>
        <label className="campo-editar"><span className="k">Tropa de las crías</span>
          <select value={lote} onChange={(e) => setLote(e.currentTarget.value)} aria-label="Tropa de las crías">{lotes.map((l) => <option key={l} value={l}>{l}</option>)}</select>
        </label>
        <label className="campo-editar"><span className="k">Padre (toro o semen)</span>
          <input list="toros-parto" value={padre} onChange={(e) => setPadre(e.currentTarget.value)} aria-label="Padre" placeholder="del catálogo o escrito" />
          <datalist id="toros-parto">{opcionesToro.map((t) => <option key={t} value={t} />)}</datalist>
        </label>
        <label className="campo-editar"><span className="k">Método</span>
          <select value={metodo} onChange={(e) => setMetodo(e.currentTarget.value)} aria-label="Método de concepción">
            <option value="">Sin dato</option><option value="IA">Inseminación (IA)</option><option value="MN">Monta natural</option><option value="TE">Transferencia (TE)</option><option value="FIV">FIV</option>
          </select>
        </label>
        {metodo === 'FIV' && <label className="campo-editar"><span className="k">Donante (madre genética)</span><input value={donante} onChange={(e) => setDonante(e.currentTarget.value)} aria-label="Donante" placeholder="registro de la donante" /></label>}
      </div>
      {proporcion.aplica && (proporcion.valor !== null
        ? <span className="aviso ok" style={{ display: 'block' }}>Proporción racial esperada de la cría: <strong>{proporcion.texto}</strong> (queda como su grado de sangre).</span>
        : <span className="suave">Proporción racial de la cría sin calcular · {proporcion.texto}. {/toro/.test(proporcion.texto) ? 'Anótala en REPRODUCCIÓN › Catálogo de toros.' : 'Anota el grado de sangre de la madre con el lápiz ✎.'}</span>)}
      {prop.noRegistrado && <span className="suave">Ningún servicio de su hoja de vida cuadra con esta fecha de parto (gestación de 265 a 300 días): se propone monta natural con padre desconocido (un servicio que no se anotó). Cámbialo si sabes cuál fue.</span>}
      {prop.fecha && <span className="suave">Propuesto del servicio que cuadra con el parto: {prop.metodo === 'FIV' ? 'transferencia FIV' : prop.metodo === 'TE' ? 'transferencia' : 'inseminación'} del {fmt(prop.fecha)}{prop.padre ? ` con ${prop.padre}` : ''}{prop.donante ? ` (donante ${prop.donante})` : ''}. Cámbialo si no corresponde.</span>}

      <div>
        <span className="etiqueta-seccion">Tipo de parto</span>
        <div className="lotes-elegir" style={{ marginTop: 4 }}>
          {TIPOS_PARTO.map((t) => <button key={t} type="button" className={tipo === t ? 'on' : ''} onClick={() => elegirTipo(t)}>{t}</button>)}
        </div>
      </div>

      {crias.map((c, i) => (
        <div key={i} className="cria-parto">
          <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <strong>{crias.length > 1 ? `Cría ${i + 1}` : 'Cría'}</strong>
            {crias.length > 1 && <button className="boton chico" onClick={() => setCrias(crias.filter((_, j) => j !== i))}>Quitar esta cría</button>}
          </div>
          <div className="lotes-elegir">
            {!PARTO_SIN_VIVAS.has(tipo) && <button type="button" className={c.viva ? 'on' : ''} onClick={() => cambiarCria(i, { viva: true })}>Viva</button>}
            <button type="button" className={!c.viva ? 'on' : ''} onClick={() => cambiarCria(i, { viva: false })}>Muerta al nacer</button>
          </div>
          <div className="rejilla-editar">
            <label className="campo-editar"><span className="k">N.º de ternero</span><input value={c.ternero} onChange={(e) => cambiarCria(i, { ternero: e.currentTarget.value.toUpperCase() })} aria-label={`N.º de ternero ${i + 1}`} placeholder="Ej.: T-318" /></label>
            <label className="campo-editar"><span className="k">Chip (si ya tiene)</span><input value={c.eid} onChange={(e) => cambiarCria(i, { eid: e.currentTarget.value })} aria-label={`Chip de la cría ${i + 1}`} placeholder="15 números" /></label>
            <label className="campo-editar"><span className="k">Peso al nacer (kg)</span><input value={c.peso} inputMode="decimal" onChange={(e) => cambiarCria(i, { peso: e.currentTarget.value })} aria-label={`Peso al nacer ${i + 1}`} placeholder="Ej.: 32" /></label>
            <label className="campo-editar"><span className="k">Raza</span>
              <select value={c.raza} onChange={(e) => cambiarCria(i, { raza: e.currentTarget.value })} aria-label={`Raza de la cría ${i + 1}`}>{RAZAS_APP.map((r) => <option key={r} value={r}>{r}</option>)}</select>
            </label>
          </div>
          <div className="lotes-elegir">
            {['Hembra', 'Macho'].map((s) => <button key={s} type="button" className={c.sexo === s ? 'on' : ''} onClick={() => cambiarCria(i, { sexo: s })}>{s}</button>)}
          </div>
        </div>
      ))}
      <div className="fila" style={{ gap: 8, alignItems: 'center' }}>
        <button className="boton chico" onClick={() => setCrias([...crias, criaVacia(razaProp, !PARTO_SIN_VIVAS.has(tipo))])}>+ Otra cría (mellizos)</button>
        <span className="suave">Color: vacío. Una cría muerta sin número queda en el parto, sin crearla en ANIMALES.</span>
      </div>

      <div className="caja-al-pie">
        <span className="etiqueta-seccion">¿Las crías quedan al pie de la madre?</span>
        <div className="lotes-elegir">
          <button type="button" className={alPie && !lecheria ? 'on' : ''} disabled={lecheria} onClick={() => setAlPie(true)}>Quedan al pie</button>
          <button type="button" className={!alPie || lecheria ? 'on' : ''} onClick={() => setAlPie(false)}>Se separan (la madre va a lechería)</button>
        </div>
        {lecheria && <span className="suave">La madre está en la tropa de lechería: ninguna vaca de lechería tiene ternero al pie.</span>}
        <span className="suave">La madre deja de mostrarse «con ternero al pie» cuando su ternero pasa de LACTANTE a DESTETE.</span>
      </div>

      <label className="campo-editar ancho"><span className="k">Nota</span><input value={nota} onChange={(e) => setNota(e.currentTarget.value)} aria-label="Nota del parto" placeholder="Opcional" /></label>
      {errores.length > 0 && <div className="aviso error" role="alert"><span>{errores.join(' ')}</span></div>}
      <div className="fila" style={{ gap: 8, alignItems: 'center' }}>
        <button className="boton primario" disabled={guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar el parto'}</button>
        <button className="boton" onClick={cambiarMadre} disabled={guardando}>Cancelar</button>
        <span className="suave">Al guardar, cada cría con número o chip nace en la app con su madre, padre y tropa; la madre pasa a vacía con un parto más.</span>
      </div>
    </div>
  );
}

function HistorialPartos({ datos, porId, recargar, avisar }: { datos: Datos; porId: Map<string, Animal>; recargar: () => Promise<void>; avisar: (ok: boolean, t: string) => void }) {
  const anular = async (p: Parto) => {
    const motivo = window.prompt('¿Por qué anulas este parto? (las crías creadas siguen en ANIMALES: dales de baja o corrígelas con el lápiz)');
    if (motivo === null) return;
    try {
      await api.anularParto(p.id, motivo.trim());
      // La madre vuelve a la categoría que tenía antes de este parto (si nadie la cambió después y no hay otro parto más nuevo).
      const m = porId.get(p.madreId);
      const otroDespues = datos.partos.some((x) => x.id !== p.id && x.madreId === p.madreId && x.fecha >= p.fecha);
      const vuelve = m && p.categoriaAntes && p.categoriaDespues && m.categoria === p.categoriaDespues && p.categoriaAntes !== p.categoriaDespues && !otroDespues;
      if (vuelve) await api.guardarCambios(cambiosParaGuardar(new Map([[m.id, m]]), new Map([[m.id, { categoria: p.categoriaAntes }]]), [], new Set(), datos.hoy, equipoDe(datos)));
      await recargar();
      avisar(true, vuelve ? `Parto anulado. La madre vuelve a ${p.categoriaAntes}.` : 'Parto anulado.');
    } catch (err) {
      avisar(false, 'No se pudo anular: ' + api.textoError(err));
    }
  };
  const criasTxt = (p: Parto) => p.crias.map((c) => [c.ternero || 'sin número', c.sexo ? c.sexo.toLowerCase() : '', c.peso !== null ? kg(c.peso) : '', c.viva ? 'viva' : 'muerta'].filter(Boolean).join(' ')).join(' · ') || 'sin cría';
  return (
    <div className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <h2>Partos registrados ({num(datos.partos.length)})</h2>
        <BotonExcel texto="Descargar Excel" armar={() => ({
          nombre: nombreArchivo('Partos', datos.hoy),
          datos: excelLista([{ nombre: 'Partos', titulos: ['Fecha del parto', 'Tipo', 'Crías', 'Vivas', 'Muertas', 'Al pie', 'Padre', 'Método', 'Donante', 'Nota'], filas: datos.partos.map((p) => ({ a: porId.get(p.madreId), resto: [{ fecha: p.fecha }, p.tipo, criasTxt(p), p.crias.filter((c) => c.viva).length, p.crias.filter((c) => !c.viva).length, p.alPie ? 'Sí' : 'Separadas', p.padre, p.metodo, p.donante, p.nota] })) }]),
        })} />
      </div>
      <TablaDatos filas={datos.partos} clave={(p) => p.id} vacio="Todavía no registraste ningún parto en la app." animal={(p) => porId.get(p.madreId)} columnas={[
        { titulo: 'Fecha', valor: (p) => p.fecha, celda: (p) => <strong>{fmt(p.fecha)}</strong> },
        { titulo: 'Madre', valor: (p) => { const m = porId.get(p.madreId); return m ? textoAnimal(m) : ''; }, celda: (p) => { const m = porId.get(p.madreId); return m ? <ChipAnimal a={m} /> : '—'; } },
        { titulo: 'Tipo', valor: (p) => p.tipo, clase: (p) => (PARTO_SIN_VIVAS.has(p.tipo) ? 'resultado mal' : '') },
        { titulo: 'Crías', valor: (p) => criasTxt(p) },
        { titulo: 'Sexo', valor: (p) => p.crias.map((c) => c.sexo || '¿?').join(' · ') },
        { titulo: 'Peso al nacer', valor: (p) => p.crias.map((c) => kg(c.peso)).filter(Boolean).join(' · ') },
        { titulo: 'Vivas / muertas', valor: (p) => `${p.crias.filter((c) => c.viva).length} / ${p.crias.filter((c) => !c.viva).length}` },
        { titulo: 'Al pie', valor: (p) => (p.alPie ? 'Al pie' : 'Separadas'), clase: (p) => (p.alPie ? 'resultado ok' : '') },
        { titulo: 'Padre', valor: (p) => p.padre },
        { titulo: 'Método', valor: (p) => p.metodo },
        { titulo: 'Nota', valor: (p) => p.nota },
        { titulo: '', sinFiltro: true, valor: () => '', celda: (p) => <button className="boton chico" onClick={() => void anular(p)}>Anular</button> },
      ]} />
      <span className="suave">Los nacimientos que ya estaban en tu Excel salen en «Nacidos y peso al nacer» y en la hoja de vida de cada madre.</span>
    </div>
  );
}

function Resumen({ datos }: { datos: Datos }) {
  // nacidos por mes: todos los animales con fecha de nacimiento (del Excel y de la app) y las crías muertas sin número
  const porMes = useMemo(() => {
    const m = new Map<string, { vivos: number; muertos: number; machos: number; hembras: number }>();
    const add = (k: string, vivo: boolean, sexo: string) => {
      const x = m.get(k) ?? { vivos: 0, muertos: 0, machos: 0, hembras: 0 };
      if (vivo) x.vivos++; else x.muertos++;
      if (sexo === 'Macho') x.machos++; else if (sexo === 'Hembra') x.hembras++;
      m.set(k, x);
    };
    for (const a of datos.animales) if (a.nacimiento) add(a.nacimiento.slice(0, 7), a.estado === 'Activo' || a.estado === 'Vendido', a.sexo);
    for (const p of datos.partos) for (const c of p.crias) if (!c.animalId) add(p.fecha.slice(0, 7), c.viva, c.sexo);
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 36);
  }, [datos.animales, datos.partos]);
  const pesos = useMemo(() => pesoNacerPorRazaSexo(datos.animales), [datos.animales]);
  const porTipo = ordenarConteo(datos.partos.reduce((m, p) => { m[p.tipo] = (m[p.tipo] ?? 0) + 1; return m; }, {} as Record<string, number>));
  return (
    <div className="fila" style={{ alignItems: 'stretch' }}>
      <div className="tarjeta" style={{ flex: '1 1 420px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2>Nacidos por mes</h2>
        <TablaDatos sinCuenta alto="460px" filas={porMes} clave={(x) => x[0]} columnas={[
          { titulo: 'Mes', valor: (x) => x[0], celda: (x) => mesTxt(x[0]) },
          { titulo: 'Nacidos', num: true, valor: (x) => x[1].vivos + x[1].muertos },
          { titulo: 'Vivos hoy', num: true, valor: (x) => x[1].vivos },
          { titulo: 'Muertos', num: true, valor: (x) => x[1].muertos, clase: (x) => (x[1].muertos ? 'resultado mal' : '') },
          { titulo: 'Machos', num: true, valor: (x) => x[1].machos },
          { titulo: 'Hembras', num: true, valor: (x) => x[1].hembras },
        ]} />
        <span className="suave">Por la fecha de nacimiento de cada animal (del Excel y de los partos registrados aquí). «Muertos» incluye los que murieron después de nacer.</span>
      </div>
      <div className="tarjeta" style={{ flex: '1 1 380px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2>Peso al nacer por raza y sexo</h2>
        <TablaDatos sinCuenta filas={pesos} clave={(x) => x.raza + x.sexo} vacio="Todavía no hay pesos al nacer." columnas={[
          { titulo: 'Raza', valor: (x) => x.raza },
          { titulo: 'Sexo', valor: (x) => x.sexo },
          { titulo: 'Animales', num: true, valor: (x) => x.n },
          { titulo: 'Promedio', num: true, valor: (x) => x.promedio, celda: (x) => kg(x.promedio) },
          { titulo: 'Mínimo', num: true, valor: (x) => x.min, celda: (x) => kg(x.min) },
          { titulo: 'Máximo', num: true, valor: (x) => x.max, celda: (x) => kg(x.max) },
        ]} />
        {porTipo.length > 0 && <span className="suave">Partos registrados por tipo: {porTipo.map(([k, n]) => `${k} ${num(n)}`).join(' · ')}.</span>}
      </div>
    </div>
  );
}
