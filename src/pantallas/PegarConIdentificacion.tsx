// Pegar columnas de Excel con su fila de títulos: cada fila se une con su animal por el chip,
// el N.º de ternero o el lomo. Lo que difiere de la app queda en amarillo para revisarlo antes de guardar.
import { useMemo, useState } from 'react';
import { reconocerColumnasPegadas, unirFilas } from '../../packages/reglas/src/pegado.ts';
import { leerTSV } from '../../packages/reglas/src/tsv.ts';
import type { Animal } from '../datos/tipos.ts';
import type { ColumnaPlanilla, Operacion } from '../planilla/edicion.ts';
import { num } from '../util.ts';

interface Props {
  filas: Animal[];
  columnas: ColumnaPlanilla<Animal>[];
  crearFila: () => Animal;
  aplicar: (ops: Operacion[], nuevas: Animal[]) => void;
  cerrar: () => void;
}

export default function PegarConIdentificacion({ filas, columnas, crearFila, aplicar, cerrar }: Props) {
  const [tabla, setTabla] = useState<string[][] | null>(null);
  const [destinos, setDestinos] = useState<(string | null)[]>([]);
  const [vaciasBorran, setVaciasBorran] = useState(false);
  const [agregarNuevos, setAgregarNuevos] = useState(false);
  const editables = columnas.filter((c) => c.escribir);

  const recibir = (texto: string) => {
    const t = leerTSV(texto);
    if (t.length < 2) {
      setTabla([]);
      return;
    }
    setTabla(t);
    setDestinos(reconocerColumnasPegadas(t[0], editables.map((c) => ({ clave: c.clave, titulo: c.titulo }))));
  };

  const datos = useMemo(() => (tabla ? tabla.slice(1) : []), [tabla]);
  const unidas = useMemo(() => unirFilas(datos, destinos, filas), [datos, destinos, filas]);
  const identifica = destinos.some((d) => d === 'eid' || d === 'ternero' || d === 'lomo' || d === 'eid4');
  const enc = unidas.filter((u) => u.animal);
  const noEnc = unidas.filter((u) => !u.animal && u.candidatos === 0);
  const varios = unidas.filter((u) => !u.animal && u.candidatos > 1);
  const porMotivo = enc.reduce<Record<string, number>>((o, u) => ((o[u.por] = (o[u.por] ?? 0) + 1), o), {});
  const repetidos = useMemo(() => {
    const c = new Map<string, number>();
    for (const u of enc) c.set(u.animal!.id, (c.get(u.animal!.id) ?? 0) + 1);
    return [...c.values()].filter((n) => n > 1).length;
  }, [enc]);
  const usadas = destinos.filter(Boolean).length;

  function confirmar() {
    const ops: Operacion[] = [];
    const nuevas: Animal[] = [];
    const escribirFila = (id: string, f: string[]) => {
      destinos.forEach((d, j) => {
        if (!d) return;
        const v = f[j] ?? '';
        if (!v.trim() && !vaciasBorran) return;
        ops.push({ id, clave: d, texto: v });
      });
    };
    for (const u of enc) escribirFila(u.animal!.id, datos[u.indice]);
    if (agregarNuevos) {
      for (const u of noEnc) {
        const a = crearFila();
        nuevas.push(a);
        escribirFila(a.id, datos[u.indice]);
      }
    }
    aplicar(ops, nuevas);
  }

  return (
    <div className="dialogo-fondo">
      <div className="dialogo" style={{ width: 'min(860px, 100%)', maxHeight: '90vh', overflow: 'auto' }}>
        <h2>Pegar comparando con Excel</h2>
        {!tabla?.length ? (
          <>
            <ol className="pasos" style={{ color: 'var(--texto-2)' }}>
              <li>En tu Excel, selecciona las columnas que quieras <strong>incluyendo la fila de títulos</strong> (EID, RAZA, GENERO…). Pueden ser todas.</li>
              <li>Tiene que ir al menos una columna para reconocer al animal: EID, LID o TERNERO N°.</li>
              <li>Copia (Ctrl+C), haz clic en el cuadro de abajo y pega (Ctrl+V).</li>
            </ol>
            <textarea
              autoFocus
              className="zona-pegado"
              placeholder="Haz clic aquí y pega con Ctrl+V"
              value=""
              onChange={() => undefined}
              onPaste={(e) => { e.preventDefault(); recibir(e.clipboardData.getData('text/plain')); }}
            />
            {tabla && <div className="aviso error">Lo pegado tiene una sola fila: copia también la fila de títulos y al menos una fila de datos.</div>}
            <span className="suave">Cada fila se une con su animal por el chip, el N.º de ternero (con la raza si se repite) o el lomo; no importa el orden ni los filtros de tu Excel. Nada se guarda todavía.</span>
          </>
        ) : (
          <>
            <div>
              <h3 style={{ marginBottom: 8 }}>Columnas pegadas ({num(destinos.length)})</h3>
              <div className="columnas-pegadas">
                {tabla[0].map((t, j) => (
                  <label key={j} className={destinos[j] ? 'usada' : ''}>
                    <span className="titulo-excel" title={t}>{t.replace(/\s+/g, ' ') || `(columna ${j + 1} sin título)`}</span>
                    <select
                      value={destinos[j] ?? ''}
                      onChange={(e) => {
                        const v = e.currentTarget.value || null;
                        setDestinos(destinos.map((d, i) => (i === j ? v : v && d === v ? null : d)));
                      }}
                    >
                      <option value="">No usar</option>
                      {editables.map((c) => <option key={c.clave} value={c.clave}>{c.titulo}</option>)}
                    </select>
                  </label>
                ))}
              </div>
            </div>
            {!identifica ? (
              <div className="aviso error">Falta una columna para reconocer a los animales: EID, LID o TERNERO N° (elígela arriba si no se reconoció).</div>
            ) : (
              <div className="aviso info">
                <strong>{num(datos.filter((f) => f.some((x) => x.trim())).length)} filas pegadas · {num(usadas)} columnas se usan</strong>
                <span>
                  {num(enc.length)} se unieron con su animal ({Object.entries(porMotivo).map(([k, n]) => `${num(n)} por ${k}`).join(', ')})
                  {noEnc.length > 0 && ` · ${num(noEnc.length)} no están en la app`}
                  {varios.length > 0 && ` · ${num(varios.length)} coinciden con varios animales y no se tocan`}
                </span>
                {repetidos > 0 && <span>Ojo: {num(repetidos)} animales aparecen en más de una fila; vale la última.</span>}
              </div>
            )}
            {(noEnc.length > 0 || varios.length > 0) && (
              <details>
                <summary className="muted" style={{ cursor: 'pointer' }}>Ver las filas que no se unieron</summary>
                <ul style={{ fontSize: 13, color: 'var(--texto-2)' }}>
                  {[...varios, ...noEnc].slice(0, 40).map((u) => (
                    <li key={u.indice}>Fila {u.indice + 2} de lo pegado · {u.dato}: {u.candidatos > 1 ? `${u.candidatos} animales posibles` : 'no está en la app'}</li>
                  ))}
                  {varios.length + noEnc.length > 40 && <li>… y {num(varios.length + noEnc.length - 40)} más</li>}
                </ul>
              </details>
            )}
            <label className="fila" style={{ gap: 8, alignItems: 'center' }}>
              <input type="checkbox" checked={vaciasBorran} onChange={(e) => setVaciasBorran(e.currentTarget.checked)} />
              <span>Las celdas vacías de Excel también borran el dato en la app <span className="suave">(si no, se dejan como están)</span></span>
            </label>
            {noEnc.length > 0 && (
              <label className="fila" style={{ gap: 8, alignItems: 'center' }}>
                <input type="checkbox" checked={agregarNuevos} onChange={(e) => setAgregarNuevos(e.currentTarget.checked)} />
                <span>Agregar como animales nuevos los {num(noEnc.length)} que no están en la app</span>
              </label>
            )}
            <div className="fila" style={{ justifyContent: 'space-between', gap: 8 }}>
              <button className="boton" onClick={() => setTabla(null)}>Pegar otra vez</button>
              <div className="fila" style={{ gap: 8 }}>
                <button className="boton" onClick={cerrar}>Cancelar</button>
                <button className="boton primario" disabled={!identifica || !usadas || (!enc.length && !(agregarNuevos && noEnc.length))} onClick={confirmar}>
                  Comparar y dejar en amarillo lo distinto
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
