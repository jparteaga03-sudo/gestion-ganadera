# Gestión Ganadera · Cabaña El Reino

App de escritorio para registrar y trazar el ganado de registro de la Cabaña El Reino (Santa Cruz, Bolivia).
Funciona sin internet: los datos quedan en una base SQLite en la computadora donde se instala.

**Versión 0.1 (de prueba):** importa el Excel de la cabaña (INVENTARIO GENERAL, MUERTES-VENTAS) y el
registro de terneros de ASOCEBÚ con todas las reglas acordadas, muestra los animales con búsqueda por
chip, últimos 4 números, lomo, N.º de ternero o registro, calcula las alertas y crea respaldos.

## Descargar e instalar (Windows 10/11)

1. Entra a **Releases** (columna derecha de esta página) y abre la versión más nueva.
2. En «Assets», descarga el archivo que termina en `-setup.exe`.
3. Ábrelo. Si aparece «Windows protegió su PC», toca **Más información** → **Ejecutar de todos modos**
   (la app todavía no tiene firma digital).
4. Sigue el asistente. No pide permisos de administrador.

Los datos se guardan en `%APPDATA%\bo.elreino.gestionganadera\` (base `ganadera.db` y carpeta `respaldos`).

## Confiabilidad

- Nada se borra: los registros se anulan y siguen en la base.
- Cada importación es una sola transacción: entra todo o no entra nada.
- Respaldo automático diario y antes de cada importación (`VACUUM INTO`).
- Toda acción queda en la tabla `auditoria`.
- El importador en TypeScript da exactamente el mismo resultado que el importador de referencia en Python
  (pruebas con datos inventados en `test/fixtures`; los datos reales del hato nunca se suben al repositorio).

## Estructura

| Carpeta | Qué hay |
|---|---|
| `packages/reglas` | Reglas en TypeScript puro: importador, búsqueda, alertas (con pruebas `node:test`) |
| `src` | Interfaz en React: Inicio, Importar, Animales |
| `src-tauri` | Parte nativa en Rust: base SQLite, migraciones, respaldos |
| `test/fixtures` | Libros de Excel de prueba con datos inventados y su resultado esperado |
| `herramientas` | Importador de referencia en Python, generador de pruebas e íconos |
| `.github/workflows` | Pruebas y compilación del instalador de Windows |

## Para desarrollar

```bash
npm install
npm test            # reglas + lectura de Excel
npm run tipos       # revisión de tipos
npm run tauri dev   # app de escritorio en modo desarrollo
```

`npm run dev` abre la interfaz en el navegador con una base simulada en memoria (solo para ver pantallas).
