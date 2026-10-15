// Inseminación aislada: para vacas que llegaron preñadas de otro lugar, con la fecha, el toro y su RGD (decisión del
// 15/10/2026). Queda en la hoja de vida como un evento anotado a mano; no se borra, se anula con motivo.
import { useState } from 'react';
import type { EventoExcel } from '../../../packages/reglas/src/historial.ts';
import { fechaDe, fmt } from '../../../packages/reglas/src/texto.ts';
import * as api from '../../datos/api.ts';
import { ahoraLocal, datosEventoSuelto } from '../../datos/convertir.ts';
import type { IndiceToros } from '../../datos/toros.ts';
import type { Animal, Importacion, Toro } from '../../datos/tipos.ts';

/** dd/mm/aaaa → aaaa-mm-dd (o null si no es una fecha válida). */
export function leerFecha(t: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t.trim());
  return m ? fechaDe(Number(m[3]), Number(m[2]), Number(m[1])) : null;
}

export function InseminacionAislada({ animal, imp, hoy, toros, indice, equipo, listo, cancelar }: {
  animal: Animal;
  imp: Importacion;
  hoy: string;
  toros: Toro[];
  indice: IndiceToros;
  equipo: { cabanaId: string; dispositivoId: string };
  listo: (texto: string) => Promise<void>;
  cancelar: () => void;
}) {
  const [f, setF] = useState({ fecha: '', toro: '', rgd: '', procedencia: '', nota: '' });
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const rgdCatalogo = f.toro.trim() ? indice.rgd(f.toro) : '';
  const set = (k: keyof typeof f) => (e: { currentTarget: { value: string } }) => { const v = e.currentTarget.value; setF((x) => ({ ...x, [k]: v })); setError(''); };

  async function guardar() {
    const fecha = leerFecha(f.fecha);
    if (!fecha) return setError('La fecha va como dd/mm/aaaa.');
    if (fecha > hoy) return setError('La fecha no puede ser futura.');
    if (!f.toro.trim()) return setError('Escribe el toro.');
    const rgd = (f.rgd.trim() || rgdCatalogo).toUpperCase();
    if (!rgd) return setError('Escribe el RGD del toro: los toros llevan su RGD en todos lados.');
    const toro = f.toro.trim();
    const ev: EventoExcel = {
      animal: animal.id, fecha, fechaAprox: false, tipo: 'inseminacion', titulo: `Inseminación aislada · toro ${toro}`, resultado: 'Inseminada',
      toro, donante: '', donanteAnimal: '', sexoFeto: '', programa: '',
      detalle: [`RGD del toro: ${rgd}`, f.procedencia.trim() && `Llegó preñada de ${f.procedencia.trim()}`, f.nota.trim()].filter(Boolean).join(' · '),
      origen: 'Anotado a mano · inseminación aislada', vieneDe: null, datos: { rgdToro: rgd },
    };
    setGuardando(true);
    try {
      await api.guardarHistorial(datosEventoSuelto(ev, imp, equipo));
      // si el toro está en el catálogo sin RGD, queda anotado allí también
      const t = toros.find((x) => indice.rgd(x.nombre) === '' && x.nombre.toUpperCase() === toro.toUpperCase());
      if (t) await api.guardarToros({ cuando: ahoraLocal(), usuario: '', cambios: [{ id: t.id, rgd }] });
      await listo(`Inseminación del ${fmt(fecha)} con ${toro} (RGD ${rgd}) anotada en la hoja de vida.`);
    } catch (err) {
      setError('No se guardó: ' + api.textoError(err));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="caja-formulario">
      <h3 className="titulo-seccion" style={{ margin: 0 }}>Registrar una inseminación aislada</h3>
      <span className="suave">Para una vaca que llegó preñada de otro lugar: su inseminación con fecha, toro y RGD del toro.</span>
      <div className="rejilla-formulario">
        <label>Fecha de la inseminación<input value={f.fecha} onChange={set('fecha')} placeholder="dd/mm/aaaa" /></label>
        <label>Toro<input value={f.toro} onChange={set('toro')} list="catalogo-toros" placeholder="Nombre del toro" /></label>
        <label>RGD del toro<input value={f.rgd} onChange={set('rgd')} placeholder={rgdCatalogo ? `${rgdCatalogo} (del catálogo)` : 'Ej.: REI-5120'} /></label>
        <label>Llegó preñada de (opcional)<input value={f.procedencia} onChange={set('procedencia')} placeholder="Cabaña o lugar de origen" /></label>
        <label style={{ gridColumn: '1 / -1' }}>Nota (opcional)<input value={f.nota} onChange={set('nota')} placeholder="Opcional" /></label>
      </div>
      <datalist id="catalogo-toros">{toros.map((t) => <option key={t.id} value={t.nombre} />)}</datalist>
      {error && <div className="aviso error"><span>{error}</span></div>}
      <div className="fila" style={{ gap: 8 }}>
        <button className="boton primario chico" onClick={guardar} disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar la inseminación'}</button>
        <button className="boton chico" onClick={cancelar} disabled={guardando}>Cancelar</button>
      </div>
    </div>
  );
}
