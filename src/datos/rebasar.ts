// Formularios que muestran datos de un animal mientras otra acción lo cambia (registrar la baja, cerrar una jornada,
// volver a activo): lo que el usuario no tocó pasa al valor nuevo y lo que sí tocó se respeta. Así «Guardar cambios»
// nunca vuelve a escribir un valor viejo encima de uno nuevo (IMG_84, v0.9.22).

/** Los campos que el usuario no tocó (iguales al valor viejo) pasan al valor nuevo del animal; los tocados se quedan. */
export function rebasarTextos(t: Record<string, string>, viejo: Record<string, string>, nuevo: Record<string, string>): Record<string, string> {
  const r: Record<string, string> = { ...t };
  for (const k of Object.keys(nuevo)) if ((t[k] ?? '') === (viejo[k] ?? '')) r[k] = nuevo[k];
  return r;
}
