// En el navegador no hay Tauri: api.ts usa la base simulada (simulado.ts).
export async function invoke(): Promise<never> {
  throw new Error('sin Tauri');
}
