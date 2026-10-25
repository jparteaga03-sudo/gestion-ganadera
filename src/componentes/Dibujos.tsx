// Dibujos de portada de cada módulo y submódulo: ilustraciones propias, de línea, en el color del módulo (currentColor).
// También las tarjetas de módulo con su dibujo y la cuadrícula de submódulos (mismo look que los módulos de INICIO).
import type { CSSProperties, ReactNode } from 'react';
import { useVolverLocal } from './volverLocal.ts';
import { LOGO_ASOCEBU_PATH } from '../datos/documentoAsocebu.ts';

export type NombreDibujo =
  | 'vaca' | 'ternero' | 'toro' | 'manga' | 'calendario' | 'jeringa' | 'desparasitante' | 'suplemento' | 'tratamiento'
  | 'campana' | 'alerta' | 'lupa' | 'pajuela' | 'probeta' | 'monta' | 'ovocito' | 'embrion' | 'ecografo' | 'parto'
  | 'catalogo' | 'pregunta' | 'leche' | 'balanza' | 'descarte' | 'baja' | 'excel' | 'medalla' | 'campana-trabajo' | 'arbol' | 'asocebu';

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const FIGURAS: Record<NombreDibujo, ReactNode> = {
  vaca: <><path {...P} d="M10 22c0-4 4-7 9-7h14c5 0 8 3 8 7v7c0 3-2 5-5 5h-2l-1 7M14 34v7M20 34v7M30 34v7" /><path {...P} d="M10 22l-4-3c-1 3 0 6 4 6M41 19l3-4M18 15l-2-4" /><circle cx="14" cy="22" r="1.3" fill="currentColor" /><path {...P} d="M24 22c2 2 6 2 8 0" opacity=".5" /></>,
  ternero: <><path {...P} d="M14 24c0-3 3-6 7-6h9c4 0 6 3 6 6v5c0 2-2 4-4 4h-1l-1 6M18 33v6M24 33v6" /><path {...P} d="M14 24l-4-2c0 3 1 5 4 5M33 18l2-3" /><circle cx="17" cy="24" r="1.2" fill="currentColor" /><path {...P} d="M40 12l1 3 3 1-3 1-1 3-1-3-3-1 3-1z" /></>,
  toro: <><path {...P} d="M9 23c0-5 5-8 10-8h15c5 0 8 4 8 8v6c0 3-2 5-5 5h-2l-1 7M14 34v7M21 34v7M30 34v7" /><path {...P} d="M9 23c-2-1-4-4-3-7 3 1 5 2 7 5M19 15c-1-3-4-5-7-5" /><circle cx="13" cy="23" r="1.4" fill="currentColor" /><path {...P} d="M9 28h3" /></>,
  manga: <><path {...P} d="M6 38V14M42 38V14M6 18h36M6 26h36M6 34h36" /><path {...P} d="M16 12v28M32 12v28" opacity=".55" /></>,
  calendario: <><rect {...P} x="8" y="11" width="32" height="29" rx="4" /><path {...P} d="M8 19h32M16 7v8M32 7v8" /><path {...P} d="M15 26h4M22 26h4M29 26h4M15 33h4M22 33h4" /></>,
  jeringa: <><path {...P} d="M30 8l10 10M35 13l-19 19-6-6 19-19M13 29l-6 6M10 32l-4 4M21 18l3 3M17 22l3 3" /></>,
  desparasitante: <><rect {...P} x="15" y="14" width="18" height="26" rx="4" /><path {...P} d="M19 14v-5h10v5M15 24h18" /><path {...P} d="M20 31c2-3 6-3 8 0" /></>,
  suplemento: <><path {...P} d="M14 16h20l-2 24H16z" /><path {...P} d="M18 16V9h12v7" /><path {...P} d="M24 23c-4 2-5 7-2 10 4-1 6-6 2-10z" /></>,
  tratamiento: <><rect {...P} x="8" y="14" width="32" height="24" rx="4" /><path {...P} d="M18 14v-4h12v4M24 20v12M18 26h12" /></>,
  campana: <><path {...P} d="M14 32V22a10 10 0 0 1 20 0v10l3 4H11z" /><path {...P} d="M21 39a3 3 0 0 0 6 0M24 9v3" /></>,
  alerta: <><path {...P} d="M24 7l18 32H6z" /><path {...P} d="M24 19v9M24 33v1" /></>,
  lupa: <><circle {...P} cx="21" cy="21" r="11" /><path {...P} d="M29 29l11 11M16 21h10M21 16v10" opacity=".9" /></>,
  pajuela: <><path {...P} d="M6 30l26-14 4 3-26 15zM32 16l8-4M36 19l6-2" /><path {...P} d="M12 28l2 3M18 25l2 3M24 22l2 3" opacity=".5" /></>,
  probeta: <><path {...P} d="M18 7h12M20 7v12L10 37c-1 2 0 4 2 4h24c2 0 3-2 2-4L28 19V7" /><path {...P} d="M14 30h20" /><circle cx="21" cy="35" r="1.4" fill="currentColor" /><circle cx="27" cy="33" r="1.1" fill="currentColor" /></>,
  monta: <><path {...P} d="M24 40S8 30 8 19a8 8 0 0 1 16-3 8 8 0 0 1 16 3c0 11-16 21-16 21z" /><path {...P} d="M17 22h14" opacity=".55" /></>,
  ovocito: <><circle {...P} cx="24" cy="24" r="15" /><circle {...P} cx="24" cy="24" r="8" /><circle cx="24" cy="24" r="2.4" fill="currentColor" /></>,
  embrion: <><circle {...P} cx="24" cy="24" r="16" /><circle {...P} cx="19" cy="20" r="5" /><circle {...P} cx="29" cy="20" r="5" /><circle {...P} cx="19" cy="29" r="5" /><circle {...P} cx="29" cy="29" r="5" /></>,
  ecografo: <><rect {...P} x="7" y="9" width="34" height="22" rx="3" /><path {...P} d="M18 39h12M24 31v8" /><path {...P} d="M11 25c3-8 6-12 9-12s3 8 6 8 4-6 6-6 3 4 5 6" /></>,
  parto: <><path {...P} d="M13 26c0-3 3-5 6-5h9c4 0 6 2 6 5v4c0 2-2 4-4 4M17 34v5M23 34v5" /><circle cx="16" cy="26" r="1.2" fill="currentColor" /><path {...P} d="M36 9a5 5 0 1 1-6 7" /><path {...P} d="M38 8l2-2" /></>,
  catalogo: <><path {...P} d="M10 9h20a4 4 0 0 1 4 4v27H14a4 4 0 0 1-4-4z" /><path {...P} d="M10 36a4 4 0 0 1 4-4h20M16 16h12M16 22h8" /><path {...P} d="M36 13h3v27" opacity=".6" /></>,
  pregunta: <><circle {...P} cx="24" cy="24" r="16" /><path {...P} d="M19 19a5 5 0 1 1 6 5c-1 0-1 1-1 3M24 33v1" /></>,
  leche: <><path {...P} d="M13 15h22l-3 25H16z" /><path {...P} d="M13 15c3-4 19-4 22 0M17 22h14" /><path {...P} d="M24 28c-2 3-2 5 0 6 2-1 2-3 0-6z" /></>,
  balanza: <><path {...P} d="M24 8v32M14 40h20M10 14h28" /><path {...P} d="M10 14l-5 12h10zM38 14l-5 12h10z" /><path {...P} d="M5 26a5 3 0 0 0 10 0M33 26a5 3 0 0 0 10 0" /></>,
  descarte: <><path {...P} d="M10 12h18v24H10z" /><path {...P} d="M22 24h20M36 18l6 6-6 6" /></>,
  baja: <><path {...P} d="M24 7v34M14 17h20" /><path {...P} d="M12 41h24" opacity=".6" /></>,
  excel: <><rect {...P} x="9" y="8" width="30" height="32" rx="3" /><path {...P} d="M9 17h30M9 25h30M9 33h30M19 8v32M29 8v32" opacity=".7" /></>,
  medalla: <><circle {...P} cx="24" cy="19" r="10" /><path {...P} d="M18 27l-4 13 10-5 10 5-4-13" /><path {...P} d="M24 13l2 4 4 .5-3 3 .8 4-3.8-2-3.8 2 .8-4-3-3 4-.5z" /></>,
  'campana-trabajo': <><rect {...P} x="7" y="12" width="34" height="26" rx="3" /><path {...P} d="M7 20h34M15 8v8M33 8v8" /><path {...P} d="M13 27h6l3 4 4-8 3 4h6" /></>,
  // el logo de ASOCEBÚ (los cuernos del formulario oficial), en el color del módulo
  asocebu: <path fill="currentColor" transform="translate(4 8.5) scale(0.0543)" d={LOGO_ASOCEBU_PATH} />,
  arbol: <><circle {...P} cx="24" cy="10" r="4" /><circle {...P} cx="13" cy="25" r="4" /><circle {...P} cx="35" cy="25" r="4" /><circle {...P} cx="8" cy="39" r="3" /><circle {...P} cx="18" cy="39" r="3" /><circle {...P} cx="30" cy="39" r="3" /><circle {...P} cx="40" cy="39" r="3" /><path {...P} d="M24 14v4M13 21v-3h22v3M13 29v4M8 36v-3h10v3M35 29v4M30 36v-3h10v3" /></>,
};

export function Dibujo({ nombre, tam = 44 }: { nombre: NombreDibujo; tam?: number }) {
  return <svg className="dibujo" width={tam} height={tam} viewBox="0 0 48 48" aria-hidden="true">{FIGURAS[nombre]}</svg>;
}

export interface Tarjeta {
  t: string;
  /** Lo que muestra abajo (un número o una línea corta). */
  n: string;
  color: string;
  dibujo: NombreDibujo;
  ir?: () => void;
  /** «Listo», «Próximamente» o un número de pendientes. */
  insignia?: string;
  alerta?: boolean;
}

/** Tarjeta de módulo o submódulo: dibujo de portada, nombre y una línea. */
export function TarjetaModulo({ m, grande = false }: { m: Tarjeta; grande?: boolean }) {
  const pronto = !m.ir;
  return (
    <button className={'modulo con-dibujo' + (pronto ? ' pronto' : '') + (grande ? ' grande' : '')} style={{ '--color': m.color } as CSSProperties} onClick={m.ir} disabled={pronto}>
      <span className="portada"><Dibujo nombre={m.dibujo} tam={grande ? 52 : 40} /></span>
      <span className="texto">
        <span className="nombre"><span>{m.t}</span>{m.insignia && <span className={'insignia' + (m.alerta ? ' alerta' : '')}>{m.insignia}</span>}</span>
        <span className="n">{m.n}</span>
      </span>
    </button>
  );
}

/** Cuadrícula de submódulos (la primera, la principal, va más grande). */
export function Submodulos({ tarjetas, principal = true }: { tarjetas: Tarjeta[]; principal?: boolean }) {
  return (
    <div className="modulos submodulos">
      {tarjetas.map((m, i) => <TarjetaModulo key={m.t} m={m} grande={principal && i === 0} />)}
    </div>
  );
}

/** Encabezado de un submódulo: dibujo, nombre del módulo › submódulo y el botón para volver a la lista de submódulos. */
export function CabeceraSub({ modulo, titulo, dibujo, color, volver, children }: { modulo: string; titulo: string; dibujo: NombreDibujo; color: string; volver: () => void; children?: ReactNode }) {
  useVolverLocal(volver);
  return (
    <div className="cabecera-sub" style={{ '--color': color } as CSSProperties}>
      <span className="portada"><Dibujo nombre={dibujo} tam={40} /></span>
      <div className="titulos">
        <button className="volver-sub" onClick={volver}>‹ {modulo}</button>
        <h1>{titulo}</h1>
      </div>
      <div className="acciones-sub">{children}</div>
    </div>
  );
}
