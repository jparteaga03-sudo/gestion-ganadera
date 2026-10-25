// Abrir el informe del control lechero de una fecha (para imprimir o guardar como PDF): lo usan Controles, el panel del
// módulo y el avance de la jornada «Control lechero».
import { informeControl } from '../../../packages/reglas/src/leche.ts';
import { fmt } from '../../../packages/reglas/src/texto.ts';
import type { Datos } from '../../App.tsx';
import { registroDe } from '../../datos/identidad.ts';
import { htmlInformeLeche } from '../../datos/informeLeche.ts';
import { imprimirHtml } from '../../datos/imprimir.ts';
import { aLeche } from './comun.tsx';
import { contextos, sinContexto } from './estado.ts';

/** Arma el informe del control de `fecha` con lo que la app tiene y lo abre para imprimir o guardar como PDF. */
export function abrirInformeLeche(datos: Pick<Datos, 'animales' | 'partos' | 'eventos' | 'trabajos'>, fecha: string, titulo?: string): void {
  const leche = datos.trabajos.filter((e) => e.tipo === 'leche');
  const ctx = contextos(datos);
  const inf = informeControl(leche.map((e) => ({ ...aLeche(e), animalId: e.animalId })), fecha, (id) => ctx.get(id) ?? sinContexto);
  const porId = new Map(datos.animales.map((a) => [a.id, a]));
  const trabajos = [...new Set(leche.filter((e) => e.fecha === fecha).map((e) => e.trabajo).filter(Boolean))];
  const html = htmlInformeLeche(inf, (id) => {
    const a = porId.get(id);
    if (!a) return { ident: '¿?', registro: '', raza: '', lomo: '' };
    const ident = a.eid ? `…${a.eid.slice(-4)}${a.lomo ? ' · ' + a.lomo : ''}` : a.lomo ? `lomo ${a.lomo}` : a.eid4 ? `…${a.eid4}` : a.identificacion;
    return { ident, registro: registroDe(a), raza: a.raza, lomo: a.lomo, nombre: a.nombre };
  }, titulo ?? (trabajos.join(' · ') || `Control lechero · ${fmt(fecha)}`));
  imprimirHtml(html);
}
