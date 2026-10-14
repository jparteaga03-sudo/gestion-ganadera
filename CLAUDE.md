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

## Arquitectura
- `packages/reglas/src`: TypeScript puro (sin dependencias). `importador.ts` es la traducción exacta de
  `herramientas/referencia-python/importador_v03.py`. Si se cambia una regla, cambiar ambos y regenerar
  las pruebas: `python3 -I herramientas/referencia-python/generar_prueba.py`.
- `src`: React 19 + Vite. `src/datos/api.ts` llama a Tauri o, en el navegador, a `simulado.ts`.
- `src-tauri`: Tauri 2 + rusqlite (bundled). Comandos: `info`, `listar`, `importar`, `respaldo_crear`,
  `respaldo_diario`, `respaldos_listar`.
- Las alertas se calculan siempre con los datos actuales (`alertas.ts`); `alertas_importacion` guarda las del momento de importar.

## Cómo probar
- Reglas: `node --experimental-strip-types --test "packages/reglas/test/*.test.ts"` (no necesita npm install).
- Lectura de Excel con SheetJS: `src/importar/leerExcel.test.ts` (necesita `npm install`; corre en GitHub Actions).
- Paridad con los datos reales (solo en local, fuera del repo):
  `python3 -I herramientas/referencia-python/exportar_json.py inventario.xlsx asocebu.xlsx /ruta/fuera/del/repo`
  y comparar con `importar()` (resultado esperado con los datos del 13/10/2026: 1.749 animales,
  1.748 activos, 1 muerto, 0 diferencias en las 26 columnas).
- Rust: `cargo test --manifest-path src-tauri/Cargo.toml` (después de `npm run build`).
- El instalador se compila en GitHub Actions (`instalador.yml`); al subir una etiqueta `v*` se publica en Releases.

## Commits
Mensajes en español. Terminar con las líneas de atribución que indique la sesión.
