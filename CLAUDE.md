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

## Decisiones del 15/10/2026 (v0.3)
- El registro de ASOCEBÚ va en RGN **y** en RGD (si el inventario ya trae un RGD, no se pisa). La migración 0003 completa
  los RGD vacíos de las bases anteriores, con auditoría y un respaldo antes de actualizar.
- Identificación en todas las listas: el chip sin «chip», sin espacios y con los últimos 4 números en negrita; debajo,
  más pequeño, el registro que tenga (L.A., RGD o RGN). Sin chip: arete del chip perdido, N.º de ternero o lomo
  (`src/pantallas/Identidad.tsx`). Toda lista de animales tiene buscador por cualquier identificación (`coincideAnimal`).
- Para aspiraciones la donante se identifica por RGD o Registro L.A. y chip; el lomo no sirve de referencia.
- Empresa (FIV, IATF) es opcional. El acasalamiento de un embrión llega semanas después con el informe de la empresa y
  se anota con su raza esperada.
- Todos los trabajos se crean en JORNADA DE TRABAJO (v0.4); los módulos muestran lo trabajado. Excepciones aprobadas:
  1) datos que llegan después (informe de la empresa, aspiraciones) se completan en el módulo; 2) el parto se registra en
  Nacimientos sobre el nacimiento esperado; 3) correcciones, siempre con motivo. Lo que pasa fuera de la manga va como
  trabajo aislado.
- Control reproductivo: una vaca que estaba preñada y aparece vacía cuenta como aborto sin preguntar; vacía → preñada
  vuelve a registrar la preñez sobre el último servicio. Al final, resumen con cantidad y % de abortos y cambios de estado.
- Nombres de los módulos en MAYÚSCULAS.
- Asistencias en los días de trabajo de un protocolo (v0.3.1): ✔ = trabajada; ASISTENCIA = vino, pero no aplicaba al
  trabajo (no cuenta como animal del programa); FALTÓ o PENDIENTE = era del trabajo y no vino; SE PASÓ = era del
  trabajo y vino, pero se escapó de la manga sin trabajarse (pasa seguido). REFUGO = refugada. Una IATF o FIV sin
  servicios todavía (las IATF 8 y 9 de octubre de 2026, solo con pre-servicios) está «en curso».
- Refugo (v0.3.2): las que vinieron ese día y no entraron (ASISTENCIA o REFUGO) sobre todas las que vinieron, con
  números y %. IATF: solo en el Día 0. FIV de receptoras: en el Día 0 y en la transferencia (también hacen
  pre-servicios). En el prototipo se refuga desde la manga («Refugar», con motivo).
- **Bajas (regla general):** un animal muerto, vendido o descartado se sigue viendo en todos los módulos y listas
  donde participó, con su marca, pero nunca cuenta en ningún contador de animales actuales; queda como historia.
- Cada trabajo se puede bajar a Excel (hoja Resumen + hoja Animales con cada día y las palabras del Excel del dueño).
- En JORNADA DE TRABAJO: registrar animales nuevos, dar de baja y un botón «Terminar jornada» en la manga.

## Decisiones del 15/10/2026 (tarde, v0.3.3)
- FALTÓ y PENDIENTE se muestran siempre como **«No asistió»** (en la app, en el Excel exportado «NO ASISTIÓ»).
  Desde la v0.3.3 el historial guarda «No asistió»; lo guardado antes como «Faltó»/«Pendiente» se lee igual.
- **Los toros llevan su RGD en todos los lugares donde aparecen** («Tsunami (RGD REI-5120)»; si falta, «sin RGD»).
  El Excel no trae el RGD de los toros: se anota en REPRODUCCIÓN › Toros (`toros.rgd`, con auditoría) y una
  importación nueva lo conserva.
- Inseminación aislada (vacas que llegaron preñadas de otro lugar): fecha, toro y RGD del toro; se agrega como evento
  suelto (origen «Anotado a mano…», sin anular nada).
- Listas de trabajos y acasalamiento de receptoras: en una **lista desplegable**, no en botones.
- Resumen de cada trabajo **arriba** de la lista de animales; lo inseminado, transferido o aspirado se destaca y se
  detalla (por toro con su RGD, preñadas, ovocitos).
- Filtros: como en Excel, se puede desmarcar «(En blanco)» = celdas sin dato (antes decía «(vacías)», que en el hato
  se confunde con las vacas vacías). Una celda con solo espacios cuenta como en blanco.
- Próximos módulos: SANIDAD (hay mucho en el Excel para migrar) y las aspiraciones de TRABAJOS_DONANTES.

## Planilla TRABAJOS_DONANTES (aspiraciones, recibida el 15/10/2026; se pasa desde la v0.3.3)
- Hoja «OPU Y AC»: una fila por donante (EID con espacios o 4 números, GRUPO/LOTE, DONANTE = registro, RAZA, NOMBRE,
  NOTA, ESTADO REPRODUCTIVO, ESTADO DE REGISTRO, 1ER y 2DA REC. DE AC = toros recomendados para el acasalamiento) y,
  por cada aspiración, tres columnas: «OPU dd/mm/aa» (✔), «OVOCITOS ASPIRADOS» y «OVOCITOS VIABLES». Una aspiración
  dice «OPU (FERTILIZA)»: FERTILIZA es la empresa que hizo esa aspiración. La última fila es «TOTAL:» (no es un animal).
- Hoja «ASOCEBÚ»: estado de registro de las donantes, toma de muestra de ADN y observación.
- El dueño todavía no registra la producción de embriones, solo aspiraciones y ovocitos.
- `packages/reglas/src/donantes.ts` la lee por títulos, enlaza cada donante por chip (15 números), por registro (también
  compuesto «1296-A - REIL-01» y arete -A) o por los últimos 4 entre las donantes, y crea eventos `aspiracion` (datos:
  aspirados y viables; empresa) y `recomendacion` (toros recomendados y la nota). Cada sesión es un trabajo de tipo
  «Aspiración». Con la planilla real del 15/10/2026: 9 sesiones, 89 de 92 donantes enlazadas (73 por chip, 16 por
  registro), 3 sin enlazar (AFSA-73 muerta, ROI-649 y GRAH-028).

## SANIDAD: lo que hay en el Excel (revisado el 15/10/2026; diseño 1 en el prototipo, esperando respuestas)
- Fuente principal: INVENTARIO GENERAL, bloque «TRABAJO DE ECOGRAFIA, VACUNACIÓN, DESPARACITACIÓN Y SUPLEMENTACIÓN…»
  (los títulos de la fila 2 vienen sin espacios: buscar por título normalizado). Columnas: VACUNA RABIA (MAYO 2026) (✔,
  solo el mes → fecha aprox. 01/05/2026); FECHA DE TOMA DE MUESTRA + RESULTADO (prueba de brucelosis: NEGATIVO o
  BRUCELOSIS+, 29 positivas, todas en LOTE BRUCELOSIS (+)); FECHA DE TRABAJO (fecha de cada animal para las columnas
  siguientes: ECOGRAFIA → REPRODUCCIÓN, LEPTOSPIRA, IBR, BRUCELOSIS = vacuna, CLOSTRIDIUM, IVERMECTINA, ADAPTADOR MIN Y
  VIT); VIT Y MIN dd/mm/27 (DONANTES) ×2 y ADAPTADOR … DONANTES 22/9/26 (fecha en el título; «27» probablemente 2026);
  TRATAMIENTO LEPTOSPIRA (FORTBIÓTICO) (la celda es la fecha); FECHA DE TRABAJO2 (fecha de IMIDOCARB, HEMOLAB (SOLO
  TERNEROS), BIOABORTOGEN, BIOLEPTOGEN, COMPLEJO B, ALBENDAZOL (SOLO TERNEROS)). Las celdas ✔ o «SI» = aplicado.
- Fechas guardadas como fecha de Excel vienen con día y mes invertidos (612 en la muestra de brucelosis, 122 en FECHA DE
  TRABAJO, 110 en ALBENDAZOL): se corrigen como en el inventario. 65 animales con algo en la segunda jornada no tienen
  FECHA DE TRABAJO2 (propuesta: la más común, aprox.).
- Otras hojas: TERNEROS (vacunas por mes en el título, se une por N.º de ternero), hoja «1» (Hemolab 20/7 y 22/7,
  Albendazol; COD. ANIMAL = N.º de ternero, 15 «S/N»), VAC. Y TRATAM. (copia anterior, propuesta: no usarla).
- Diseño 1 (prototipo, página v5): Panel, Trabajos sanitarios (lista desplegable, resumen arriba), Refuerzos y calendario
  (cada cuánto se repite y desde cuándo se puede repetir, por producto), Brucelosis (positivas con decisión, terneras de
  3 a 8 meses sin vacuna), Tratamientos y retiro de leche y carne, Productos (plazos, retiro, frascos con lote y
  vencimiento), Hoja de vida sanitaria y «Pasar del Excel» (cada columna con lo que se entiende, corregible).
- Preguntas abiertas: producto de LEPTOSPIRA e IBR; vacuna de brucelosis cepa 19 o RB51; año de «VIT Y MIN …/27»;
  VAC. Y TRATAM. como copia; plazos de cada producto; retiro de leche y carne; decisiones para las positivas.

## Arquitectura
- `packages/reglas/src`: TypeScript puro (sin dependencias). `importador.ts` aplica las mismas reglas que
  `herramientas/referencia-python/importador_v03.py`; la única diferencia es que busca las columnas por título
  (en la base original da las mismas posiciones: lo prueba `importador.test.ts`). Si se cambia una regla,
  cambiar ambos y regenerar las pruebas: `python3 -I herramientas/referencia-python/generar_prueba.py`.
- `campos.ts`: cómo se interpreta lo que se escribe o pega en cada columna de la planilla (mismas reglas).
  El orden de `CAMPOS_ANIMAL` sigue al INVENTARIO GENERAL para pegar bloques de columnas seguidas.
- `historial.ts`: hoja de vida reproductiva leída de las columnas del INVENTARIO GENERAL (solo TypeScript; la referencia
  Python no la tiene). Los bloques se reconocen por el título del grupo: IATFNo.X, FIVNo.X, ACASALAMIENTO (solo justo
  después de un FIV), CONTROL REPRODUCTIVO, DIAGNÓSTICO REPRODUCTIVO, PRE-SERVICIO y ECOGRAFIA; el papel de cada columna y
  su fecha salen del título. Fechas que faltan (quedan «aprox.»): Día 0 = IA − 10, Día 8 = IA − 2, diagnóstico =
  servicio + 35, transferencia = FIV + 7, control = día 1 del mes. Ecografía: FECHA DE TRABAJO de cada animal (día y mes
  invertidos se corrigen con la mediana de la columna). Punto de partida: preñada activa sin un servicio en los últimos
  300 días que no tenga después un vacía o anestro. Con el Excel real del 14/10/2026: 5.239 eventos, 16 programas
  (IATF 8 y 9 en curso), 144 puntos de partida, 0 columnas sin entender y 1 valor raro. `asistenciaPorDia` resume
  cada día del protocolo; `resumirProgramas(eventos, info, hoy)` marca «en curso» con el último trabajo en 60 días y
  calcula el refugo (`refugoDe`). En los bloques FIV también se leen pre-servicio, Día 0 y Día 8 si el Excel los trae.
- `pegado.ts` y `tsv.ts`: pegar comparando con Excel y leer/escribir el portapapeles de Excel.
- `src/planilla`: planilla genérica (`Planilla.tsx`) y cambios pendientes con deshacer (`operaciones.ts`, sin React).
  `resaltarFinal` pone en negrita los últimos N caracteres de una columna (el chip).
- `src/datos/identidad.ts` (sin React): chip, registro, búsqueda y `conBaja`; `Identidad.tsx` dibuja `ChipAnimal`
  (con la marca de baja). `src/datos/exportar.ts`: Excel de un trabajo con SheetJS (fechas como fechas de Excel,
  chip como texto); se guarda con el comando `guardar_archivo` en Descargas, sin pisar otro archivo.
- `src/pantallas/Reproduccion.tsx` y `src/pantallas/repro/`: pasar el historial, hoja de vida con buscador (e
  inseminación aislada), Trabajos (lista desplegable, resumen arriba, Excel), Donantes y aspiraciones (pasar la
  planilla de donantes), Toros (RGD) y preñadas sin servicio en el Excel. `src/datos/toros.ts`: toro con su RGD.
- SheetJS está incorporado en `vendor/xlsx` (0.20.3, Apache 2.0) y se usa como `file:vendor/xlsx`.
- `src`: React 19 + Vite. `src/datos/api.ts` llama a Tauri o, en el navegador, a `simulado.ts`.
- `src-tauri`: Tauri 2 + rusqlite (bundled). Comandos: `info`, `listar`, `importar`, `guardar_cambios`,
  `guardar_historial` (con `anular_origen`: «Excel», «Planilla de donantes» o vacío para solo agregar, y `accion`),
  `guardar_toros` (RGD con auditoría), `guardar_archivo` (solo .xlsx, en Descargas), `respaldo_crear`, `respaldo_diario`, `respaldos_listar`. `guardar_cambios` solo acepta las
  columnas de `EDITABLES` y guarda en `auditoria` el valor anterior de cada cambio. Al abrir una base de una versión
  anterior se crea un respaldo antes de migrarla.
- Migración 0004: `eventos_repro.datos` (JSON: ovocitos aspirados y viables, RGD de un toro anotado a mano).
- Tabla `eventos_repro` (migración 0003): cada evento con `origen` (de qué columna del Excel salió), `viene_de` (el
  servicio de un diagnóstico) y `fecha_aprox`. La importación los calcula y guarda; para una base ya importada,
  REPRODUCCIÓN → «Pasar el historial» los calcula con las celdas originales guardadas (`origen`, `encabezados` y `mapa`)
  sin volver a importar (`historialDeLaBase`). `guardar_historial` respalda, anula los eventos del Excel de esa
  importación y guarda los nuevos. Pendiente para la v0.4: `importar` anula todos los eventos; cuando existan los de
  la jornada de trabajo, una importación nueva no debe anularlos.
- Las alertas se calculan siempre con los datos actuales (`alertas.ts`); `alertas_importacion` guarda las del momento de importar.

## Cómo probar
- Reglas: `node --experimental-strip-types --test "packages/reglas/test/*.test.ts"` (no necesita npm install).
- Todo en Node sin npm install: `ln -sfn ../vendor/xlsx node_modules/xlsx` y luego
  `node --experimental-strip-types --test "packages/reglas/test/*.test.ts" "src/**/*.test.ts"`.
- Paridad con los datos reales (solo en local, fuera del repo):
  `python3 -I herramientas/referencia-python/exportar_json.py inventario.xlsx asocebu.xlsx /ruta/fuera/del/repo`
  y comparar con `importar()` (resultado esperado con los datos del 13/10/2026: 1.749 animales,
  1.748 activos, 1 muerto, 0 diferencias en las 26 columnas).
- Rust: `cargo test --manifest-path src-tauri/Cargo.toml` (después de `npm run build`). Si en la sesión no se llega a
  crates.io ni a registry.npmjs.org, el SQL de las migraciones se prueba con `sqlite3` de Python, los tipos con `tsc` y
  tipos mínimos de React, y Rust queda para la CI.
- Vista sin npm: un arnés con datos inventados para la base simulada se compila con el esbuild de `/opt/npm-tools`
  (`NODE_PATH=/opt/npm-tools/node_modules`, alias de `@tauri-apps/api/core` a un stub) y se recorre con Playwright.
- El instalador se compila en GitHub Actions (`instalador.yml`). Se publica en Releases la primera vez que
  main llega con una versión nueva (subir la versión en package.json, tauri.conf.json y Cargo.toml); el
  proxy de esta sesión no deja subir etiquetas.

## Commits
Mensajes en español. Terminar con las líneas de atribución que indique la sesión.
