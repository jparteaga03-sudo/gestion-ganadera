// Convierte un animal importado a las 26 columnas de la «Base lista para importar» del importador v0.3.
import type { AnimalImportado } from '../src/importador.ts';
import { fmt } from '../src/texto.ts';

export function comoFilaV03(a: AnimalImportado): (string | number)[] {
  return [a.fila, a.identificacion, a.eid, a.eid4, a.lomo, a.ternero, a.raza, a.mocho ? 'sí' : '', a.grado, a.sexo, a.categoria,
    a.funciones.join(' · '), a.lote, a.estado, a.tipoRegistro, a.numRegistro, a.resultadoAsocebu, a.areteA, a.madre, a.donante, a.padre,
    a.estadoRepro || '—', fmt(a.fechaServicio), fmt(a.partoProbable), fmt(a.ultimoTrabajo), a.alertas.join(' · ')];
}
