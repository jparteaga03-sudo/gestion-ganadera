// Imprimir una página armada en HTML (planillas, formularios): se abre en una ventana nueva y se manda a imprimir (en
// la app de escritorio, «Guardar como PDF»); si la ventana no se puede abrir, se imprime desde un marco oculto.
export function imprimirHtml(html: string): void {
  const w = window.open('', '_blank');
  if (w) {
    w.document.open();
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => { try { w.print(); } catch { /* el usuario imprime con el botón de la página */ } }, 500);
    return;
  }
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(f);
  const d = f.contentWindow!.document;
  d.open(); d.write(html); d.close();
  setTimeout(() => { f.contentWindow!.focus(); f.contentWindow!.print(); setTimeout(() => f.remove(), 2000); }, 500);
}
