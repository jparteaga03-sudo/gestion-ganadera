// Animales: planilla tipo Excel con todos los campos, búsqueda, ficha y guardado con registro de cambios.
import { useCallback, useContext, useMemo, useState } from 'react';
import { EditorAnimal } from './editorContexto.ts';
import type { ReactNode } from 'react';
import { alertasDe, contextoAlertas } from '../../packages/reglas/src/alertas.ts';
import {
  CAMPOS_ANIMAL, esTituloConocido, funcionesSugeridas, identificacionDe, pareceTitulo, revisarIdentificacion, textoFunciones, tipoRegistroDe,
} from '../../packages/reglas/src/campos.ts';
import { buscar, contiene } from '../../packages/reglas/src/identificar.ts';
import { fmt } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import * as api from '../datos/api.ts';
import { cambiosParaGuardar, nuevoId } from '../datos/convertir.ts';
import type { Animal } from '../datos/tipos.ts';
import type { ColumnaPlanilla, Escritura, Operacion, useEdicion } from '../planilla/edicion.ts';
import { aplicarTextos, anularFilas, efectiva, hayPendientes, recuperarFilas } from '../planilla/edicion.ts';
import Planilla from '../planilla/Planilla.tsx';
import type { MarcaFila } from '../planilla/Planilla.tsx';
import { indiceToros } from '../datos/toros.ts';
import { num } from '../util.ts';
import Ficha from './Ficha.tsx';
import PegarConIdentificacion from './PegarConIdentificacion.tsx';

type Edicion = ReturnType<typeof useEdicion<Animal>>;

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
  recargar: () => Promise<void>;
  edicion: Edicion;
  filtroAlertaInicial: string;
}

type Mostrar = 'activos' | 'todos' | 'bajas' | 'revisar' | 'cambios';

/** Une la madre escrita (chip o lomo) con un animal de la base, con las reglas del importador. */
function crearResolverMadre(animales: Animal[]) {
  const porChip = new Map<string, Animal>();
  const porUlt4 = new Map<string, Animal[]>();
  const porLomo = new Map<string, Animal[]>();
  const poner = (m: Map<string, Animal[]>, k: string, a: Animal) => m.set(k, [...(m.get(k) ?? []), a]);
  for (const a of animales) {
    if (a.eid.length === 15) { porChip.set(a.eid, a); poner(porUlt4, a.eid.slice(-4), a); }
    else if (a.eid4) poner(porUlt4, a.eid4, a);
    if (a.lomo) poner(porLomo, a.lomo, a);
  }
  const adulta = (x: Animal) => x.sexo === 'Hembra' && x.categoria !== 'Lactante' && x.categoria !== 'Destete';
  return (a: Animal): string => {
    const e = a.madreEid;
    if (e.length === 15) {
      const m = porChip.get(e);
      return m ? identificacionDe(m) + (m.lomo ? ` · lomo ${m.lomo}` : '') : 'sin enlazar (chip no encontrado)';
    }
    if (e.length === 4) {
      const t = porUlt4.get(e) ?? [];
      const c = t.filter(adulta).length ? t.filter(adulta) : t;
      return c.length === 1 ? identificacionDe(c[0]) + (c[0].lomo ? ` · lomo ${c[0].lomo}` : '') : `sin enlazar (${c.length} con …${e})`;
    }
    if (a.madreLid) {
      const c = porLomo.get(a.madreLid) ?? [];
      const c2 = c.filter(adulta);
      const m = c.length === 1 ? c[0] : c2.length === 1 ? c2[0] : null;
      return m ? identificacionDe(m) + ` · lomo ${m.lomo}` : `lomo ${a.madreLid} (${c.length ? `hay ${c.length} vacas con ese lomo` : 'no encontrado'}: sin enlazar)`;
    }
    return '';
  };
}

export default function Animales({ datos, ir, recargar, edicion, filtroAlertaInicial }: Props) {
  const { ed } = edicion;
  const [q, setQ] = useState('');
  const [mostrar, setMostrar] = useState<Mostrar>(filtroAlertaInicial ? 'revisar' : 'todos');
  const [fichaId, setFichaId] = useState<string | null>(null);
  const [activa, setActiva] = useState<Animal | null>(null);
  const [seleccion, setSeleccion] = useState<string[]>([]);
  const [dialogo, setDialogo] = useState<'guardar' | 'descartar' | 'anular' | 'pegar' | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [version, setVersion] = useState(0);
  const [ayuda, setAyuda] = useState(() => {
    try { return localStorage.getItem('ayuda-planilla') !== 'no'; } catch { return true; }
  });

  const base = useMemo(() => new Map(datos.animales.map((a) => [a.id, a])), [datos.animales]);

  // filas como quedan con los cambios pendientes (y los campos que se calculan)
  const filas = useMemo(() => {
    const derivar = (a: Animal): Animal => {
      const t = tipoRegistroDe(a);
      return { ...a, identificacion: identificacionDe(a), tipoRegistro: t.tipo, numRegistro: t.num };
    };
    const ex = datos.animales.map((a) => (ed.cambios.has(a.id) ? derivar(efectiva(a, ed)) : a));
    return [...ex, ...ed.nuevos.map(derivar)];
  }, [datos.animales, ed]);

  const resolverMadre = useMemo(() => crearResolverMadre(filas.filter((a) => !ed.anulados.has(a.id))), [filas, ed.anulados]);
  const madreDe = useCallback((a: Animal): string => {
    const b = base.get(a.id);
    if (b && b.madreEid === a.madreEid && b.madreLid === a.madreLid) return b.madre;
    return resolverMadre(a);
  }, [base, resolverMadre]);

  const alertas = useMemo(() => {
    const vivos = filas.filter((a) => !ed.anulados.has(a.id));
    const ctx = contextoAlertas(vivos, datos.hoy);
    return new Map(filas.map((a) => [a.id, alertasDe(a, ctx, { incluirBaja: false })]));
  }, [filas, ed.anulados, datos.hoy]);

  const lotes = useMemo(() => [...new Set(datos.animales.map((a) => a.lote).filter(Boolean))].sort(), [datos.animales]);

  const columnas: ColumnaPlanilla<Animal>[] = useMemo(() => [
    ...CAMPOS_ANIMAL.map((def): ColumnaPlanilla<Animal> => ({
      clave: def.clave,
      titulo: def.titulo,
      ancho: def.ancho,
      ayuda: def.ayuda,
      opciones: def.clave === 'lote' ? lotes : def.opciones,
      texto: (a) => def.texto(a),
      escribir: (t, a) => def.escribir(t, a) as Escritura<Animal>,
      revisar: (a) => (def.clave === 'eid' ? revisarIdentificacion(a) : null) ?? def.revisar?.(a, datos.hoy) ?? null,
      orden: def.orden,
      esTitulo: (t) => pareceTitulo(t, def),
      sugerencia: def.clave === 'funciones' ? (a) => textoFunciones(funcionesSugeridas(a)) : undefined,
      resaltarFinal: def.clave === 'eid' ? 4 : undefined,
    })),
    { clave: 'madre', titulo: 'Madre enlazada', ancho: 230, ayuda: 'Se calcula con la madre escrita (chip o lomo).', texto: (a) => madreDe(a) },
    { clave: 'baja', titulo: 'Baja (fecha · causa)', ancho: 230, ayuda: 'De la hoja MUERTES-VENTAS. En la 0.5 se da de baja desde la app.', texto: (a) => (a.estado === 'Activo' ? '' : [a.bajaFecha ? fmt(a.bajaFecha) + (a.bajaFechaAprox ? ' aprox.' : '') : '', a.bajaCausa].filter(Boolean).join(' · ') || a.baja) },
    { clave: 'alertas', titulo: 'Alertas', ancho: 280, ayuda: 'Se calculan solas y siguen hasta corregir la causa.', texto: (a) => (alertas.get(a.id) ?? []).join(' · ') },
  ], [lotes, datos.hoy, madreDe, alertas]);

  const marca = useCallback((a: Animal): MarcaFila => ({
    nuevo: !base.has(a.id),
    anulado: ed.anulados.has(a.id),
    pendientes: ed.cambios.has(a.id) ? new Set(Object.keys(ed.cambios.get(a.id)!)) : undefined,
    invalidos: ed.invalidos.get(a.id),
  }), [base, ed]);

  // ---------------------------------------------------------------- filtro de afuera
  const conProblemas = useCallback((a: Animal) => {
    if (ed.invalidos.has(a.id)) return true;
    if ((alertas.get(a.id) ?? []).length) return true;
    return columnas.some((c) => c.revisar?.(a));
  }, [ed.invalidos, alertas, columnas]);

  const { filtro, claveFiltro } = useMemo(() => {
    const encontrados = q.trim() ? new Set(buscar(q, filas).map((c) => c.animal.id)) : null;
    const usaContiene = encontrados !== null && encontrados.size === 0;
    const f = (a: Animal) => {
      if (encontrados && !(usaContiene ? contiene(q, a) : encontrados.has(a.id))) return false;
      if (mostrar === 'activos' && a.estado !== 'Activo' && base.has(a.id)) return false;
      if (mostrar === 'bajas' && a.estado === 'Activo') return false;
      if (mostrar === 'revisar' && !conProblemas(a)) return false;
      if (mostrar === 'cambios' && !(ed.cambios.has(a.id) || !base.has(a.id) || ed.anulados.has(a.id) || ed.invalidos.has(a.id))) return false;
      return true;
    };
    // clave vacía = sin filtros: la planilla muestra todas las filas en el orden de tu Excel
    return { filtro: f, claveFiltro: q.trim() + (mostrar === 'todos' ? '' : '|' + mostrar) };
  }, [q, mostrar, filas, base, ed, conProblemas]);

  // ---------------------------------------------------------------- escribir (desde la planilla)
  const escribir = useCallback((ops: Operacion[], nuevas: Animal[]) => {
    const r = aplicarTextos(ed, base, columnas, ops, nuevas);
    edicion.empujar(() => r.ed);
    return r.resumen;
  }, [ed, base, columnas, edicion]);

  const editar = useContext(EditorAnimal);
  const maxFila = useMemo(() => Math.max(0, ...datos.animales.map((a) => a.fila)), [datos.animales]);
  const crearFila = useCallback((): Animal => ({
    id: nuevoId(), importacionId: '', fila: 0, identificacion: '', eid: '', eid4: '', lomo: '', ternero: '', raza: 'Pendiente', mocho: false,
    grado: '', sexo: '', categoria: 'Por definir', funciones: [], lote: '', estado: 'Activo', rgn: '', rgd: '', la: '', tipoRegistro: '',
    numRegistro: '', resultadoAsocebu: '', areteA: '', madreEid: '', madreLid: '', madre: '', donante: '', padre: '', estadoRepro: '',
    fechaServicio: null, partoProbable: null, ultimoTrabajo: null, nacimiento: null, nota: '', baja: '', bajaFecha: null, bajaFechaAprox: false, bajaCausa: '', bajaDestino: '', bajaComprador: '', bajaPeso: null, bajaPrecio: null, pesoNacimiento: null, separadoMadre: false,
    alertasImportacion: [], origen: [],
  }), []);

  // ---------------------------------------------------------------- resumen de pendientes
  const pend = useMemo(() => {
    let celdas = 0;
    for (const c of ed.cambios.values()) celdas += Object.keys(c).length;
    let invalidas = 0;
    for (const m of ed.invalidos.values()) invalidas += m.size;
    const conError = filas.filter((a) => (ed.cambios.has(a.id) || !base.has(a.id)) && !ed.anulados.has(a.id) && columnas.some((c) => c.revisar?.(a)?.error)).length;
    return { celdas, animales: ed.cambios.size, nuevos: ed.nuevos.length, anulados: ed.anulados.size, invalidas, conError };
  }, [ed, filas, base, columnas]);
  const hay = hayPendientes(ed);

  async function guardar() {
    setGuardando(true);
    try {
      // las filas nuevas sin funciones toman las que corresponden por categoría y lote
      let fila = maxFila;
      const nuevos = ed.nuevos.map((a) => {
        fila += 1;
        const t = tipoRegistroDe(a);
        return {
          ...a, fila, identificacion: identificacionDe(a), tipoRegistro: t.tipo, numRegistro: t.num, madre: resolverMadre(a),
          funciones: a.funciones.length ? a.funciones : funcionesSugeridas(a),
        };
      });
      // la madre enlazada se recalcula cuando cambió la madre escrita; identificación y registro, siempre
      const cambios = new Map<string, Partial<Animal>>();
      for (const [id, c] of ed.cambios) {
        const b = base.get(id)!;
        const e = { ...b, ...c };
        const extra: Partial<Animal> = {};
        const ident = identificacionDe(e);
        if (ident !== b.identificacion) extra.identificacion = ident;
        const t = tipoRegistroDe(e);
        if (t.tipo !== b.tipoRegistro) extra.tipoRegistro = t.tipo;
        if (t.num !== b.numRegistro) extra.numRegistro = t.num;
        if ('madreEid' in c || 'madreLid' in c) extra.madre = resolverMadre(e);
        cambios.set(id, { ...c, ...extra });
      }
      const datosGuardar = cambiosParaGuardar(base, cambios, nuevos, ed.anulados, datos.hoy, {
        cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '',
      });
      const r = await api.guardarCambios(datosGuardar);
      // lo que no se pudo interpretar queda pendiente para corregirlo
      const quedan = ed.invalidos;
      await recargar();
      edicion.reiniciar();
      if (quedan.size) {
        edicion.empujar((x) => ({ ...x, invalidos: new Map([...quedan].filter(([id]) => base.has(id))) }));
      }
      setVersion((v) => v + 1);
      setAviso({
        ok: true,
        texto: `Guardado: ${num(r.cambiados)} animales con cambios, ${num(r.nuevos)} nuevos y ${num(r.anulados)} anulados. Cada cambio quedó registrado con su valor anterior.`,
      });
    } catch (err) {
      setAviso({ ok: false, texto: 'No se guardó nada (la base quedó como estaba): ' + api.textoError(err) });
    } finally {
      setGuardando(false);
      setDialogo(null);
    }
  }

  if (!datos.animales.length && !ed.nuevos.length) {
    return (
      <div className="pagina">
        <div className="tarjeta vacio">
          <h2>Todavía no hay animales</h2>
          <p className="muted" style={{ maxWidth: 560, margin: 0 }}>
            Puedes importar tu Excel (la app te muestra de qué columna toma cada dato antes de guardar) o empezar con la planilla vacía
            y pegar tus columnas copiadas de Excel.
          </p>
          <div className="fila">
            <button className="boton primario" onClick={() => ir('importar')}>Importar mi base de Excel</button>
            <button className="boton" onClick={() => edicion.empujar((x) => ({ ...x, nuevos: [...x.nuevos, crearFila()] }))}>Empezar con la planilla vacía</button>
          </div>
        </div>
      </div>
    );
  }

  const fichaAnimal = fichaId ? filas.find((a) => a.id === fichaId) ?? null : null;
  const eventosFicha = fichaAnimal ? datos.eventos.filter((e) => e.animalId === fichaAnimal.id) : [];
  const sanidadFicha = fichaAnimal ? datos.sanidad.filter((e) => e.animalId === fichaAnimal.id) : [];
  const trabajosFicha = fichaAnimal ? datos.trabajos.filter((e) => e.animalId === fichaAnimal.id) : [];
  const indiceTorosFicha = indiceToros(datos.toros);
  const selAnular = seleccion.filter((id) => !ed.anulados.has(id));
  const selRecuperar = seleccion.filter((id) => ed.anulados.has(id));

  const barra = (
    <>
      <div className="barra-planilla">
        <div className="buscador" style={{ maxWidth: 420 }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            value={q}
            onChange={(e) => setQ(e.currentTarget.value)}
            onKeyDown={(e) => { if (e.key === 'Escape') setQ(''); }}
            placeholder="Buscar: chip, últimos 4, lomo, N.º de ternero o registro"
            aria-label="Buscar animal"
          />
        </div>
        <select value={mostrar} onChange={(e) => setMostrar(e.currentTarget.value as Mostrar)} aria-label="Mostrar">
          <option value="todos">Todos (orden de tu Excel)</option>
          <option value="activos">Activos</option>
          <option value="bajas">Con baja</option>
          <option value="revisar">Con algo por revisar</option>
          <option value="cambios">Con cambios sin guardar</option>
        </select>
        <div className="separador" />
        <div className="grupo">
          <button className="boton chico" onClick={edicion.deshacer} disabled={!edicion.puedeDeshacer} title="Ctrl+Z">Deshacer</button>
          <button className="boton chico" onClick={edicion.rehacer} disabled={!edicion.puedeRehacer} title="Ctrl+Y">Rehacer</button>
          <button className="boton chico" onClick={() => edicion.empujar((x) => ({ ...x, nuevos: [...x.nuevos, crearFila()] }))}>Agregar fila</button>
          <button className="boton chico" onClick={() => setDialogo('pegar')} title="Pega columnas de Excel con sus títulos: cada fila se une con su animal por el chip, el N.º de ternero o el lomo">
            Pegar comparando con Excel…
          </button>
          {selRecuperar.length > 0 && (
            <button className="boton chico" onClick={() => edicion.empujar((x) => recuperarFilas(x, selRecuperar))}>No anular ({num(selRecuperar.length)})</button>
          )}
          <button className="boton chico" disabled={!selAnular.length} onClick={() => setDialogo('anular')}>
            Anular {selAnular.length > 1 ? `${num(selAnular.length)} filas` : 'fila'}
          </button>
          <button className="boton chico" disabled={!activa} onClick={() => setFichaId(fichaId === activa?.id ? null : activa?.id ?? null)}>
            {fichaId ? 'Cerrar ficha' : 'Ver ficha'}
          </button>
        </div>
        <span className="espacio" style={{ flex: 1 }} />
        {hay && (
          <span className="resumen-pend">
            <strong>Sin guardar:</strong>{' '}
            {[
              pend.celdas && `${num(pend.celdas)} ${pend.celdas === 1 ? 'dato' : 'datos'} en ${num(pend.animales)} ${pend.animales === 1 ? 'animal' : 'animales'}`,
              pend.nuevos && `${num(pend.nuevos)} ${pend.nuevos === 1 ? 'nuevo' : 'nuevos'}`,
              pend.anulados && `${num(pend.anulados)} para anular`,
              pend.invalidas && <span key="i" style={{ color: 'var(--rojo)' }}>{num(pend.invalidas)} en rojo</span>,
            ].filter(Boolean).reduce<ReactNode[]>((l, x, i) => (i ? [...l, ' · ', x] : [x]), [])}
          </span>
        )}
        <button className="boton chico" disabled={!hay || guardando} onClick={() => setDialogo('descartar')}>Descartar</button>
        <button className="boton primario chico" disabled={!hay || guardando} onClick={() => setDialogo('guardar')}>
          {guardando ? 'Guardando…' : 'Guardar cambios'}
        </button>
      </div>
      {ayuda && (
        <div className="ayuda-pegar fila" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span>
            Las columnas van en el mismo orden que tu INVENTARIO GENERAL: puedes copiar en Excel de <strong>EID a RAZA</strong> o
            de <strong>CATEGORIA a ESTADO REPRODUCTIVO</strong>, hacer clic en la primera celda de la columna aquí y pegar con Ctrl+V.
            Si copias también los títulos, la app revisa que cada columna caiga en su lugar. Nada se guarda hasta «Guardar cambios».
          </span>
          <button className="boton chico" onClick={() => { setAyuda(false); try { localStorage.setItem('ayuda-planilla', 'no'); } catch { /* sin almacenamiento */ } }}>Entendido</button>
        </div>
      )}
      {aviso && <div className={'aviso ' + (aviso.ok ? 'ok' : 'error')} onClick={() => setAviso(null)}>{aviso.texto}</div>}
    </>
  );

  return (
    <div className="animales">
      <div className="izquierda">
        <Planilla<Animal>
          filas={filas}
          columnas={columnas}
          marca={marca}
          filtroExterno={filtro}
          claveFiltroExterno={claveFiltro}
          version={version}
          crearFila={crearFila}
          escribir={escribir}
          deshacer={edicion.deshacer}
          rehacer={edicion.rehacer}
          alCambiarFilaActiva={(a) => { setActiva(a); if (fichaId && a) setFichaId(a.id); }}
          alAbrirFicha={(a) => setFichaId(a.id)}
          alEditar={editar ? (a) => editar(a.id) : undefined}
          alCambiarSeleccion={setSeleccion}
          esTituloConocido={esTituloConocido}
          barra={barra}
        />
      </div>
      {fichaAnimal && (
        <Ficha
          animal={fichaAnimal}
          alertas={alertas.get(fichaAnimal.id) ?? []}
          asocebu={datos.asocebu}
          importaciones={datos.importaciones}
          madre={madreDe(fichaAnimal)}
          pendiente={ed.cambios.has(fichaAnimal.id) || !base.has(fichaAnimal.id)}
          cerrar={() => setFichaId(null)}
          eventos={eventosFicha}
          toros={indiceTorosFicha}
          sanidad={sanidadFicha}
          productos={datos.productos}
          trabajos={trabajosFicha}
        />
      )}
      {dialogo === 'guardar' && (
        <div className="dialogo-fondo">
          <div className="dialogo">
            <h2>Guardar los cambios</h2>
            <ul>
              {pend.celdas > 0 && <li>{num(pend.celdas)} datos cambiados en {num(pend.animales)} animales.</li>}
              {pend.nuevos > 0 && <li>{num(pend.nuevos)} animales nuevos (los que no tengan funciones toman las que corresponden por categoría y lote).</li>}
              {pend.anulados > 0 && <li>{num(pend.anulados)} animales anulados: no se borran, dejan de verse y quedan en la base.</li>}
            </ul>
            {pend.invalidas > 0 && (
              <div className="aviso error">{num(pend.invalidas)} celdas en rojo no se entendieron: esas no se guardan y siguen marcadas para que las corrijas.</div>
            )}
            {pend.conError > 0 && (
              <div className="aviso atencion">{num(pend.conError)} animales tienen datos que no cuadran (por ejemplo, arete ASOCEBÚ en una raza que no es Girolando). Se guardan igual; puedes verlos con «Con algo por revisar».</div>
            )}
            <span className="suave">Antes de guardar no hace falta respaldo: cada cambio queda registrado con su valor anterior y el respaldo diario sigue.</span>
            <div className="fila" style={{ justifyContent: 'flex-end', gap: 8 }}>
              <button className="boton" onClick={() => setDialogo(null)} disabled={guardando}>Volver</button>
              <button className="boton primario" onClick={guardar} disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
            </div>
          </div>
        </div>
      )}
      {dialogo === 'pegar' && (
        <PegarConIdentificacion
          filas={filas.filter((a) => !ed.anulados.has(a.id))}
          columnas={columnas}
          crearFila={crearFila}
          cerrar={() => setDialogo(null)}
          aplicar={(ops, nuevas) => {
            const r = escribir(ops, nuevas);
            setMostrar('cambios');
            setQ('');
            setAviso({
              ok: r.errores === 0,
              texto: `Listo: ${num(r.cambiaron)} datos distintos a los de la app quedaron en amarillo` +
                (nuevas.length ? `, ${num(nuevas.length)} animales nuevos` : '') +
                (r.errores ? `, ${num(r.errores)} celdas en rojo por revisar` : '') +
                '. Ahora ves solo las filas con cambios. Revisa y toca «Guardar cambios», o «Descartar».',
            });
            setDialogo(null);
          }}
        />
      )}
      {dialogo === 'descartar' && (
        <div className="dialogo-fondo">
          <div className="dialogo">
            <h2>¿Descartar los cambios sin guardar?</h2>
            <p className="muted" style={{ margin: 0 }}>La planilla vuelve a como está en la base. Esto no se puede deshacer.</p>
            <div className="fila" style={{ justifyContent: 'flex-end', gap: 8 }}>
              <button className="boton" onClick={() => setDialogo(null)}>Volver</button>
              <button className="boton primario" onClick={() => { edicion.reiniciar(); setVersion((v) => v + 1); setDialogo(null); }}>Descartar</button>
            </div>
          </div>
        </div>
      )}
      {dialogo === 'anular' && (
        <div className="dialogo-fondo">
          <div className="dialogo">
            <h2>Anular {num(selAnular.length)} {selAnular.length === 1 ? 'animal' : 'animales'}</h2>
            <p className="muted" style={{ margin: 0 }}>
              Úsalo para filas creadas por error. Al guardar dejan de verse, pero no se borran: quedan en la base con el registro de quién y cuándo.
              Para un animal muerto o vendido, cambia su Estado.
            </p>
            <div className="fila" style={{ justifyContent: 'flex-end', gap: 8 }}>
              <button className="boton" onClick={() => setDialogo(null)}>Volver</button>
              <button className="boton primario" onClick={() => { edicion.empujar((x) => anularFilas(x, selAnular)); setDialogo(null); }}>Marcar para anular</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
