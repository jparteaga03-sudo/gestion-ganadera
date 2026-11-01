// Piezas comunes de SANIDAD: índice de animales, productos y eventos; la hoja de vida sanitaria (también va en la ficha
// del animal) y la lista de «¿Cuándo volver a aplicar?».
import { useState } from 'react';
import type { EdadCepa19, EventoSanidadResumen, Retiro } from '../../../packages/reglas/src/sanidad.ts';
import { CLAVE_PRUEBA_BRUCELOSIS, CLAVE_VACUNA_BRUCELOSIS, OPCIONES_REPETIR, edadCepa19, edadMeses, retirosVigentes, textoRepetir } from '../../../packages/reglas/src/sanidad.ts';
import { diasEntre, fmt } from '../../../packages/reglas/src/texto.ts';
import * as api from '../../datos/api.ts';
import { dejarPintar, descargaEmpieza, descargaFallo } from '../../componentes/avisoDescarga.ts';
import { normTitulo } from '../../../packages/reglas/src/columnas.ts';
import type { Datos } from '../../App.tsx';
import { conBaja } from '../../datos/identidad.ts';
import type { Animal, EventoSanidad, ProductoSanitario } from '../../datos/tipos.ts';

export interface IndiceSanidad {
  porId: Map<string, Animal>;
  prodPorId: Map<string, ProductoSanitario>;
  /** Eventos con lo mínimo para los resúmenes (el producto es su id en la base). */
  resumen: (EventoSanidadResumen & { e: EventoSanidad })[];
  porAnimal: Map<string, EventoSanidad[]>;
  /** Nombre del producto (el de hoy en Productos; si no, el que tenía ese día). */
  nombre: (productoId: string, deRespaldo?: string) => string;
  clave: (productoId: string) => string;
  /** Sigue en el hato: existe y no tiene baja. */
  esActual: (animalId: string) => boolean;
}

export function indiceSanidad(datos: Datos): IndiceSanidad {
  const porId = new Map(datos.animales.map((a) => [a.id, a]));
  const prodPorId = new Map(datos.productos.map((p) => [p.id, p]));
  const porAnimal = new Map<string, EventoSanidad[]>();
  for (const e of datos.sanidad) porAnimal.set(e.animalId, [...(porAnimal.get(e.animalId) ?? []), e]);
  return {
    porId, prodPorId, porAnimal,
    resumen: datos.sanidad.map((e) => ({
      id: e.id, animal: e.animalId, fecha: e.fecha, fechaAprox: e.fechaAprox, tipo: e.tipo, producto: e.productoId || e.producto, trabajo: e.trabajo,
      resultado: e.resultado, repetirDias: e.repetirDias, e,
    })),
    nombre: (id, r = '') => prodPorId.get(id)?.nombre ?? (r || id),
    clave: (id) => prodPorId.get(id)?.clave ?? '',
    esActual: (id) => { const a = porId.get(id); return !!a && !conBaja(a); },
  };
}

export const TIPO_EVENTO: Record<string, string> = { aplicacion: 'Aplicación', tratamiento: 'Tratamiento', prueba: 'Prueba' };

/** Lote aislado de las positivas a brucelosis («LOTE BRUCELOSIS (+)»). */
export const esLoteAislado = (lote: string) => /BRUCEL|AISLAD/.test(normTitulo(lote));
/** En ordeño: función Ordeño (al importar, el lote LECHERIA; se corrige con el lápiz). */
export const enOrdeno = (a: Animal | undefined) => !!a && a.funciones.includes('Ordeño');
export const esVacunaBrucelosis = (ix: IndiceSanidad, e: EventoSanidad) => ix.clave(e.productoId) === CLAVE_VACUNA_BRUCELOSIS;
export const esPruebaBrucelosis = (ix: IndiceSanidad, e: EventoSanidad) => e.tipo === 'prueba' && (ix.clave(e.productoId) === CLAVE_PRUEBA_BRUCELOSIS || /BRUCEL/i.test(e.producto));

export const fechaTxt = (f: string | null, aprox: boolean) => (f ? fmt(f) + (aprox ? ' aprox.' : '') : 'sin fecha');

const claseSan = (e: EventoSanidad) =>
  e.tipo === 'prueba' ? (e.resultado === 'Positivo' ? 'ev-vacia' : e.resultado === 'Negativo' ? 'ev-san-negativo' : 'ev-san-prueba')
    : e.tipo === 'tratamiento' ? 'ev-san-tratamiento' : 'ev-san-aplicacion';

/** Hoja de vida sanitaria de un animal: lo más nuevo arriba. */
export function HojaSanitaria({ eventos, nombre }: { eventos: EventoSanidad[]; nombre: (id: string, r?: string) => string }) {
  const lista = [...eventos].sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? '') || a.producto.localeCompare(b.producto));
  if (!lista.length) return <p className="muted" style={{ margin: 0 }}>Sin vacunas, tratamientos ni pruebas anotadas.</p>;
  return (
    <ol className="linea-tiempo">
      {lista.map((e) => (
        <li key={e.id} className={claseSan(e)}>
          <span className="lt-fecha">
            {e.fecha ? fmt(e.fecha) : 'sin fecha'}
            {e.fechaAprox && <small title="El Excel no tenía la fecha exacta: se calculó"> aprox.</small>}
          </span>
          <span className="lt-punto" aria-hidden="true" />
          <div className="lt-texto">
            <div>
              <span className="lt-tipo">{TIPO_EVENTO[e.tipo] ?? e.tipo}</span> <strong>{nombre(e.productoId, e.producto)}</strong>
              {e.resultado && <> · <strong>{e.resultado}</strong></>}
              {e.motivo && <> · {e.motivo}</>}
            </div>
            {e.trabajo && <div className="suave">{e.trabajo}{e.repetirDias !== null ? ` · Volver a aplicar: ${textoRepetir(e.repetirDias).toLowerCase()}` : ''}</div>}
            {e.detalle && <div className="muted">{e.detalle}</div>}
            <div className="lt-origen">{e.origen}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}

/**
 * «¿Cuándo volver a aplicar?»: sin recordatorio, una sola vez o a los N días (con «Otro…» para escribir los días).
 * `valor`: null = sin recordatorio; -1 = una sola vez.
 */
export function ElegirRepetir({ valor, cambiar, disabled = false, etiqueta = '¿Cuándo volver a aplicar?' }: {
  valor: number | null; cambiar: (v: number | null) => void; disabled?: boolean; etiqueta?: string;
}) {
  const conocido = OPCIONES_REPETIR.some((o) => o[0] === valor);
  const [otro, setOtro] = useState(!conocido);
  const [dias, setDias] = useState(conocido || valor === null ? '' : String(valor));
  const v = otro ? 'otro' : valor === null ? '' : String(valor);
  // los días escritos a mano se guardan al salir del cuadro o con Enter (no con cada número)
  const listo = () => {
    const n = Math.round(Number(dias));
    if (n > 0 && n !== valor) cambiar(n);
  };
  return (
    <span className="elegir-repetir">
      <select
        value={v} disabled={disabled} aria-label={etiqueta}
        onChange={(ev) => {
          const x = ev.currentTarget.value;
          if (x === 'otro') { setOtro(true); return; }
          setOtro(false);
          cambiar(x === '' ? null : Number(x));
        }}
      >
        {OPCIONES_REPETIR.map(([d, t]) => <option key={String(d)} value={d === null ? '' : String(d)}>{t}</option>)}
        <option value="otro">Otro: escribir los días…</option>
      </select>
      {otro && (
        <input
          type="number" min={1} max={3650} value={dias} placeholder="días" disabled={disabled} aria-label="Días para volver a aplicar"
          onChange={(ev) => setDias(ev.currentTarget.value)}
          onBlur={() => listo()}
          onKeyDown={(ev) => { if (ev.key === 'Enter') listo(); }}
        />
      )}
    </span>
  );
}

/** «hoy», «hace 3 días», «en 12 días». */
export function relativo(f: string | null, hoy: string): string {
  if (!f) return '';
  const d = diasEntre(hoy, f);
  if (d === 0) return 'hoy';
  if (d > 0) return d === 1 ? 'mañana' : `en ${d} días`;
  return d === -1 ? 'ayer' : `hace ${-d} días`;
}

export interface TerneraCepa19 {
  a: Animal;
  edad: EdadCepa19;
  meses: number | null;
}

/** Terneras (lactantes y destetes hembra, en el hato) sin la vacuna de brucelosis cepa 19, con su edad. */
export function ternerasSinCepa19(animales: Animal[], ix: IndiceSanidad, hoy: string): { sin: TerneraCepa19[]; vacunadas: number } {
  const vacunadas = new Set(ix.resumen.filter((r) => esVacunaBrucelosis(ix, r.e)).map((r) => r.animal));
  const terneras = animales.filter((a) => a.sexo === 'Hembra' && (a.categoria === 'Lactante' || a.categoria === 'Destete') && !conBaja(a));
  return {
    sin: terneras.filter((a) => !vacunadas.has(a.id)).map((a) => ({ a, edad: edadCepa19(a.nacimiento, hoy), meses: a.nacimiento ? edadMeses(a.nacimiento, hoy) : null })),
    vacunadas: terneras.filter((a) => vacunadas.has(a.id)).length,
  };
}

/** Retiros de leche y carne vigentes hoy de los animales que siguen en el hato. */
export function retirosHoy(ix: IndiceSanidad, hoy: string): Retiro[] {
  return retirosVigentes(ix.resumen, (id) => {
    const p = ix.prodPorId.get(id);
    return p ? { leche: p.retiroLeche, carne: p.retiroCarne } : undefined;
  }, hoy).filter((r) => ix.esActual(r.animal));
}

/** Botón que arma un Excel y lo guarda en Descargas (en el navegador, lo descarga). */
export function BotonExcel({ texto = 'Descargar Excel', armar }: { texto?: string; armar: () => { nombre: string; datos: Uint8Array } }) {
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [g, setG] = useState(false);
  async function bajar() {
    setG(true);
    setMsg(null);
    try {
      // v0.9.22: el aviso animado sale antes de armar el Excel (uno grande tarda unos segundos)
      descargaEmpieza('archivo.xlsx');
      await dejarPintar();
      const x = armar();
      const ruta = await api.guardarExcel(x.nombre, x.datos);
      setMsg({ ok: true, t: 'Excel guardado: ' + ruta });
    } catch (err) {
      setMsg({ ok: false, t: 'No se pudo guardar el Excel: ' + api.textoError(err) });
      descargaFallo(api.textoError(err));
    } finally {
      setG(false);
    }
  }
  return (
    <span className="boton-excel">
      <button className="boton chico" onClick={bajar} disabled={g}>{g ? 'Armando el Excel…' : texto}</button>
      {msg && <span className={msg.ok ? 'ruta' : 'error-txt'}>{msg.t}</span>}
    </span>
  );
}
