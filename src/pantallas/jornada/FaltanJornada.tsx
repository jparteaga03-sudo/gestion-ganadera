// QUIÉNES FALTAN en una jornada (v0.9.22, IMG_85): la tabla por tropa sin números negativos (en lista, vinieron de la
// lista, vinieron sin estar en la lista, faltan) y la lista de los que faltan, a la vista: los de la lista y los de las
// otras tropas que también vinieron ese día. De cada uno, la última vez que pasó por la manga, en qué trabajo, hace
// cuántos días y cuántas veces seguidas faltó. Para la ganadería extensiva: «Sin venir hace más de N días» y dejar el
// aviso «Paradero por confirmar» para cuando aparezca en la manga (sale arriba de su ficha).
import { useMemo, useState } from 'react';
import type { CambioTropa } from '../../../packages/reglas/src/asistencias.ts';
import { faltasDeJornada, faltasSeguidas, textoHace, tropaEnFecha } from '../../../packages/reglas/src/asistencias.ts';
import type { AnimalJornada, Jornada } from '../../../packages/reglas/src/jornada.ts';
import { diasEntre, fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { excelHojas, usePresencias } from '../../datos/asistencias.ts';
import { fecha as fechaExcel } from '../../datos/exportar.ts';
import { nombreArchivo } from '../../datos/exportarSanidad.ts';
import { nuevoId } from '../../datos/convertir.ts';
import type { Animal } from '../../datos/tipos.ts';
import { num } from '../../util.ts';
import TablaDatos from '../../componentes/TablaDatos.tsx';
import { ChipAnimal, coincideAnimal, textoAnimal } from '../Identidad.tsx';
import { Buscador } from '../repro/comun.tsx';
import { BotonExcel } from '../sanidad/comun.tsx';
import { recargarAlertasManga, useAlertasManga } from './AlertasManga.tsx';

export const PARADERO = 'Paradero por confirmar';

interface Props {
  datos: Datos;
  j: Jornada;
  /** Los animales con la tropa que tenían el día de la jornada. */
  animalesDia: Animal[];
  cambios: CambioTropa[];
}

interface FilaFalta {
  a: Animal;
  tropa: string;
  deLaLista: boolean;
  ultima: string | null;
  trabajo: string;
  dias: number | null;
  seguidas: number;
}

type Ver = 'lista' | 'otras' | 'todos';

export default function FaltanJornada({ datos, j, animalesDia, cambios }: Props) {
  const r = useMemo(() => faltasDeJornada(j, datos.pasadas, animalesDia as unknown as AnimalJornada[]), [j, datos.pasadas, animalesDia]);
  const { ultima } = usePresencias(datos);
  const porId = useMemo(() => new Map(animalesDia.map((a) => [a.id, a])), [animalesDia]);
  const filas = useMemo<FilaFalta[]>(() => {
    const vinieronPor = new Map<string, Set<string>>();
    for (const p of datos.pasadas) { const s = vinieronPor.get(p.jornadaId) ?? new Set<string>(); s.add(p.animalId); vinieronPor.set(p.jornadaId, s); }
    const otras = datos.jornadas.filter((x) => !x.campanaId && x.fecha <= j.fecha).sort((x, y) => x.fecha.localeCompare(y.fecha));
    const loteHoy = new Map(datos.animales.map((a) => [a.id, a.lote]));
    return r.faltan.map((f) => {
      const a = porId.get(f.animalId)!;
      const u = ultima.get(f.animalId);
      const seguidas = faltasSeguidas(a as unknown as AnimalJornada, u?.fecha ?? null, otras, vinieronPor, (fe) => tropaEnFecha(a.id, loteHoy.get(a.id) ?? a.lote, fe, cambios), j.fecha);
      return { a, tropa: f.tropa, deLaLista: f.deLaLista, ultima: u?.fecha ?? null, trabajo: u?.trabajo ?? '', dias: u ? diasEntre(u.fecha, datos.hoy) : null, seguidas };
    }).filter((x) => x.a);
  }, [r.faltan, porId, ultima, datos.pasadas, datos.jornadas, datos.animales, datos.hoy, j.fecha, cambios]);
  const nLista = filas.filter((f) => f.deLaLista).length;
  const nOtras = filas.length - nLista;
  const [ver, setVer] = useState<Ver>(nLista ? 'lista' : 'todos');
  const [q, setQ] = useState('');
  const [minTxt, setMinTxt] = useState('');
  const min = /^\d+$/.test(minTxt.trim()) ? Number(minTxt.trim()) : null;
  const visibles = filas.filter((f) => (ver === 'todos' || (ver === 'lista') === f.deLaLista)
    && (min === null || f.dias === null || f.dias > min)
    && (!q.trim() || coincideAnimal(f.a, q)));

  const alertas = useAlertasManga();
  const [aviso, setAviso] = useState<{ ok: boolean; t: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const conAviso = useMemo(() => new Set(alertas.filter((x) => !x.vista && x.texto.startsWith(PARADERO)).map((x) => x.animalId)), [alertas]);
  const sinAviso = visibles.filter((f) => !conAviso.has(f.a.id));
  const dejarAviso = async () => {
    if (!sinAviso.length) return;
    if (!window.confirm(`¿Dejar el aviso «${PARADERO}» a ${num(sinAviso.length)} ${sinAviso.length === 1 ? 'animal' : 'animales'}? Sale arriba de su ficha la próxima vez que pase por la manga, hasta que toques «Visto».`)) return;
    setGuardando(true);
    let n = 0;
    try {
      for (const f of sinAviso) {
        await api.guardarAlertaManga({ nueva: {
          id: nuevoId(), animalId: f.a.id, fecha: datos.hoy, jornada: j.nombre, pasadaId: '',
          texto: `${PARADERO}: faltó a «${j.nombre}»${f.ultima ? ` · Última vez en la manga el ${fmt(f.ultima)}` : ' · Nunca pasó por la manga'}`,
          cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '',
        } });
        n++;
      }
      setAviso({ ok: true, t: `Aviso dejado a ${num(n)} ${n === 1 ? 'animal' : 'animales'}.` });
    } catch (err) {
      setAviso({ ok: false, t: `Se dejó a ${num(n)}; el resto no: ${api.textoError(err)}` });
    } finally {
      setGuardando(false);
      await recargarAlertasManga();
    }
  };

  const tropaElegida = j.alcance.lotes.length ? 'Elegida' : 'De la lista';
  return (
    <>
      <div className="panel">
        <span className="etiqueta-seccion">La lista por tropa</span>
        <span className="suave" style={{ display: 'block', marginBottom: 6 }}>
          Cada animal cuenta en la tropa que tenía el {fmt(j.fecha)}. «Elegida» = tropa elegida al crear la jornada; «Solo vinieron» = tropa de la que vino alguien sin estar en la lista. «Faltan del resto»: los demás animales activos de esa tropa que no vinieron.
        </span>
        <TablaDatos sinCuenta alto="420px" filas={r.tropas} clave={(t) => t.tropa} vacio="Nadie en la lista y nadie vino todavía." columnas={[
          { titulo: 'Tropa', valor: (t) => t.tropa },
          { titulo: 'En la jornada', valor: (t) => (t.deLaLista ? tropaElegida : 'Solo vinieron') },
          { titulo: 'En la tropa', num: true, valor: (t) => t.enTropa, celda: (t) => num(t.enTropa) },
          { titulo: 'En la lista', num: true, valor: (t) => t.enLista, celda: (t) => num(t.enLista) },
          { titulo: 'Vinieron de la lista', num: true, valor: (t) => t.vinieronDeLista, celda: (t) => num(t.vinieronDeLista) },
          { titulo: 'Vinieron fuera de lista', num: true, valor: (t) => t.vinieronFuera, celda: (t) => num(t.vinieronFuera) },
          { titulo: 'Faltan de la lista', num: true, valor: (t) => t.faltanDeLista, celda: (t) => num(t.faltanDeLista), clase: (t) => (t.faltanDeLista ? 'resultado mal' : '') },
          { titulo: 'Faltan del resto', num: true, valor: (t) => t.faltanResto, celda: (t) => num(t.faltanResto), clase: (t) => (t.faltanResto ? 'resultado mal' : '') },
        ]} />
      </div>

      <div className="panel faltan-jornada">
        <div className="fila" style={{ alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <span className="etiqueta-seccion">Quiénes faltan ({num(filas.length)})</span>
          <div className="fila" style={{ gap: 8 }}>
            <BotonExcel texto="Excel de los que faltan" armar={() => ({
              nombre: nombreArchivo(`Faltan - ${j.nombre}`, datos.hoy),
              datos: excelHojas([{
                nombre: 'Faltan', titulos: ['Tropa ese día', 'De la lista', 'Última vez en la manga', 'En qué trabajo', 'Días sin venir', 'Faltas seguidas'],
                animales: visibles.map((f) => ({ a: f.a, resto: [f.tropa, f.deLaLista ? 'Sí' : 'No (otra tropa que vino)', fechaExcel(f.ultima), f.trabajo || 'Nunca pasó por la manga', f.dias ?? '', f.seguidas] })),
              }]),
            })} />
            <button className="boton chico" disabled={guardando || !sinAviso.length} onClick={() => void dejarAviso()} title="Un aviso que sale arriba de su ficha cuando vuelva a pasar por la manga">
              {guardando ? 'Guardando…' : `Dejar aviso «${PARADERO}» (${num(sinAviso.length)})`}
            </button>
          </div>
        </div>
        {aviso && <div className={'aviso ' + (aviso.ok ? 'ok' : 'error')} onClick={() => setAviso(null)}><span>{aviso.t}</span></div>}
        <div className="fila" style={{ gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div className="pestanas chicas" role="tablist" aria-label="Quiénes faltan">
            <button className={ver === 'lista' ? 'activa' : ''} onClick={() => setVer('lista')}>De la lista ({num(nLista)})</button>
            <button className={ver === 'otras' ? 'activa' : ''} onClick={() => setVer('otras')}>De las otras tropas que vinieron ({num(nOtras)})</button>
            <button className={ver === 'todos' ? 'activa' : ''} onClick={() => setVer('todos')}>Todos ({num(filas.length)})</button>
          </div>
          <label className="campo-selector"><span>Sin venir hace más de</span>
            <span className="fila" style={{ gap: 4, alignItems: 'center' }}>
              <input type="text" inputMode="numeric" value={minTxt} onChange={(e) => setMinTxt(e.currentTarget.value)} placeholder="Días" aria-label="Sin venir hace más de (días)" style={{ width: 70 }} />
              <span className="suave">días</span>
            </span>
          </label>
          <div style={{ minWidth: 260, flex: '1 1 260px', maxWidth: 420 }}><Buscador q={q} setQ={setQ} /></div>
        </div>
        <TablaDatos filas={visibles} clave={(f) => f.a.id} alto="520px" vacio={filas.length ? 'Ninguno con estos filtros.' : 'No falta nadie.'} animal={(f) => f.a} columnas={[
          { titulo: 'Animal', valor: (f) => textoAnimal(f.a), celda: (f) => <ChipAnimal a={f.a} /> },
          { titulo: 'Tropa', valor: (f) => f.tropa },
          { titulo: 'De la lista', valor: (f) => (f.deLaLista ? 'Sí' : 'No, otra tropa que vino') },
          { titulo: 'Categoría', valor: (f) => f.a.categoria },
          { titulo: 'Raza', valor: (f) => f.a.raza },
          { titulo: 'Última vez en la manga', valor: (f) => f.ultima ?? '', celda: (f) => (f.ultima ? fmt(f.ultima) : <span className="suave">Nunca</span>) },
          { titulo: 'Hace', num: true, valor: (f) => f.dias ?? 99999, celda: (f) => textoHace(f.ultima, datos.hoy), clase: (f) => (f.dias === null || f.dias > 90 ? 'resultado mal' : '') },
          { titulo: 'En qué trabajo', valor: (f) => f.trabajo },
          { titulo: 'Faltas seguidas', num: true, valor: (f) => f.seguidas, celda: (f) => (f.seguidas ? num(f.seguidas) : ''), clase: (f) => (f.seguidas >= 2 ? 'resultado mal' : '') },
          { titulo: 'Aviso', valor: (f) => (conAviso.has(f.a.id) ? PARADERO : '') },
        ]} />
        <span className="suave">
          «Faltas seguidas»: jornadas terminadas en que estaba en la lista y no vino, desde su última pasada. La última vez en la manga sale de las
          pasadas de la app y de lo que trae tu Excel (pesos, asistencias, días de protocolo, servicios y diagnósticos).
        </span>
      </div>
    </>
  );
}
