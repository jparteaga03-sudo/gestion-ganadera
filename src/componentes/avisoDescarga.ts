// Aviso animado de descarga (v0.9.22, pedido del 01/11/2026): al bajar un Excel, un PDF o una imagen sale abajo a la
// derecha «Preparando tu Excel…» (hoja con una flecha que baja y una barra que corre) y después «✓ Descargado:
// nombre.xlsx» con dónde quedó. Lo llaman las funciones centrales de guardado (api.guardarExcel y api.guardarArchivo),
// así lo tienen todas las descargas de la app. Sin React: un solo elemento en el body (no depende de qué pantalla esté).

let caja: HTMLDivElement | null = null;
let cierre: ReturnType<typeof setTimeout> | null = null;
let inicio = 0;

const CSS = `
.aviso-descarga { position: fixed; right: 22px; bottom: 22px; z-index: 200; display: flex; align-items: center; gap: 14px; min-width: 300px; max-width: 460px; padding: 14px 18px 16px 14px; border-radius: 14px; background: #fff; border: 1px solid #d5dde6; box-shadow: 0 14px 40px rgba(20, 40, 70, 0.22); font-family: inherit; color: #1b2733; overflow: hidden; animation: descarga-entra 0.35s cubic-bezier(.2,.9,.3,1.2) both; cursor: default; }
.aviso-descarga.sale { animation: descarga-sale 0.4s ease-in forwards; }
.aviso-descarga .doc { position: relative; flex: none; width: 46px; height: 52px; }
.aviso-descarga .hoja { position: absolute; inset: 0 6px 0 6px; border-radius: 5px; background: #1E7A4C; box-shadow: inset 0 0 0 2px rgba(255,255,255,.18); }
.aviso-descarga .hoja::before { content: ''; position: absolute; top: 0; right: 0; width: 11px; height: 11px; background: linear-gradient(225deg, #fff 50%, #8fd1ad 50%); border-bottom-left-radius: 3px; }
.aviso-descarga .hoja i { position: absolute; left: 6px; right: 6px; height: 3px; border-radius: 2px; background: rgba(255,255,255,.55); }
.aviso-descarga .hoja i:nth-child(1) { top: 16px; } .aviso-descarga .hoja i:nth-child(2) { top: 23px; } .aviso-descarga .hoja i:nth-child(3) { top: 30px; right: 14px; }
.aviso-descarga .flecha { position: absolute; left: 50%; bottom: -4px; width: 24px; height: 24px; margin-left: -12px; border-radius: 50%; background: #fff; color: #1E7A4C; display: grid; place-items: center; font-size: 15px; font-weight: 900; box-shadow: 0 2px 6px rgba(0,0,0,.2); animation: descarga-flecha 0.9s ease-in-out infinite; }
.aviso-descarga.listo .flecha { animation: descarga-check 0.5s cubic-bezier(.2,.9,.3,1.4) both; background: #1E7A4C; color: #fff; }
.aviso-descarga.error .hoja { background: #B42318; }
.aviso-descarga.error .flecha { animation: none; color: #B42318; }
.aviso-descarga .txt { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.aviso-descarga .txt b { font-size: 15px; font-weight: 800; }
.aviso-descarga .txt span { font-size: 12.5px; color: #5b6b7b; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.aviso-descarga .barra { position: absolute; left: 0; right: 0; bottom: 0; height: 4px; background: #e6eef6; overflow: hidden; }
.aviso-descarga .barra::after { content: ''; position: absolute; top: 0; bottom: 0; width: 40%; background: #1E7A4C; border-radius: 2px; animation: descarga-corre 1.1s ease-in-out infinite; }
.aviso-descarga.listo .barra::after { width: 100%; left: 0; animation: descarga-llena 0.45s ease-out both; }
.aviso-descarga.error .barra::after { width: 100%; background: #B42318; animation: none; }
.aviso-descarga .x { position: absolute; top: 6px; right: 8px; border: 0; background: none; font-size: 16px; color: #8a97a5; cursor: pointer; line-height: 1; }
@keyframes descarga-entra { from { opacity: 0; transform: translateY(24px) scale(.96); } to { opacity: 1; transform: none; } }
@keyframes descarga-sale { to { opacity: 0; transform: translateY(18px) scale(.97); } }
@keyframes descarga-flecha { 0%, 100% { transform: translateY(-6px); } 50% { transform: translateY(2px); } }
@keyframes descarga-check { 0% { transform: scale(.2); } 70% { transform: scale(1.25); } 100% { transform: scale(1); } }
@keyframes descarga-corre { 0% { left: -40%; } 100% { left: 100%; } }
@keyframes descarga-llena { from { transform: scaleX(0); transform-origin: left; } to { transform: scaleX(1); transform-origin: left; } }
@media (prefers-reduced-motion: reduce) { .aviso-descarga, .aviso-descarga * { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; } }
`;

/** «Excel», «PDF», «imagen» o «archivo», según la extensión. */
export function claseArchivo(nombre: string): string {
  const e = nombre.toLowerCase().split('.').pop() ?? '';
  return e === 'xlsx' || e === 'xls' ? 'Excel' : e === 'pdf' ? 'PDF' : ['png', 'jpg', 'jpeg', 'svg'].includes(e) ? 'imagen' : 'archivo';
}
const tuArchivo = (nombre: string) => { const c = claseArchivo(nombre); return c === 'imagen' ? 'tu imagen' : c === 'archivo' ? 'tu archivo' : 'tu ' + c; };

function montar(): HTMLDivElement | null {
  if (typeof document === 'undefined') return null;
  if (!document.getElementById('estilo-aviso-descarga')) {
    const s = document.createElement('style');
    s.id = 'estilo-aviso-descarga';
    s.textContent = CSS;
    document.head.appendChild(s);
  }
  if (cierre) { clearTimeout(cierre); cierre = null; }
  caja?.remove();
  const d = document.createElement('div');
  d.className = 'aviso-descarga';
  d.setAttribute('role', 'status');
  d.setAttribute('aria-live', 'polite');
  d.innerHTML = '<div class="doc"><div class="hoja"><i></i><i></i><i></i></div><div class="flecha">↓</div></div><div class="txt"><b></b><span></span></div><div class="barra"></div><button class="x" type="button" aria-label="Cerrar">×</button>';
  d.querySelector('.x')!.addEventListener('click', () => ocultar(0));
  document.body.appendChild(d);
  caja = d;
  return d;
}
function textos(d: HTMLDivElement, b: string, sub: string) {
  d.querySelector('.txt b')!.textContent = b;
  d.querySelector('.txt span')!.textContent = sub;
  (d.querySelector('.txt span') as HTMLElement).title = sub;
}
function ocultar(ms: number) {
  if (cierre) clearTimeout(cierre);
  const d = caja;
  cierre = setTimeout(() => {
    if (!d) return;
    d.classList.add('sale');
    setTimeout(() => { d.remove(); if (caja === d) caja = null; }, 420);
  }, ms);
}

/** «Preparando tu Excel…». Si ya se está mostrando (lo puso el botón antes de armar el archivo), no se reinicia. */
export function descargaEmpieza(nombre = 'archivo.xlsx'): void {
  if (caja && !caja.classList.contains('listo') && !caja.classList.contains('error') && !caja.classList.contains('sale')) return;
  const d = montar();
  if (!d) return;
  inicio = Date.now();
  textos(d, `Preparando ${tuArchivo(nombre)}…`, 'Un momento, se está armando.');
}

/** «✓ Descargado: nombre.xlsx» con dónde quedó; se va solo a los 5 segundos. */
export function descargaLista(nombre: string, ruta: string): void {
  const d = caja ?? montar();
  if (!d) return;
  // que la animación de «preparando» se alcance a ver aunque el archivo salga al instante
  const espera = Math.max(0, 650 - (Date.now() - inicio));
  setTimeout(() => {
    if (caja !== d) return;
    d.classList.add('listo');
    d.querySelector('.flecha')!.textContent = '✓';
    textos(d, `Descargado: ${nombre}`, ruta.startsWith('Descargas') ? 'Está en tu carpeta Descargas.' : `Guardado en ${ruta}`);
    ocultar(5000);
  }, espera);
}

export function descargaFallo(texto: string): void {
  const d = caja ?? montar();
  if (!d) return;
  d.classList.add('error');
  d.querySelector('.flecha')!.textContent = '!';
  textos(d, 'No se pudo descargar', texto);
  ocultar(7000);
}

/** Deja que el navegador pinte el aviso antes de un trabajo pesado (armar un Excel grande bloquea la pantalla). */
export const dejarPintar = () => new Promise<void>((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => setTimeout(r, 0)) : setTimeout(r, 0)));
