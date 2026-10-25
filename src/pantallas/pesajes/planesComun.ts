// Lo común de los PLANES DE PESAJE para PESAJES, INICIO y el CALENDARIO: las sesiones hechas y el estado (cuándo toca)
// de cada plan, y el pedido de abrir un plan concreto al llegar a PESAJES (desde el calendario o el inicio).
import type { DatoPesaje, EstadoPlan, PlanPesaje, SesionPlan } from '../../../packages/reglas/src/planes.ts';
import { estadoPlan, sesionesPlan } from '../../../packages/reglas/src/planes.ts';
import type { Datos } from '../../App.tsx';

export interface PlanConEstado {
  plan: PlanPesaje;
  sesiones: SesionPlan[];
  estado: EstadoPlan;
}

/** Pesos y condiciones corporales vigentes (del Excel y de la manga). */
export const datosPesaje = (datos: Pick<Datos, 'trabajos'>): DatoPesaje[] =>
  datos.trabajos.filter((e) => (e.tipo === 'peso' || e.tipo === 'cc') && e.fecha && e.valor !== null).map((e) => ({ animalId: e.animalId, fecha: e.fecha, tipo: e.tipo, valor: e.valor, trabajo: e.trabajo }));

export function estadosPlanes(datos: Pick<Datos, 'trabajos' | 'planes' | 'hoy'>, avisoDias = 2): PlanConEstado[] {
  const d = datosPesaje(datos);
  return (datos.planes ?? []).map((plan) => {
    const sesiones = sesionesPlan(plan, d);
    return { plan, sesiones, estado: estadoPlan(plan, sesiones, datos.hoy, avisoDias) };
  });
}

const CLAVE = 'pesajes.abrirPlan';
/** Pide que PESAJES abra este plan al entrar. */
export function pedirAbrirPlan(id: string) { try { sessionStorage.setItem(CLAVE, id); } catch { /* sin almacenamiento */ } }
/** El plan pedido (una sola vez). */
export function tomarPlanPedido(): string | null {
  try { const x = sessionStorage.getItem(CLAVE); sessionStorage.removeItem(CLAVE); return x; } catch { return null; }
}
