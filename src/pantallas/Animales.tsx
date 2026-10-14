import { useEffect, useMemo, useRef, useState } from 'react';
import { tipoAlerta } from '../../packages/reglas/src/alertas.ts';
import { buscar, contiene } from '../../packages/reglas/src/identificar.ts';
import type { Celda } from '../../packages/reglas/src/texto.ts';
import { esFechaCelda, fmt } from '../../packages/reglas/src/texto.ts';
import type { Datos, Pantalla } from '../App.tsx';
import type { Animal, RegistroAsocebuBD } from '../datos/tipos.ts';
import { num } from '../util.ts';

interface Props {
  datos: Datos;
  ir: (p: Pantalla, alerta?: string) => void;
  filtroAlertaInicial: string;
}

const PAGINA = 200;

export default function Animales({ datos, ir, filtroAlertaInicial }: Props) {
  const { animales, alertas } = datos;
  const [q, setQ] = useState('');
  const [estado, setEstado] = useState('Activo');
  const [lote, setLote] = useState('');
  const [raza, setRaza] = useState('');
  const [categoria, setCategoria] = useState('');
  const [alerta, setAlerta] = useState(filtroAlertaInicial);
  const [limite, setLimite] = useState(PAGINA);
  const [selId, setSelId] = useState<string | null>(null);
  const entrada = useRef<HTMLInputElement>(null);

  useEffect(() => {
    entrada.current?.focus();
  }, []);
  useEffect(() => {
    if (filtroAlertaInicial) setEstado('');
  }, [filtroAlertaInicial]);
  useEffect(() => setLimite(PAGINA), [q, estado, lote, raza, categoria, alerta]);

  const opciones = useMemo(() => {
    const u = (f: (a: Animal) => string) => [...new Set(animales.map(f).filter((x) => x))].sort((a, b) => a.localeCompare(b, 'es'));
    const tipos = new Set<string>();
    for (const l of alertas.values()) for (const t of l) tipos.add(tipoAlerta(t));
    return { lotes: u((a) => a.lote), razas: u((a) => a.raza), categorias: u((a) => a.categoria), alertas: [...tipos].sort() };
  }, [animales, alertas]);

  const { lista, porMotivo } = useMemo(() => {
    let base: Animal[] = animales;
    const porMotivo = new Map<string, string>();
    if (q.trim()) {
      const exactas = buscar(q, animales);
      if (exactas.length) {
        base = exactas.map((c) => c.animal);
        for (const c of exactas) porMotivo.set(c.animal.id, c.por);
      } else {
        base = animales.filter((a) => contiene(q, a));
      }
    }
    const lista = base.filter((a) => {
      if (estado === 'Activo' && a.estado !== 'Activo') return false;
      if (estado === 'Baja' && a.estado === 'Activo') return false;
      if (lote && a.lote !== lote) return false;
      if (raza && a.raza !== raza) return false;
      if (categoria && a.categoria !== categoria) return false;
      if (alerta) {
        const l = alertas.get(a.id) ?? [];
        if (alerta === '*' ? !l.length : !l.some((t) => tipoAlerta(t) === alerta)) return false;
      }
      return true;
    });
    return { lista, porMotivo };
  }, [animales, alertas, q, estado, lote, raza, categoria, alerta]);

  const sel = useMemo(() => animales.find((a) => a.id === selId) ?? null, [animales, selId]);

  if (!animales.length) {
    return (
      <div className="pagina">
        <div className="tarjeta vacio">
          <h2>Todavía no hay animales</h2>
          <button className="boton primario" onClick={() => ir('importar')}>Importar mi base de Excel</button>
        </div>
      </div>
    );
  }

  const hayFiltros = q || estado !== 'Activo' || lote || raza || categoria || alerta;
  return (
    <div className="animales">
      <div className="izquierda">
        <div className="barra-busqueda">
          <div className="buscador">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              ref={entrada}
              value={q}
              onChange={(e) => setQ(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && lista.length >= 1) setSelId(lista[0].id);
                if (e.key === 'Escape') setQ('');
              }}
              placeholder="Chip, últimos 4, lomo, N.º de ternero o registro"
              aria-label="Buscar animal"
            />
          </div>
          <select value={estado} onChange={(e) => setEstado(e.currentTarget.value)} aria-label="Estado">
            <option value="Activo">Activos</option>
            <option value="Baja">Con baja</option>
            <option value="">Todos</option>
          </select>
          <select value={lote} onChange={(e) => setLote(e.currentTarget.value)} aria-label="Lote">
            <option value="">Todos los lotes</option>
            {opciones.lotes.map((x) => <option key={x}>{x}</option>)}
          </select>
          <select value={raza} onChange={(e) => setRaza(e.currentTarget.value)} aria-label="Raza">
            <option value="">Todas las razas</option>
            {opciones.razas.map((x) => <option key={x}>{x}</option>)}
          </select>
          <select value={categoria} onChange={(e) => setCategoria(e.currentTarget.value)} aria-label="Categoría">
            <option value="">Todas las categorías</option>
            {opciones.categorias.map((x) => <option key={x}>{x}</option>)}
          </select>
          <select value={alerta} onChange={(e) => setAlerta(e.currentTarget.value)} aria-label="Alertas">
            <option value="">Con o sin alertas</option>
            <option value="*">Solo con alertas</option>
            {opciones.alertas.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        </div>
        <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="muted">
            {num(lista.length)} {lista.length === 1 ? 'animal' : 'animales'}
            {q.trim() && porMotivo.size > 1 && ' · hay varios con ese dato: elige el correcto'}
          </span>
          {hayFiltros && (
            <button
              className="boton chico"
              onClick={() => { setQ(''); setEstado('Activo'); setLote(''); setRaza(''); setCategoria(''); setAlerta(''); }}
            >
              Quitar filtros
            </button>
          )}
        </div>
        <div className="tabla-caja">
          <table className="tabla">
            <thead>
              <tr>
                <th>Identificación</th>
                <th>N.º ternero</th>
                <th>Lomo</th>
                <th>Raza</th>
                <th>Sexo</th>
                <th>Categoría</th>
                <th>Lote</th>
                <th>Funciones</th>
                <th>Estado</th>
                <th>Alertas</th>
              </tr>
            </thead>
            <tbody>
              {lista.slice(0, limite).map((a) => {
                const al = alertas.get(a.id) ?? [];
                const por = porMotivo.get(a.id);
                return (
                  <tr key={a.id} className={a.id === selId ? 'sel' : ''} onClick={() => setSelId(a.id)}>
                    <td className="ident">
                      {a.identificacion}
                      {por && <> <span className="pill por">por {por}</span></>}
                    </td>
                    <td>{a.ternero}</td>
                    <td>{a.lomo}</td>
                    <td>{a.raza}{a.grado ? ` ${a.grado}` : ''}</td>
                    <td>{a.sexo}</td>
                    <td>{a.categoria}</td>
                    <td>{a.lote}</td>
                    <td>{a.funciones.map((f) => <span key={f} className="pill">{f}</span>)}</td>
                    <td><span className={'etiqueta-estado ' + (a.estado === 'Activo' ? 'activo' : 'baja')}>{a.estado}</span></td>
                    <td>{al.length > 0 && <span className="n-alertas" title={al.join('\n')}>{al.length}</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {lista.length > limite && (
            <div className="mas">
              <button className="boton" onClick={() => setLimite(limite + PAGINA)}>
                Mostrar {num(Math.min(PAGINA, lista.length - limite))} más (de {num(lista.length - limite)})
              </button>
            </div>
          )}
          {lista.length === 0 && <div className="vacio">Ningún animal coincide.</div>}
        </div>
      </div>
      {sel && <Ficha animal={sel} datos={datos} cerrar={() => setSelId(null)} />}
    </div>
  );
}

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

function Ficha({ animal: a, datos, cerrar }: { animal: Animal; datos: Datos; cerrar: () => void }) {
  const al = datos.alertas.get(a.id) ?? [];
  const regs: RegistroAsocebuBD[] = datos.asocebu.filter((r) => r.animalId === a.id);
  const imp = datos.importaciones.find((i) => i.id === a.importacionId);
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
        </div>
      </div>
      <div className="cuerpo">
        {al.length > 0 && (
          <section>
            <h3>Alertas</h3>
            <div className="alertas-ficha">{al.map((t) => <div key={t}>{t}</div>)}</div>
          </section>
        )}
        <section>
          <h3>Identificación</h3>
          <dl className="campos">
            <Campo k="Chip" v={a.eid} />
            <Campo k="Arete (chip perdido)" v={a.eid4 ? `…${a.eid4}` : ''} />
            <Campo k="Lomo (LID)" v={a.lomo} />
            <Campo k="N.º de ternero" v={a.ternero} />
            <Campo k="Registro" v={a.numRegistro ? `${a.numRegistro} (${a.tipoRegistro})` : a.tipoRegistro} />
            <Campo k="Arete ASOCEBÚ" v={a.areteA} />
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
            <Campo k="Madre" v={a.madre || 'Sin madre enlazada'} />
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
      </div>
    </aside>
  );
}
