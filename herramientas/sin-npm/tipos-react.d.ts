// Tipos mínimos de React y Tauri para revisar tipos en una sesión sin npm install (la CI usa @types/react de verdad).
declare module 'react' {
  export type ReactNode = any;
  export type CSSProperties = Record<string, string | number | undefined>;
  export type Dispatch<A> = (value: A) => void;
  export type SetStateAction<S> = S | ((prev: S) => S);
  export function useState<S>(initial: S | (() => S)): [S, Dispatch<SetStateAction<S>>];
  export function useState<S = undefined>(): [S | undefined, Dispatch<SetStateAction<S | undefined>>];
  export function useMemo<T>(factory: () => T, deps: readonly unknown[]): T;
  export function useCallback<T extends (...args: any[]) => any>(fn: T, deps: readonly unknown[]): T;
  export function useEffect(effect: () => void | (() => void), deps?: readonly unknown[]): void;
  export function useLayoutEffect(effect: () => void | (() => void), deps?: readonly unknown[]): void;
  export function useRef<T>(initial: T): { current: T };
  export function useRef<T>(initial: T | null): { current: T | null };
  export const Fragment: any;
  export const StrictMode: any;
  export interface Context<T> { Provider: any; Consumer: any; _t?: T }
  export function createContext<T>(v: T): Context<T>;
  export function useContext<T>(c: Context<T>): T;
  export interface SyntheticEvent<T = Element> { currentTarget: T; target: EventTarget; preventDefault(): void; stopPropagation(): void }
  export interface KeyboardEvent<T = Element> extends SyntheticEvent<T> { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }
  export interface ClipboardEvent<T = Element> extends SyntheticEvent<T> { clipboardData: DataTransfer }
}
declare module 'react/jsx-runtime' {
  export const jsx: any;
  export const jsxs: any;
  export const Fragment: any;
  export namespace JSX {
    interface IntrinsicElements { [tag: string]: AtributosShim }
    interface Element {}
    interface ElementChildrenAttribute { children: {} }
    interface IntrinsicAttributes { key?: string | number | null }
  }
}
declare module 'react-dom/client' {
  export function createRoot(el: Element): { render(n: any): void };
}
declare module '@tauri-apps/api/core' {
  export function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T>;
}
declare module '*.css';
interface EventoShim { [k: string]: any; currentTarget: any; target: any; key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean; clipboardData: DataTransfer; preventDefault(): void; stopPropagation(): void }
interface AtributosShim { [k: string]: any; onChange?: (e: EventoShim) => void; onClick?: (e: EventoShim) => void; onKeyDown?: (e: EventoShim) => void; onKeyUp?: (e: EventoShim) => void; onInput?: (e: EventoShim) => void; onBlur?: (e: EventoShim) => void; onFocus?: (e: EventoShim) => void; onMouseDown?: (e: EventoShim) => void; onMouseUp?: (e: EventoShim) => void; onMouseEnter?: (e: EventoShim) => void; onMouseLeave?: (e: EventoShim) => void; onMouseMove?: (e: EventoShim) => void; onMouseOver?: (e: EventoShim) => void; onDoubleClick?: (e: EventoShim) => void; onPaste?: (e: EventoShim) => void; onCopy?: (e: EventoShim) => void; onCut?: (e: EventoShim) => void; onScroll?: (e: EventoShim) => void; onWheel?: (e: EventoShim) => void; onContextMenu?: (e: EventoShim) => void; onSubmit?: (e: EventoShim) => void; onPointerDown?: (e: EventoShim) => void; onPointerUp?: (e: EventoShim) => void; onPointerMove?: (e: EventoShim) => void; onDragStart?: (e: EventoShim) => void; onDrop?: (e: EventoShim) => void; onDragOver?: (e: EventoShim) => void; }
declare namespace JSX {
  interface IntrinsicElements { [tag: string]: AtributosShim }
  interface Element {}
  interface ElementChildrenAttribute { children: {} }
  interface IntrinsicAttributes { key?: string | number | null }
}
