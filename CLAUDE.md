# Guía para trabajar en este repositorio

## El dueño
Médico veterinario zootecnista, Cabaña El Reino (Santa Cruz, Bolivia), ~1.750 animales, registro ASOCEBÚ.
No programa: Claude diseña y programa; él juzga con prototipos y versiones de prueba.

- Todo en español, tratándolo de «tú». Fechas dd/mm/aaaa, coma decimal, punto de miles.
- Textos de la interfaz claros y cortos, sin jerga técnica.

## Reglas que no se rompen
- **Nunca subir datos del hato** (Excel reales, bases `.db`, JSON exportados). Solo código y datos inventados.
  `.gitignore` bloquea `*.xlsx` salvo `test/fixtures/*-prueba.xlsx`.
- Nada se borra: se anula (`anulado = 1`). Toda acción queda en `auditoria`.
- Importaciones en una sola transacción, con respaldo previo (`VACUUM INTO`). Respaldo diario automático.
- Migraciones numeradas en `src-tauri/migraciones/` (se aplican según `PRAGMA user_version`); nunca editar una ya publicada.

## Decisiones del dueño aplicadas en el importador (13/10/2026)
- EID de 4 dígitos = chip perdido; queda el arete con los últimos 4 números y se busca por ellos.
- Destetes y torillos sin chip se identifican por N.º de ternero o lomo (LID).
- Ternero repetido (297): se mantiene, con alerta que sigue hasta corregirlo.
- HOLANDO → Holstein; raza vacía → Pendiente.
- Registros con formato propio (REM-A-9) se importan tal cual.
- Todas las donantes = Multípara + función Donante (él ajusta primíparas en la manga).
- Lote DESCONOCIDO = animales que no vienen hace mucho: alerta «Paradero por confirmar».
- Preñeces incompletas se mantienen como están.
- Fechas con día y mes invertidos se intercambian (el parto probable NO estaba invertido).
- Madres: se buscan también en MUERTES-VENTAS; si no aparecen, se ignora.
- Toros: Magnus Maxima = Magnus, PeakAltaMayo = Mayo, Bastolomeu = Bartolomeu.
- Ternero 188 muerto; terneros 173 y 43 (Girolando, ASOCEBÚ) muertos.
- ASOCEBÚ manda (registro, arete -A, muertes). Se enlaza por N.º de ternero (misma raza), registro,
  arete -A o últimos 4 del chip.

## Lección del 14/10/2026 (v0.1 → v0.2)
El dueño agregó la columna «ARETE ASOCEBÚ (GIROLANDO)» entre TERNERO N° y RGN; la v0.1 leía columnas fijas y
mostró el Registro L.A. como raza y no reconoció el sexo. Desde la v0.2:
- **Nunca leer por posición**: cada columna se busca por su título (`columnas.ts`) y la pantalla Importar muestra
  de qué columna sale cada dato, con ejemplos, y permite corregirlo antes de guardar.
- RGN, RGD, Registro L.A. y Arete ASOCEBÚ (solo Girolando, número-A) son campos separados.
- El dueño quiere poder verificar todo a mano: planilla tipo Excel (filtrar, ordenar, copiar, pegar, deshacer)
  y «Pegar comparando con Excel» (une cada fila por chip, ternero o lomo y deja en amarillo lo distinto).
  La misma planilla servirá para registrar servicios.

## Arquitectura
- `packages/reglas/src`: TypeScript puro (sin dependencias). `importador.ts` aplica las mismas reglas que
  `herramientas/referencia-python/importador_v03.py`; la única diferencia es que busca las columnas por título
  (en la base original da las mismas posiciones: lo prueba `importador.test.ts`). Si se cambia una regla,
  cambiar ambos y regenerar las pruebas: `python3 -I herramientas/referencia-python/generar_prueba.py`.
- `campos.ts`: cómo se interpreta lo que se escribe o pega en cada columna de la planilla (mismas reglas).
  El orden de `CAMPOS_ANIMAL` sigue al INVENTARIO GENERAL para pegar bloques de columnas seguidas.
- `pegado.ts` y `tsv.ts`: pegar comparando con Excel y leer/escribir el portapapeles de Excel.
- `src/planilla`: planilla genérica (`Planilla.tsx`) y cambios pendientes con deshacer (`operaciones.ts`, sin React).
- SheetJS está incorporado en `vendor/xlsx` (0.20.3, Apache 2.0) y se usa como `file:vendor/xlsx`.
- `src`: React 19 + Vite. `src/datos/api.ts` llama a Tauri o, en el navegador, a `simulado.ts`.
- `src-tauri`: Tauri 2 + rusqlite (bundled). Comandos: `info`, `listar`, `importar`, `guardar_cambios`,
  `respaldo_crear`, `respaldo_diario`, `respaldos_listar`. `guardar_cambios` solo acepta las columnas de
  `EDITABLES` y guarda en `auditoria` el valor anterior de cada cambio.
- Las alertas se calculan siempre con los datos actuales (`alertas.ts`); `alertas_importacion` guarda las del momento de importar.

## Cómo probar
- Reglas: `node --experimental-strip-types --test "packages/reglas/test/*.test.ts"` (no necesita npm install).
- Todo en Node sin npm install: `ln -sfn ../vendor/xlsx node_modules/xlsx` y luego
  `node --experimental-strip-types --test "packages/reglas/test/*.test.ts" "src/**/*.test.ts"`.
- Paridad con los datos reales (solo en local, fuera del repo):
  `python3 -I herramientas/referencia-python/exportar_json.py inventario.xlsx asocebu.xlsx /ruta/fuera/del/repo`
  y comparar con `importar()` (resultado esperado con los datos del 13/10/2026: 1.749 animales,
  1.748 activos, 1 muerto, 0 diferencias en las 26 columnas).
- Rust: `cargo test --manifest-path src-tauri/Cargo.toml` (después de `npm run build`).
- El instalador se compila en GitHub Actions (`instalador.yml`). Se publica en Releases la primera vez que
  main llega con una versión nueva (subir la versión en package.json, tauri.conf.json y Cargo.toml); el
  proxy de esta sesión no deja subir etiquetas.

## Commits
Mensajes en español. Terminar con las líneas de atribución que indique la sesión.
