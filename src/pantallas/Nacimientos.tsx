// NACIMIENTOS (boceto esNac del lienzo): partos esperados, registrar un parto (madre, fecha, tipo, cada cría con N.º de
// ternero, chip, sexo, peso al nacer, viva o muerta; padre y método propuestos del último servicio; al pie de la madre o
// separada para llevar la madre a lechería), historial de partos y resúmenes (nacidos por mes, peso al nacer por raza y
// sexo). Al guardar, cada cría con número o chip nace en la app con su madre, padre y tropa; la madre pasa a vacía con
// un parto más (Nulípara → Primípara → Multípara).
import { AvisoRazas } from './repro/CompletarRazas.tsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { RAZAS_APP, funcionesSugeridas, identificacionDe, leerFecha, tipoRegistroDe } from '../../packages/reglas/src/campos.ts';
import { esLoteLecheria, indiceFamilia } from '../../packages/reglas/src/familia.ts';
import type { CriaForm, CriaParto, Parto } from '../../packages/reglas/src/nacimientos.ts';
import { revisarTropasSeparadas } from '../../packages/reglas/src/nacimientos.ts';
import { nuevoTrabajo } from '../../packages/reglas/src/tipoTrabajo.ts';
import { guardarFueraDeManga } from '../datos/aislados.ts';
import {
  PARTO_SIN_VIVAS, TIPOS_PARTO, categoriaTrasParto, hijosRecientes, leerPeso, numeroPartos, propuestaDelServicio, quedaAlPie, revisarParto,
} from '../../packages/reglas/src/nacimientos.ts';
import type { HijoAnotado } from '../../packages/reglas/src/nacimientos.ts';
import { fmt, mayusculaInicial } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import * as api from '../datos/api.ts';
import { cambiosParaGuardar, datosPartoNuevo, nuevoId } from '../datos/convertir.ts';
import type { Animal } from '../datos/tipos.ts';
import { num } from '../util.ts';
import { Dibujo } from '../componentes/Dibujos.tsx';
import { ChipAnimal, coincideAnimal, conBaja, puntajeAnimal, registroDe } from './Identidad.tsx';
import { Buscador } from './repro/comun.tsx';
import { donanteDe, proporcionDeCria, razasPorToro } from '../datos/proporcionCria.ts';
import PartosPendientes, { pendientesDe } from './nacimientos/Pendientes.tsx';
import Cumplimiento from './nacimientos/Cumplimiento.tsx';
import Nacidos from './nacimientos/Nacidos.tsx';
import { BotonTrabajoAislado } from './aislados/AccionesAnimal.tsx';
import { competenciaDe } from '../datos/aislados.ts';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
  recargar: () => Promise<void>;
  /** «cumplimiento» o «atrasadas» (desde INICIO): abre esa pestaña. */
  vistaInicial?: string;
}

type Pestana = 'esperados' | 'nacimientos' | 'registrar';
const kg = (v: number | null | undefined) => (v === null || v === undefined ? '' : `${num(v, 1).replace(',0', '')} kg`);
const criaVacia = (raza: string, viva = true): CriaForm => ({ ternero: '', eid: '', sexo: '', peso: '', viva, raza });
const equipoDe = (datos: Datos) => ({ cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' });

export default function Nacimientos({ datos, ir, recargar, vistaInicial }: Props) {
  const [pestana, setPestana] = useState<Pestana>(vistaInicial === 'cumplimiento' || vistaInicial === 'atrasadas' || vistaInicial === 'nacimientos' ? 'nacimientos' : 'esperados');
  const [plazo, setPlazo] = useState<number | null>(null);
  const [madreId, setMadreId] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ ok: boolean; t: string } | null>(null);
  const hoy = datos.hoy;
  const porId = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);
  // punto 10 (23/11/2026): los números de arriba salen de la misma lista que «Partos pendientes»
  const pend = useMemo(() => pendientesDe(datos), [datos.animales, datos.eventos, datos.partos, datos.toros, hoy]);
  const esp30 = pend.filter((x) => x.faltan !== null && x.faltan >= 0 && x.faltan <= 30).length;
  const esp60 = pend.filter((x) => x.faltan !== null && x.faltan >= 0 && x.faltan <= 60).length;
  const atrasados = pend.filter((x) => x.faltan !== null && x.faltan < 0).length;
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
          <span className="muted">Partos pendientes; partos y nacimientos (cumplimiento de partos y todos los nacimientos, del más nuevo al más viejo); registrar un parto. Parto probable = servicio + 290 días (283 desde la transferencia).</span>
        </div>
        <div className="acciones-sub"><BotonTrabajoAislado datos={datos} recargar={recargar} competencia={competenciaDe('nacimientos')!} /></div>
      </div>
      {aviso && <div className={'aviso ' + (aviso.ok ? 'ok' : 'error')} onClick={() => setAviso(null)}><span>{aviso.t}</span></div>}

      <div className="rejilla">
        <button className="tarjeta dato tile" onClick={() => { setPlazo(30); setPestana('esperados'); }}><span className="etiqueta">Partos en 30 días</span><span className="valor">{num(esp30)}</span><span className="detalle">{atrasados ? `${num(atrasados)} con la fecha ya pasada (sin registrar)` : 'según la fecha probable de parto'}</span></button>
        <button className="tarjeta dato tile" onClick={() => { setPlazo(60); setPestana('esperados'); }}><span className="etiqueta">Partos en 60 días</span><span className="valor">{num(esp60)}</span><span className="detalle">Preñadas con parto probable</span></button>
        <button className="tarjeta dato tile" onClick={() => setPestana('nacimientos')}><span className="etiqueta">Partos registrados en {anio}</span><span className="valor">{num(partosAnio.length)}</span><span className="detalle">{num(partosAnio.reduce((x, p) => x + p.crias.filter((c) => c.viva).length, 0))} crías vivas · {num(partosAnio.reduce((x, p) => x + p.crias.filter((c) => !c.viva).length, 0))} muertas</span></button>
        <button className="tarjeta dato tile" onClick={() => setPestana('nacimientos')}><span className="etiqueta">Peso al nacer</span><span className="valor">{pesoProm === null ? '—' : kg(Math.round(pesoProm * 10) / 10)}</span><span className="detalle">Promedio de {num(conPeso.length)} animales con peso al nacer</span></button>
      </div>

      {/* 23/11/2026 (punto 9): dos pestañas y un solo botón para registrar, a la derecha y bien visible */}
      <div className="fila pestanas-nac" style={{ alignItems: 'center', gap: 10 }}>
        <div className="pestanas" role="tablist">
          {([['esperados', 'Partos pendientes'], ['nacimientos', 'Partos y nacimientos']] as [Pestana, string][]).map(([p, t]) => (
            <button key={p} role="tab" aria-selected={pestana === p} className={pestana === p ? 'activa' : ''} onClick={() => setPestana(p)}>{t}</button>
          ))}
        </div>
        <span style={{ flex: 1 }} />
        <button className={'boton primario registrar-parto' + (pestana === 'registrar' ? ' activo' : '')} onClick={() => { setMadreId(null); setAviso(null); setPestana('registrar'); }}>+ Registrar parto</button>
      </div>

      {pestana === 'esperados' && <AvisoRazas datos={datos} recargar={recargar} />}
      {pestana === 'esperados' && <PartosPendientes datos={datos} dias={plazo} setDias={setPlazo} registrar={registrar} />}

      {pestana === 'nacimientos' && (<>
        <Cumplimiento datos={datos} registrar={registrar} recargar={recargar} avisar={(ok, t) => setAviso({ ok, t })} inicial={vistaInicial === 'atrasadas' ? 'atrasadas' : undefined} plegado />
        <Nacidos datos={datos} recargar={recargar} avisar={(ok, t) => setAviso({ ok, t })} />
      </>)}

      {pestana === 'registrar' && !madre && <ElegirMadre datos={datos} elegir={registrar} />}
      {pestana === 'registrar' && madre && (
        <FormParto
          key={madre.id} datos={datos} madre={madre} cambiarMadre={() => setMadreId(null)}
          guardado={async (t) => { await recargar(); setMadreId(null); setAviso({ ok: true, t }); setPestana('nacimientos'); }}
          fallo={(t) => setAviso({ ok: false, t })}
        />
      )}

    </div>
  );
}

// ---------------------------------------------------------------- madre repetida (25/11/2026)

let familiaCache: { animales: Animal[]; f: ReturnType<typeof indiceFamilia> } | null = null;
const familiaDe = (animales: Animal[]) => {
  if (familiaCache?.animales !== animales) familiaCache = { animales, f: indiceFamilia(animales) };
  return familiaCache.f;
};

/** Los hijos que ya tiene la vaca: crías del inventario o de la app (madre o receptora) y partos registrados. */
function hijosDe(datos: Datos, madreId: string): HijoAnotado[] {
  const porId = new Map(datos.animales.map((a) => [a.id, a]));
  const texto = (a: Animal) => (a.ternero ? `ternero ${a.ternero}` : identificacionDe(a));
  const out: HijoAnotado[] = [];
  for (const id of familiaDe(datos.animales).hijosParidos.get(madreId) ?? []) {
    const a = porId.get(id);
    if (a?.nacimiento) out.push({ id, texto: texto(a), fecha: a.nacimiento });
  }
  for (const p of datos.partos) {
    if (p.madreId !== madreId || p.tipo === 'Aborto') continue;
    p.crias.forEach((c, i) => {
      const a = c.animalId ? porId.get(c.animalId) : undefined;
      out.push({ id: c.animalId || `${p.id}|${i}`, texto: a ? texto(a) : c.ternero ? `ternero ${c.ternero}` : c.viva ? 'cría sin número' : 'cría muerta', fecha: p.fecha });
    });
  }
  return out;
}

/** Aviso: esta vaca ya tiene un hijo de menos de 11 meses (una de las dos crías tiene mal la madre, o el parto ya está). */
function AvisoMadreRepetida({ lista, compacto, conFecha }: { lista: ReturnType<typeof hijosRecientes>; compacto?: boolean; /** Se compara con la fecha del parto escrita (si no, con hoy). */ conFecha?: boolean }) {
  if (!lista.length) return null;
  const t = lista.map((h) => `${h.texto} (nació el ${fmt(h.fecha)}${!conFecha ? `, hace ${num(h.dias)} ${h.dias === 1 ? 'día' : 'días'}` : h.dias ? `, ${num(h.dias)} ${h.dias === 1 ? 'día' : 'días'} de diferencia con este parto` : ', el mismo día de este parto'})`).join('; ');
  if (compacto) return <span className="rojo-txt" style={{ fontSize: 12 }}>⚠ Ya tiene hijo de menos de 11 meses: {t}</span>;
  return (
    <div className="aviso-madre-repetida" role="alert" style={{ border: '2px solid #C98A12', background: '#FFF8E6', borderRadius: 10, padding: '10px 14px', color: '#7A4B00' }}>
      <strong>⚠ Esta vaca ya tiene {lista.length === 1 ? 'un hijo anotado' : `${num(lista.length)} hijos anotados`} de menos de 11 meses: {t}.</strong>
      <div style={{ marginTop: 4 }}>Una vaca no pare dos veces en 11 meses. Revisa que sea la madre correcta (puede que el otro ternero tenga mal la madre) o que este parto no esté ya registrado{lista.some((h) => h.dias <= 2) ? '; si son mellizos, regístralos juntos en un solo parto («Mellizos»)' : ''}.</div>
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
            <span className="suave" style={{ textAlign: 'right' }}>{a.raza} · {a.categoria}<br />{a.estadoRepro || 'sin estado'}{a.partoProbable ? ` · Parto ${fmt(a.partoProbable)}` : ''}<br /><AvisoMadreRepetida compacto lista={hijosRecientes(hijosDe(datos, a.id), datos.hoy)} /></span>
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
  const servicios = useMemo(() => datos.eventos.filter((e) => e.animalId === madre.id).map((e) => ({ tipo: e.tipo, fecha: e.fecha, toro: e.toro, donante: e.donante, razaEsperada: e.razaEsperada })), [datos.eventos, madre.id]);
  // 25/11/2026: la fecha del parto empieza en blanco (el parto se suele anotar días después: la de hoy llevaba a errores).
  // Mientras está en blanco, lo propuesto sale de la preñez de la vaca (su parto probable, si ya pasó)
  const [fechaTxt, setFechaTxt] = useState('');
  const fecha = (() => { const f = leerFecha(fechaTxt); return f && f !== 'error' ? f : null; })();
  // 25/11/2026: madre repetida: la vaca ya tiene un hijo de menos de 11 meses (contra la fecha del parto, o hoy)
  const recientes = useMemo(() => hijosRecientes(hijosDe(datos, madre.id), fecha ?? hoy), [datos.animales, datos.partos, madre.id, fecha, hoy]);
  const referencia = fecha ?? (madre.partoProbable && madre.partoProbable <= hoy ? madre.partoProbable : hoy);
  const prop = useMemo(() => propuestaDelServicio(servicios, referencia), [servicios, referencia]);
  // 01/12/2026: la raza de la cría sale de la raza del padre y de la madre genética (la del servicio); si no se sabe,
  // queda Pendiente para que se elija (no se asume la de la madre ni la de la donante)
  const razaProp = prop.raza && prop.raza !== 'Por definir' ? prop.raza : 'Pendiente';
  const [tipo, setTipo] = useState('Normal');
  const [crias, setCrias] = useState<CriaForm[]>([criaVacia(razaProp)]);
  const [padre, setPadre] = useState(prop.padre);
  const [metodo, setMetodo] = useState(prop.metodo);
  const [donante, setDonante] = useState(prop.donante);
  // 25/11/2026: lo propuesto (padre, método, donante y raza de la cría) sigue al servicio que cuadra con la fecha del parto
  // que se escribe, mientras no se haya cambiado a mano
  const antes = useRef(prop);
  const razaAntes = useRef(razaProp);
  useEffect(() => {
    const a = antes.current;
    if (a.padre === prop.padre && a.metodo === prop.metodo && a.donante === prop.donante && razaAntes.current === razaProp) return;
    setPadre((x) => (x === a.padre ? prop.padre : x));
    setMetodo((x) => (x === a.metodo ? prop.metodo : x));
    setDonante((x) => (x === a.donante ? prop.donante : x));
    const r0 = razaAntes.current;
    setCrias((l) => l.map((c) => (c.raza === r0 ? { ...c, raza: razaProp } : c)));
    antes.current = prop;
    razaAntes.current = razaProp;
  }, [prop, razaProp]);
  const lecheria = esLoteLecheria(madre.lote);
  const [alPie, setAlPie] = useState(!lecheria);
  const lotes = useMemo(() => [...new Set(datos.animales.filter((a) => !conBaja(a)).map((a) => a.lote).filter(Boolean))].sort(), [datos.animales]);
  const [lote, setLote] = useState(madre.lote);
  // 27/11/2026: si se separan, la tropa de la madre y de cada cría (se pregunta; al guardar se cambian solas)
  const [loteMadre, setLoteMadre] = useState(lecheria ? madre.lote : '');
  const [ubre, setUbre] = useState<'' | 'Buena' | 'Regular' | 'Mala'>('');
  const [tropasNuevas, setTropasNuevas] = useState<string[]>([]);
  const lotesTodos = useMemo(() => [...new Set([...lotes, ...tropasNuevas])].sort(), [lotes, tropasNuevas]);
  const elegirTropa = (v: string, poner: (x: string) => void) => {
    if (v !== '__otra') { poner(v); return; }
    const n = window.prompt('Nombre de la tropa nueva:', '')?.trim().toUpperCase();
    if (n) { setTropasNuevas((l) => [...l, n]); poner(n); }
  };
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
    const errs = [...revisarParto(tipo, crias, existentes), ...revisarTropasSeparadas(!quedaAlPie(madre.lote, alPie), loteMadre, crias)];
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
        grado: proporcion.grado, sexo: c.sexo, categoria: 'Lactante', funciones: [] as string[], lote: (!queda && c.viva && c.lote) || lote || madre.lote, estado: c.viva ? 'Activo' : 'Muerto',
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
    const cambioMadre: Partial<Animal> = { estadoRepro: 'Vacía', fechaServicio: null, partoProbable: null, categoria: categoriaNueva, ...(!queda && loteMadre && loteMadre !== madre.lote ? { lote: loteMadre } : {}) };
    const parto: Parto = {
      id: nuevoId(), madreId: madre.id, fecha: fechaP, tipo, crias: criasP, alPie: queda, separado: !queda, padre, metodo, donante: metodo === 'FIV' ? donante : '', nota: nota.trim(),
      categoriaAntes: madre.categoria, categoriaDespues: categoriaNueva,
    };
    setGuardando(true);
    try {
      await api.guardarCambios(cambiosParaGuardar(new Map([[madre.id, madre]]), new Map([[madre.id, cambioMadre]]), nuevos, new Set(), hoy, equipoDe(datos)));
      await api.guardarParto(datosPartoNuevo(parto, equipoDe(datos)));
      // 27/11/2026: el potencial maternal (ubre) de la madre, si se calificó al parir
      if (ubre) await guardarFueraDeManga(datos, madre.id, fechaP, { ...nuevoTrabajo('reproductivo', 'ubre'), nombre: `Potencial maternal: ${ubre}` }, { ubre: { calif: ubre, nota: 'Al registrar el parto' } });
      const vivas = criasP.filter((c) => c.viva).length;
      const tropasTxt = queda ? '' : ` Tropas: la madre ${loteMadre === madre.lote ? `sigue en ${madre.lote}` : `pasa a ${loteMadre}`}${nuevos.filter((a) => a.estado === 'Activo').map((a) => `; ${a.ternero ? 'el ternero ' + a.ternero : 'la cría …' + a.eid.slice(-4)} a ${a.lote}`).join('')}.`;
      await guardado(`Parto registrado (${tipo.toLowerCase()}): ${num(vivas)} ${vivas === 1 ? 'cría viva' : 'crías vivas'}${criasP.length > vivas ? `, ${num(criasP.length - vivas)} muerta(s)` : ''}. ${nuevos.length ? `Ya ${nuevos.length === 1 ? 'está' : 'están'} en ANIMALES${queda ? `, en la tropa ${lote || madre.lote}` : ''}. ` : ''}La madre pasa a vacía (${categoriaNueva}${categoriaNueva !== madre.categoria ? `, antes ${madre.categoria || 'sin categoría'}` : ''}, ${num(partosAhora)} ${partosAhora === 1 ? 'parto' : 'partos'}).${queda ? '' : ' Las crías quedan separadas de la madre.'}${tropasTxt}${ubre ? ` Potencial maternal: ${ubre}.` : ''}`);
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
      <AvisoMadreRepetida lista={recientes} conFecha={!!fecha} />

      <div className="rejilla-editar">
        <label className="campo-editar"><span className="k">Fecha del parto</span><input type="text" autoFocus value={fechaTxt} onChange={(e) => setFechaTxt(e.currentTarget.value)} placeholder="dd/mm/aaaa (el día que parió)" aria-label="Fecha del parto" style={!fechaTxt.trim() ? { borderColor: '#C98A12', background: '#FFF8E6' } : undefined} />
          {!fechaTxt.trim() && <span className="suave" style={{ fontSize: 12 }}>El día en que parió (no el de hoy si lo anotas después).</span>}</label>
        {quedaAlPie(madre.lote, alPie) && (
          <label className="campo-editar"><span className="k">Tropa de las crías</span>
            <select value={lote} onChange={(e) => setLote(e.currentTarget.value)} aria-label="Tropa de las crías">{lotes.map((l) => <option key={l} value={l}>{l}</option>)}</select>
          </label>
        )}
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
      {prop.noRegistrado && <span className="suave">Ningún servicio de su hoja de vida cuadra con esta fecha de parto (gestación de 265 a 310 días; 250 a 305 desde la transferencia): se propone monta natural con padre desconocido (un servicio que no se anotó). Cámbialo si sabes cuál fue.</span>}
      {prop.fecha && <span className="suave">Propuesto del servicio que cuadra con el parto: {prop.metodo === 'FIV' ? 'transferencia FIV' : prop.metodo === 'TE' ? 'transferencia' : 'inseminación'} del {fmt(prop.fecha)}{prop.padre ? ` con ${prop.padre}` : ''}{prop.donante ? ` (donante ${prop.donante})` : ''}. Cámbialo si no corresponde.{prop.donante && razaProp !== madre.raza ? ` La cría sale ${razaProp}${prop.raza ? ' (raza esperada del embrión)' : ` como la donante ${prop.donante}`}: esta vaca (${madre.raza}) es la receptora.` : ''}</span>}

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
              <select value={c.raza} onChange={(e) => cambiarCria(i, { raza: e.currentTarget.value })} aria-label={`Raza de la cría ${i + 1}`}>{(RAZAS_APP.includes(c.raza) ? RAZAS_APP : [c.raza, ...RAZAS_APP]).map((r) => <option key={r} value={r}>{r}</option>)}</select>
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
          <button type="button" className={!alPie || lecheria ? 'on' : ''} onClick={() => setAlPie(false)}>Se separan de la madre</button>
        </div>
        {lecheria && <span className="suave">La madre está en la tropa de lechería: ninguna vaca de lechería tiene ternero al pie.</span>}
        <span className="suave">La madre deja de mostrarse «con ternero al pie» cuando su ternero pasa de LACTANTE a DESTETE.</span>
        {!quedaAlPie(madre.lote, alPie) && (
          <div className="tropas-separadas">
            <span className="etiqueta-seccion">¿A qué tropa va cada uno?</span>
            <div className="rejilla-editar">
              <label className="campo-editar"><span className="k">Madre (ahora en {madre.lote || 'sin tropa'})</span>
                <select value={loteMadre} onChange={(e) => elegirTropa(e.currentTarget.value, setLoteMadre)} aria-label="Tropa de la madre" style={!loteMadre ? { borderColor: '#C98A12', background: '#FFF8E6' } : undefined}>
                  <option value="">Elige la tropa…</option>
                  {lotesTodos.map((l) => <option key={l} value={l}>{l}{l === madre.lote ? ' (se queda)' : ''}</option>)}
                  <option value="__otra">+ Otra tropa (escribirla)…</option>
                </select>
              </label>
              {crias.map((c, i) => (c.viva && (c.ternero.trim() || c.eid.trim()) ? (
                <label key={i} className="campo-editar"><span className="k">{c.ternero.trim() ? `Ternero ${c.ternero.trim()}` : crias.length > 1 ? `Cría ${i + 1}` : 'Cría'}</span>
                  <select value={c.lote ?? ''} onChange={(e) => elegirTropa(e.currentTarget.value, (x) => cambiarCria(i, { lote: x }))} aria-label={`Tropa de la cría ${i + 1}`} style={!c.lote ? { borderColor: '#C98A12', background: '#FFF8E6' } : undefined}>
                    <option value="">Elige la tropa…</option>
                    {lotesTodos.map((l) => <option key={l} value={l}>{l}</option>)}
                    <option value="__otra">+ Otra tropa (escribirla)…</option>
                  </select>
                </label>
              ) : null))}
            </div>
            {!crias.some((c) => c.viva && (c.ternero.trim() || c.eid.trim())) && <span className="suave">Escribe el N.º de ternero o el chip de la cría para elegir su tropa.</span>}
            <span className="suave">Al guardar, la madre y cada cría quedan en la tropa elegida (con su cambio de tropa en el historial).</span>
          </div>
        )}
      </div>

      <div className="caja-al-pie">
        <span className="etiqueta-seccion">Potencial maternal de la madre (ubre)</span>
        <div className="lotes-elegir ubre-parto">
          {(['Buena', 'Regular', 'Mala'] as const).map((r) => <button key={r} type="button" className={ubre === r ? 'on' : ''} onClick={() => setUbre(ubre === r ? '' : r)}>{r.toUpperCase()}</button>)}
        </div>
        <span className="suave">Opcional: por la observación de la ubre, su capacidad para producir leche. Queda en su ficha (ANIMALES) y en la manga.</span>
      </div>

      <label className="campo-editar ancho"><span className="k">Nota</span><input value={nota} onChange={(e) => setNota(e.currentTarget.value)} aria-label="Nota del parto" placeholder="Opcional" /></label>
      {errores.length > 0 && <div className="aviso error" role="alert"><span>{errores.map(mayusculaInicial).join(' ')}</span></div>}
      <div className="fila" style={{ gap: 8, alignItems: 'center' }}>
        <button className="boton primario" disabled={guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar el parto'}</button>
        <button className="boton" onClick={cambiarMadre} disabled={guardando}>Cancelar</button>
        <span className="suave">Al guardar, cada cría con número o chip nace en la app con su madre, padre y tropa; la madre pasa a vacía con un parto más.</span>
      </div>
    </div>
  );
}
