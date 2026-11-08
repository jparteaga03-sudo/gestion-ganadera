// Descargar un documento armado en HTML (los formularios de ASOCEBÚ) como PDF, sin pasar por la ventana de imprimir
// (pedido del dueño del 08/11/2026: «solo me permite imprimir, también necesito poder descargar el documento»).
// Cada `.hoja` del documento se dibuja tal cual se ve (SVG con foreignObject → lienzo, a 3× para que se lea nítido)
// y va como una página del PDF, con el tamaño de papel y los márgenes de su `@page`. El PDF se arma a mano (una
// imagen JPEG por página): no hace falta ninguna librería.

const PAPEL: Record<string, [number, number]> = { letter: [8.5, 11], legal: [8.5, 14], a4: [8.27, 11.69] };
const ESCALA = 3;

/** Papel y márgenes (en pulgadas) del `@page` del documento. */
export function paginaDe(html: string): { ancho: number; alto: number; margen: [number, number, number, number] } {
  const m = /@page\s*\{\s*size:\s*(\w+)\s*(landscape|portrait)?;\s*margin:\s*([\d.]+)in\s+([\d.]+)in\s+([\d.]+)in\s+([\d.]+)in/i.exec(html);
  const [w, h] = PAPEL[(m?.[1] ?? 'letter').toLowerCase()] ?? PAPEL.letter;
  const horizontal = m?.[2]?.toLowerCase() === 'landscape';
  const margen: [number, number, number, number] = m ? [Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6])] : [0.5, 0.5, 0.5, 0.5];
  return { ancho: horizontal ? h : w, alto: horizontal ? w : h, margen };
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
const escXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** Las páginas del documento como JPEG (con su tamaño en píxeles). */
async function paginas(html: string): Promise<{ jpeg: Uint8Array; w: number; h: number }[]> {
  const pag = paginaDe(html);
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;left:-20000px;top:0;width:1400px;height:1000px;border:0;visibility:hidden';
  document.body.appendChild(f);
  try {
    const d = f.contentWindow!.document;
    d.open();
    d.write(html.replace('</head>', '<style>body{padding:0!important;background:#fff!important}.barra{display:none!important}.hoja{margin:0!important;box-shadow:none!important;outline:none!important;background:#fff}</style></head>'));
    d.close();
    await esperar(150);
    try { await d.fonts?.ready; } catch { /* sin la API de fuentes */ }
    const estilo = [...d.querySelectorAll('style')].map((s) => s.textContent ?? '').join('\n');
    const ser = new XMLSerializer();
    const out: { jpeg: Uint8Array; w: number; h: number }[] = [];
    for (const hoja of [...d.querySelectorAll<HTMLElement>('.hoja')]) {
      const r = hoja.getBoundingClientRect();
      const w = Math.ceil(r.width), h = Math.ceil(r.height);
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject x="0" y="0" width="${w}" height="${h}">`
        + `<div xmlns="http://www.w3.org/1999/xhtml" style="margin:0;padding:0;width:${w}px;height:${h}px;background:#fff;color:#000;font-family:${escXml(getComputedStyle(d.body).fontFamily).replace(/"/g, "'")}">`
        + `<style>${escXml(estilo)}</style>${ser.serializeToString(hoja)}</div></foreignObject></svg>`;
      const img = new Image();
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      await img.decode();
      const pw = Math.round(pag.ancho * 96 * ESCALA), ph = Math.round(pag.alto * 96 * ESCALA);
      const c = document.createElement('canvas');
      c.width = pw; c.height = ph;
      const g = c.getContext('2d')!;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, pw, ph);
      g.drawImage(img, pag.margen[3] * 96 * ESCALA, pag.margen[0] * 96 * ESCALA, w * ESCALA, h * ESCALA);
      const b64 = c.toDataURL('image/jpeg', 0.92).split(',')[1];
      const bin = atob(b64);
      const jpeg = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) jpeg[i] = bin.charCodeAt(i);
      out.push({ jpeg, w: pw, h: ph });
    }
    return out;
  } finally {
    f.remove();
  }
}

/** Un PDF con una imagen JPEG por página (cada página mide `ancho` × `alto` pulgadas). */
export function pdfDeImagenes(imgs: { jpeg: Uint8Array; w: number; h: number }[], ancho: number, alto: number, titulo = ''): Uint8Array {
  const enc = new TextEncoder();
  const partes: Uint8Array[] = [];
  const offsets: number[] = [];
  let largo = 0;
  const poner = (x: string | Uint8Array) => { const b = typeof x === 'string' ? enc.encode(x) : x; partes.push(b); largo += b.length; };
  const obj = (n: number, cuerpo: (string | Uint8Array)[]) => { offsets[n] = largo; poner(`${n} 0 obj\n`); for (const c of cuerpo) poner(c); poner('\nendobj\n'); };
  const W = (ancho * 72).toFixed(2), H = (alto * 72).toFixed(2);
  const n = imgs.length;
  // 1 catálogo, 2 páginas, 3 información; luego por página: página, contenido, imagen
  const pag = (i: number) => 4 + i * 3;
  poner('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
  obj(2, [`<< /Type /Pages /Count ${n} /Kids [${imgs.map((_, i) => `${pag(i)} 0 R`).join(' ')}] >>`]);
  // el título en UTF-16 (hexadecimal), así salen bien las tildes, la «º» y el «·»
  const tit = 'FEFF' + [...titulo].map((ch) => { const c = ch.charCodeAt(0); return c.toString(16).padStart(4, '0'); }).join('').toUpperCase();
  obj(3, [`<< /Title <${tit}> /Producer (Gestion Ganadera) >>`]);
  imgs.forEach((im, i) => {
    const p = pag(i);
    obj(p, [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 ${p + 2} 0 R >> >> /Contents ${p + 1} 0 R >>`]);
    const cont = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
    obj(p + 1, [`<< /Length ${cont.length} >>\nstream\n${cont}\nendstream`]);
    obj(p + 2, [`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.jpeg.length} >>\nstream\n`, im.jpeg, '\nendstream']);
  });
  const total = 4 + n * 3;
  const xref = largo;
  let tabla = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let k = 1; k < total; k++) tabla += `${String(offsets[k]).padStart(10, '0')} 00000 n \n`;
  poner(tabla + `trailer\n<< /Size ${total} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(largo);
  let o = 0;
  for (const b of partes) { out.set(b, o); o += b.length; }
  return out;
}

/** El documento HTML (con sus `.hoja`) como PDF, igual a lo que sale al imprimir. */
export async function pdfDeHtml(html: string, titulo = ''): Promise<Uint8Array> {
  const pag = paginaDe(html);
  const imgs = await paginas(html);
  if (!imgs.length) throw new Error('El documento no tiene hojas');
  return pdfDeImagenes(imgs, pag.ancho, pag.alto, titulo);
}
