import type { Celda } from '../../packages/reglas/src/texto.ts';
import { esFechaCelda, fmt } from '../../packages/reglas/src/texto.ts';
import type { Animal, Importacion, RegistroAsocebuBD } from '../datos/tipos.ts';

function Campo({ k, v }: { k: string; v: string | null | undefined }) {
  if (!v) return null;
  return (
    <>
      <dt>{k}</dt>
      <dd>{v}</dd>
    </>
  );
}

function textoCelda(v: Celda): string {
  if (v === null || v === undefined) return '';
  if (esFechaCelda(v)) return fmt(v.f);
  return String(v);
}

interface Props {
  animal: Animal;
  alertas: string[];
  asocebu: RegistroAsocebuBD[];
  importaciones: Importacion[];
  madre: string;
  pendiente: boolean;
  cerrar: () => void;
}

export default function Ficha({ animal: a, alertas, asocebu, importaciones, madre, pendiente, cerrar }: Props) {
  const regs = asocebu.filter((r) => r.animalId === a.id);
  const imp = importaciones.find((i) => i.id === a.importacionId);
  const titulos = imp?.encabezados.titulos ?? [];
  const origen = a.origen
    .map((v, i) => [(titulos[i] || `Columna ${i + 1}`).replace(/\s+/g, ' '), textoCelda(v)] as const)
    .filter(([, v]) => v !== '');
  return (
    <aside className="ficha" aria-label="Ficha del animal">
      <div className="encabezado">
        <div className="arriba">
          <div>
            <h2>{a.identificacion}</h2>
            <span className="muted">
              {[a.raza + (a.grado ? ` ${a.grado}` : ''), a.sexo, a.categoria].filter((x) => x).join(' · ')}
            </span>
          </div>
          <button className="cerrar" onClick={cerrar} aria-label="Cerrar ficha">×</button>
        </div>
        <div>
          <span className={'etiqueta-estado ' + (a.estado === 'Activo' ? 'activo' : 'baja')}>{a.estado}</span>{' '}
          {a.funciones.map((f) => <span key={f} className="pill">{f}</span>)}
          {pendiente && <span className="pill" style={{ background: '#fff6d6', color: '#6b4705' }}>cambios sin guardar</span>}
        </div>
      </div>
      <div className="cuerpo">
        {alertas.length > 0 && (
          <section>
            <h3>Alertas</h3>
            <div className="alertas-ficha">{alertas.map((t) => <div key={t}>{t}</div>)}</div>
          </section>
        )}
        <section>
          <h3>Identificación</h3>
          <dl className="campos">
            <Campo k="Chip (EID)" v={a.eid} />
            <Campo k="Arete chip perdido" v={a.eid4 ? `…${a.eid4}` : ''} />
            <Campo k="Lomo (LID)" v={a.lomo} />
            <Campo k="N.º de ternero" v={a.ternero} />
          </dl>
        </section>
        <section>
          <h3>Registros</h3>
          <dl className="campos">
            <Campo k="RGN" v={a.rgn || '—'} />
            <Campo k="RGD" v={a.rgd || '—'} />
            <Campo k="Registro L.A." v={a.la || '—'} />
            <Campo k="Arete ASOCEBÚ" v={a.areteA || (a.raza === 'Girolando' ? '—' : '')} />
            <Campo k="Resultado ASOCEBÚ" v={a.resultadoAsocebu} />
          </dl>
        </section>
        <section>
          <h3>Datos</h3>
          <dl className="campos">
            <Campo k="Raza" v={a.raza + (a.mocho ? ' (mocho)' : '')} />
            <Campo k="Grado de sangre" v={a.grado} />
            <Campo k="Sexo" v={a.sexo} />
            <Campo k="Categoría" v={a.categoria} />
            <Campo k="Lote" v={a.lote} />
            <Campo k="Nacimiento" v={fmt(a.nacimiento)} />
            <Campo k="Último trabajo" v={fmt(a.ultimoTrabajo)} />
            <Campo k="Nota" v={a.nota} />
            <Campo k="Baja" v={a.baja} />
          </dl>
        </section>
        <section>
          <h3>Genealogía</h3>
          <dl className="campos">
            <Campo k="Madre (escrita)" v={[a.madreEid && `chip ${a.madreEid}`, a.madreLid && `lomo ${a.madreLid}`].filter(Boolean).join(' · ')} />
            <Campo k="Madre enlazada" v={madre || 'Sin madre enlazada'} />
            <Campo k="Madre donante" v={a.donante} />
            <Campo k="Padre" v={a.padre} />
          </dl>
        </section>
        {(a.estadoRepro || a.fechaServicio || a.partoProbable) && (
          <section>
            <h3>Reproducción</h3>
            <dl className="campos">
              <Campo k="Estado" v={a.estadoRepro} />
              <Campo k="Servicio" v={fmt(a.fechaServicio)} />
              <Campo k="Parto probable" v={fmt(a.partoProbable)} />
            </dl>
          </section>
        )}
        {regs.map((r) => (
          <section key={r.id}>
            <h3>Registro ASOCEBÚ · {r.hoja}, fila {r.fila}</h3>
            <dl className="campos">
              <Campo k="Registro" v={r.registro} />
              <Campo k="Arete" v={r.arete} />
              <Campo k="Evaluación" v={r.evaluacion || r.estado} />
              <Campo k="Proporción" v={r.proporcion} />
              <Campo k="Estado del registro" v={r.estadoRegistro} />
              <Campo k="Fecha de registro" v={fmt(r.fechaRegistro)} />
              <Campo k="Padre" v={r.padre} />
              <Campo k="Madre" v={r.madre} />
              <Campo k="Receptora" v={r.receptora} />
              <Campo k="FIV" v={r.fiv} />
              <Campo k="Cambios al importar" v={r.cambios.join(' · ')} />
            </dl>
          </section>
        ))}
        {origen.length > 0 && (
          <section className="origen">
            <details>
              <summary className="muted" style={{ cursor: 'pointer' }}>Datos originales de tu Excel (fila {a.fila})</summary>
              <table>
                <tbody>
                  {origen.map(([k, v], i) => (
                    <tr key={i}><td>{k}</td><td>{v}</td></tr>
                  ))}
                </tbody>
              </table>
            </details>
          </section>
        )}
      </div>
    </aside>
  );
}
