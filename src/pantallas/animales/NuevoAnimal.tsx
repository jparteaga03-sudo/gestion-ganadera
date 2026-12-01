// «+ Nuevo animal» en ANIMALES (pedido del 01/12/2026): un formulario en lugar de una fila vacía al final de la planilla.
// Pregunta de qué lugar viene y qué marcas de fuego lleva; al guardar, el animal se ve de inmediato en la lista.
import { useMemo, useState } from 'react';
import { CATEGORIAS, RAZAS_APP, SEXOS, funcionesSugeridas, identificacionDe, leerFecha, tipoRegistroDe } from '../../../packages/reglas/src/campos.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import * as api from '../../datos/api.ts';
import { cambiosParaGuardar, nuevoId } from '../../datos/convertir.ts';
import { conBaja } from '../../datos/identidad.ts';
import type { Animal } from '../../datos/tipos.ts';
import { num } from '../../util.ts';

const NACIDO_AQUI = 'Nacido en EL REINO';
const OTRA = '__otra';

export function NuevoAnimal({ datos, cerrar, creado }: { datos: Datos; cerrar: () => void; creado: (a: Animal) => Promise<void> }) {
  const [f, setF] = useState({
    eid: '', ternero: '', lomo: '', nombre: '', sexo: '', raza: '', categoria: '', lote: '', loteOtro: '', nacimiento: '', carimbo: '',
    procedencia: '', marca: '', ingreso: fmt(datos.hoy), rgd: '', rgn: '', la: '', madre: '', padre: '', nota: '',
  });
  const [errores, setErrores] = useState<string[]>([]);
  const [guardando, setGuardando] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));
  const activos = useMemo(() => datos.animales.filter((a) => !conBaja(a)), [datos.animales]);
  const tropas = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of activos) if (a.lote) m.set(a.lote, (m.get(a.lote) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [activos]);
  const sugerir = (k: 'procedencia' | 'marca') => [...new Set(datos.animales.map((a) => (a[k] ?? '').trim()).filter(Boolean))].sort();
  const procedencias = useMemo(() => [NACIDO_AQUI, ...sugerir('procedencia').filter((x) => x !== NACIDO_AQUI.toUpperCase())], [datos.animales]);
  const marcas = useMemo(() => sugerir('marca'), [datos.animales]);
  const lote = f.lote === OTRA ? f.loteOtro.trim().toUpperCase() : f.lote;

  async function guardar() {
    const e: string[] = [];
    const eid = f.eid.replace(/\s/g, '');
    const nac = f.nacimiento.trim() ? leerFecha(f.nacimiento) : null;
    const ingreso = leerFecha(f.ingreso);
    const carimbo = f.carimbo.trim();
    if (!eid && !f.ternero.trim() && !f.lomo.trim()) e.push('Escribe al menos el chip, el N.º de ternero o el lomo.');
    if (eid && !/^\d{15}$/.test(eid)) e.push('El chip debe tener 15 números.');
    if (eid && datos.animales.some((a) => a.eid === eid)) e.push(`El chip ${eid} ya es de otro animal.`);
    if (f.ternero.trim() && activos.some((a) => a.ternero.toUpperCase() === f.ternero.trim().toUpperCase() && (!f.raza || a.raza === f.raza))) e.push(`El N.º de ternero ${f.ternero.trim().toUpperCase()} ya lo tiene otro animal activo${f.raza ? ` ${f.raza}` : ''}.`);
    if (!f.sexo) e.push('Elige el sexo.');
    if (!f.raza) e.push('Elige la raza.');
    if (!f.categoria) e.push('Elige la categoría.');
    if (!lote) e.push('Elige la tropa (o escribe una nueva).');
    if (!f.procedencia.trim()) e.push('Escribe de qué lugar viene (o «Nacido en EL REINO»).');
    if (nac === 'error') e.push('La fecha de nacimiento no se entiende (dd/mm/aaaa).');
    if (carimbo && !/^\d{4}$/.test(carimbo)) e.push('El carimbo es el año de nacimiento, con 4 números (ej. 2024).');
    if (!ingreso || ingreso === 'error') e.push('Escribe la fecha de ingreso como dd/mm/aaaa.');
    else if (ingreso > datos.hoy) e.push('La fecha de ingreso no puede ser futura.');
    setErrores(e);
    if (e.length) return;
    const madre = f.madre.trim().toUpperCase();
    const base = {
      id: nuevoId(), importacionId: '', fila: Math.max(0, ...datos.animales.map((x) => x.fila)) + 1, identificacion: '', eid, eid4: '', lomo: f.lomo.trim().toUpperCase(),
      ternero: f.ternero.trim().toUpperCase(), raza: f.raza, mocho: false, grado: '', sexo: f.sexo, categoria: f.categoria, funciones: [] as string[], lote, estado: 'Activo',
      rgn: f.rgn.trim().toUpperCase(), rgd: f.rgd.trim().toUpperCase(), la: f.la.trim().toUpperCase(), tipoRegistro: '', numRegistro: '', resultadoAsocebu: '', areteA: '',
      madreEid: /^\d{15}$/.test(madre) ? madre : '', madreLid: madre && !/^\d{15}$/.test(madre) ? madre : '', madre: '', donante: '', padre: f.padre.trim().toUpperCase(),
      estadoRepro: '', fechaServicio: null, partoProbable: null, ultimoTrabajo: null, nacimiento: nac && nac !== 'error' ? nac : null,
      nota: [f.nota.trim(), `Alta en ANIMALES el ${fmt(datos.hoy)}`].filter(Boolean).join(' · '),
      baja: '', bajaFecha: null, bajaFechaAprox: false, bajaCausa: '', bajaDestino: '', bajaComprador: '', bajaPeso: null, bajaPrecio: null,
      pesoNacimiento: null, separadoMadre: false, procedencia: f.procedencia.trim().toUpperCase(), marca: f.marca.trim().toUpperCase(), fechaIngreso: ingreso,
      nombre: f.nombre.trim().toUpperCase(), carimbo: carimbo ? Number(carimbo) : nac && nac !== 'error' ? Number(nac.slice(0, 4)) : null,
      alertasImportacion: [], origen: [],
    } as unknown as Animal;
    const t = tipoRegistroDe(base);
    const a: Animal = { ...base, identificacion: identificacionDe(base), tipoRegistro: t.tipo, numRegistro: t.num, funciones: funcionesSugeridas(base) };
    setGuardando(true);
    try {
      const eq = { cabanaId: datos.info?.cabanaId ?? 'el-reino', dispositivoId: datos.info?.dispositivoId ?? '' };
      await api.guardarCambios(cambiosParaGuardar(new Map(), new Map(), [a], new Set(), datos.hoy, eq));
      await creado(a);
    } catch (err) {
      setErrores(['No se guardó: ' + api.textoError(err)]);
    } finally { setGuardando(false); }
  }

  const campo = (k: keyof typeof f, rotulo: string, extra: { ph?: string; lista?: string; mayus?: boolean; ancho?: number } = {}) => (
    <label className="campo-selector" style={extra.ancho ? { flex: `1 1 ${extra.ancho}px` } : undefined}><span>{rotulo}</span>
      <input type="text" value={f[k]} placeholder={extra.ph} list={extra.lista} aria-label={rotulo}
        onChange={(e) => set(k, extra.mayus ? e.currentTarget.value.toUpperCase() : e.currentTarget.value)} />
    </label>
  );
  const lista = (k: 'sexo' | 'raza' | 'categoria', rotulo: string, ops: string[]) => (
    <label className="campo-selector"><span>{rotulo}</span>
      <select value={f[k]} aria-label={rotulo} onChange={(e) => set(k, e.currentTarget.value)}><option value="">Elige…</option>{ops.map((x) => <option key={x}>{x}</option>)}</select>
    </label>
  );
  return (
    <div className="dialogo-fondo" onMouseDown={cerrar}>
      <div className="dialogo nuevo-animal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0 }}>Nuevo animal</h2>
          <button className="boton chico" onClick={cerrar}>Cancelar</button>
        </div>
        <span className="etiqueta-seccion">Identificación</span>
        <div className="fila-campos">
          {campo('eid', 'Chip (15 números)', { ph: '982000…', ancho: 200 })}
          {campo('ternero', 'N.º de ternero', { mayus: true })}
          {campo('lomo', 'Lomo', { mayus: true })}
          {campo('nombre', 'Nombre (opcional)', { mayus: true, ancho: 200 })}
        </div>
        <span className="etiqueta-seccion">El animal</span>
        <div className="fila-campos">
          {lista('sexo', 'Sexo', SEXOS)}
          {lista('raza', 'Raza', RAZAS_APP.filter((x) => x !== 'Pendiente'))}
          {lista('categoria', 'Categoría', CATEGORIAS)}
          <label className="campo-selector" style={{ flex: '1 1 220px' }}><span>Tropa</span>
            <select value={f.lote} aria-label="Tropa" onChange={(e) => set('lote', e.currentTarget.value)}>
              <option value="">Elige…</option>
              {tropas.map(([t, n]) => <option key={t} value={t}>{t} ({num(n)})</option>)}
              <option value={OTRA}>+ Otra tropa (escribirla)…</option>
            </select>
          </label>
          {f.lote === OTRA && campo('loteOtro', 'Nombre de la tropa nueva', { mayus: true })}
          {campo('nacimiento', 'Nacimiento (opcional)', { ph: 'dd/mm/aaaa' })}
          {campo('carimbo', 'Carimbo (año)', { ph: 'Ej. 2024' })}
        </div>
        <span className="etiqueta-seccion">De dónde viene y sus marcas</span>
        <div className="fila-campos">
          {campo('procedencia', '¿De qué lugar viene?', { lista: 'nuevo-procedencias', ancho: 260, ph: 'Cabaña, feria, vendedor… o «Nacido en EL REINO»' })}
          <datalist id="nuevo-procedencias">{procedencias.map((x) => <option key={x} value={x} />)}</datalist>
          {campo('marca', 'Marcas de fuego que lleva', { lista: 'nuevo-marcas', ancho: 240, ph: 'Ej.: REI, marca del vendedor', mayus: true })}
          <datalist id="nuevo-marcas">{marcas.map((x) => <option key={x} value={x} />)}</datalist>
          {campo('ingreso', 'Fecha de ingreso', { ph: 'dd/mm/aaaa' })}
        </div>
        <span className="etiqueta-seccion">Registro y padres (si se saben)</span>
        <div className="fila-campos">
          {campo('rgd', 'RGD', { mayus: true })}
          {campo('rgn', 'RGN', { mayus: true })}
          {campo('la', 'Registro L.A.', { mayus: true })}
          {campo('madre', 'Madre (chip o lomo)', { mayus: true })}
          {campo('padre', 'Padre (toro)', { mayus: true })}
        </div>
        {campo('nota', 'Nota (opcional)', { ancho: 400 })}
        {errores.length > 0 && <div className="aviso error" role="alert"><span>{errores.join(' ')}</span></div>}
        <div className="fila" style={{ gap: 8 }}>
          <button className="boton primario" disabled={guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar el animal'}</button>
          <button className="boton" onClick={cerrar}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}
