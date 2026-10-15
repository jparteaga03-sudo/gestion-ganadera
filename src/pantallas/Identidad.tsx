// Identificación de un animal en las listas: el chip sin espacios con los últimos 4 números en negrita
// y, debajo, más pequeño, el registro que tenga (L.A., RGD o RGN). Sin chip: el arete del chip perdido,
// el N.º de ternero o el lomo. Un animal con baja lleva su marca (Muerto, Vendido, Descarte).
import type { Ident } from '../datos/identidad.ts';
import { conBaja, partesChip, registroDe } from '../datos/identidad.ts';

export { coincideAnimal, conBaja, partesChip, puntajeAnimal, registroDe, textoAnimal } from '../datos/identidad.ts';

export function ChipAnimal({ a, grande = false, sub }: { a: Ident; grande?: boolean; sub?: string }) {
  const [x, y] = partesChip(a);
  const r = registroDe(a);
  return (
    <span className={'id-animal' + (grande ? ' grande' : '') + (conBaja(a) ? ' con-baja' : '')}>
      <span className="chip-num">
        {x}
        <b>{y}</b>
        {conBaja(a) && (
          <span className="marca-baja" title={(a.baja ? a.baja + '. ' : '') + 'Ya no está en el hato: queda como historia y no cuenta como animal actual.'}>
            {a.estado}
          </span>
        )}
      </span>
      {(r || sub) && <span className="reg-num">{[r, sub].filter(Boolean).join(' · ')}</span>}
    </span>
  );
}

