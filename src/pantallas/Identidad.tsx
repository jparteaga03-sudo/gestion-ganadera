// Identificación de un animal en las listas: el chip sin espacios con los últimos 4 números en negrita
// y, debajo, más pequeño, el registro que tenga (L.A., RGD o RGN). Sin chip: el arete del chip perdido,
// el N.º de ternero o el lomo. Un animal con baja lleva su marca (Muerto, Vendido, Descarte).
import { useContext } from 'react';
import type { Ident } from '../datos/identidad.ts';
import { EditorAnimal } from './editorContexto.ts';
import { frases } from '../../packages/reglas/src/texto.ts';
import { conBaja, partesChip, registroDe } from '../datos/identidad.ts';

export { coincideAnimal, conBaja, partesChip, puntajeAnimal, registroDe, textoAnimal } from '../datos/identidad.ts';

export function ChipAnimal({ a, grande = false, sub, sinLapiz = false }: { a: Ident & { id?: string }; grande?: boolean; sub?: string; sinLapiz?: boolean }) {
  const editar = useContext(EditorAnimal);
  const [x, y] = partesChip(a);
  const r = registroDe(a);
  return (
    <span className={'id-animal' + (grande ? ' grande' : '') + (conBaja(a) ? ' con-baja' : '')}>
      <span className="chip-num">
        {x}
        <b>{y}</b>
        {conBaja(a) && (
          <span className="marca-baja" title={(a.baja ? frases(a.baja) + '. ' : '') + 'Ya no está en el hato: queda como historia y no cuenta como animal actual.'}>
            {a.estado}
          </span>
        )}
        {editar && a.id && !sinLapiz && (
          <button
            type="button" className="lapiz" title="Editar este animal o desactivar una alerta que no corresponde" aria-label="Editar animal"
            onClick={(e) => { e.stopPropagation(); editar(a.id!); }} onMouseDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M11.5 2.5l2 2L6 12l-3 1 1-3z" /><path d="M10 4l2 2" /></svg>
          </button>
        )}
      </span>
      {(r || sub) && <span className="reg-num">{frases([r, sub].filter(Boolean).join(' · '))}</span>}
    </span>
  );
}

