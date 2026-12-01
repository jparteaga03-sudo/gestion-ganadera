# Guía para trabajar en este repositorio

## El dueño
Médico veterinario zootecnista, Cabaña El Reino (Santa Cruz, Bolivia), ~1.750 animales, registro ASOCEBÚ.
No programa: Claude diseña y programa; él juzga con prototipos y versiones de prueba.

- Todo en español, tratándolo de «tú». Fechas dd/mm/aaaa, coma decimal, punto de miles.
- Textos de la interfaz claros y cortos, sin jerga técnica.

## Reglas que no se rompen
- **Textos: la primera letra de cada oración, frase o palabra suelta va SIEMPRE en mayúscula (también cada fragmento separado por « · »). Usar mayusculaInicial/frases** (`packages/reglas/src/texto.ts`). No se tocan códigos y registros (REI-41, …0636), unidades tras un número («12 L»), palabras en medio de una oración ni los nombres que vienen del Excel del dueño. TablaDatos, la planilla y las píldoras (Etiqueta) ya aplican `frases` al mostrar.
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
- Todos los trabajos se crean en JORNADA DE TRABAJO (versión 0.5); los módulos muestran lo trabajado. Excepciones aprobadas:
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

## SANIDAD (decisiones del 16/10/2026; en la app desde la v0.4.0)
- LEPTOSPIRA e IBR = vacunas reproductivas **Tecnovax**. Vacuna de brucelosis = **cepa 19**. Todo «VIT Y MIN» (también
  «…/27», que es 2026) = **Adaptador Min + Adaptador Vit** (dos productos con una marca). VAC. Y TRATAM. no se usa (copia
  anterior). La hoja «1» tampoco: su Hemolab y su Albendazol ya están en las columnas CY y DC del INVENTARIO.
- **«¿Cuándo volver a aplicar?» se pregunta al crear cada trabajo** (campaña, jornada o trabajo aislado) y, al pasar el
  Excel, en cada columna; no va en el producto. Se guarda en cada aplicación (`eventos_sanidad.repetir_dias`: días; -1 =
  una sola vez; NULL = sin recordatorio). Un trabajo y producto tiene una sola respuesta (si una columna de TERNEROS se
  une a un trabajo del INVENTARIO, manda la del INVENTARIO). Se puede contestar o cambiar después en SANIDAD › Refuerzos
  (`guardar_refuerzo`, con auditoría) y volver a pasar el Excel lo conserva (`eleccionesConLoGuardado`).
- Retiro de leche y carne: sí, con avisos (en la manga, v0.5). Los días son los de la etiqueta y se anotan en
  SANIDAD › Productos (NULL = falta; 0 = no tiene); no se inventan.
- **Positivas a brucelosis: se separan en un lote aislado y se venden o sacrifican cuanto antes.** La app las muestra
  «por salir» (con días desde el resultado, si están en el lote aislado y si están en ordeño = función Ordeño, en el Excel
  el lote LECHERIA; se corrige con el lápiz); con baja salen de los contadores y quedan como historia.
- Terneras sin cepa 19: lactantes y destetes hembra sin baja, sin la vacuna, por edad (3 a 8 meses = pendientes).

## SANIDAD: cómo se lee el Excel (`packages/reglas/src/sanidad.ts`)
- Desde la primera columna de trabajos del INVENTARIO GENERAL, por título normalizado (los títulos vienen sin espacios):
  toma de muestra + RESULTADO (prueba de brucelosis), FECHA DE TRABAJO / FECHA DE TRABAJO2 (fecha de cada animal para las
  columnas que siguen), ECOGRAFIA (va a REPRODUCCIÓN) y cada producto (`REGLAS`). Una columna que parece sanitaria sin
  producto conocido se muestra con «No pasar» para que el dueño elija. Se lee de las celdas guardadas al importar
  (`animales.origen`): no hace falta el archivo. La hoja TERNEROS (opcional) se lee del archivo, se une por N.º de
  ternero y raza y no repite lo que ya está en el INVENTARIO (mismo producto a ±45 días).
- Fecha de cada celda: la escrita en la celda (día y mes invertidos se corrigen con `fechasDeColumna`, con la FECHA DE
  TRABAJO de la jornada como referencia), la del título (un año futuro «27» = este año; solo el mes = día 1, aprox.), la
  FECHA DE TRABAJO del animal o, si falta, la más común de la jornada (aprox.). En una columna de fechas propias (un
  tratamiento), un ✔ lejos de esas fechas toma la mediana de la columna (aprox.). Las fechas a más de 30 días del resto
  se muestran para revisarlas («lejanas»).
- Desde el 16/10/2026 `fechasDeColumna` intercambia día y mes cuando la fecha queda a más de 30 días del centro de la
  columna y al intercambiar queda a 30 o menos (antes 45: se escapaba el 07/08 de una jornada del 22/06 al 08/07).
- Trabajos: «Jornada sanitaria · junio 2026» (cada FECHA DE TRABAJO, por el mes de su fecha más común), «Muestreo de
  brucelosis · junio 2026», «Tratamiento de leptospirosis (Fortbiótico) · julio 2026», «Adaptador Min y Vit · donantes ·
  09/07/2026», «Vacuna antirrábica · mayo 2026».
- Con el Excel real del 15/10/2026 (copia local): 17.369 aplicaciones, tratamientos y pruebas (17.503 con TERNEROS) de
  1.669 animales, 8 trabajos, 844 fechas corregidas (612 de la muestra, 122 de FECHA DE TRABAJO, 110 de ALBENDAZOL),
  29 positivas (todas en LOTE BRUCELOSIS (+), 2 en ordeño). TERNEROS: 201 de 238 terneros encontrados.

## PESAJES (decisiones del 20/10/2026; en la app desde la v0.4.1)
- Pesos, condición corporal (1 a 5 con decimales, se escribe a mano), calificación para el servicio del Día 0 (Buena y
  Regular entran al pre-servicio; Refugo y Preñada no; la nota del Excel se guarda) y asistencias (Vino, Vino sin
  pesarse, Se pasó). Tabla `eventos_trabajo` (migración 0006; en `TABLAS`: una importación nueva los anula y se vuelven a
  pasar, igual que lo sanitario, hasta la 0.5). Comando `guardar_trabajos` (respalda con `anular_origen`, guarda
  `config.pesos_pasar`, audita `pasar_pesos`).
- **Fechas que no están en el Excel**: Día 0 de las L.A. = **19/10/2026**; peso de ingreso de las donantes = **14/08/2026**
  (la pantalla las propone; el dueño puede cambiarlas). Las columnas del Día 0 (EVALUACIÓN REPROD., PESO, CC) comparten
  la fecha. La hoja PESAJES del INVENTARIO no se usa. De PESAJES_DESTETES **no se guardan HABILIDAD MATERNA ni LOTE
  ASIGNADO**; la CC toma la fecha del último pesaje del archivo (aprox.). Un peso fuera de 20–1.300 kg (CC 1–5, peso al
  nacimiento 10–80) no se pasa: se muestra para revisarlo en el Excel.
- Cómo se lee (`packages/reglas/src/pesajes.ts`): columnas por título normalizado (`PESO`, `CC`/`CONDICIONCORPORAL`,
  `EVALUACIONREPROD…`, `PESOALNAC…` (fecha = nacimiento), `PESODEINGRESO`, `PESAJE dd/mm/aa` / `ASIST. Y PESAJE …` /
  `PESAJE COMERC. …`, `DESTETES dd/mm/aa` = solo asistencia); celdas: número = peso o CC; ASISTENCIA / ✔ / SI = vino sin
  dato; SE PASÓ; PENDIENTE / FALTÓ / NO / «-» = no vino (no se guarda nada); BUENA / REGULAR (con nota entre paréntesis
  o después), REFUGO / MALA, PREÑADA. Trabajos: «Pesaje · 20/08/2026», «Pesaje comerciales · 02/10/2026», «Día 0 L.A. ·
  19/10/2026», «Peso de ingreso · 14/08/2026», «Peso al nacimiento», «Destete · 05/10/2026», «Pesaje de destetes · …».
  Ganancia diaria = (peso − anterior) / días (`gananciaDiaria`); «Último peso» (`ultimoPeso`) va en la ficha y en la hoja
  de pesos, y es lo que mostrará la manga.
- Con el Excel real del 20/10/2026 (copia local): 3.014 datos (2.175 pesos) de 1.259 animales, 12 trabajos; Día 0 L.A.:
  116 calificadas (Buena 67, Regular 33, Refugo 6, Preñada 10), 117 pesos (promedio 367,4 kg), 115 CC; PESAJES_DESTETES:
  197 de 257 terneros enlazados (57 con N.º de ternero que no está en la base, 3 sin número).

## BAJAS y la hoja MUERTES-VENTAS (20/10/2026; en la app desde la v0.4.2)
- El inventario solo trae animales ACTIVO / EN PRODUCCIÓN: los muertos, vendidos y descartados están en MUERTES-VENTAS.
  Desde la 0.4.2 **los que no están en el inventario entran a la app como animales con baja** (`fila` negativa = fila de
  esa hoja; `origen` vacío, así los lectores de sanidad y pesos los saltan; sin funciones; lote de la hoja o DESCONOCIDO).
  Los que sí están (y seguían activos) quedan con la baja, como antes. Aviso `bajasagregadas` al importar.
- `animales.baja_fecha`, `baja_fecha_aprox`, `baja_causa` (migración 0007); `baja` sigue siendo el texto leído. `estado`:
  Muerto, Vendido o Descarte (`TIPO_BAJA`; antes DESCARTE daba «Baja»).
- Fecha de la baja (`fechaBaja`): fecha de Excel, dd/mm/aaaa, mm/dd/aaaa cuando el día no puede ser mes (9/20/2026) o
  cuando queda en el futuro (5/12/2026 = 12 de mayo), «AGOSTO DE 2026» = día 1 aprox., DESCONOCIDA = sin fecha.
- El registro puede venir repetido en la columna del ternero (ROI-649): no es N.º de ternero. Un registro escrito en
  RGN-RGD va a RGN y RGD; «139-A» es arete ASOCEBÚ; «0-000» no es nada.
- Pantalla BAJAS: por causa (`causaCorta` agrupa «MUERTE POR APARENTE PICADURA DE VIBORA» → Picadura de víbora), por mes,
  por categoría, lista con Excel. Dar de baja desde la app (con motivo, comprador y precio) llega con la 0.5+.
- Con el Excel real del 20/10/2026: 52 animales de MUERTES-VENTAS agregados (48 muertes, 4 descartes); 30 muertes en 2026
  (16 terneros); causa principal hipotermia (7), 25 con causa desconocida y 18 sin fecha.

## JORNADA DE TRABAJO, la manga (20/10/2026; en la app desde la v0.5.0; diseño = prototipo revisión 9)
- Tablas `jornadas` y `pasadas` (migración 0008; en `OTRAS_TABLAS`: una importación no las anula). Lo que deja cada pasada
  va a `eventos_trabajo` con `pasada_id` y `origen` «Manga · <jornada> · hh:mm» (asistencia siempre; peso, CC y
  calificación si se cargaron), así PESAJES y la ficha lo muestran sin nada más. Comandos `guardar_jornada` (nueva o
  cambios de `EDITABLES_JORNADA`), `guardar_pasada` (nueva o corregida: anula los eventos anteriores de esa pasada e
  inserta los nuevos, en una transacción) y `anular_pasada`.
- **Una importación nueva no anula lo de la manga**: la interfaz manda `reenlaces` (animal anterior → animal nuevo por
  chip, arete del chip perdido + lomo, N.º de ternero, registro o arete -A: `reenlacesDeImportacion`) y `importar`
  cambia el `animal_id` de los eventos «Manga…» y de las pasadas; lo que queda sin animal se anula y se informa
  (`mangaReenlazados`, `mangaSinAnimal`). Lo del Excel sí se anula y se vuelve a pasar, como antes.
- Reglas (`packages/reglas/src/jornada.ts`): tipos de jornada con lo que se hace (Día 0 = calificación + peso + CC;
  Pesaje = peso + CC; Asistencia), la lista = activos de los lotes elegidos (sin lotes = todos), `leerLectura` (lo que
  escribe el bastón: chip de 15, 4 números, lomo, ternero, registro; con un lomo repetido elige el activo; «1/2/3» es
  la calificación del animal en la manga), `leerNumero` (coma decimal; un chip en la casilla de peso es una lectura
  nueva), `pesoRaro` (más del 15 % contra el último peso: se pide un segundo Enter), `eventosDePasada`,
  `resumirJornada` (en lista, vinieron, faltan, trabajadas, refugadas, por calificación, por lote).
- Calificación: Buena / Regular entran al servicio; **Mala = Refugo con motivo** (`MOTIVOS_REFUGO`; «Preñada» queda como
  calificación Preñada); el peso y la CC de una refugada se guardan igual. «No trabajar» con motivo
  (`MOTIVOS_NO_TRABAJAR`): queda solo la asistencia («Vino sin aplicar»; «Se escapó de la manga» = «Se pasó», y si vuelve
  a pasar se trabaja). Leer de nuevo un animal que ya pasó hoy corrige esa pasada (no crea otra). Cada pasada se
  guarda sola al momento (la asistencia al leer, el resto a medida que se carga); «Anular esta pasada» la anula con
  sus eventos. Un animal de otro lote se trabaja igual y queda «fuera de lista»; un animal con baja, positivo a
  brucelosis o con retiro vigente se avisa en rojo.
- Queda para las próximas versiones (del prototipo revisión 9): protocolos con varios días (pre-servicio, Día 8, Día 10)
  y su calendario, grupos por potrero con color y «mover al grupo», «cambiar lo que se hace desde ahora» (solo
  asistencia), lo sanitario y reproductivo en la manga, dar de baja desde la app, las pasadas del bastón sin PC.

## La cara de la app = el prototipo aprobado (decisión del 20/10/2026; v0.5.1)
- La app se tiene que ver como el lienzo v3 (revisión 9), no solo comportarse como él. Hasta la 0.5.0 cada pantalla se
  dibujó con un estilo básico propio: el dueño lo señaló y pidió corregirlo. Desde la 0.5.1 (`src/estilos.css`):
  paleta del lienzo (`:root`), cabecera oscura #17251F con «‹ Volver», «Inicio», EL REINO, las migas («Inicio › Jornada
  de trabajo», `TITULOS` en App.tsx), «Hoy, martes 20 de octubre de 2026», el punto verde y «Todo guardado» / «Cambios sin
  guardar en ANIMALES». **No hay barra de módulos arriba**: se navega desde INICIO (tarjetas de módulos) y con Volver.
- INICIO como el lienzo: título «Cabaña El Reino», franja verde «JORNADA DE TRABAJO» con las jornadas abiertas y los
  botones Manga / + Nueva jornada, tarjetas de módulos en el orden del lienzo con su color y su insignia (Listo /
  Próximamente: Calendario, Candidatas a descarte, Producción lechera, Nacimientos, ASOCEBÚ), paneles Animales activos ·
  Por tropa · Registros por raza, y Próximas a parir · Alertas · Próximas fechas de trabajo (jornadas abiertas y
  refuerzos). «Preguntar a la app» del lienzo todavía no existe: no se muestra.
- JORNADA DE TRABAJO: subnavegación oscura (Manga · + Nueva jornada · Avance · Jornadas · Nueva campaña [próximamente]) con
  «Jornada activa: …». La manga con la distribución del lienzo: barra de la jornada (estado, avance en %, contadores
  HOY como píldoras, «Ver quiénes faltan» y «Pasaron hoy» en un cajón lateral con filtro por lote), casilla de lectura
  con «Buscar» y la banda de aviso al lado (verde OK · ámbar ya pasó / fuera de lista / varios · rojo no está / baja),
  ficha corta a la izquierda (chip grande con los 4 últimos resaltados, losetas Lote / Estado / Categoría / Funciones /
  Reproductivo, «Lo que hay que saber», avisos, la pasada guardada, «Ver ficha completa» abre la ficha de ANIMALES
  flotante) y «Trabajo de hoy» a la derecha (tareas de la jornada con su estado, calificación 1/2/3, peso y condición con
  el anterior, nota, «¿Es correcto?» del 15 % con botón, no trabajar con motivos, pie fijo Anular · No trabajar · Guardado).
- Letra: el lienzo usa Barlow e IBM Plex Mono (OFL). Desde la sesión de Claude no se pueden descargar: `font-family` las
  nombra primero y cae a Segoe UI / Consolas. Cuando se puedan traer los archivos, van en `src/fuentes/` con `@font-face`.
- Pestañas (`.pestanas`) = botones del lienzo (borde 2 px, la activa oscura). Títulos de sección = 11 px mayúsculas
  (`.etiqueta-seccion`, `h3`). Tarjetas `.panel` con borde #D3DAD6; `.panel.raya` con color a la izquierda.

## Correcciones del 24/10/2026 (v0.5.2)
- **La columna ESTADO del Excel ya no marca el ordeño**: solo dice ACTIVO (antes EN PRODUCCIÓN = en ordeño). La función
  Ordeño sale del lote LECHERIA al importar y se corrige a mano. Cambiado también en `importador_v03.py` y en la planilla
  (escribir EN PRODUCCIÓN da Activo, sin Ordeño).
- **Lápiz ✎ en cada lista**: `ChipAnimal` lo muestra solo si hay editor (`EditorAnimal`, contexto que da App) y no se
  pide `sinLapiz` (dentro de botones de selección, para no anidar botones). En la planilla de ANIMALES, en el número de
  cada fila (`alEditar`). Abre `EditarAnimal.tsx`: los campos de `CAMPOS_ANIMAL` con sus mismas reglas y `guardar_cambios`
  (auditoría con el valor anterior), funciones como botones, y las alertas del animal con «No corresponde…» (motivo) o
  «Activar otra vez». Tabla `alertas_silenciadas` (migración 0009, en `OTRAS_TABLAS`, sigue al animal en una importación
  nueva por `reenlaces`), comando `guardar_alerta` ({silenciar: fila} o {reactivar: id}). App calcula `alertasTodas` y
  saca de `alertas` las desactivadas (por animal y `tipoAlerta`).
- **Todas las listas usan `src/componentes/TablaDatos.tsx`**: filtro por columna como en Excel (`MenuFiltro` de la
  planilla: ordenar, buscar, marcar o desmarcar cada valor y «(Vacías)»), «N de M» y «Quitar filtros», cabecera fija, alto
  propio y una barra horizontal arriba sincronizada con la de abajo (no hace falta bajar al final para deslizarse de
  lado); de a 300 filas con «Mostrar más». Cada columna da `valor` (para filtrar y ordenar; fechas en ISO) y `celda`.
  La única tabla sin convertir es la de «Datos originales de tu Excel» de la ficha (clave y valor).
- **Tono azul petróleo y pizarra** (más oscuro y empresarial): cabecera #0F1B2D con degradé, primario #1C5D7A, acento
  #2A7F86, neutros grises azulados, tarjetas con sombra suave; el verde queda para lo que está bien (OK, Buena, entran).
  Los colores del lienzo se pasaron con un mapa (`#1F6B4A`→`#1C5D7A`, `#17251F`→`#0F1B2D`…). El lienzo del prototipo
  todavía tiene el verde: si el dueño aprueba el tono, se le aplica el mismo mapa.

## Manga compacta, colores por dato y firma (24/10/2026; v0.5.3)
- La manga entra entera en una laptop de 14" (1366×768) sin deslizar: barra de la jornada en una línea (tropas de la
  jornada con su color, contadores, %, Faltan · Pasaron · Avance · Terminar), lectura y banda bajas, tareas como chips,
  calificación de 34 px, peso y CC de 38 px. Abajo, **«Últimos leídos»**: las 10 últimas pasadas en una fila (hora, los
  4 últimos del chip, lo cargado, «otra tropa»), con el color de su tropa; tocar una la corrige.
- **Cada variante de un dato tiene su color** (`src/colores.ts`): tropa (`colorTropa`: 16 colores por orden alfabético
  de todas las tropas, el mismo en INICIO, la manga y las listas), estado, categoría, cada función y estado reproductivo.
  Si el animal leído no es de la jornada: loseta de la tropa con anillo rojo «¡no es de esta jornada!» y banda roja
  «OTRA TROPA: …».
- **Firma fija** en la cabecera, debajo de EL REINO: «MVZ. Juan Pablo Arteaga R.» (pedido del dueño: acredita su
  creación). No se quita ni se cambia sin que él lo pida.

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
- `src/pantallas/Sanidad.tsx` y `src/pantallas/sanidad/`: Panel, Trabajos sanitarios (lista desplegable, resumen arriba,
  Excel), Refuerzos, Brucelosis, Tratamientos y retiro, Productos (editables, con auditoría) y Hoja de vida sanitaria
  (también en la ficha del animal); «Pasar del Excel» (`Pasar.tsx`) con cada columna, lo que se entiende y qué revisar.
  `src/datos/exportarSanidad.ts`: Excel de un trabajo sanitario y de listas.
- `src/pantallas/Reproduccion.tsx` y `src/pantallas/repro/`: pasar el historial, hoja de vida con buscador (e
  inseminación aislada), Trabajos (lista desplegable, resumen arriba, Excel), Donantes y aspiraciones (pasar la
  planilla de donantes), Toros (RGD) y preñadas sin servicio en el Excel. `src/datos/toros.ts`: toro con su RGD.
- SheetJS está incorporado en `vendor/xlsx` (0.20.3, Apache 2.0) y se usa como `file:vendor/xlsx`.
- `src`: React 19 + Vite. `src/datos/api.ts` llama a Tauri o, en el navegador, a `simulado.ts`.
- `src-tauri`: Tauri 2 + rusqlite (bundled). Comandos: `info`, `listar`, `importar`, `guardar_cambios`,
  `guardar_historial` (con `anular_origen`: «Excel», «Planilla de donantes» o vacío para solo agregar, y `accion`),
  `guardar_toros` (RGD con auditoría), `guardar_sanidad` (productos sin repetir por clave + eventos; con `anular_origen`
  «Excel» respalda y reemplaza lo pasado; guarda en `config.sanidad_pasar` lo elegido para cada columna),
  `guardar_productos` (solo los campos de `EDITABLES_PRODUCTO`, con auditoría), `guardar_refuerzo`, `guardar_archivo` (solo .xlsx, en Descargas), `respaldo_crear`, `respaldo_diario`, `respaldos_listar`. `guardar_cambios` solo acepta las
  columnas de `EDITABLES` y guarda en `auditoria` el valor anterior de cada cambio. Al abrir una base de una versión
  anterior se crea un respaldo antes de migrarla.
- Migración 0004: `eventos_repro.datos` (JSON: ovocitos aspirados y viables, RGD de un toro anotado a mano).
- Migración 0005: `productos_sanitarios` (una importación nueva no los anula: `OTRAS_TABLAS`) y `eventos_sanidad`
  (están en `TABLAS`: una importación nueva los anula porque los animales cambian de id; se vuelven a pasar).
- Migración 0006: `eventos_trabajo` (pesos, CC, calificación del Día 0, asistencias; en `TABLAS`). Comando `guardar_trabajos`.
- Migración 0007: `animales.baja_fecha`, `baja_fecha_aprox`, `baja_causa`.
- Migración 0009: `alertas_silenciadas` (alertas desactivadas con el lápiz).
- Migración 0008: `jornadas`, `pasadas` y `eventos_trabajo.pasada_id` (JORNADA DE TRABAJO). Desde la 0.5.0 `importar` conserva
  lo de la manga (ver JORNADA DE TRABAJO).
- Tabla `eventos_repro` (migración 0003): cada evento con `origen` (de qué columna del Excel salió), `viene_de` (el
  servicio de un diagnóstico) y `fecha_aprox`. La importación los calcula y guarda; para una base ya importada,
  REPRODUCCIÓN → «Pasar el historial» los calcula con las celdas originales guardadas (`origen`, `encabezados` y `mapa`)
  sin volver a importar (`historialDeLaBase`). `guardar_historial` respalda, anula los eventos del Excel de esa
  importación y guarda los nuevos. `importar` anula los eventos del Excel (reproductivos, sanitarios y de pesos) y los
  de la manga (origen «Manga…») los conserva y vuelve a enlazar (desde la 0.5.0).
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
- Vista sin npm: `herramientas/sin-npm/` (ver su LEEME): tipos con `tsc -p herramientas/sin-npm/tsconfig.json` (sus tipos
  mínimos de React están en `tipos-react.d.ts`: si se usa algo nuevo de React, agregarlo ahí),
  interfaz con `construir-vista.sh` (esbuild de `/opt/npm-tools`, alias de `@tauri-apps/api/core` a un stub, base
  simulada) y recorridos con Playwright de Python (`recorrido-sanidad.py`, `recorrido-pesajes.py`, `recorrido-jornada.py`,
  con una copia del Excel fuera del repo).
- Estado de la CI y de Releases: `gh api repos/jparteaga03-sudo/gestion-ganadera/actions/runs?per_page=3` (el proxy pone
  las credenciales aunque GH_TOKEN parezca inválido).
- El instalador se compila en GitHub Actions (`instalador.yml`). Se publica en Releases la primera vez que
  main llega con una versión nueva (subir la versión en package.json, tauri.conf.json y Cargo.toml); el
  proxy de esta sesión no deja subir etiquetas.

## Commits
Mensajes en español. Terminar con las líneas de atribución que indique la sesión.

## Correcciones de la manga, calificación y candidatas a descarte (24/10/2026; v0.5.4)
- La firma «MVZ. Juan Pablo Arteaga R.» solo se ve en INICIO, pequeña y semitransparente.
- Casilla de lectura: «Escanea o introduce el método de identificación disponible», letra pequeña, sin calificaciones.
- Banda de aviso: solo ✓ con «N.º X de hoy · hh:mm»; si no aplica, ⚠ con el porqué (otra tropa, con baja) y el N.º y la hora.
- Calificación del Día 0 en lista desplegable: BUENA, REGULAR, REFUGO (con motivo), DESCARTE (con motivo). Las teclas 1 a 4 en la casilla siguen funcionando. «Preñada» de los Excel viejos cuenta como refugo.
- DESCARTE deja resultado «Descarte» y el animal aparece en CANDIDATAS A DESCARTE (manuales: última calificación Descarte y activo). Las automáticas por infertilidad quedan para después.
- AVANCE muestra cada calificación con su número y la lista de motivos.

## PRODUCCIÓN LECHERA, bajas con destino y manga 0.6 (25/10/2026; v0.6.0)
- Respuestas del dueño: destinos de un descarte o venta = **Matadero, Consumo interno, Venta en pie**; venta con comprador,
  peso (kg) y precio total (Bs), opcionales. Al 11/09/2026 valen **52** vacas en producción (no 54 del cuadro). La leche:
  **solo controles por vaca** (no el total diario del tanque) y **también con el bastón** (jornada «Control lechero»).
  Hoja ASOCEBÚ de adultas: la columna «INFORMACIÓN PREVIA A REVISIÓN» eran anotaciones suyas → **no se usa**, vale el
  registro real. El grupo HGA-… con «21/10/26» **no vino ese día: no se les tomó muestra** (aunque diga SI).
- Bajas: migración 0010 (`baja_destino`, `baja_comprador`, `baja_peso`, `baja_precio`); del Excel el destino sale del
  texto de la causa (`destinoDeCausa`); dar de baja desde el lápiz ✎ (o «Confirmar descarte…» en Candidatas a descarte),
  «Volver a activo» deshace. EDITABLES de Rust incluye las columnas de baja.
- Leche (`packages/reglas/src/leche.ts`): hoja cuyo nombre contiene LECHER; columnas por título «ESTADO fecha»,
  «PESAJE fecha AM/PM», «PRODUCCIÓN TOTAL/DIA fecha»; fecha siempre del título (día/mes). Enlace: chip de 15; si no, lomo
  único; si no, últimos 4 entre hembras (35 chips de 14 números en la hoja real). Evento `eventos_trabajo` tipo **leche**:
  valor = litros del día, texto = En producción / Seca, `datos` = { am, pm }; origen «Leche · Excel …» (anular_origen
  «Leche · Excel», así pasar pesos —«Excel»— no los anula). El resumen por control lo calcula la app (solo vacas en
  producción; los litros escritos como texto también suman: el cuadro del Excel con SUMA no los contaba).
- Manga (imagen del 25/10): sin el recuadro «Pasada N…» (redundante), sin texto dentro de la casilla de lectura, pie =
  ✓ GUARDADO + lista «Otras acciones» (No trabajar con motivo, Anular, Se escapó → si vuelve a pasar ese día, banda roja
  «¡Cuidado! Se escapó…» y queda lista para trabajar, con nota), los últimos leídos llenan hasta abajo
  (`.manga-pagina` mide 100vh − 84 px). En lugar de «Lo que hay que saber»: botones Reproducción / Sanidad / Pesos / Leche
  (panel encima de la manga), ternero al pie o madre, último parto, último servicio con toro y resultado, genealogía
  (padre, madre o donante + receptora, método, hijos vivos y muertos), **línea de asistencias al último protocolo**
  (boceto para aprobar: puntos con color y nota al pasar el mouse) y alertas. Registro con colores (RGD azul, RGN
  celeste, L.A. violeta, arete ASOCEBÚ ámbar) y estado ASOCEBÚ por etapa (provisional, `estadoAsocebu`). Día 0: toro o
  semen asignado (evento tipo **toro**) y la nota se llama «Nota de la calificación».
- Familia (`packages/reglas/src/familia.ts`): ternero al pie = hijo vivo LACTANTE parido por la vaca; nunca en tropa de
  lechería; deja de serlo al pasar a DESTETE. Pendiente de confirmar con el dueño (preguntas del 25/10).
- Gráficos propios en SVG (`src/componentes/Graficos.tsx`): una serie, línea 2 px, puntos, dato al pasar el mouse.

## CAMPAÑAS, selección por trabajos y por datos, gestación (25/10/2026; v0.7.0)
- Respuestas del dueño (25/10): una campaña no es solo un protocolo, es cualquier trabajo de varios días. Selección con dos
  bloques que se combinan: **por trabajos** (solo los TRABAJADOS o solo los NO trabajados en los trabajos elegidos;
  trabajado = se le aplicó algo, la sola asistencia no cuenta) y **por datos** (cada columna con su lista tipo Excel,
  con «(En blanco)»). Tropas de destino existentes o creadas al empezar. Toro: a veces se asigna en la manga y a veces
  antes, separando por toro (para no buscar pajuelas de distintas canastillas). Ternero al pie, deducir método de
  concepción: aprobados. Preñada en la manga: tiempo de gestación y fecha esperada de parto.
- Migración 0011: `campanas` (nombre, tipo libre, desde, hasta, nota, seleccion = texto, tropas = JSON, estado) y
  `campana_animales` (tropa_destino, toro); `jornadas.campana_id`. Comando `guardar_campana` (nueva / cambios /
  `animales` reemplaza la lista / `cambios_animales`), con auditoría; `campana_animales` se reenlaza al importar.
- La lista de una jornada de campaña son los animales de la campaña: App la calcula (`jornadasEf`), así sigue al animal
  aunque se reimporte. Reglas en `packages/reglas/src/campanas.ts` (`trabajosElegibles`, `seleccionarPorTrabajos`,
  `pasadaTrabajada`, `gestacion` = servicio + 283 días si no hay parto probable).
- Pantallas: JORNADA › Campañas (lista, nueva, detalle con asignar tropa/toro a los filtrados, asistencia por jornada,
  terminar = confirmar cambios de tropa → cambia el lote con auditoría). En la manga: loseta «Va a la tropa», botones de
  tropa de destino, toro de la campaña ya escrito (y si se cambia en la manga, se guarda en la campaña), aviso rojo si
  la madre y su ternero van a tropas distintas, «No aplica: no es de la campaña».
## ASOCEBÚ (decisiones del 25/10/2026; fase 1)
- Datos fijos: criador Agustin Adolfo Landivar Olmos; código REI (Nelore), REIG (Gyr), REIL (Girolando); cabaña EL REINO;
  Santa Cruz; provincia Ñuflo de Chavez; categoría siempre «PO». La columna «OR» no se llena; «Control Asocebu» y el
  color van vacíos. Nombre del ternero: solo al crear la CDN (la app avisa si ya se usó).
- Solo entran cruzamientos con padre Y madre con registro (`tieneRegistro`: RGD, L.A., RGN, arete ASOCEBÚ, Holstein
  ASOCRALE; los toros de la cabaña tienen registro: basta el toro conocido, y si falta su RGD se avisa). En la CDS va todo
  servicio aunque el diagnóstico salga vacía. Holstein se insemina con Gyr → documento Girolando (`razaAsocebu`).
- Numeración por tipo (CDS/CDN), método (IA, MN, FIV; TE en CDN) y raza: el primero lo escribe el dueño; después
  `siguienteNumero`. Más filas que el formulario (20 CDS, 15 CDN, 10 FIV) → varios documentos con números seguidos.
- Plazo (corregido la misma tarde, ver «Ajustes» abajo): CDS 15 días desde el servicio; CDN 45 días desde el primer
  ternero de la camada = trabajo reproductivo del servicio de la madre.
- CDN: terneros con padre y madre genética registrados (en FIV la donante), que no están en el archivo de terneros de
  ASOCEBÚ; método por la familia (`metodoConcepcion`); el N.º de su CDS sale del documento que comunicó ese servicio.
  Al crear una CDN, cada ternero queda con RGN «Pendiente» (`asocebu_estados`).
- Estados por etapa (RGN, RGD, LA): `asocebu_estados`, el último por fecha vale; revisión en la app con motivo
  (pendiente por hernia umbilical hasta que se opere, etc.). Hoja «ASOCEBÚ» de TRABAJOS_DONANTES (`leerAdultasAsocebu`):
  REGISTRADA → RGD aceptado; LIBRO ABIERTO → LA aceptado; PENDIENTE LA → LA pendiente; PENDIENTE → RGD pendiente;
  «INFORMACIÓN PREVIA A REVISIÓN» no se usa; observación que es solo una fecha = no vino → ADN «No»; chip «82 …» de 14
  números = le falta el 9. Con el archivo real: 187 filas, todas enlazadas (146 por chip, 41 por registro).
- Formularios oficiales: NO van en el repositorio. El dueño carga cada plantilla .xlsx una vez (`asocebu_plantillas`, en
  base64) y la app la llena conservando el formato: ubica cada etiqueta con SheetJS y escribe en el XML de la hoja dentro
  del zip (`src/datos/plantillaAsocebu.ts`, `formulariosAsocebu.ts`). Sin plantilla: Excel simple con los mismos datos.
- Embriones FIV (`embriones_fiv`): sesión por donante y toro con OPU, FIV, dosis, viables, transferidos, congelados,
  stock y receptoras con fecha; se pueden proponer desde las transferencias del Excel. Base de la CDS FIV.
- Donantes: puntaje automático 0–100 (`calificarDonantes`) = promedio de percentiles dentro de la raza (viables por
  aspiración, preñez por embrión, leche de las hijas o ganancia de los hijos). Árbol genealógico completo: fase 2.
- Migración 0012 (`asocebu_documentos`, `asocebu_estados`, `embriones_fiv`, `asocebu_plantillas`); comando
  `guardar_asocebu` (insertar / anular / anular_origen solo en estados); al importar se re-enlazan estados y donantes.

## ASOCEBÚ por submódulos, marcadas como enviadas y la manga (25/10/2026; ronda 0.9.0)
- Se entra por submódulos con dibujo (como SANIDAD y REPRODUCCIÓN): Comunicaciones de servicio, Comunicaciones de
  nacimiento, Registros (RGN · RGD · L.A.), Trabajo ASOCEBÚ en la manga, Donantes y genealogía, Embriones FIV,
  Plantillas y datos. El aviso de plazos va en el hub; cada tarjeta dice cuántas hay por comunicar o pendientes.
- **Marcar como ya enviada** (la mayoría de lo viejo ya se mandó): botón «Ya enviada» por grupo y «Marcar las N de la
  lista como ya enviadas…» (las que deja ver el filtro de la tabla). Sin migración: es una fila de `asocebu_documentos`
  con `datos.marcada = true`, las claves del grupo y N.º vacío (`esMarcada`, `tituloMarcada`); deja de estar «por
  comunicar» y de avisar. Con un solo grupo se puede anotar el N.º que tuvo y la fecha: si hay N.º, cuenta para
  `siguienteNumero`. En nacimientos, cada ternero sin revisión queda con RGN pendiente (origen «Marcada como enviada ·
  id»). En «Ya emitidas» salen con la etiqueta «marcada como enviada», sin «Descargar»; «Desmarcar» (de a una o las de
  la lista) anula el documento y los RGN que puso → vuelven a «por comunicar».
- **Registros**: eliges la etapa (RGN, RGD, L.A.) y cada fila tiene ✓ (Aceptado, un toque) ✕ (Descartado) … (Pendiente),
  estos dos con motivo; en bloque, «Cambiar el RGD de las N de la lista a: ✓/✕/…» (`revisionEnBloque` salta a los que ya
  tenían ese estado). Cada cambio es una fila nueva en `asocebu_estados` (origen «Revisión en la app» o «Revisión en
  bloque…») y queda en la auditoría: el historial no se pierde («Ver…»).
- **Manga**: tipo de jornada «ASOCEBÚ» (`actividades.asocebu`); al leer el chip aparece `MangaAsocebu`
  (`src/pantallas/asocebu/MangaAsocebu.tsx`, enganchado con una línea en `Manga.tsx`): estado de RGN, RGD, L.A., ADN,
  marca y arete (Girolando), lo que le falta (`situacionAsocebu`: inspección pendiente, le toca RGD —adulta con RGN y sin
  RGD—, muestra de ADN si está en proceso, marca de fuego si el RGD o el L.A. se aceptó en la app —lo aceptado en el
  Excel se da por marcado—, arete ASOCEBÚ en Girolando) y botones grandes: decisión del técnico (con motivos rápidos),
  ADN Tomada/No/Pendiente, marca hecha, arete. Se guarda en `asocebu_estados` (etapas extra `MARCA` y `ARETE`; ADN en
  fila sin estado) con origen «Manga · nombre de la jornada». El submódulo «Trabajo ASOCEBÚ en la manga» muestra el mismo
  panel con la lista de animales con algo pendiente.

## SANIDAD por submódulos (25/10/2026)
- Al entrar a SANIDAD se ven tarjetas con dibujo (`Submodulos` de `src/componentes/Dibujos.tsx`), en este orden:
  **Historial sanitario de un animal** (el principal, tarjeta grande), Vacunas, Desparasitaciones, Suplementos y
  vitaminas, Tratamientos veterinarios, Refuerzos y trabajos próximos, Animales enfermos; al final Pasar lo sanitario
  del Excel, Todos los trabajos sanitarios, Productos y Resumen de hoy (el antiguo Panel). Cada tarjeta muestra números
  de hoy; Refuerzos, Enfermos y Productos llevan insignia roja si hay algo que atender. Dentro, `CabeceraSub` con
  «‹ Sanidad».
- Vacunas / Desparasitaciones / Suplementos / Tratamientos (`sanidad/PorTipo.tsx`): el tipo sale del producto
  (Productos: Vacuna, Desparasitación, Vitamina o mineral) o del evento (tratamiento, prueba). Filtros: desde/hasta
  (dd/mm/aaaa) y uno o más trabajos (casillas con buscador; sin elegir = todos). Resumen por trabajo (fechas, animales,
  producto, dosis, volver a aplicar, cuándo toca el refuerzo = fecha más nueva + días) y cada aplicación con su animal;
  Excel. Tocar un trabajo abre su detalle (el `TrabajoSanitario` de siempre).
- Refuerzos y trabajos próximos = Refuerzos + retiro de leche y carne vigente (`PestanaRetiro sinLista`). Animales
  enfermos = Brucelosis (positivas, lote aislado, en ordeño, terneras sin cepa 19) + en tratamiento (últimos 30 días o
  con retiro vigente). Las pruebas de laboratorio van a Enfermos y al historial.
## REPRODUCCIÓN por submódulos (25/10/2026)
- Al entrar se ven tarjetas con dibujo (`Submodulos` de `src/componentes/Dibujos.tsx`), por orden de importancia:
  Historial reproductivo de un animal (la principal, grande), IATF, FIV, Monta natural, Aspiraciones, Producción de
  embriones (las sesiones FIV de ASOCEBÚ › Embriones), Controles reproductivos, Historial de partos, Catálogo de toros,
  Preñadas sin servicio (revisar) y Donantes y acasalamiento. Cada submódulo tiene `CabeceraSub` con «‹ Reproducción».
- IATF / FIV / Monta / Aspiraciones / Controles (`repro/Trabajos.tsx`): filtro desde–hasta (dd/mm/aaaa) y elegir uno o
  más trabajos; tabla de comparación por trabajo y abajo el detalle de siempre (`Trabajo` de `repro/Programas.tsx`).
- Producción real (`packages/reglas/src/produccion.ts`): parida = cría parida por la vaca (en FIV la receptora) nacida
  265–300 días después del servicio; mal parida = aborto anotado o cría muerta el día que nació; destetó = cría en
  DESTETE o viva con 8 meses o más (o muerta después de los 8 meses); no destetó = murió de lactante; preñada sin parto
  después de 300 días = «revisar». Las crías que entraron solo desde MUERTES-VENTAS no tienen madre enlazada: no cuentan.
- Catálogo de toros: raza = la más común de sus hijos; servicios y preñeces con el toro que cuenta (en «A / B», el
  último: «El Criador / Carcaza» → Carcaza); hijos = padre anotado o, si falta, el toro del servicio de su madre 265–300
  días antes de nacer.
- Historial de partos: `partosDeDatos(datos, familia, porId)` en `repro/Partos.tsx` es la única fuente (crías con madre
  enlazada + abortos anotados); ahí se suma la tabla de partos de NACIMIENTOS.
- **Ajustes del 25/10/2026 (tarde):** plazo de la comunicación de **servicio = 15 días** desde el servicio (FIV: desde
  la primera transferencia) y de **nacimiento = 45 días** desde el primer ternero de la camada (`plazoComunicacion(tipo,
  desde, hoy)`, `PLAZO_DIAS = { CDS: 15, CDN: 45 }`, aviso «por vencer» a 5 y 10 días). Servicios con dos toros juntos:
  si uno es **Carcaza** («El Criador / Carcaza», «Mr. Carcaza») va Carcaza (`toroDeComunicacion`, `TOROS_PREFERIDOS`);
  otra pareja: aviso «servicio con dos toros: elige cuál va en la comunicación» y una lista para elegir (se guarda en esta
  computadora, localStorage `asocebu-dos-toros`). Con el Excel real: 43 servicios Nelore de marzo 2026 pasaron a Carcaza
  (su grupo quedó en 105 vacas); no hay otras parejas. El dueño anota el RGD de los toros en REPRODUCCIÓN › Toros.
- **Árbol genealógico** (`packages/reglas/src/arbol.ts`, `src/pantallas/asocebu/Arbol.tsx`, en Donantes y genealogía):
  ancestros hasta bisabuelos (madre genética = donante en FIV, la receptora se anota aparte; padre = toro con su RGD del
  catálogo, y si ese registro está en el hato se siguen sus padres) y descendientes (hijos genéticos y nietos; un toro del
  hato, por su registro en la columna PADRE). Verde = con registro.
- **Arreglo en `familia.ts`:** los registros de un animal se cuentan sin repetir (RGN = RGD dejaba «ambigua» a la donante):
  las crías enlazadas a su donante pasaron de 8 a 112 con el Excel real.
## NACIMIENTOS (25/10/2026)
- Módulo NACIMIENTOS (boceto esNac): partos esperados (parto probable o servicio + 283 días; 15/30/60/90 días y los
  atrasados hasta 30 días), registrar un parto, historial de partos (anular con motivo) y resúmenes (nacidos por mes,
  peso al nacer por raza y sexo). Tarjeta de INICIO «Nacimientos» = Listo (dibujo 'parto').
- Registrar: madre (cualquier identificación), fecha, tipo (Normal, Asistido (distócico), Cesárea, Aborto, Mortinato,
  Mellizos), cada cría con N.º de ternero, chip, sexo, peso al nacer, viva o muerta, raza (propuesta: la de la donante en
  FIV o la de la madre); padre, método (IA, MN, TE, FIV) y donante propuestos del último servicio
  (`propuestaDelServicio`). Validación como el prototipo (`revisarParto`: viva = N.º, peso 10–70 kg y sexo; muerta: peso
  3–70 o vacío; N.º y chip no repetidos). Cada cría con N.º o chip se crea en ANIMALES (Lactante, tropa elegida, madre
  por chip y lomo, `separado_madre`); la madre pasa a Vacía, sin servicio ni parto probable, y Nulípara → Primípara →
  Multípara (un aborto no suma parto). Guarda con guardar_cambios (crías y madre) y luego `guardar_parto`.
- **Al pie o separado**: decisión del dueño, ninguna vaca parida en lechería tiene ternero al pie (`quedaAlPie`). Una
  cría separada (`animales.separado_madre = 1`) no cuenta en `terneroAlPie` (familia.ts), que también deja de contar al
  pasar la cría a DESTETE.
- Migración 0013: `animales.peso_nacimiento`, `animales.separado_madre` (en EDITABLES y COLUMNA_BD) y tabla `partos`
  (madre_id, fecha, tipo, crias JSON [{animalId, ternero, eid, sexo, peso, viva, raza}], al_pie, separado, padre, metodo,
  donante, nota); en OTRAS_TABLAS, se reenlaza por madre al importar. `datos.partos` en App.
- Peso al nacer: columna «PESO AL NACIMIENTO» del inventario por título (campo `pesoNac`, `pesoNacer`: 5–90 kg),
  columna editable «Peso al nacer (kg)» en ANIMALES y el lápiz, en la ficha, y en el «Peso» del CDN de ASOCEBÚ.
- Con el Excel real del 25/10: 33 animales con peso al nacer (promedio 30 kg); 42 partos esperados en 30 días (7 ya
  atrasados) y 94 en 60 días.
## NACIMIENTOS: filtros y planilla para el potrero (v0.9)
- La pestaña «Partos pendientes» (antes «Partos esperados») muestra de entrada **todas las preñadas**
  (`partosPendientes` en nacimientos.ts): hembra activa con estado reproductivo «preñ…», o con parto probable desde hace
  menos de 60 días; fecha = parto probable o servicio + 283. No sale la que ya parió esa preñez (parto en `datos.partos`
  desde 100 días antes de la fecha probable). Las preñadas sin fecha quedan con `fecha` null y se marcan «sin fecha».
- Servicio de cada preñez: el último inseminacion/transferencia/monta hasta 250 días antes de la fecha probable (o el
  último). Método (`metodoServicio`): transferencia con donante = FIV, sin donante = TE, inseminación con «IATF» en el
  programa o el título = IATF, si no IA, monta = MN. Trabajo = `programa`; raza esperada = la del evento (columna RAZA
  ESPERADA), si falta la de la donante en FIV, si no la de la madre. Registro de la madre (`tipoRegistroMadre`): L.A.,
  RGD, RGN, ASOCRALE, Arete ASOCEBÚ o Sin registro.
- Filtros que se combinan (`filtrarPendientes`, `FiltroPendientes`): parto probable (todas, próximos 15/30/60/90/120
  días o entre dos fechas dd/mm/aaaa), listas desplegables con casillas y cuántas hay (trabajo, método, raza esperada,
  toro, registro de la madre; «(sin dato)» filtra los vacíos; cada lista cuenta con los demás filtros puestos), e
  incluir o no las de fecha ya pasada y las sin fecha. Ordenar por parto probable, chip (EID) de menor a mayor o
  últimos 4. Las tarjetas de 30 y 60 días ponen ese plazo. La TablaDatos sigue con su filtro por columna.
- **Planilla para el potrero** (`src/datos/planillaPartos.ts`): solo las filas que quedan en la tabla (`alFiltrar`), en
  el mismo orden. (1) Página para imprimir o «Guardar como PDF» en una ventana nueva (si no se puede abrir, desde un
  marco): A4 horizontal, encabezado con fecha, cantidad y filtros, 18 filas por hoja (salto de página; dejan lugar para
  escribir), FIV en negro y con barra a la izquierda, IATF con recuadro. (2) Excel «Planilla de partos - fecha.xlsx»
  con título, fecha y filtros arriba. Casillas vacías: N.º de ternero, peso al nacer, raza, sexo (M/H), fecha de
  nacimiento, observación, ¿se separa de la madre? (Sí/No).
- Se quitó el «Excel de partos esperados» de la cabecera (lo reemplaza la planilla). Sin migración.
## CALENDARIO DE TRABAJO (25/10/2026)
- Pantalla `calendario` (tarjeta de INICIO «Listo», dibujo `calendario`), como el lienzo: vistas Mes / Semana / Lista
  (semanas de lunes a domingo; Lista = atrasado + próximos 60 días), ‹ › y «Hoy», «+ Programar campaña» (va a JORNADA) y
  «+ Recordatorio». Capas que se prenden y apagan: campañas y jornadas (la campaña aparece cada día de desde a hasta),
  protocolos (Día 8 e IATF Día 10 proyectados desde el Día 0 de los programas del Excel en curso: Día 0 en los últimos 15
  días y sin inseminación), partos probables (por día y tropa), diagnósticos sugeridos (servicio + 35 días, servicios de
  los últimos 120 días sin diagnóstico), refuerzos y retiros (refuerzos que tocan; el día siguiente al fin del retiro de
  leche o carne), destetes (lactantes a los 7 meses, por semana y tropa) y control lechero (último + intervalo típico),
  plazos de ASOCEBÚ (vence de cada comunicación pendiente: usa `agruparServicios` / `agruparNacimientos`, así toma el
  plazo que tenga cada una) y recordatorios. «Avisar con 1/2/3/5/7 días»: Atención = atrasado (hasta 180 días) y lo que
  viene dentro del aviso. Vista, capas y aviso se recuerdan en el navegador (localStorage, con try/catch).
- Recordatorios: migración **0014_recordatorios** (fecha, texto, hecho), comando `guardar_recordatorio` (nuevo / hecho /
  quitar = anulado) con auditoría y prueba Rust; no los toca una importación. Reglas en `packages/reglas/src/calendario.ts`.
- Al tocar un día: lo que hay ese día y «+ Recordatorio este día»; al tocar un trabajo: detalle y «Abrir en <módulo>».
  Los partos llevan a `nacimientos` si existe la pantalla; si no, a REPRODUCCIÓN.

## Versión 0.8.0: lista para la prueba piloto (25/10/2026)
- Todos los módulos de INICIO quedan habilitados (CALENDARIO DE TRABAJO y NACIMIENTOS incluidos); tarjetas con dibujo de
  portada (`src/componentes/Dibujos.tsx`: `Dibujo`, `TarjetaModulo`, `Submodulos`, `CabeceraSub`), también en los
  submódulos de REPRODUCCIÓN y SANIDAD (el principal, «Historial de un animal», va primero y grande).
- Decisiones del 25/10: CDS 15 días, CDN 45; «El Criador / Carcaza» = Carcaza; peso al nacer (importado y en NACIMIENTOS,
  va al CDN); árbol genealógico en ASOCEBÚ; en la manga, jornada «Aspiración» (ovocitos totales y viables) y la última
  aspiración de cada donante.
- Migraciones: 0013 nacimientos (peso_nacimiento, separado_madre, partos), 0014 recordatorios del calendario.
- Revisión antes de la piloto: `scratchpad/rec/qa_piloto.py` recorre cada módulo, submódulo, pestaña y el primer filtro
  de cada tabla con el Excel real: 0 errores, sin desbordes; más los recorridos de cada módulo.

## PRODUCCIÓN LECHERA por submódulos (v0.9)

Punto 7 de sus pedidos del 25/10/2026. El módulo abre en tarjetas con dibujo (como SANIDAD y REPRODUCCIÓN):
**Vacas en producción** (la principal), **Vacas secas**, **Controles**, **Hoja de la vaca**, **Alertas: pico y días
abiertos**, **Panel y resumen** y **Pasar el Excel**. Dentro de cada submódulo, una barra de filtros común (se conserva
al cambiar de submódulo): rango de fechas (atajos 30/90/180/365 días, este año, o desde/hasta) y trabajos específicos
(cada «Control lechero · dd/mm/aaaa» del Excel y cada jornada «Control lechero» de la manga; se combinan). Con un rango
pasado, días en leche y alertas se calculan al fin del rango.
- Reglas puras en `packages/reglas/src/leche.ts` (con pruebas): `ultimoPartoHasta`, `diasEnLeche`, `vacaEnLeche`
  (estado produccion / seca / parida / sin control, lactancia actual = controles en producción desde el parto sin una
  «Seca» de por medio, pico, servicio después del parto, días abiertos, parto probable y días al parto, seca desde),
  `filtrarLeche`, `fechaReferencia`. Constantes `PICO_DESDE` 40, `PICO_HASTA` 70, `LIMITE_ABIERTOS` 90.
- **Días en leche** = días desde el último parto. Los partos salen del nacimiento de sus hijos (familia) y de NACIMIENTOS
  (`datos.partos`). En su hoja de LECHERÍA muchas vacas no tienen hijos en el inventario: quedan «sin parto registrado».
- **Parida**: parió después de su último control → cuenta como en producción (sin litros todavía).
- **Pico productivo**: 75 a 105 días en leche (desde v0.9.4; el pico es a los 90 días), o su último control supera a todos los anteriores de la lactancia (con al
  menos 2 controles; un empate no es pico).
- **Más de 90 días abiertas**: en producción o parida, más de 90 días desde el parto y sin servicio (inseminación,
  transferencia, monta), diagnóstico de preñez, fecha de servicio de la ficha ni preñez con parto probable posterior.
- Secas: parto probable de la ficha o, si está «preñada», servicio + 283 días; un parto probable anterior al último
  parto no cuenta. Ordenadas por días al parto.
- `src/pantallas/leche/estado.ts` arma el contexto de cada vaca (con caché) y `alertasLeche` para INICIO: dos líneas
  adicionales en el panel Alertas («Leche: vacas en su pico productivo», «Leche: más de 90 días abiertas») que abren el
  submódulo Alertas (`ir('leche', 'pico' | 'abiertas')` → `vistaInicial`).
- Manga: `DiasEnLeche` (de `src/pantallas/leche/MangaLeche.tsx`) junto a los campos de leche del control lechero: días
  en leche, fecha del parto, máximo de la lactancia y las alertas. En `jornada/Manga.tsx` es solo un enganche de 2 líneas
  marcado con un comentario.
- Prueba en el navegador: `rec/rec_leche.py` (importa, pasa el historial y la hoja LECHERÍA, recorre submódulos, filtros,
  alertas, INICIO y un control en la manga). Con el inventario real: 52 en producción (40 sin parto registrado), 41 secas,
  10 en su pico, 0 con más de 90 días abiertas (la más larga sin servicio va en 81 días).
## ANIMALES como el boceto, tablas y Preguntar (v0.9)
- ANIMALES (`src/pantallas/Animales.tsx`) como el `esAnim` del boceto, en azul: total grande, vista **Activos** de
  entrada · Dados de baja · Todos (botones con su cuenta), «Filtros», «Exportar Excel (n)» (las filas filtradas, todo como
  texto: `src/datos/exportarAnimales.ts`), «Mover a otra tropa…» (los seleccionados; queda en amarillo hasta «Guardar
  cambios») y «+ Nuevo animal»; barras «Por tropa (lote)» (tocar una = solo esa tropa). Panel de filtros: listas como en
  Excel (vacía = todo marcado, «(Vacías)», «solo») de tropa, categoría, sexo, raza, estado reproductivo (grupos
  `grupoRepro`), registro, funciones, alertas (+ «Candidata a descarte») y estado (fuera de Activos); fechas «sin venir
  al corral desde» y parto probable; producto recibido (si vino de una pregunta). Franja «N animales en el rango · …».
  La planilla sigue igual debajo (editar, pegar comparando con Excel, agregar/anular fila, deshacer, ficha, filtros ▾);
  el antiguo «Mostrar» quedó en «Todas las filas / Solo con algo por revisar / Solo con cambios sin guardar».
- Filtro de entrada (`ir('animales', x)`, sin cambiar App): `pregunta:<texto>` (desde INICIO), `tropa:<lote>` (barras de
  INICIO) o un tipo de alerta (como antes). Prefijos en `src/datos/preguntar.ts`.
- Tablas: sin líneas entre columnas, filas apenas separadas y resaltadas al pasar (TablaDatos y la planilla). Píldoras de
  color como en la manga (`src/componentes/Etiqueta.tsx`: `Etiqueta`, `celdaDato(titulo, valor)`, `claseDeTitulo`):
  se ponen solas por el título de la columna (Tropa/Lote, Estado, Categoría, Funciones, Estado reproductivo) cuando la
  columna no trae su propia `celda`; App fija las tropas (`fijarTropas`) para que cada tropa tenga un solo color.
- INICIO › «Preguntar a la app» (`src/pantallas/Preguntar.tsx`): la pregunta → filtro con la regla pura
  `packages/reglas/src/preguntas.ts` (`interpretarPregunta`, `cumplePregunta`, `textoFiltro`, `ejemplosPregunta`; tests en
  `packages/reglas/test/preguntas.test.ts`), «Lo que entendí», el número, los primeros 8, «Ver en Animales» y «Exportar a
  Excel»; si no entiende, lo dice. La última vez en el corral sale del último trabajo del Excel, pesajes, sanidad, eventos
  reproductivos (sin los días que faltó) y pasadas por la manga (`extrasDeAnimales`).
- La firma «MVZ. Juan Pablo Arteaga R.» va debajo de la versión (arriba a la derecha), chica y semitransparente, en todas
  las pantallas.
- Verificación: `scratchpad/rec/anim_qa.py` (activos de entrada, bajas, filtros, barra de tropa, filtro de columna,
  editar y guardar, tres preguntas, «Ver en Animales», píldoras en BAJAS): 0 errores.

## Categoría por número de partos (v0.9)
- De ahora en adelante (sin recalcular las categorías ya cargadas): nunca parió = Nulípara, un parto = Primípara,
  varios = Multípara. Se aplica al registrar un parto en NACIMIENTOS (`categoriaTrasParto(categoria, tipo, partos)`);
  un aborto no suma. Una hembra Lactante/Destete/Por definir que pare pasa a Primípara; Toro/Torillo no se tocan.
- `numeroPartos` / `partosDeVaca` (packages/reglas/src/nacimientos.ts): hijos paridos (madre o receptora) + partos
  registrados sin abortos; fechas a menos de 200 días = el mismo parto (mellizos, o la cría del parto registrado).
- Migración 0020: `partos.categoria_antes` y `categoria_despues`. Al anular un parto, la madre vuelve a la categoría
  de antes si nadie la cambió y no hay un parto más nuevo.
- La manga muestra «Partos: N · último el dd/mm/aaaa» (o «nunca parió») en el bloque de cría de cada hembra adulta.
## Planes de pesaje y calendario con lo pasado (v0.9)
- CALENDARIO: cada día muestra también lo que YA SE HIZO, con ✓ y fondo blanco (`.cal-item.hecho`; ya no tachado): jornadas
  y campañas (como antes), aplicaciones/tratamientos/pruebas de SANIDAD del Excel y de la manga (por día y trabajo),
  pesajes / CC / calificaciones (por día y trabajo), trabajos reproductivos (por día, programa y etapa: Día 0, Día 8,
  Inseminación, Diagnóstico…), partos registrados en NACIMIENTOS, controles lecheros y comunicaciones de ASOCEBÚ creadas
  (su fecha o el día en que se crearon). Cada uno abre su módulo. Lo hecho no entra en «Atención». Capa nueva
  `pesajes` («Pesajes y planes de pesaje»); las capas que no existían cuando el dueño guardó su elección salen prendidas
  (`cal.capasConocidas` en localStorage). Reglas: `itemsSanidadHecha`, `itemsPesajesHechos`, `itemsReproHecha`,
  `itemsPartosRegistrados`, `itemsControlesHechos`, `itemsAsocebuHechos`, `itemsPlanes` en `calendario.ts`.
- PLANES DE PESAJE (PESAJES › pestaña «Planes de pesaje»): nombre, cada cuántos días, inicio y fin (opcional) de la
  etapa, qué se registra (peso, CC), nota; el grupo se elige con categoría + `ElegirTrabajos`/`useTrabajos` (trabajados
  o NO trabajados) + los filtros por columna de TablaDatos (`alFiltrar`), como en CAMPAÑAS. Migración
  **0016_planes_pesaje** (`planes_pesaje` + `plan_animales`), comando `guardar_plan_pesaje` (nuevo / cambios / reemplazar
  la lista, con auditoría y prueba Rust), espejo en `simulado.ts`; una importación nueva no los anula y sus animales se
  vuelven a enlazar (reenlaces) como los de una campaña. `api.planesPesaje()` junta cada plan con sus animales
  (`Datos.planes`).
- Reglas puras en `packages/reglas/src/planes.ts` (con pruebas): `sesionesPlan` (días con pesos o CC de al menos el 20 %
  del grupo y 2 animales, desde el inicio; días seguidos —hasta 3, o frecuencia/3— cuentan como un solo pesaje),
  `estadoPlan` (próxima = último pesaje + frecuencia, o el inicio; atrasado / hoy / pronto / al día / terminado),
  `fechasQueVienen`, `evolucionPlan` (por fecha: pesados, peso y CC promedio, ganancia contra la anterior y contra el
  inicio SOBRE LOS MISMOS ANIMALES, ganancia diaria; filtrando por fechas, el inicio es la primera del período),
  `porAnimalPlan` (primer y último peso, kg, días, GDP, última CC), `saludPlan` (mortalidad = muertos del grupo con baja
  desde el inicio o sin fecha ÷ grupo al empezar; ventas y descartes aparte; enfermos = tratamiento o prueba positiva en
  SANIDAD durante la etapa).
- Tablero del plan: aviso de cuándo toca, filtro desde/hasta, cuadros (grupo, peso promedio, desde el inicio, contra el
  anterior, mortalidad, enfermos), gráficos de peso y CC (`GraficoLinea`), evolución por fecha y cada animal (bajas en
  rojo, `tr.plan-baja`). «Anotar el pesaje de hoy»: peso y CC de cada animal del grupo → `eventos_trabajo` tipo `peso` /
  `cc` (la CC se guarda como siempre) con origen «Manga · plan de pesaje …» para que sobreviva a una importación nueva.
  Terminar / reabrir la etapa.
- Avisos: INICIO (franja «Toca pesar…» si está atrasado o es hoy, y en «Próximas fechas de trabajo»), PESAJES (aviso y
  cuenta en la pestaña) y el CALENDARIO (la próxima fecha, aunque esté atrasada, y las que siguen; las sesiones hechas con
  ✓). Desde el calendario o el inicio se abre ese plan (`pedirAbrirPlan` en sessionStorage).
- Los paneles de PESAJES (Panel, Pesajes, Día 0, Hoja) se filtran por fechas (desde/hasta, 30 días, 90 días, 1 año) y
  por trabajo.
- División de tropas por rangos de peso en la manga: la hace JORNADA (fork jorn), no PESAJES.
## TIPO DE TRABAJO y manga configurable (v0.9)
- «+ Nueva jornada» abre TIPO DE TRABAJO (`src/pantallas/jornada/TipoTrabajo.tsx`): primero **Jornada** (un día),
  **Campaña** (varias fechas) o **Trabajo ya programado** (días de campañas abiertas sin su jornada y recordatorios del
  calendario: `trabajosProgramados`); después uno o más TRABAJOS del catálogo (`packages/reglas/src/tipoTrabajo.ts`,
  `CATALOGO_TRABAJOS`): Reproductivo (Día 0, pre-servicio/día del protocolo, inseminación/IATF, transferencia,
  diagnóstico, aspiración), Sanitario (vacuna, desparasitación, vitamina, tratamiento, prueba: producto y dosis del
  catálogo), Pesaje, Control lechero, ASOCEBÚ (revisión; su componente de manga va en el hueco `data-slot="asocebu"`),
  Baja (venta o descarte), Alta de animales (procedencia, marca, fecha de ingreso), Solo asistencia y DIVIDIR TROPAS.
  «+ Agregar otro trabajo» repite lo mismo. Cada trabajo elige qué datos registra o «solo el check».
- La jornada guarda sus trabajos en `actividades.trabajos` y los datos extra de la manga en `actividades.ver`; las
  casillas viejas (calif, peso, cc, leche, opu) se guardan como su unión (`actividadesDeTrabajos`). Las jornadas de la
  0.8 se leen con `trabajosDe` (por su tipo y casillas). La manga carga la unión (`cargasDe`).
- Pasada: `hechos` (lo sanitario se marca solo al pasar y se desmarca si no se aplicó; los de solo el check), `servicio`,
  `transferencia`, `diag`, `tropa`/`tropaPor`, `baja`, `alta`, `asocebu`. En la hoja de vida (eventos_trabajo): tipos
  nuevos `servicio`, `diagnostico`, `tropa`, `trabajo`. Lo sanitario va a `eventos_sanidad` con `pasada_id`
  (`sanidadDePasada`): `guardar_pasada` lo reemplaza y `anular_pasada` lo anula (prueba Rust). Origen «Manga …».
- DIVIDIR TROPAS: tropas existentes o nuevas, rangos de peso (`tropaPorPeso`: la tropa se recomienda y se pone al escribir
  el peso, salvo que se eligió a mano) y asignación antes de empezar con los filtros de campañas (por trabajos y por datos,
  `asignados`). Al terminar una jornada suelta se confirman los cambios de tropa; en una campaña, al terminar la campaña.
- Campaña: nombre, fechas con «qué se hace ese día» y sus trabajos (`campanas.plan` = {dias, ver}); en la campaña, cada
  fecha con «Crear la jornada de este día» (trae sus trabajos).
- Manga: datos extra elegidos (`VerExtras`: columnas del animal fuera de las fijas y «trabajado en …: sí/no» con
  `trabajosElegibles`, que también ofrece cada trabajo de una jornada con varios: clave `jt:<jornada>:<trabajo>`);
  alta en la manga si el chip no está en la base (`AltaManga`); baja con el formulario del lápiz. Cabe en 1366×768.
- Migración 0015: animales.procedencia, marca, fecha_ingreso (EDITABLES y columnas de la planilla), campanas.plan,
  eventos_sanidad.pasada_id. Recorrido: `scratchpad/rec/rec_jorn.py` (capturas `jorn-*.png`).
- Rust sin GTK: copiar lib.rs sin `#[tauri::command]` ni `run()` a un crate con rusqlite + serde_json y
  `cargo test --offline` (así se probó la 0015).

## Servicios y diagnósticos de la manga al terminar la jornada (v0.9)
- `cambiosReproDeJornada` (packages/reglas/src/jornada.ts): la última pasada trabajada de cada animal manda.
  Inseminación/transferencia → fecha de servicio = fecha de la jornada (sin parto probable hasta el diagnóstico);
  diagnóstico Preñada → «Preñada (FIV)» si el último servicio fue transferencia (parto = servicio + 276 días) o
  «Preñada (IATF)» (servicio + 283); Vacía → vacía sin parto probable. Se confirma junto con los cambios de tropa en un
  solo aviso al «Terminar» (Jornada.tsx). Los eventos de la manga siguen en eventos_trabajo (REPRODUCCIÓN los lee del Excel).
- La baja por venta de la manga abre el formulario en «Vendido» (EditorAnimal modo 'venta' | 'muerte' | 'baja').
## BAJAS por submódulos y mortalidad (v0.9)

- BAJAS abre con tarjetas (`Submodulos`): **Muertes** (la principal), **Descartes**, **Ventas**, **Índice de mortalidad**
  y **Excel de bajas**. Cada tipo tiene filtro de período (año rápido o desde/hasta dd/mm/aaaa) y sus tablas: por causa,
  por mes, por categoría (y por tropa en muertes; por destino y por comprador con peso y precio totales en descartes y
  ventas), más la lista de animales con su Excel. Las bajas sin fecha solo entran sin período (se avisan).
- **Índice de mortalidad** (`indiceMortalidad` en `packages/reglas/src/bajas.ts`): muertes del período ÷ animales
  expuestos × 100, por categoría o por tropa. Expuestos = activos de hoy (nacidos antes del fin del período) + los que
  murieron, se vendieron o se descartaron dentro o después del período. La categoría y la tropa son las de hoy (en uno
  con baja, las que tenía al darse de baja). Gráfico de barras del índice y de muertes por mes (`muertesPorMes`); tocar
  una fila muestra sus muertes.
- **Animales con baja en las listas de participación** (`src/componentes/marcaBaja.ts`): siguen en la lista del trabajo
  (es su historia) pero su fila va en rojo y NO cuentan en ningún conteo. Para cualquier `TablaDatos` de animales:
  `filaClase={(f) => filaClaseBaja(animalDe(f))}`, la columna `columnaBaja((f) => animalDe(f))` («murió el dd/mm/aaaa»,
  «vendido el …», «descartado el …») y los conteos con `textoCuenta(filas, animalDe)` → «120 (sin contar 3 con baja)»
  (o `contarSinBaja`). CSS: `.tabla tbody tr.fila-baja`. Aplicado en SANIDAD (submódulos por tipo y detalle de un
  trabajo) y PESAJES (detalle de un trabajo y Día 0: pesados, promedio, mínimo y máximo sin los que tienen baja).
  Atajo (v0.9): `TablaDatos animal={(f) => animalDe(f)}` pinta la fila, agrega la columna «Baja» (si la lista no la trae)
  y la cuenta «N con baja (en rojo, no cuentan)». Aplicado además en REPRODUCCIÓN (asistencia y resultados de cada
  trabajo con su encabezado sin bajas, donantes, partos, preñadas sin servicio), JORNADA (Avance: pasadas y «sin contar
  N con baja»; lista de jornadas; `resumirJornada` saca de todo conteo a los que pasaron y hoy tienen baja → `conBaja`),
  CAMPAÑAS (miembros, conteos por tropa/toro y la lista de campañas), PESAJES › planes (por animal), LECHE (vacas de un
  control), NACIMIENTOS (historial: la madre), ASOCEBÚ (matrices de una comunicación, registros) y SANIDAD › retiro.
  Los porcentajes históricos de un trabajo terminado (preñez, etc.) no se recalculan.

## Vacunas obligatorias (v0.9)

- Tabla `vacunas_obligatorias` (migración **0019**; en `OTRAS_TABLAS`, la importación no la toca; se quita con
  `anulado = 1`). Comando `guardar_vacuna_obligatoria` (`nueva` | `cambio` con `EDITABLES_VACUNA` | `quitar`, con
  auditoría) y su espejo en `simulado.ts`. Sin `animal_id`: no hay que re-enlazar al importar.
- Reglas puras en `packages/reglas/src/vacunasObligatorias.ts` (`REGLAS_BASE` = la siembra de la 0019, generada desde
  ahí; `reglaAFila`/`reglaDeFila`). Cada regla: a quiénes (sexo, categorías, raza, `sinReglas` = «sin tal vacuna»),
  cómo se reconoce lo aplicado (`palabras` del nombre/clave del producto sin mayúsculas ni tildes —las de ≤ 3 letras como
  palabra entera—, `excluir`, o `tipoProducto`) y la **serie de dosis**: cada dosis en una ventana de edad (meses),
  N–M días después de la anterior o N–M días antes del servicio; luego `cadaDias` y/o `refuerzoAntesServicio`.
- Calendario sembrado y **confirmado** por el veterinario (25/10/2026): clostridiales (2–3 meses + refuerzo 21–30 días),
  rabia paresiante (3–4 meses + 30–45 días, luego cada año), brucelosis B19 (solo hembras, 3–8 meses, única; fuera de
  la ventana ya no se aplica; no cuenta lo que diga RB51), brucelosis RB51 (hembras mayores de 8 meses sin B19 ni RB51)
  y reproductiva IBR-DVB-leptospirosis (nulíparas, vacas y toros: 1.ª dosis 60–30 días antes del servicio, 2.ª 21–35 días
  después, luego cada año y antes de cada servicio programado; sin servicio programado, a los 18 meses, editable).
  El usuario quitó el antiparasitario, el destete y el control de peso: no los vuelvas a poner.
- Estados: **vencida** (ventana pasada, hasta 180 días; los refuerzos periódicos sin límite) › **ya** › **pronto** (30
  días) › fuera (pasó la edad sin registro: no alerta) › sin fecha. Si la primera aplicación registrada fue de grande
  (6 meses después de la ventana de la 1.ª dosis, o adulta sin fecha de nacimiento), la serie se toma como hecha antes
  de los registros y solo cuenta el refuerzo periódico. Servicio programado = la primera jornada (o el inicio) de una
  campaña IATF/FIV abierta del animal (`serviciosProgramados`).
- Alertas (`alertasVacunas`, de lo más urgente a lo menos): «Tienes 11 terneras a las que ya les puedes aplicar la
  vacuna de brucelosis cepa 19.», «3 animales necesitan el refuerzo de rabia (la más atrasada venció hace 132 días).».
  Salen en SANIDAD › Refuerzos y trabajos próximos, en la tarjeta y el submódulo **Vacunas obligatorias** (calendario
  editable, listas por estado con Excel y «Crear una campaña con estos N» → campaña de Vacunación en JORNADA ›
  Campañas con las vencidas y las que ya se pueden aplicar) y en INICIO (caja compacta, 3 líneas; abre el submódulo
  con `pedirVacunasObligatorias`).

## Alertas para la próxima pasada y ASOCEBÚ compacto (v0.9)
- Manga: «+ Alerta próxima pasada» (src/pantallas/jornada/AlertasManga.tsx) deja un aviso en texto libre. Sale en
  ámbar arriba de los datos del animal la próxima vez que pase (otra pasada, cualquier jornada, sea cuando sea) hasta
  tocar «Visto»; en la pasada en que se dejó se ve como «Para la próxima pasada» (con «Quitar»). Migración 0021
  `alertas_manga` (vista, vista_en, vista_jornada), comando `guardar_alerta_manga` (nueva / vista / quitar, con
  auditoría y prueba Rust), espejo en simulado.ts, se vuelve a enlazar al importar.
- ASOCEBÚ en la manga (PanelAsocebu): formulario de listas desplegables (etapa, decisión, motivo, ADN, marca) con una
  nota de por qué se descartó o queda pendiente (va en `observacion`) y, en Girolando, el arete ASOCEBÚ asignado (va al
  estado ARETE y a la ficha del animal, `areteA`). Un solo botón «Guardar ASOCEBÚ».
- Hemolab = preventivo (`esPreventivo` en sanidad.ts): sigue con su retiro, pero no cuenta como animal enfermo.

## Vacías bien contadas y carimbo (v0.9)
- `aplicaRepro` / `esVacia` (campos.ts): el estado reproductivo solo aplica a hembras que no son Lactante ni Destete
  (ni machos). `grupoRepro` devuelve «No aplica» para ellas; la planilla avisa si alguien les escribe un estado;
  `cambiosReproDeJornada` no las toca. Verificado con el inventario del 25/10/2026: ninguna lactante ni destete
  figura como vacía. El importador ahora reconoce «PREÑADA» sin método (antes quedaba en mayúsculas tal cual).
- Carimbo (año de nacimiento): migración 0022 `animales.carimbo` (se llena con el año de `nacimiento` en las bases que
  ya existen), columna CARIMBO del Excel si la hay (`carimboCelda`), campo editable al final de la planilla, el parto
  registrado lo pone solo. `carimboDe(a)` = carimbo o año de nacimiento: se ve en la manga, se filtra en ANIMALES
  («Carimbo (año de nacimiento)») y en «Preguntar a la app» («carimbo 2022», «nacidas en 2023»).

## Versión 0.9.0
- Une los 8 trabajos en paralelo de esta ronda (ANIMALES/tablas/Preguntar, TIPO DE TRABAJO, planes de pesaje y
  calendario, NACIMIENTOS, PRODUCCIÓN LECHERA, ASOCEBÚ, BAJAS/vacunas, filas rojas) más lo hecho en la principal
  (categoría por partos, estado repro al terminar, alertas de manga, ASOCEBÚ compacto, Hemolab, carimbo).
- Migraciones en orden: 0015 tipo de trabajo, 0016 planes de pesaje, 0019 vacunas obligatorias, 0020 categoría de
  partos, 0021 alertas de manga, 0022 carimbo (0017, 0018 no se usaron).
- Revisión: qa_piloto.py (53 pantallas, 0 errores, sin desborde) y los recorridos de jornada, pesajes, nacimientos,
  ANIMALES, leche y alertas sobre la vista unida: 0 errores; la manga cabe en 1366×768.

## Plan editable y resultados de pruebas (v0.9.1)
- Campañas: «Editar el plan» en DetalleCampana (src/pantallas/jornada/EditarPlan.tsx › EditarPlanCampana): nombre,
  nota, fechas (agregar, quitar, mover), detalle y trabajos de cada día, tropas de destino (no se quita una ya asignada)
  y lo que se ve en la manga. Reglas puras en `cambiosDelPlan` (tipoTrabajo.ts, días con `orig`): un día con jornada la
  conserva; si la jornada sigue abierta toma la fecha/trabajos nuevos (confirmación); si terminó queda igual; un día
  cuya jornada tiene animales pasados no se quita ni se mueve (EditorPlan desactiva «Quitar el día» con `bloqueo`).
- Jornada abierta: «Editar trabajos» en la lista de jornadas (EditarTrabajosJornada): trabajos, nombre, nota, lo que
  se ve en la manga y la fecha (solo si no pasó nadie). Lo ya registrado se conserva.
- Pruebas sanitarias: en la manga solo «Muestra tomada» (decisión del 25/10/2026: el resultado nunca va en la manga).
  SANIDAD › «Resultados de pruebas» (sanidad/Resultados.tsx): pruebas sin resultado por trabajo, lista Negativo /
  Positivo / Sospechoso + nota (va en `motivo`), «Poner a todas» las filtradas y «Pegar resultados desde Excel»
  (`leerResultadosPegados`: identificación y RESULTADO por título; se buscan con `buscar` entre las pendientes).
  Comando `guardar_resultados_pruebas` (una transacción, auditoría con lo anterior, prueba Rust; espejo en simulado).
  `ultimaPrueba` ya no deja que una prueba pendiente tape la última con resultado. Ojo: los resultados cargados sobre
  pruebas del Excel se pierden si se vuelve a pasar lo sanitario del Excel (las de la manga se conservan).

## INICIO con barra lateral, filtros con Enter y servicios de la manga (v0.9.1)
- INICIO: los módulos van en una barra lateral a la izquierda (solo en INICIO; al entrar a un módulo no está). «Jornadas
  y campañas» reemplaza a «Jornada de trabajo» y abre JORNADA en la lista (`ir('jornada', 'lista')`; JornadaPantalla
  acepta `vistaInicial` manga | nueva | lista | campanas). La franja de jornada entera es el acceso a la manga. Orden:
  título, franja, números y gráficos, «Preguntar» compacto (una línea; ejemplos a pedido), alertas chicas (vacunas,
  planes de pesaje que tocan, alertas de animales), respaldos.
- MenuFiltro (Planilla y TablaDatos): como en Excel, al buscar se marca todo lo que coincide y Enter aplica solo eso
  (o lo suma a lo ya filtrado); el menú siempre cabe en la ventana (`posicionMenu`). Sin efectos que se repitan (antes
  un useEffect sobre `lista` hacía un bucle en TablaDatos, cuyo `col` cambia en cada render). NACIMIENTOS: Enter en el
  buscador de cada lista elige lo que coincide. Revisión: rec/qa_filtros.py (escribe un valor y Enter en cada módulo).
- Servicios y diagnósticos de la manga = eventos de REPRODUCCIÓN (`reproDeManga`, se calculan en App: `eventosEf`).
  «Pendiente de confirmación» (servida sin diagnóstico, servicio ≤ 300 días, sin parto después): `animalesEf` lo
  muestra en el estado reproductivo con la fecha del servicio (no se guarda); al terminar la jornada sí se guarda.
  En la manga y la ficha: «PENDIENTE DE CONFIRMACIÓN · servida el dd/mm/aaaa · hace N días».
- Motivos de descarte: texto libre (Día 0 y ASOCEBÚ).

## Documentos ASOCEBÚ idénticos en PDF y RGN correlativos (v0.9.2)
- Las CDS (IA, MN, FIV) y CDN (Nelore/Gyr y Girolando) se imprimen como réplica HTML del formulario oficial y se
  guardan en PDF desde la ventana de impresión (`imprimirHtml`, src/datos/imprimir.ts; ventana nueva o iframe).
  `src/datos/formatosAsocebu.ts` es GENERADO (solo estructura: anchos, altos, combinadas, bordes, textos impresos,
  papel/márgenes/escala, logos). Se regenera fuera del repo con `scratchpad/aso-gen/generar.py <xlsx> <salida.ts>` a
  partir de los formularios vacíos convertidos a xlsx con LibreOffice. Los formularios del usuario NUNCA van al repo.
- `documentoAsocebu.ts`: `htmlHoja`/`htmlDocumento` (tabla fija, px por carácter, `@page`, zoom). Calibración contra el
  render de LibreOffice en `AJUSTE` (px, dx, dy, z); `ajustar` = fitToPage (ancho). Cada hoja es un `.lienzo` absoluto
  dentro de `.hoja` con overflow oculto y alto/ancho recortados al área imprimible: nunca sale una página de más.
  Los datos se ubican con la misma búsqueda de rótulos de la plantilla (`ubicarEnHoja`). Valores en casillas con borde
  se achican hasta caber (`.caja`); en líneas desbordan como en Excel. Números con coma decimal.
- Paginación (`imprimirAsocebu.ts`): CDS 20 por hoja, CDN 15, FIV 10 acasalamientos y 75 receptoras. Si no caben se
  repite la hoja con el MISMO N.º y «Hoja k de N». Se guarda un solo `asocebu_documentos`.
- Logo: el trazo vectorial de los formularios (`LOGO_ASOCEBU_PATH`); en INICIO y el título del módulo (`Dibujo asocebu`).
- RGN: series independientes REI (Nelore), REIG (Gyr), REIL (Girolando) (`leerRgn`, `siguienteRgn`, `proponerRgns`,
  `rgnRepetidos`). En la CDN cada ternero tiene su casilla con el correlativo sugerido; «Rellenar automáticamente».
  Al crear: RGN guardado en el animal y estado RGN «Pendiente» («Esperando confirmación del técnico»).
- Candidatos a CDN (`nacimientosParaCdn`): ningún ternero registrable queda fuera en silencio; cada fila trae
  `problemas[]` (falta el padre, raza pendiente, no se encontró la madre, método por definir, murió el …) y se muestra en
  ámbar con «✎ Corregir». Trabajo: servicio de la madre más cercano a 283 días dentro de 240–320; si no, el de su último
  servicio antes del parto; si no, se junta con terneros de la misma raza/método/padre a ±20 días. Hijos de madre
  comercial (sin RGN, RGD, L.A., arete -A ni ASOCRALE) no se muestran. Se llenan RGN madre, RGD padre y receptora.

## Resumen del hato en una imagen (v0.9.3)
- Botón «Resumen del hato (imagen)» en INICIO (junto al título) y «Resumen en imagen» en ANIMALES: abre
  `src/pantallas/ResumenHato.tsx`. Elegir fecha de corte (dd/mm/aaaa, por defecto hoy) y mes de nacimientos.
- Números: `resumirHato` (packages/reglas/src/resumenHato.ts, con pruebas). Vientres = hembras que no son crías
  (`aplicaRepro`); clases IATF / FIV (incluye TE) / otra («PREÑADA» sin tipo) / Pendiente de confirmación / Vacía /
  Sin diagnóstico; lactantes, destetes y machos van a «Otros», nunca a vacías. Lotes (más de 14: «Otras N tropas»),
  categorías, nacimientos del mes (por día, sexo, raza, peso al nacer, lote, madres por la familia, toros), partos en
  30 días, preñadas por mes de parto probable (fecha cumplida y sin fecha), bajas y mortalidad del año, carimbos.
- Dibujo: un SVG de 2000 × 1490 con coordenadas fijas (sin librerías). PNG = SVG → <img> → lienzo al doble (4000 ×
  2980) → `api.guardarArchivo` (Descargas). También «Copiar imagen» (portapapeles) e «Imprimir o PDF» (imprimirHtml).
- Revisión: rec/res_rec.py (números del SVG = INICIO; 0 errores); imagen en rec/capturas/res-resumen.png.
## CDN como la que el dueño dio por correcta (v0.9.3)
- El formato «CDN» (Nelore y Gyr) sale de la CDN N.º 13 que el dueño llenó a mano (con la columna ARETE), vaciada
  antes de leerla con scratchpad/aso-gen/generar.py (el logo, de su dibujo). Retoques en formatosAsocebu.ts: la fecha
  con la letra del peso y «[[C D S]]\nIA MN\nTE FIV» (htmlHoja agranda lo que va entre [[ ]]). CDN-Girolando sigue
  siendo el formulario oficial (ya traía ARETE).
- formularioCdn: nombre en mayúsculas, RGN, ARETE (N.º de ternero o arete ASOCEBÚ), HEMBRA / MACHO, dd/mm/aaaa, peso al
  nacer, padre tal como está en el inventario («EL CRIADOR»; la regla de Carcaza es solo de la CDS) con su RGD del
  catálogo, madre (Recp solo en FIV / TE, RGN, RGD o L.A.), CDS del servicio «IA-17». Criador y cabaña en mayúsculas.
- Al crear la CDN: nombre de cada ternero (`nombreCdn`, con «DEL REINO» si se marca; aviso si se repite; queda en la
  ficha: columna `animales.nombre`, migración 0024); RGD de cada toro (si falta se pregunta y queda en el catálogo con
  guardar_toros); CDS de cada fila (`cdsDeNacimiento`: el documento CDS armado o marcado como enviado que tiene la
  clave del servicio; si no, se escribe y se copia a las del mismo toro y día); filas ordenadas por N.º de CDS y fecha
  (`ordenarCdn`); los RGN se proponen en ese orden y con las cifras del que escribió el dueño (REI-41 → REI-42).
- Excel de un documento sin plantilla cargada: `excelDeFormato` (misma disposición de celdas del formulario, una
  pestaña por hoja), no la lista simple.

## Prueba FIV de punta a punta (v0.9.4)
Recorrido con datos ficticios (scratchpad/rec/rec_fiv.py): sesiones en ASOCEBÚ › Embriones FIV → CDS FIV N.º 5 →
partos de las receptoras en NACIMIENTOS → CDN FIV N.º 3 con nombres, RGN REIG y CDS «FIV-5». Lo que se arregló:
- `buscar` (identificar.ts) también encuentra por RGN, RGD y L.A. (antes solo por el registro principal): la donante
  escrita como «REIG-901» no se enlazaba y la CDS ponía el RGN en la columna RGD.
- Las sesiones de embriones anotadas en la app entran a la hoja de vida reproductiva (App: `eventosEf`, leyendo
  `embriones_fiv` con `leerSesionesFiv`): una transferencia por receptora (`transferenciasDeSesiones`, id
  «fiv|<sesión>|<receptora>») y una aspiración por donante y fecha (`aspiracionesDeSesiones`, con sus viables). Así la
  receptora queda «Pendiente de confirmación», NACIMIENTOS propone FIV, donante y toro, la donante suma aspiraciones y
  puntaje, y la CDN encuentra su CDS FIV (`claveCdsFiv` → clave «FIV|<sesión>», la misma de la CDS FIV). No repite lo
  que ya vino del Excel ni lo vuelve a proponer como sesión.
- El RGD del toro: se guarda en el catálogo al guardar la sesión y al crear la CDN; `guardar_toros` acepta `nuevos`
  (toro que todavía no está en el catálogo, con prueba Rust); la CDN toma el RGD de la sesión si el catálogo no lo tiene.
- CDS FIV: «Nombre de la vaca» = nombre o RGN de la donante; RGD = su RGD.
- Una cría nacida en la tropa de receptoras ya no recibe la función «Receptora» (`funcionesSugeridas`).

## Volver a los submódulos y «✓ Guardado» (v0.9.4)
- `src/componentes/volverLocal.ts`: CabeceraSub registra su `volver` mientras está a la vista; «‹ Volver» de la
  cabecera lo llama primero (vuelve a la cuadrícula de submódulos del módulo). Sin submódulo abierto, Volver va a la
  pantalla anterior como antes. Cualquier vista con submódulos que use CabeceraSub queda cubierta sola.
- api.llamar dispara `app-guardado` después de cada guardar_*/anular_*/importar/respaldo_crear que salió bien (no en
  cada pasada de la manga, que ya muestra GUARDADO); App muestra «✓ Guardado» con una animación de 2 s.
- El lápiz (EditarAnimal) se cierra solo al guardar sin avisos y al dar de baja desde una lista.
## PRODUCCIÓN LECHERA lista para el piloto (v0.9.4)
- Pico de lactancia: 75 a 105 días en leche (`PICO_DESDE`/`PICO_HASTA`, decisión del 25/10/2026: el pico es a los 90).
- Enlace de la hoja LECHERÍA (`enlazarLeche`): chip de 15; chip de 14 (le falta un número) → el único chip del hato
  que queda igual quitándole un número (32 vacas en el Excel real); lomo y últimos 4 nunca van a un macho ni a una raza
  de carne (`esRazaDeCarne`). Hallazgo del 25/10: la fila 8 (chip de 14, lomo 573, GIROLANDO) iba por lomo a una
  Nelore; ahora va a su Girolando 982000456589036. La fila 102 (chip 98200045651030, sin raza) sí es por chip la
  Nelore 982000456571030: queda marcada «¿raza correcta?» para que el dueño la quite.
- Quitar vacas de un control (Controles › vacas del control y Hoja de la vaca): «Quitar…» por fila y «Quitar las N que
  se ven»; pide motivo; anula los eventos_trabajo (`guardar_trabajos` con `anular_ids` + `motivo`, auditoría
  «quitar_de_control», prueba Rust) y guarda «animalId|fecha» en config `leche_quitados` (info.lecheQuitados) para que
  al volver a pasar el Excel no vuelvan. Raza dudosa (Nelore…) en ámbar con filtro «Ver solo raza dudosa».
- Manga (control lechero), en leche/MangaLeche.tsx: control anterior del hato (mañana, tarde, total y diferencia con
  hoy) o «Nuevo ingreso»; «Secar: parto probable … (faltan N días)» desde 60 días antes del parto con «Secar ahora»;
  con mañana y tarde anotadas y menos de 6 L/día pregunta «¿Quieres secarla?» (Sí: queda Seca y la nota/datos guardan
  `secadaCon`; No: no vuelve a preguntar en esa pasada). Reglas: `preguntarSecar`, `secarPorParto`,
  `fechaControlAnterior`, `resultadoAnterior`.
- Informe del control (src/datos/informeLeche.ts, A4, ventana para imprimir o guardar PDF): KPIs con comparación al
  control anterior, top 10 con RGD y raza, secadas hoy, menos de 6 L, para secar por su parto, 3 gráficas SVG
  (mañana/tarde/total, vacas por litros, litros por días en leche) y la lista completa con el anterior y la diferencia.
  Se abre desde el módulo («Informe del último control»), desde Controles (control elegido) y desde el Avance de la
  jornada (`informeControl` en leche.ts).
- `.boton.rojo` ahora es relleno rojo con texto blanco (tipo-trabajo.css ya lo ponía rojo y el texto rojo no se veía).

## Turnos mañana/tarde y total del día (v0.9.5)
- `turnosControl` / `turnosDeEventos` (packages/reglas/src/leche.ts): vacas de la mañana, de la tarde, con los dos,
  las que faltaron a un turno (con los litros del turno al que vino) y las que pasaron sin litros. Una vaca «Seca»
  cuenta en los dos turnos. Avance (jornada con leche) muestra el bloque «Turnos del control lechero» con aviso ámbar
  si la cantidad difiere o si no son las mismas vacas.
- Manga: al volver a leer en la tarde una vaca que ya tiene la mañana, la banda dice «Turno de la tarde» y el foco va
  directo a «Tarde». Tres casillas: Mañana, Tarde y «Total del día» (se suma sola al escribir), y debajo de cada una lo
  de esa vaca en el control anterior (`useLecheAnterior` / `textoAnterior` en leche/MangaLeche.tsx) o «nuevo ingreso».
- Informe del control simplificado (src/datos/informeLeche.ts): pág. 1 con 3 números grandes (litros del día, vacas
  ordeñadas mañana/tarde con ⚠ si faltaron en un turno, promedio), una frase con el control anterior (solo las mismas
  vacas y con los dos turnos), un solo gráfico (las 10 que más produjeron, con RGD y raza) y «Para tener en cuenta»
  en frases simples; pág. 2 «Detalle por vaca». «Menos de 6 L» solo se juzga con los dos turnos anotados.

## Pedidos de la prueba piloto del 26/10/2026 (v0.9.8)
- **IATF en varios grupos** (IATF N.º 8: «DIA 0 19/10/26 GRUPO 1 (ROJO)», su CALIFICACIÓN/REFUGO/DESCARTE, DIA 8, DIA 10;
  lo mismo para el grupo 2 y 3; al final RESULTADO FINAL, CONFIRMACIÓN DE PREÑEZ, MOTIVO, PESO, CC y TORO ASIGNADO): un solo
  programa con un Día 0 por grupo (`subgruposIatf` en historial.ts: cada Día 0 después de otro o de una inseminación abre un
  grupo). El grupo del animal = donde se trabajó o refugó; ASISTENCIA en otro grupo = «vino sin aplicar» (vino ese día y se
  trabajó en otro grupo). Día 8 = Día 0 + 8 y la IATF = Día 0 + 10 cuando el título no trae fecha (aprox.). Toro asignado va
  en el Día 0 y es el toro de la inseminación si la celda solo tiene ✔. El refugo del Día 0 cuenta cada animal una vez
  (`refugoDia0`). PESAJES: las columnas CALIFICACIÓN… toman la fecha del «DIA 0 dd/mm/aa» anterior y el PESO y la CC del Día 0
  van con la fecha del grupo de cada animal. CALENDARIO: cada Día 0 proyecta su Día 8 y su IATF. Con el Excel real: Día 0
  19/10 (100 trabajadas), 20/10 (100), 23/10 (43); refugo 40 de 283. **No hace falta dividir el trabajo en el Excel.**
- **Gestación** (`packages/reglas/src/gestacion.ts`, `src/datos/gestacionAnimal.ts`): `leerGestacion` («5», «5,5», «150 d»),
  `servicioEstimado` (palpación − días), `prenezActual` (estimada › ficha › servicio con diagnóstico de preñez de los últimos
  300 días sin parto ni vacía después). En la manga, al marcar PREÑADA aparece «Gestación estimada al palpar» (si no hay
  fecha de servicio, el cursor va ahí); queda en `diag.dias` de la pasada → evento `diagnostico` con `valor` = días y
  `datos.gestacionDias`; al terminar la jornada da la fecha de servicio y el parto (Preñada, o Preñada (FIV) si el último
  servicio fue una transferencia a ±21 días). Un servicio de hace más de 300 días ya no explica una preñez de hoy. También en
  el lápiz (Reproducción) y en el historial de la manga (Corregir): guardan la ficha y un evento «Manga · Gestación estimada».
- **Manga**: ficha con «Servicio que la preñó · Parto esperado · Gestación hoy» (`BloqueGestacion`; vacías: último servicio y
  resultado), gráfico grande del último protocolo con los días que faltan proyectados y la nota al pasar el mouse
  (`LineaProtocolo`, solo programas con días de protocolo o servicio), últimos leídos en una sola línea abajo (rueda = de
  lado). El cursor vuelve solo a la casilla de lectura después de tocar un botón o elegir en una lista, y lo que escribe el
  bastón con el cursor en otro lado va a la casilla (efecto en Manga.tsx; no actúa con historial, ficha, lápiz o trabajo
  aislado abiertos ni si se escribe en otra casilla). Sonido (🔊 en la barra, `localStorage manga-sonido`): dos tonos que
  suben = nuevo, dos iguales = ya pasó, uno grave = no aplica / no está; la ficha y la banda destellan.
- **Trabajo aislado**: `DatosPasada.extras` (TrabajoJornada[] del catálogo) por animal; `trabajosDePasada(j, d)` = los de la
  jornada + los aislados (eventos, sanidad y lo que se ve en la manga). «+ Trabajo aislado» en «Trabajo de hoy»
  (`AgregarAislado`), se quita con ×. Los historiales de la manga (Reproducción, Sanidad, Pesos, Leche) anotan en la pasada
  de hoy, corrigen los datos reproductivos y quitan datos cargados en la app de otros días (`guardar_trabajos` con
  `anular_ids`; en la auditoría queda como «quitar_de_control» con el motivo).
- **Jornadas y campañas en un solo formulario** («+ Nueva jornada o campaña»): un día = jornada (si se filtró, la lista son
  exactamente esos animales: `alcance.animales`; solo tropas = `alcance.lotes`; las tropas de destino van a un DIVIDIR
  TROPAS), varias fechas = campaña con su plan. Filtros por cada dato en listas desplegables (`FiltrosDatos.tsx` +
  `packages/reglas/src/filtros.ts` + `src/datos/dimensionesAnimal.ts`: todos los campos de la planilla y lo calculado:
  gestación en meses, parto esperado, último servicio (método, toro, fecha, trabajo), protocolos, partos, ternero al pie,
  última calificación, último peso y CC, edad, días sin venir, productos, alertas), con conteos que cuentan con los demás
  filtros, «(En blanco)», rangos para números y fechas y atajos de gestación (8 meses o más…).
- **AVANCE**: «La lista por tropa» incluye a los que vinieron de otras tropas (`porLote`). «Asistentes por tropa y por
  horario»: desde – hasta escritos a mano (`leerHora`, `enHorario`), por su tropa o por la tropa a la que va, filtros por
  tropa y trabajadas, Excel.

## Pedidos del 26/10/2026, noche (v0.9.9)
- Gráfico de asistencia al protocolo: más chico y **solo cuando la jornada (o un trabajo aislado) es de protocolo
  reproductivo** (reproductivo › Día 0, día del protocolo, inseminación, transferencia). Lo de la manga de hoy se suma al
  protocolo en que está la vaca (no lo reemplaza).
- **Toro asignado** (`packages/reglas/src/toroAsignado.ts`): la asignación más nueva hecha después del último servicio
  (eventos_trabajo tipo `toro` de la manga o de REPRODUCCIÓN › Toros asignados; Día 0 del Excel con TORO ASIGNADO); la
  de la campaña manda; un toro vacío = se quitó. En la manga, el día de la inseminación se ve «Inseminar con el toro
  asignado» en grande y se usa solo; «Usar otro toro» abre el catálogo; si no tiene, el catálogo directo. En otras
  jornadas de protocolo, la línea «Toro asignado» con ✎ Cambiar / + Asignar (`datosToroAsignado`, origen «Manga …»).
  REPRODUCCIÓN › **Toros asignados** (`repro/TorosAsignados.tsx`): filtros por cualquier dato + «Toro asignado», casilla
  por vaca y «Asignar a las N que se ven»; se guarda al tocar Guardar.
- Ternero al pie: aviso grande naranja arriba de la ficha (`AvisoTerneroAlPie`), con si su ternero ya pasó hoy.
- **Candidatas a descarte**: no hay reglas automáticas todavía (las de infertilidad quedan para cuando el dueño
  confirme los parámetros). Fuentes: la última calificación DESCARTE (Día 0 en la manga o Excel), la marca «Candidata a
  descarte…» de «Otras acciones» en cualquier jornada (`DatosPasada.descarte` → calificación Descarte con el motivo) y el
  «Resultado final: Descarte» de un protocolo del Excel con su MOTIVO (`eventosDescarte`). Sale de candidatas con una
  calificación Buena/Regular o un servicio posterior (el mismo día gana la marca). En la manga el motivo se avisa en rojo
  arriba de la ficha cada vez que pasa. Con el Excel real: 11 candidatas de la IATF N.º 8.
- Tratamiento: motivo obligatorio en el trabajo aislado y opcional en el trabajo de la jornada (`TrabajoJornada.motivo`
  → `eventos_sanidad.motivo`).

## Ajustes del 26/10/2026, 20:40 (v0.9.10)
- El día de la inseminación el toro asignado va solo en «Trabajo de hoy», en una línea (la línea de la ficha se oculta
  cuando la jornada tiene servicio). «NO INSEMINADA» / «NO TRANSFERIDA» (`noServir`): pide el motivo
  (`MOTIVOS_NO_SERVIR`) y deja `noTrab` = «No inseminada: …» (solo la asistencia, sin servicio); «Sí se trabajó:
  deshacer» vuelve a poner el toro asignado. Botón «Marcar candidata a descarte» junto a «Ver ficha completa» (además de Otras acciones; v0.9.11).

## Historial pasado con una versión vieja (v0.9.12)
- Actualizar la app no vuelve a leer lo ya guardado: el historial pasado antes de la 0.9.8 no tiene los grupos de la
  IATF N.º 8 ni el toro asignado. `historialSinGrupos` (Reproduccion.tsx: Día 0 con «GRUPO N» en el origen y sin «Grupo»
  en el detalle) muestra el aviso en INICIO, REPRODUCCIÓN (con «Volver a pasar el historial») y la manga de protocolo.

## Protocolos en la manga: día activo, grupos y comparación de días (v0.9.13)
- Conversación del 26/10/2026 (noche): en una campaña nada se borra al terminar el día (cada día es una jornada). El dueño
  temía que al escanear el Día 8 se registrara sobre el Día 0. Respuestas: los protocolos casi siempre son iguales; a veces
  se agregan pre-servicios (no en todos). **Se trabaja un solo grupo a la vez** y la manga reconoce el grupo de cada vaca.
  La lista de números para comparar quedó como se propuso.
- Un protocolo = campaña con `plan.protocolo` ({tipo IATF|FIV, programa, deExcel, grupos}) y días con `prot`
  ({etapa, grupo, tipo: preservicio|dia0|dia|inseminacion|transferencia}). Plantillas (`PLANTILLAS`): IATF Día 0, Día 8,
  IATF (Día 10); FIV de receptoras Día 0, Día 8, Transferencia (Día 17); los días se pueden cambiar al armarlo.
  Sin migración: va en `campanas.plan` y `jornadas.actividades.protocolo`. Reglas en `packages/reglas/src/protocolo.ts`.
- **Seguir un protocolo del Excel** (JORNADA › Campañas › «Protocolos del Excel en curso» o el selector de la manga):
  `protocoloDesdeExcel` arma sus grupos (por el Día 0 de cada uno, del detalle «Grupo N (color)»), los pre-servicios ya
  hechos y el Día 8 y la IATF que faltan; `programa` = el del Excel, así lo de la manga va al mismo trabajo de REPRODUCCIÓN.
- La manga: «Día del protocolo» en la barra (`SelectorDiaManga`). Cambiar de día: si ya hay una jornada abierta de ese día
  se va a esa; si la jornada actual no tiene pasadas (o no era de ningún protocolo) pasa a ser la de ese día; si tiene
  pasadas se crea otra. La lista del día (`listaDelDia`, en App `jornadasEf`): pre-servicio = todas; Día 0 de un grupo =
  las que no entraron en otro grupo; Día 8 y servicio = las que entraron (trabajadas) en el Día 0 de ese grupo. Una vaca que
  no es del día (otro grupo, refugada, sin Día 0) se avisa en rojo con el porqué (`porQueNoEsDelDia`: «Es del Grupo 2
  (azul): su Día 8 es el 28/10/2026») y queda «vino sin aplicar» (se puede «Trabajar de todos modos»).
- Cada pasada de un día del protocolo es un evento de REPRODUCCIÓN (`eventosProtocoloManga`, en App `eventosEf`): Día 0
  (Trabajada con «Calificación: …» y toro asignado, Refugada), días de solo el check (Trabajada), no trabajada (Vino sin
  aplicar, con motivo), se escapó (Se pasó); los servicios los da `reproDeManga` (con el grupo en el detalle). «No asistió»
  para las de la lista que no pasaron, cuando todas las jornadas de ese día terminaron o pasó su fecha. Lo de la manga
  reemplaza lo mismo del Excel (`claveEvento`: animal, trabajo, etapa y grupo).
- Comparación (`compararDias`, `embudoGrupos`; `ComparacionProtocolo`): en la campaña, en el Avance de la jornada y en
  REPRODUCCIÓN › IATF/FIV (en lugar de la tabla de asistencia). Filas: en lista, vinieron, trabajadas, vino sin aplicar,
  vinieron sin ser de ese día (no cuentan en la lista ni en el refugo), refugadas, se pasó, no asistió, refugo (n y %),
  calificación (Día 0), inseminadas por toro; refugo del Día 0 de todo el protocolo (cada vaca una vez: con el Excel real
  40 de 283) y, por grupo, del Día 0 a la preñez. Los que tienen baja no cuentan.
- La línea de tiempo del protocolo (campaña): cada día con «Abrir en la manga», «+ Agregar un día de pre-servicio» (y
  quitarlo si no tiene nada) y el día sugerido para hoy (`diaParaHoy`). El gráfico de la vaca en la manga proyecta los días
  que le faltan según el plan de su grupo. Recorrido: `scratchpad/rec/rec0913.py`.

## Pedidos del 27/10/2026, mañana (v0.9.14)
- «Terminar» en la manga lleva solo al AVANCE de esa jornada (`cerrar` devuelve si terminó).
- El toro asignado va a la derecha, en «Trabajo de hoy» (debajo de las tareas); en el Día 0 no se repite (ya tiene su
  casilla «Toro o semen asignado»).
- **Observaciones de cada día del protocolo** (texto libre, «PERDIÓ IMPLANTE»): casilla en «Trabajo de hoy» de toda
  jornada de protocolo (`DatosPasada.obs`). Va a la nota de la asistencia, al detalle del evento del día del protocolo
  («Observación: …», también en el servicio de la manga) —se ve al pasar el mouse en el gráfico de la vaca y en
  REPRODUCCIÓN—, a la columna «Observación» del Excel del Avance y a «Observaciones de cada día» debajo de la comparación.
- **Más rápido al guardar cada animal**: antes cada pasada (y cada dato cargado) volvía a leer toda la base. Ahora la
  manga usa `recargarManga` (App): solo pasadas y eventos_trabajo, y eventos_sanidad solo si la pasada lleva algo
  sanitario; si llega otro pedido mientras lee, lee una vez más al terminar (no se amontonan).

## Errores de la piloto del 27/10/2026 y análisis del protocolo (v0.9.15)
- **Cruce de fechas**: una jornada que pasaba a ser un día del protocolo (selector «Día del protocolo») conservaba su
  fecha vieja (20/10) aunque su nombre dijera la de hoy (27/10), y el Día 8 quedaba con fecha 20/10. Ahora `abrirDia` le
  pone la fecha de hoy, no reusa una jornada abierta de otra fecha y solo relabela si no tiene pasadas (o no era de un
  protocolo y es de hoy). Jornada.tsx corrige una sola vez las jornadas de protocolo cuya fecha no coincide con la del
  nombre (auditoría) y lo avisa. `seguirDelExcel` nunca crea dos campañas del mismo protocolo.
- «No asistió» solo para un día que se trabajó en la manga (al menos una pasada) y terminó; nunca dos veces la misma
  vaca y día (aunque haya dos campañas del mismo protocolo); no si el Excel ya tiene ese día de esa vaca. `deEtapa`: en
  un protocolo de un solo grupo (grupo vacío) toma todo lo de esa etapa.
- Gráfico del protocolo de la vaca (`LineaProtocolo`): solo lo de su grupo (el «vino sin aplicar» en el Día 0 de otro
  grupo no aparece) y un punto por etapa.
- Probado: una vaca del grupo 2 leída en el Día 8 del grupo 1 → banda roja «No aplica hoy: Es del Grupo 2 (azul): su
  Día 8 es el 28/10/2026» y queda «vino sin aplicar» (en Últimos leídos «No es de hoy»).
- Manga: sin las tarjetas de check repetidas (los de solo el check y lo sanitario se marcan o desmarcan tocando la tarea
  de arriba); botones de la ficha más chicos (`.acciones-ficha`); en «Trabajo de hoy» de un día de protocolo,
  `PasoProtocolo`: qué día es, lo que se registra (fijo por etapa, `QUE_SE_HACE`) y **«+ Trabajo extra»** para todas las
  de ese día (`agregarTrabajoAlDia`: plan del día y jornadas abiertas de ese día; también desde la línea de tiempo de la
  campaña, con × para quitarlo). «Editar trabajos» de una jornada de protocolo no deja cambiar su trabajo reproductivo
  (solo los extra) y conserva `actividades.protocolo`; «Editar el plan» conserva `plan.protocolo` y no mueve sus jornadas.
  Un pre-servicio sin jornada en la manga se puede quitar del protocolo (aunque tenga datos del Excel).
- **REPRODUCCIÓN › IATF/FIV** (pedido: solo lo trabajado): la comparación de días muestra solo trabajadas, calificación
  Buena/Regular e inseminadas por toro (sin asistencias, refugo ni descartes; eso sigue en la campaña y el Avance) y sin
  la tarjeta de refugo. Debajo, `AnalisisProtocolo` (src/pantallas/repro/AnalisisProtocolo.tsx, reglas en
  `packages/reglas/src/analisisProtocolo.ts`): una fila por vaca que entró (trabajada en su Día 0) con grupo,
  calificación y su nota, peso y CC del Día 0 (±3 días), toro asignado, ✓ por etapa, observaciones, servicio, toro del
  servicio, diagnóstico y ternero al pie; preñez según grupo, calificación, CC (rangos), peso (rangos), toro, categoría,
  raza, ternero al pie, asistencia a los días y con/sin observación; «Lo que se destaca» (`hallazgos`: 15 puntos o más con
  al menos 5 diagnosticadas por lado); Excel con todo. Con el Excel real: 243 vacas entraron a la IATF N.º 8.

## Abortos, servicios improductivos y trabajos aislados (27/10/2026; v0.9.16)
- **Aborto automático**: una vaca con diagnóstico Preñada que después sale Vacía (diagnóstico, control, manga o trabajo
  aislado) sin parto en el medio suma un aborto (`abortosDetectados`, packages/reglas/src/infertilidad.ts). Para no
  confundirlo con un parto no anotado, el vacío tiene que llegar hasta 265 días después del servicio (o 245 después del
  diagnóstico de preñez). App lo agrega como evento `control` «Aborto (detectado)» (`conAbortosDetectados`, id
  `abort|animal|fecha`): sale en Historial de partos y en la hoja de vida. Con el Excel real: 135 abortos en 134 vacas
  (43 del control del 01/09/2026).
- **Candidatas a descarte automáticas** (`infertilidad`, `candidatasAutomaticas`; `src/datos/candidatas.ts` →
  `candidatasDe`, la única fuente de INICIO, CANDIDATAS, la manga y Preguntar): 2 abortos (dos a menos de 30 días son
  uno) o 3 servicios seguidos sin ternero (improductivo = vacía, aborto o se volvió a servir antes de 250 días; productivo
  = ternero 250–310 días después; una preñez corta la racha; un servicio sin datos no cuenta). Solo hembras activas.
  Con el Excel real: 24 automáticas + las manuales = 35. En la manga, el bloque de cría muestra abortos y servicios sin
  ternero.
- Trabajo aislado: Pesaje con casillas separadas de peso y CC (van a PESAJES con la fecha de la jornada); Reproductivo
  solo «Palpación rectal o ecografía» (fecha, método, Preñada/Vacía, gestación) o «Aborto» (fecha y nota; tipo de
  evento `aborto`). Una sola marca por trabajo (las tareas de arriba); leyenda del gráfico del protocolo más chica.

## Inseminador, quién transfirió o aspiró, y días posparto (27/10/2026; v0.9.17)
- Pedido del dueño: el inseminador en IATF, quién transfirió en FIV y quién realizó cada aspiración. En la manga, casilla
  `CampoTecnico` (MangaTrabajos.tsx) junto al toro / embrión / ovocitos → `DatosPasada.tecnico`; cada pasada nueva de la
  jornada repite el de la anterior (`tecnicoAnterior`). Va a `eventos_trabajo.datos.tecnico` y a la nota («Inseminó: …»,
  «Transfirió: …», «Aspiró: …»); en REPRODUCCIÓN al detalle del evento (`rotuloTecnico`, `tecnicoDe`) y a `datos.tecnico`.
- Las aspiraciones de la manga ahora entran a REPRODUCCIÓN › Aspiraciones (`reproDeManga` tipo `aspiracion`, con sus
  ovocitos); antes solo se veían en la ficha de la manga. `quienHizo` (repro/Programas.tsx) = técnico + empresa (la
  planilla de donantes trae la empresa: FERTILIZA). Columna «Inseminador / Quién transfirió / Quién aspiró» en los
  animales de cada trabajo, conteo y preñez por técnico en el resumen de arriba, y «Aspiró: …» en Donantes.
- Análisis del protocolo: columna y tabla de preñez por inseminador (o quién transfirió) y **días posparto al Día 0**
  (`diasPosparto`, `rangoPosparto`, `RANGOS_POSPARTO`): último parto = cría en el inventario o, si no está, estimado por un
  servicio con preñez confirmada y sin pérdida (`partosEstimados`, + 283 / TE + 276; «aprox.»). Con el Excel real, en la
  IATF N.º 8 casi todas quedan «Sin parto registrado» (sus terneros no están enlazados en el inventario).

## Excel de pesajes de destetes aparte (27/10/2026; v0.9.18)
- Pedido del dueño: migrar el historial de pesajes de su Excel de destetes, independiente del INVENTARIO GENERAL.
  PESAJES › «Pasar el Excel de destetes…» (`PasarPesos soloDestetes`): solo ese archivo, con origen
  «Destetes · Excel · …» (`ORIGEN_DESTETES`) y `anular_origen` propio, así volver a pasar el INVENTARIO («Excel») no lo
  anula y volver a pasar el archivo reemplaza solo lo suyo. Lo de destetes pasado antes junto al INVENTARIO
  (`esDesteteViejo`: «Excel · … , fila N)») se anula al pasarlo aparte (`anular_ids`). Ya no se elige dentro del pase del
  INVENTARIO. Sin migración ni cambios en Rust.
- Formato del archivo (27/10/2026): hoja «Sheet1», N° TERNERO, OBSERVACIONES, GRUPO ASIGNADO (no se guarda),
  «PESO (20/10/2026)», «PESO (12/09/2026)», «PESO (02/09/26)», «PESO (23/08/26)», columnas sanitarias (Complejo
  Yodacalcio B12, Ivermectina, Descorne, Adaptador Min y Vit, Doramectina 1 %, Penduo; todavía no se pasan), RAZA.
- Enlace (`enlazarDestetes`): N.º de ternero o arete -A; si no, por partes (`partesIdentificacion`: «150 - REI-27»,
  «72 (4702-A)», «PV-04 -279») con registro, lomo, N.º de ternero o los últimos 4 del chip (solo entre crías); todas las
  partes encontradas tienen que dar el mismo animal. Con el archivo real: 234 de 258 (antes 210); 780 pesos y asistencias.
  Ojo: 75 de 163 terneros pesan más de 10 kg menos el 02/09 que el 23/08 (se le avisó al dueño).

## Destetes: todos los terneros encontrados y lista con bajas en rojo (28/10/2026; v0.9.19)
- Con el archivo del 28/10 la app encontraba 234 de 256. Lo que faltaba: números que son los **últimos 3 o 4 del chip**
  (451, 0903, 8598, 1128…), arete ASOCEBÚ escrito sin la A (7254), registro sin el cero (REIL-74 = REIL-074), lomo con o
  sin guion (INS82 = INS-82) y partes que daban una vaca adulta (72 era el lomo de una vaca; 72 (4702-A) es el ternero).
  `enlazarDestetes` → `unoDe` por parte: arete -A, registro (`regNorm`), N.º de ternero, arete sin A, últimos números del
  chip **solo entre jóvenes** (nunca Multípara ni Toro), lomo (`alnum`); entre varios, los jóvenes (`joven`), el activo, la
  cría. Resultado: 254 de 256 (quedan 4703-A, repetido en la base en los terneros 73 y 74, y un S/N); 832 pesos y asistencias.
- `TernerosDelArchivo` (pesajes/Pasar.tsx): cada fila del archivo con su animal, cómo se encontró, «está más de una vez en tu
  archivo», los sin encontrar en ámbar con el porqué y los que tienen baja en rojo (`TablaDatos animal`); sus pesos se
  guardan igual (son su historia). Filtro Todos / Sin encontrar / Con baja / Encontrados por otro dato.

## Día 0: solo Buena y Regular son trabajadas (28/10/2026; v0.9.20)
- Pedido del dueño (Día 0 con peso, CC, diagnóstico y dividir tropas): las refugadas, las preñadas y las que pasaron sin
  calificar se contaban como trabajadas. Ahora en un Día 0 (`esJornadaDia0`: jornada con calificación o etapa dia0) solo
  BUENA o REGULAR es trabajada (`situacionDia0` en tipoTrabajo.ts): Refugo / Preñada / Descarte, diagnóstico Preñada sin
  calificar y «Sin calificación» = refugadas con motivo; no trabajar / se escapó = sin trabajar.
- Se aplica en `resumirJornada` (trabajadas, refugadas, `refugadasLista`, `dia0`), `pasadaTrabajada(p, j)` (Avance,
  campañas y selección por trabajos) y en los eventos del protocolo (`eventosProtocoloManga`: Día 0 sin Buena/Regular =
  Refugada, con «Motivo: Preñada» o «Sin calificación»). AVANCE: tarjetas Trabajadas y Refugadas (con %), y la lista
  aparte «Refugadas en el Día 0» con conteo por motivo (`ListaRefugadas`).

## Correcciones de la piloto del 29/10/2026 (v0.9.21)
- **Las funciones son inamovibles**: una vaca con función Ordeño sigue siendo de ordeño aunque esté seca. **Estado
  productivo** (solo función Ordeño; `packages/reglas/src/productivo.ts`): En producción / Seca «desde dd/mm/aaaa», o «Sin
  dato». Lo cambian solos: control con litros → En producción; control «Seca», trabajo aislado «Secado» o «Secar ahora» →
  Seca; parto → En producción. Se corrige en el lápiz con motivo (evento `estadoProductivo`, origen «Manga · Corrección
  del estado productivo», `datosAnotados` en convertir.ts). PRODUCCIÓN LECHERA lo usa (`ContextoVaca.cambios`). También
  «Días desde el parto» y «Días abierta» (`diasAbierta`).
- `src/datos/infoAnimal.ts` (`infoAnimales`, con caché): estado productivo, último parto, días desde el parto, días
  abierta, preñez de hoy y casos de cada animal; una sola fuente para ANIMALES, la manga, INICIO y SANIDAD.
- ANIMALES: columnas Estado productivo, Días desde el parto, Días abierta, Gestación hoy, Días al parto, Nota para la
  próxima pasada y Caso sanitario abierto; filtros «Con nota pendiente», «Con caso abierto» y el botón «Para secar»
  (ordeño o LECHERIA, no secas, preñadas con 7 meses o más, editable). Entradas `ir('animales', 'notas'|'casos'|'secar')`.
- Notas para la próxima pasada: en el AVANCE («Notas dejadas en esta jornada») y en INICIO («N notas pendientes»).
- Trabajo aislado (subtrabajos `soloAislado`, no salen al crear una jornada): Reproductivo = Palpación o ecografía,
  Aborto, Celo observado, Revisión ginecológica (hallazgo de `HALLAZGOS_GINECO`; un problema abre un caso) y Tratamiento
  hormonal (va a SANIDAD como tratamiento con `datos.hormonal` y retiro, y a REPRODUCCIÓN); Sanitario suma «Diagnóstico
  de enfermedad o problema» y «Curación»; Leche suma «Secado». El botón dice «Guardar» y un aviso animado dice en qué
  módulo quedó (`AvisoGuardado`).
- **Casos sanitarios** (`packages/reglas/src/casos.ts`, sin gravedad): evento `caso` abre, `casoCerrado` cierra
  («Resuelto» con fecha y nota), una baja lo cierra sola; tratamientos (`eventos_sanidad.datos.caso`) y curaciones
  (`curacion`) se unen al caso abierto. Alerta roja en la manga, INICIO, ANIMALES y SANIDAD › Animales enfermos
  (`sanidad/Casos.tsx`, también «+ Anotar un problema»); en la hoja de vida sanitaria.
- Tipos nuevos de `eventos_trabajo`: secado, celo, ginecologia, caso, casoCerrado, curacion, hormonal, estadoProductivo
  (fuera de PESAJES: `TIPOS_FUERA_DE_PESAJES`). Sin migración ni cambios en Rust.
- Manga: sin la loseta «Estado» (queda el aviso rojo de baja); loseta «Estado productivo» en las vacas de ordeño.

## Baja que se borraba, destetes y CDS de varios grupos (01/11/2026; v0.9.22, rama bajas)
- **IMG_84**: en el editor del animal, «Registrar la baja» bajaba el total en 1 y «Guardar cambios» la borraba: el
  formulario guardaba el estado viejo («Activo») encima. Lo mismo al revés con «Volver a activo» + guardar una nota (volvía a
  la baja). Ahora (`src/datos/rebasar.ts`, `rebasarTextos`): cuando el animal cambia con el editor abierto, los campos que no
  se tocaron (y las funciones) toman el valor nuevo; los tocados se respetan. Registrar la baja cierra el editor (como
  cualquier guardado) y «Guardar cambios» con un formulario de baja abierto sin registrar avisa en vez de perderla.
  «Corregir estado, servicio, parto o gestación» (Historiales de la manga) toma los datos de ese momento al abrirse (antes
  los de cuando se armó el panel). Revisados sin problema: Rust `aplicar_cambios` (solo escribe las columnas que llegan),
  planilla de ANIMALES (solo celdas editadas), parto en NACIMIENTOS, cambios de tropa al terminar la jornada y en campañas,
  arete de la manga ASOCEBÚ, RGN de la CDN. Pendiente para el formulario de jornadas: `guardar_jornada` / `guardar_campana`
  también escriben lo que trae el formulario (estado, actividades) sin comparar con lo guardado.
- **IMG_60**: el archivo de destetes ya no ofrece «Calificación para el servicio (Día 0)» (`COMOS_DESTETES`). Destetes nunca
  se enlazan a una vaca adulta o un toro (`adulto` en `enlazarDestetes`: Primípara, Multípara, Toro, salvo que esté en una
  tropa de terneros): la v0.9.19 enlazaba por lomo, y un N.º de ternero que no estaba en la base («182») caía en la vaca de
  lomo 182. Con el archivo del 20/10 y el inventario del 24/10: 15 filas iban a vacas adultas; ahora salen «no está en la
  base (ese número solo coincide con una vaca adulta de lomo 182 …)». Volver a pasar el archivo reemplaza lo suyo.
- **CDS con una IATF en varios grupos**: cada inseminación es una fila con su fecha; un documento por raza, toro y **fecha de servicio** desde la v0.9.28 (antes por mes; el
  formulario es mensual), así que un grupo inseminado en noviembre va en otra CDS. El mismo servicio en la manga y en el
  Excel (otro nombre de trabajo) va una sola vez (`serviciosParaCds` deduplica por clave). Inseminaciones de matrices con
  registro sin toro anotado se avisan en Comunicaciones de servicio (`serviciosSinToro`); antes quedaban fuera en silencio.
## Partos contra la hoja de vida: madres mal escritas, errores de diagnóstico y servicios imposibles (01/11/2026; v0.9.22)
- **Madre mal escrita en el Excel** (IMG 62-65): el ternero 253 tenía la madre «985000456586032» (es 982…6032) y el 252
  «984000456571087» (es 982…1087, con GRAH-741 en la columna del lomo). `indiceFamilia` (familia.ts) ahora prueba, si el
  chip no existe, un chip con **un solo número distinto** (`unNumeroDistinto`) y el **registro** (RGD, RGN, L.A., arete)
  escrito en la columna del lomo; solo si da UNA hembra adulta posible (`madrePosible`: 18 meses mayor si se saben las
  fechas). Queda en `familia.madreCorregida` → aviso «Corrige tu Excel» en la manga (cría y madre) y en REPRODUCCIÓN ›
  Registros para revisar; el importador avisa «Chip de la madre mal escrito» (madreTxt «(en tu Excel la madre dice …)»).
  Con el Excel real: 5 terneros (251, 252, 253, 255, 256, todos de LACTANTES LECHERIA). Funciona sin volver a importar.
- **Revisión de la hoja de vida contra los partos** (`packages/reglas/src/revisionRepro.ts`, en App `conRevisionRepro`
  antes de `conAbortosDetectados`; nada guardado cambia):
  - Error de diagnóstico: VACÍA y parió 240 días o menos después → el evento queda «Preñada (error de diagnóstico)», título
    «Error de diagnóstico: se anotó vacía», con la explicación y `datos.errorDiagnostico`; se enlaza (vieneDe y toro) al
    servicio que cuadra (IA o monta 265–300 días antes del parto, TE 250–295). Ya no suma aborto ni servicio improductivo.
  - Registro imposible: un servicio anotado menos de 240 días antes de un parto y después del servicio que la preñó (o sin
    servicio que cuadre) → tipo `control`, resultado «Registro imposible», `datos.imposible` = tipo original. No cuenta en
    estadísticas, candidatas ni análisis. «Anular este registro…» (`BotonAnularRegistro`, repro/Revision.tsx): evento de
    trabajo `reproAnulado` con el motivo y `datos.clave` = animal|tipo|fecha (`claveAnulacion`; sobrevive a volver a pasar
    el Excel; sin migración ni Rust).
  - Parto sin servicio que cuadre en una vaca en control (servicio o diagnóstico en los 300 días antes): evento `monta`
    «Servicio no registrado (monta natural)» en parto − 283 días, aprox., padre desconocido (`datos.sinServicio`).
  - REPRODUCCIÓN › **Registros para revisar** (`RevisarRegistros`): errores de diagnóstico, imposibles (con Anular), partos
    sin servicio, madres mal escritas y lo anulado. Con el Excel real: 25 errores de diagnóstico, 4 registros imposibles, 20
    partos sin servicio; abortos detectados 135 → 123. En la manga, la lista de partos dice de qué servicio vino cada uno
    (`textoServicioDelParto`). NACIMIENTOS propone el servicio que cuadra con la fecha del parto; si ninguno cuadra, monta
    natural con padre desconocido (`propuestaDelServicio` → `noRegistrado`).
- **Candidata por no preñar que parió** (IMG 68, …1051: «Repetidora (no preña)» marcada en la manga el 22/10/2026 —es un
  motivo de `MOTIVOS_DESCARTE`— y parió el 18/08/2026): `avisoPartoReciente` (descarte.ts) agrega a la candidata
  «Ojo: parió el dd/mm/aaaa — revisar si sigue siendo candidata» si el motivo es reproductivo (`MOTIVO_REPRODUCTIVO`) y
  hubo un parto en los 400 días antes de la marca o después. No la saca: se ve en la manga, CANDIDATAS (columna y tarjeta
  «Para revisar») e INICIO.
- **Ternero al pie** (IMG 78-79): `terneroSeparado` = marcado «Separado de la madre» (campo nuevo de la planilla y el
  editor, columna `separado_madre` que ya existía) o en una tropa de lechería (LACTANTES LECHERIA). `terneroAlPie` los
  deja fuera (aviso de la manga, filtro «Ternero al pie», análisis del protocolo); el bloque de cría dice «No tiene: su
  ternero …287 se separó de ella (está en LACTANTES LECHERIA)».
## ANIMALES con más datos, Excel con estilos y gráfico, aviso de descarga (01/11/2026; v0.9.22)
- Pedido del dueño: la tabla de ANIMALES con la mayor cantidad de datos relevantes (sin quitar nada) y un Excel con buen
  aspecto (se lo manda a su jefe), con el gráfico de animales por tropa; animación al descargar en ANIMALES y en el AVANCE.
- `src/datos/tablaAnimales.ts` (`datosTabla`, con caché como infoAnimal.ts): edad, último peso y su fecha, ganancia diaria
  (dos últimos pesos con 7 días o más entre ellos), última CC y su fecha, último servicio (fecha, método, toro, trabajo),
  último diagnóstico y su fecha, N.º de partos, ternero al pie (con su número y nacimiento), hijos vivos/muertos, abortos,
  servicios seguidos sin ternero, candidata a descarte (`candidatasDe`), toro asignado, última calificación (Día 0), última
  vez en la manga y en qué jornada, días sin venir al corral. En Animales.tsx `columnasCalculadas` (solo lectura; números
  y fechas ordenan como tales; el ancho alcanza para leer el título). El «punto de partida» del historial lleva la fecha de
  la importación y ya no cuenta como venida al corral (también en el filtro «Días sin venir», preguntar.ts).
- `src/datos/xlsxEstilo.ts` (`libroConEstilo`): escritor propio de .xlsx (SheetJS comunitario no escribe estilos ni
  gráficos). Arma el OOXML (hojas, estilos por papel de fila: titulo, subtitulo, seccion, encabezado, cebra, total, clave,
  nota × formato general/fecha/%/entero/decimal; textos compartidos; fila y columna congeladas; autoFilter con
  `_xlnm._FilterDatabase`; títulos repetidos al imprimir; celdas combinadas; gráfico de barras DrawingML con caché de
  valores) y lo comprime con `XLSX.CFB` (el zip de SheetJS). Mismas celdas que exportar.ts (`{ t: 'n', v, z: 'dd/mm/yyyy' }`
  = fecha, `z: '0%'`, `z: '#,##0'`). Verificado con SheetJS, openpyxl y LibreOffice (render con el gráfico y los colores).
- `excelAnimales` (exportarAnimales.ts): hoja «Resumen» (cabaña, fecha, vista, filtros en palabras, lo principal, por tropa
  con hembras/machos y gráfico a la derecha, por categoría, por raza, estado reproductivo) y hoja «Animales» con todas
  las columnas de la tabla (chip congelado, filtros, filas alternadas; fechas y números de las columnas de
  `FECHAS`/`NUMEROS` como tales; chip y registros como texto). `excelLista` (exportarSanidad.ts: Avance de la jornada,
  listas de SANIDAD y otras) usa el mismo escritor: mismo contenido, con encabezado en color, chip congelado y filtros.
- `src/componentes/avisoDescarga.ts` (sin React, un elemento en el body): «Preparando tu Excel…» (hoja con flecha que baja
  y barra que corre) → «✓ Descargado: nombre.xlsx · Está en tu carpeta Descargas» (o la ruta en el escritorio), o el error.
  Lo llama `api.guardarArchivo` (y `guardarExcel`, que ahora pasa por ella), así lo tienen todas las descargas;
  `BotonExcel` lo muestra antes de armar el Excel (`dejarPintar`). Recorrido: `scratchpad/rec/rec_excel.py`.
## Quiénes faltan y ASISTENCIAS (01/11/2026; v0.9.22, IMG_85)
- Pedido del dueño: en el AVANCE, «Faltan (20)» se veía en blanco (había que tocar «Ver quiénes») y «La lista por tropa» daba
  números negativos (−335) en las tropas que vinieron sin estar elegidas; después de terminar una jornada que divide tropas,
  cada animal contaba en su tropa NUEVA. Sistemas extensivos: quiere ver quiénes faltan (también de las otras tropas que
  vinieron), la última vez que pasó cada uno y en qué trabajo, y un módulo de asistencias y cambios de tropa para los informes.
- Reglas (`packages/reglas/src/asistencias.ts`, pruebas en `asistencias.test.ts`): `presencias` (pasadas de la manga + lo
  del Excel que prueba que vino: pesos, CC, calificación, asistencias que no son «No asistió», días de protocolo, servicios,
  diagnósticos, controles; lo de la manga no se cuenta dos veces), `ultimasPresencias`, `textoHace`; `cambiosDeTropa` (de la
  auditoría: ediciones de animales con «lote» antes y después; «Al terminar la jornada/campaña «…»» si una pasada iba a esa
  tropa con «Va a…» en los 7 días anteriores o un miembro de campaña tenía esa tropa de destino; si no, «A mano»),
  `tropaEnFecha` / `animalesEnFecha` (la tropa de ese día = la de antes del primer cambio guardado desde esa fecha),
  `resumenCambiosPorTropa`, `faltasDeJornada` (por tropa sin negativos: en la tropa, en la lista, vinieron de la lista,
  vinieron fuera de lista, faltan de la lista, faltan del resto de las tropas de las que vino alguien; y la lista de faltan
  con `deLaLista`), `faltasSeguidas` (jornadas terminadas, sueltas y con tropas o animales elegidos, en que estaba en la
  lista y no vino, desde su última presencia).
- Sin migración. Rust: `listar` acepta `auditoria_lotes` (`SQL_AUDITORIA_LOTES`, solo lectura, con prueba); `api.auditoriaTropas`
  (si la app es vieja devuelve vacío); `simulado.ts` guarda la auditoría de `guardar_cambios`. `src/datos/asistencias.ts`:
  `useCambiosTropa` (se vuelve a leer cuando cambian los animales), `usePresencias`, `excelHojas`.
- AVANCE: cada animal en la tropa que tenía el día de la jornada (`animalesEnFecha` → `resumirJornada`); tarjeta Faltan con
  «N más de las otras tropas que vinieron»; `jornada/FaltanJornada.tsx`: «La lista por tropa» nueva y «Quiénes faltan» siempre a
  la vista (De la lista / De las otras tropas que vinieron / Todos, «Sin venir hace más de N días», buscador), con última vez
  en la manga, hace cuántos días, en qué trabajo y faltas seguidas; Excel; **«Dejar aviso «Paradero por confirmar»»** a los que
  se ven (alerta de la manga sin pasada: sale arriba de su ficha cuando vuelva a pasar, hasta «Visto»; no se repite si ya tiene
  uno pendiente). La hoja «Faltan» del Excel de la jornada trae tropa, si era de la lista, última vez y trabajo.
- Módulo **ASISTENCIAS** (`src/pantallas/Asistencias.tsx`, pantalla `asistencias`, en la barra lateral de INICIO):
  Última asistencia (activos, filtro de tropa y días sin venir, veces en el último año, faltas seguidas, aviso de paradero,
  Excel; tocar una fila abre su historial), Sin venir hace tiempo (lo mismo desde 90 días, con los que nunca pasaron),
  Historial de un animal (cada vez que vino, jornadas de la app a las que faltó, cambios de tropa; Excel de 3 hojas) y Cambios
  de tropa (por mes o desde/hasta, por tropa de o a, por cómo; resumen por tropa entraron/salieron/diferencia; Excel).
- Límites: volver a importar el Excel no deja auditoría por animal (un cambio de tropa hecho en el Excel no se ve) y los
  animales importados de nuevo cambian de id (sus cambios viejos salen «Animal que ya no está en la base»). Recorrido:
  `scratchpad/rec/av/rec_av.py` (0 errores).
## Formulario de jornada o campaña, cambiar los animales y eliminar (01/11/2026; v0.9.22)
- Pedidos IMG_87, 89, 90, 91 y 92 del dueño. Orden del formulario: **1. Nombre y nota** (arriba), 2. Fecha(s) y qué se hace,
  3. Qué animales, 4. Qué más se ve en la manga. **Sin la sección «Tropas de destino»**: las tropas salen del trabajo DIVIDIR
  TROPAS (ahí se crean las nuevas); en una campaña, `tropas` = las de sus DIVIDIR TROPAS (al editar, más las que ya tenía).
- **Qué animales** (`src/pantallas/jornada/ElegirAnimales.tsx`: `useSeleccion` + `PanelSeleccion`): todo con listas
  desplegables (`FiltrosDatos compacto`, solo «Lo principal» abierto; la tropa primero como «Tropa (lote)»), participación
  en trabajos opcional y el cuadro «N animales entran» con la lista (TablaDatos, ▾ por columna). Si lo único elegido son
  tropas, la jornada queda por tropas (`alcance.lotes`, la lista sigue a quien cambia de tropa); con cualquier otro
  filtro, exactamente esos animales (`alcance.animales`). La campaña siempre guarda la lista fija (`fija`).
- **Cambiar los animales después de creada**: «Editar» de una jornada suelta y «Editar el plan» de una campaña tienen
  «Qué animales» → «Cambiar los animales». Aparece el dato «En la lista actual» (Sí/No) filtrado en «Sí» (para sumar se
  quita con ×). Los que ya pasaron por la manga estando en la lista se quedan siempre (`listaNueva`). Se confirma
  «entran N y salen M». Campaña: `datosCampanaAnimales` reemplaza sus animales (lo anterior se anula) conservando la tropa
  de destino y el toro de cada uno, y guarda `seleccion`. La jornada de una campaña sigue a la campaña.
- **Qué más se ve en la manga**: «Datos del animal» en una lista desplegable de selección múltiple
  (`src/componentes/ListaMultiple.tsx`); la participación en trabajos, una lista por tipo (`TrabajosPorTipo` en
  Campanas.tsx; `tipoDeTrabajo` / `TIPOS_DE_TRABAJO` en campanas.ts: IATF, FIV, Aspiraciones, Diagnósticos de preñez,
  Pesajes, Sanitarios, Controles lecheros, Otras jornadas, Otras campañas). `ElegirTrabajos` usa las mismas listas.
- **Protocolos armados en la app**: el Día 8 se llama «Retiro de implantes (Día 8)» (`RETIRO_IMPLANTES`; en el formulario se
  ve «Retiro de implantes»). La plantilla y los protocolos del Excel siguen como «Día 8» (así se reconocen sus días);
  `esDia8` sirve para los dos. «Día 0 de cada grupo» → «Fecha del Día 0».
- **Eliminar jornadas y campañas** (`src/pantallas/jornada/Eliminar.tsx`, comando Rust `anular_jornadas` con su test y su
  espejo en simulado.ts): botón «Eliminar» en Jornadas (en curso y anteriores), en Campañas y en el detalle de la campaña.
  El cuadro dice qué se va (pasadas, animales, pesos, servicios…) y pide un motivo opcional. No se borra: se anulan la
  jornada, sus pasadas y lo que dejaron (eventos_trabajo, eventos_sanidad, alertas_manga de esas pasadas); una campaña,
  también sus animales y todas sus jornadas. Auditoría `jornada_anulada` / `campana_anulada` con el motivo. Los cambios de
  tropa o de estado reproductivo aplicados al terminar una jornada no se deshacen solos (se avisa).
- Recorrido: `scratchpad/rec/rec_form.py` (capturas en `rec/capturas/form/`).
## Manga: Día 0 sin calificar, refugo con motivo, secar, sanitario aislado, lote, sonidos y toros nuevos (01/11/2026)
- **Día 0 combinado con otros trabajos** (IMG_61): solo es refugo lo que el dueño marca Refugo, Preñada o Descarte. La que
  pasa sin calificación (solo se pesó, se diagnosticó o se cambió de tropa) **no es refugo**: `situacionDia0` → tipo
  `vino` («Sin calificación», o «Preñada» si se diagnosticó preñada sin calificar). `resumirJornada` la pone en
  `sinEntrarLista` (píldora «Sin calif.» en la manga y nota en la tarjeta Refugadas del Avance); en REPRODUCCIÓN queda
  «Vino sin aplicar» con «No entró al protocolo: …» (`eventosProtocoloManga`), no «Refugada».
- **Tarea Día 0** (IMG_80): `trabajadaEn` de un trabajo con calificación solo es hecho con calificación (el peso o la CC
  solos dicen «Falta la calificación»). Calificada Refugo/Preñada/Descarte: tarea en rojo con ✕ y «Refugo: Metritis · peso
  · CC» al lado (no el ✓ verde).
- **Motivos de refugo** (IMG_67, `MOTIVOS_REFUGO`): Preñada, Recién parida, Condición corporal baja, Ovarios inactivos,
  Anestro profundo, Metritis, Canal estrecho, Enferma o en tratamiento, Temperamento peligroso, Animal geriátrico. Sin «Sin
  cuerpo lúteo», «Problema de útero o vagina» ni «Vieja o sin dientes» (lo guardado así se sigue leyendo).
- **Secar** (IMG_66): el trabajo aislado Control lechero de un animal es solo «Secar a esta vaca» con su motivo
  (sugerencias `MOTIVOS_SECADO`) y la fecha de hoy fija (`secado.nota` = «Motivo: …»). En el control lechero de la manga,
  botón «SECAR A ESTA VACA» (motivo, «Secar hoy», «Deshacer»): deja `secado` y la leche «Seca».
- **Pesaje aislado** (IMG_59): ya tenía peso y CC separados (v0.9.16); ahora muestra «Fecha del registro: dd/mm/aaaa».
- **Sanitario aislado** (IMG_77): un solo campo de producto con sugerencias del catálogo (si coincide es ese; si no, se
  agrega a SANIDAD › Productos con clave `MANUAL-…` al guardar, `nuevoProducto` de la manga), dosis con unidad
  (`UNIDADES_DOSIS`), vía de aplicación (`VIAS_APLICACION` → `TrabajoJornada.via`, en el detalle y `datos.via` del
  evento), motivo con sugerencias (obligatorio en tratamiento), retiro de leche y de carne (si el producto del catálogo no
  lo tiene, se le anota; si lo tiene, se muestra), fecha visible y el aviso de en qué módulo quedó.
- **Lote con el lápiz** (IMG_76, EditarAnimal en la manga y en ANIMALES): lista con todas las tropas que existen (con
  cuántos activos) y «+ Otra tropa (escribirla)…»; muestra «Antes: …»; se guarda y audita como cualquier cambio.
- **Toros escritos en la manga** (IMG_92): el toro asignado o del servicio que no está en el catálogo se agrega solo a
  REPRODUCCIÓN › Toros sin RGD (`torosNuevos` en src/datos/toros.ts, `torosAlCatalogo` en src/datos/torosCatalogo.ts;
  auditoría «toro_nuevo»). No se repite por mayúsculas, acentos, espacios, alias ni «(sin RGD)»; «A / B» son dos.
- **Sonidos** más fuertes y estridentes (ondas cuadrada + sierra, compresor, ganancia alta): nuevo = cuatro notas que suben;
  ya pasó = dos pitidos iguales; no es de la jornada / con baja / no está = alarma grave que baja (tres golpes).
- Recorrido: `scratchpad/rec/m_qa5.py` (capturas en `scratchpad/manga-qa/capturas/m*.png`).

## Vacas de otra tropa protocoladas en el Día 0 (06/11/2026; v0.9.23)
- Error de la piloto (IATF N.º 10): dos vacas de otras tropas se trabajaron en el Día 0 «fuera de la lista del día» (Buena y
  Regular) y contaban entre las 55 que entraron, pero no estaban en `campana_animales`; en el Día 8 la manga decía «No es
  de este día: No es de este protocolo». Ahora `miembrosDelProtocolo` (protocolo.ts) = los de la campaña + los trabajados en
  su Día 0; lo usan `listaDelDia` (lista de cada día, «No asistió») y `porQueNoEsDelDia`. Una refugada de otra tropa no entra.
- La pasada que ya quedó «No es de este día…» se arregla sola al volver a leer la vaca ese día si ahora está en la lista
  (Manga.tsx: banda verde «Ahora sí es de este día», quita el `noTrab` y el «fuera de lista»).
- v0.9.24 (pedido del dueño: «para TODOS los casos similares»): `pasadasQueSonDelDia` (jornada.ts) busca en todas las
  jornadas las pasadas que quedaron «No es de este día…» y hoy sí están en la lista de su jornada, y Jornada.tsx las corrige
  solas una vez al abrir JORNADA (como «Trabajar de todos modos»; avisa cuántas y en qué jornadas). No toca un «no trabajar»
  elegido a mano ni los días de servicio (falta el toro o el embrión).
- v0.9.25 (el dueño: en la campaña, «Asignar toro» seguía mostrando 52 en el Día 0, no 55): las que entraron al Día 0 desde
  otra tropa ahora pasan a ser **miembros reales** de la campaña (`ajenasDelProtocolo` en protocolo.ts; Jornada.tsx las suma
  con `datosCampanaAnimales` conservando tropa de destino y toro de las demás, y avisa). Corre siempre que aparezca una
  nueva (también durante el Día 0), solo en campañas abiertas con protocolo. Así salen en asignar toro/tropa, listas, Avance,
  comparación y todo lo que lee `campana_animales`. Recorrido `scratchpad/rec/rec0924.py` (333 → 334).

## Tipo de semen: convencional o sexado (06/11/2026; v0.9.26)
- Pedido del dueño: al asignar el toro o semen, anotar el tipo (Convencional o Sexado) y verlo en la manga y en los
  registros reproductivos. Reglas en `toroAsignado.ts`: `TIPOS_SEMEN`, `semenDe` (también lo deduce de un toro del Excel
  escrito «… SEXADO»), `semenDelServicio` (datos.semen, «Semen sexado» en el detalle o el nombre del toro), `conSemen`;
  `AsignacionToro.semen` (campaña: `campanaSemen`).
- Dónde se anota: campaña (lista junto a «Asignar toro»; migración **0025** `campana_animales.semen`, Rust
  `cambios_animales` acepta `semen`, con prueba), manga Día 0 («Tipo de semen» junto al toro asignado → `DatosPasada.semen`,
  evento `toro` con `datos.semen`), día de la inseminación (el del toro asignado se usa solo; se cambia con «Tipo de semen»
  → `servicio.semen`, evento `servicio` con `datos.semen` y nota «Semen sexado»), línea del toro asignado de la manga y
  REPRODUCCIÓN › Toros asignados (columna y «para las que se ven»; `datosToroAsignado` con `semen`).
- Dónde se ve: píldora `.semen-tag` (sexado violeta, convencional gris) en la manga (toro asignado, último servicio), la
  campaña (columna, conteo por toro y Excel), REPRODUCCIÓN (detalle del servicio «Semen sexado», columna Servicio de cada
  trabajo, «Semen sexado: N · preñadas %» arriba del trabajo, análisis del protocolo: columna, Excel y preñez por tipo de
  semen). Recorrido `scratchpad/rec/rec_semen.py`.

## Catálogo de toros editable y sin «Toros asignados» (08/11/2026; v0.9.27)
- Pedidos del dueño: no podía editar ni quitar un toro del catálogo; quiere ver de dónde salió cada toro (apareció uno que
  era el chip de una vaca); el submódulo REPRODUCCIÓN › «Toros asignados» sobra (se quitó con su archivo; el toro se
  asigna en la campaña y en la manga).
- Migración **0026** `toros.origen`, `toros.nota`, `toros.quitado`. Rust `aplicar_toros`: `cambios` acepta los campos de
  `EDITABLES_TORO` (nombre —obligatorio—, rgd, raza, tipo, nota, escrito_como, quitado) con `motivo`; auditoría `editar`,
  `toro_quitado` o `toro_restaurado` con antes y después (prueba Rust). Quitar no anula: `quitado = 1` (se vuelve a poner).
- Importación: los toros agregados en la app ya no se anulan; cada toro nuevo del Excel toma de la fila anterior con su
  clave (importación anterior o agregado en la app) nombre, raza, tipo, nota, otros nombres, quitado y RGD, y el de la app
  queda anulado (uno solo). Probado con sqlite de Python; espejo en simulado.ts.
- Renombrar: el nombre viejo pasa a `escrito_como` y `buscarToro` / `indiceToros` / la producción del catálogo reconocen
  todos los nombres (un toro renombrado sigue sumando sus servicios, hijos y RGD).
- `pareceChip` (src/datos/toros.ts, 8+ dígitos): `torosNuevos` no agrega un chip; la casilla del toro asignado en la manga
  lo toma como una lectura nueva (`escanear`), la del servicio y la línea del toro asignado lo rechazan, la campaña no deja
  asignarlo. `torosAlCatalogo(…, origen)` guarda de dónde salió («Manga · jornada · fecha · toro asignado a …1097»).
- Pantalla (repro/Toros.tsx): «+ Agregar un toro», ✎ Editar (nombre, RGD, raza, tipo Semen / Toro del hato, otros
  nombres, nota), Quitar con motivo (atajos), «Toros quitados (N)» con «Volver a poner», columna «De dónde sale» con
  «ver» (`origenToro` + `usosDe`: servicios, toros asignados de la manga y del Excel, campañas, con el animal), aviso rojo
  si un «toro» es un chip. Las listas para elegir toro (manga, campaña, NACIMIENTOS) no muestran los quitados.
  Recorrido `scratchpad/rec/rec_toros.py`.

## Toro con y sin RGD, CDS por fecha y proporción racial Girolando (08/11/2026; v0.9.28)
- El mismo toro salía con su RGD y aparte como «… (sin RGD)» en las comunicaciones de servicio: las listas para elegir
  toro (manga, campaña, toro asignado) guardaban el texto de la opción con el sufijo. Ahora `limpiarToro`
  (importador.ts) quita «(RGD …)» / «(sin RGD)»; `toroKey` y `k` de toros.ts lo usan (toda comparación de toros); las
  listas `<datalist>` muestran el RGD en `label` pero escriben el nombre limpio; App limpia el toro de cada evento
  (`torosLimpios` en `eventosEf`) y `toroAsignado` el de la manga y la campaña. `indiceToros` prefiere el toro en uso y
  con RGD y da `nombre` (el del catálogo) y `toro`. `serviciosParaCds(…, nombreToro)` usa el nombre del catálogo.
- **CDS de IA: una por fecha de servicio** (`agruparServicios`: clave método|raza|toroKey|fecha; antes por mes y juntaba
  trabajos de días distintos). `GrupoServicio.fecha`; la tabla dice «Fecha del servicio». El RGD del grupo es el primero
  que no está vacío. MN sigue por trabajo o mes; FIV por sesión.
- **Proporción racial** (`packages/reglas/src/proporcion.ts`): parte Holando («5/8» = 5/8 Holando · 3/8 Gyr); Holstein = 1,
  Gyr = 0, Girolando PO/PC = 5/8; cría = promedio de toro y madre genética (en FIV la donante). Migración **0027**
  `toros.proporcion` (en `EDITABLES_TORO`, se conserva al importar). Catálogo de toros: campo para los Girolando (también
  si la raza sale de sus hijos) y columna «Proporción racial» con «Falta: anótala». `src/datos/proporcionCria.ts`
  (`proporcionDeCria`, `razasPorToro`, `donanteDe`): columna «Proporción esperada» en NACIMIENTOS › Partos pendientes y,
  al registrar un parto, el aviso y el grado de sangre de la cría. No se muestra en cruces puros (Gyr × Gyr).

## Documentos ASOCEBÚ: descargar en PDF (08/11/2026; v0.9.29)
- Pedido del dueño: al crear un documento solo se podía imprimir; también quiere descargarlo. Los diálogos de crear CDS,
  CDS FIV y CDN tienen «Crear e imprimir» y «Crear y descargar el PDF»; en «Ya emitidas», «Descargar PDF» e «Imprimir»
  (`entregarDocumento(html, titulo, modo)` en asocebu/comun.tsx).
- `src/datos/pdfDeHtml.ts`: cada `.hoja` del HTML del formulario se dibuja en un marco oculto (SVG con foreignObject →
  lienzo a 3×) y va como una página JPEG de un PDF armado a mano, con el papel y los márgenes del `@page` (sin librerías;
  el texto del PDF no se puede seleccionar). Sale igual que al imprimir, sin el encabezado de fecha del navegador.
- Rust `nombre_seguro` (guardar_archivo) acepta .xlsx, .pdf y .png (antes todo terminaba en .xlsx: la imagen del resumen
  del hato se guardaba con nombre .png.xlsx en la app de escritorio), con prueba.

## Editar el plan de un protocolo: la línea de tiempo sigue a lo que se hace (10/11/2026; v0.9.30)
- Error de la piloto (FIV N.º 9): en «Editar el plan» el retiro pasó al 12/11 y la transferencia a un día nuevo (21/11);
  el plan se guardaba (el editor y «hasta» lo mostraban), pero la línea de tiempo seguía con las etapas viejas: cada día
  guarda su etapa en `prot` y el editor solo cambiaba fecha, detalle y trabajos (el día nuevo no tenía `prot`).
- `protocoloDelPlan` (protocolo.ts, con prueba) se aplica al guardar el plan de una campaña con protocolo: la etapa de
  cada día sale de su trabajo reproductivo (`tipoDelDia`: Día 0, pre-servicio o día del protocolo, inseminación,
  transferencia; sin ninguno, deja de ser día del protocolo). Se conserva la etapa de un Día 0, de un día que ya se abrió
  en la manga (si se le cambia lo que se hace: error) y, en un protocolo del Excel, la de un día de la misma clase. Las
  demás se nombran por los días desde su Día 0: «Retiro de implantes (Día N)» (si lo que se hace dice retiro), «Día N»,
  «IATF (Día N)», «Transferencia (Día N)»; antes del Día 0, «Pre-servicio K». Un solo Día 0 y un solo servicio por grupo;
  el Día 0 de cada grupo (`protocolo.grupos`) sigue a su día. Al guardar se confirma qué días cambian de etapa.
- «Editar el plan» muestra debajo de los días «Así queda la línea de tiempo del protocolo» (vista previa con los errores).

## PARA VENTA Y DESCARTES (10/11/2026; v0.9.31)
- Pedido del dueño (su jefe quiere ver todo lo que se puede vender): la pantalla `descartes` (antes «Candidatas a
  descarte») pasa a **«Para venta y descartes»** con submódulos: **Lista para venta** (la principal: torillos + positivas a
  brucelosis + descartes listos para venta, sin repetir), **Descartes**, **Torillos** (todos los activos con categoría
  Torillo; los toros no), **Positivas a brucelosis** (última prueba positiva, activas; salen aunque estén preñadas: es la
  única excepción a «una preñada no se vende») y **Refugadas (posibles descartes)**. «Descargar Excel»
  (`src/datos/exportarVenta.ts`: hoja Resumen + una hoja por grupo, con el escritor con estilos).
- **Reglas de los descartes** (`packages/reglas/src/venta.ts`, `situacionDescartes`, con pruebas): la marca de descarte
  sigue aunque después venga una calificación Buena/Regular o un servicio (`marcasDescarte` en descarte.ts; antes
  `candidatasDescarte` la sacaba). Cada descarte tiene un estado: **Lista para venta**; **En protocolo: esperando
  diagnóstico** (entró al Día 0 —protocolo trabajado o calificación «Entra al servicio»— hace 30 días o menos y sin servir,
  o servida sin diagnóstico); **Preñada: no se vende** (diagnóstico de preñez después de la marca o la ficha preñada). Vacía
  → vuelve a la venta; no se sirvió el día del servicio o pasaron 30 días sin servicio → vuelve a la venta. **Solo sale del
  todo al parir un ternero vivo después de la marca y si el motivo es reproductivo** (`MOTIVO_REPRO`: no preña, abortos,
  servicios sin ternero, anestro, ovarios, metritis, cérvix, canal estrecho, útero o vagina; las reglas automáticas
  siempre). Con otro motivo (leche, temperamento, habilidad materna, salud hereditaria…) el parto no la saca: vuelve a la
  venta. Parto con ternero muerto: sigue. En la hoja se ven las tres con color (azul en protocolo, verde preñada) y
  pestañas para filtrar; «Ver las N que salieron al parir un ternero vivo».
- Lo que el dueño anota a mano (eventos_trabajo, sin migración ni Rust, origen «Manga · Para venta y descartes»):
  `descarteClase` (texto Sí/No: el motivo es reproductivo o no; manda sobre la regla) y `descarteQuitado` («Ya no es
  descarte», con motivo; una marca nueva posterior la vuelve a poner). Ambos en `TIPOS_FUERA_DE_PESAJES`.
- Candidatas automáticas: `infertilidad` guarda `marcada` (la última racha que llegó a 3 servicios sin ternero); una preñez
  corta la racha pero no la marca, así la candidata sigue (como preñada) hasta que nazca un ternero de un servicio
  posterior.
- `candidatasDe` (src/datos/candidatas.ts) = `descartesDe(datos).descartes` (con `estado`, `detalle`, `programa`,
  `partoEsperado`): INICIO cuenta las listas para venta y aparte las en protocolo o preñadas; la manga avisa en rojo (lista
  para venta) o en ámbar (en protocolo / preñada, con el porqué); la columna «Candidata a descarte» de ANIMALES lleva el
  estado. `partosConCriaPorMadre`: cría muerta el día que nació (o 1 día después) = ternero muerto.
- **Refugadas** (`refugadasDesde`): Día 0 refugado (protocolo «Refugada» o calificación «Refugada») y el día del servicio no
  servida con motivo (no inseminada / no transferida), desde la fecha que elige el dueño (localStorage
  `venta-refugadas-desde`; si no, hace 90 días). Una por animal y día; sin las refugadas por «Preñada» ni las que hoy están
  preñadas; solo activas. IATF o FIV por el plan del protocolo (`tiposDeProtocolo`) o el nombre del trabajo; si no se sabe,
  «Sin especificar». Columna «Después» (entró a otro protocolo o se sirvió) y «En descartes».
- Motivo nuevo **«Cérvix torcido»** en `MOTIVOS_REFUGO` (Día 0, IATF y FIV) y en los de «no inseminada / no transferida»
  de la manga.
- Recorrido con el inventario real (fuera del repo): importar, pasar historial y sanidad, Para venta (107: 59 torillos, 29
  positivas, 22 descartes), Día 0 en la manga con una candidata calificada Buena (pasa a «En protocolo») y otra refugada por
  cérvix torcido (sale en Refugadas): 0 errores.
- **v0.9.32 (pedidos del 10/11/2026, tarde):** toda lista de PARA VENTA lleva, junto al animal, **Raza** (se paga distinto
  según la raza) y **Último peso (kg)** con **Fecha del peso** al lado (`datosTabla` de tablaAnimales.ts; `colsAnimal` en
  Descartes.tsx); el Excel también, en cada hoja. El botón se llama «Descargar Excel». **Lista para venta** tiene «Sumar a la
  lista»: descartes en protocolo, descartes preñadas y refugadas desde la fecha elegida (`listaCompleta` en
  `src/datos/ventaLista.ts`, sin React; lo elegido queda en localStorage `venta-incluir`). Cada animal sale una sola vez con
  todos sus grupos y motivos juntos (dos refugos + un descarte = una fila); columna «Se vende hoy» (Sí / Todavía no, en
  otro color). El Excel trae además la hoja «Todo junto» (todo sumado, una fila por animal).

## Gestación de 290 días y CUMPLIMIENTO DE PARTOS (11/11/2026; v0.9.33)
- Respuestas del dueño: **gestación = 290 días** (antes 283); desde la transferencia, **283** (el embrión ya tiene 7 días):
  `DIAS_GESTACION`, `DIAS_GESTACION_TE`, `diasGestacion(tipo)` en gestacion.ts, usados en la manga (terminar la jornada),
  la gestación estimada, NACIMIENTOS, leche (secas), ASOCEBÚ (servicio del ternero), análisis del protocolo, campañas y el
  servicio no registrado (parto − 290). Su Excel calcula FECHA PARTO = FECHA SERVICIO + 283 (las 311 filas): App
  (`animalesEf`, `partoProbableAjustado`) la muestra como servicio + 290 cuando es exactamente + 283 y no es FIV / TE;
  no se guarda (lo guardado sigue igual). La planilla acepta 283 o 290 sin avisar. El importador no cambió (paridad Python).
- NACIMIENTOS › **Cumplimiento de partos** (`src/pantallas/nacimientos/Cumplimiento.tsx`, reglas en
  `packages/reglas/src/cumplimiento.ts`, datos en `src/datos/cumplimiento.ts` con caché): las preñeces salen de la hoja de
  vida, no del estado de hoy (una vaca que ya parió sigue contando en su mes). Preñez = servicio (dos a ≤ 5 días = uno)
  con diagnóstico de preñez (por `vieneDe` o el primero 20+ días después y antes del servicio siguiente), la gestación
  estimada al palpar (`eventos_trabajo` diagnóstico con `datos.gestacionDias`) o la ficha (preñada con parto probable), sin
  repetir a ±45 días. El servicio reconstruido desde un parto (`datos.sinServicio`) no cuenta.
- Resultado de cada una: **parió** (parto del inventario —crías con su madre, en FIV la receptora— o de NACIMIENTOS, juntos
  si están a ≤ 30 días; entre 60 días antes y 90 después de la fecha y 230+ días después del servicio) con **ternero vivo**
  o **cría muerta al nacer** (mortinato, o la cría murió el día que nació o al siguiente); **aborto** (anotado, detectado,
  parto «Aborto» de NACIMIENTOS, salió vacía hasta servicio + 265 o diagnóstico + 245, o **se volvió a servir** antes de
  fecha − 30 sin parto); **madre con baja** (se ve, no cuenta); **en plazo** (hasta **30 días** después de su fecha);
  **atrasada** (más de 30 días sin parto anotado, o salió vacía cerca de su fecha sin parto). Las atrasadas **no se cuentan
  como aborto hasta que el dueño confirma**: «Registrar parto» (formulario de siempre) o «Anotar aborto» (evento `aborto`
  con origen «Manga · Cumplimiento de partos» → REPRODUCCIÓN «Aborto (confirmado al revisar los partos)»).
- Pantalla: meses en botones (los últimos 12 y los 3 que vienen, con cuántas debían parir; «Antes…» para los viejos; de
  entrada el mes pasado), «Entre dos fechas…», «Todas las fechas» y «Trabajos que las preñaron» (varios; se combina con
  las fechas). Barra de colores, tarjetas que filtran la lista, aviso de atrasadas con «Avisar en la manga» (alerta de
  manga «Revisar parto…», sin repetir) y «Crear una jornada para revisarlas» (diagnóstico de preñez con esas vacas), la
  lista (TablaDatos; bajas en rojo) y el desglose por trabajo, método, toro, tropa o raza. «Descargar Excel» (Resumen +
  Vacas, `src/datos/exportarCumplimiento.ts`).
- Avisos: INICIO («Partos atrasados: más de 30 días sin parto anotado», atraso de hasta 365 días, `atrasadasDe`) abre
  NACIMIENTOS en Cumplimiento con ese rango (`ir('nacimientos', 'atrasadas')`; Nacimientos acepta `vistaInicial`), y la
  manga avisa en ámbar «Parto atrasado: debía parir el …».
- Con el inventario del 24/10 (copia fuera del repo): 445 preñeces; agosto 48 (19 parieron, 25 abortos —6 por volver a
  servirse—, 4 atrasadas), septiembre 44 (16, 12, 16), octubre 0 (no hay servicios de enero en ese Excel); 20 atrasadas en
  el último año. Muchas atrasadas pueden ser terneros que no están enlazados a su madre en el inventario.
- Sin migración ni cambios en Rust. Recorrido: `scratchpad/cump/rec.py`.

## Salir del protocolo, pasar a otro protocolo y trabajadas con lista elegida (17/11/2026; v0.9.34)
- Pedido del dueño (FIV N°10: 99 en el Día 0, 89 en el Día 6, y la manga del retiro seguía con 99). Respuestas: vale para
  **cualquier día del protocolo después del Día 0**, en FIV e IATF; la que falta **sale del protocolo** («No asistió», no es
  refugo: el refugo solo lo decide él); si el día que faltó no era el del servicio, queda el aviso de la manga **«Retirar
  implante»**; si faltó a la transferencia o la IATF solo sale (no cuenta para el diagnóstico, sin aviso).
- `fueraDelProtocolo(evs, sit)` (protocolo.ts): por vaca que entró (trabajada en su Día 0), `noAsistio` = el primer «No
  asistió» de un día después del Día 0 sin volver a **trabajarse** después (venir sin aplicar no la devuelve; «Trabajar de
  todos modos» sí), `desde` = el día siguiente; `otroProtocolo` = tiene «Pasó a otro protocolo». `listaDelDia(…, fuera,
  fecha)` y `porQueNoEsDelDia(…, fuera, fecha)` («Salió del protocolo: no vino al Día 6 (14/11/2026)», «Pasó a FIV B el
  15/11/2026 (Día 6)»); App `jornadasEf`, el «No asistió» de `eventosProtocoloManga` (día por día, con lo anterior ya
  anotado) y la banda de la manga (`fueraDelPrograma`) los usan.
- **Pasar a otro protocolo** (`movidasEntreProtocolos`, dentro de `eventosProtocoloManga`): una vaca trabajada (o servida)
  en un día después del Día 0 de otro protocolo («Trabajar de todos modos»), que entró al Día 0 de otro protocolo en los 40
  días anteriores, pasa a ese: recibe un Día 0 en el nuevo (con su calificación y la fecha de su Día 0 de verdad, detalle
  «Día 0 en … : pasó a este protocolo el …»; así `ajenasDelProtocolo` la suma a la campaña) y en el de antes queda el evento
  «Pasó a otro protocolo» (`PASO_OTRO`); sale de sus listas desde el primer día después de su última asistencia.
  También si entra (Buena o Regular) al **Día 0** de otro protocolo hasta 9 días después de su Día 0: se pasa a ese (le pone
  su implante), sin aviso de implante en el de antes.
- `compararDias`: **«Vinieron» = solo las de la lista de ese día** (antes sumaba las que vinieron sin ser de ese día: «Vinieron
  444» con 99 en la lista porque se leyó a toda la tropa); fila nueva «Pasaron a otro protocolo» (`pasaron`); las que ya
  salieron cuentan como «vinieron sin ser de este día».
- Aviso del implante (Jornada.tsx, efecto como el de las ajenas): por cada `noAsistio` que no sea del servicio, en campañas
  abiertas y de los últimos 45 días, una alerta de la manga «Retirar implante · <programa>: tiene el implante de progesterona
  del Día 0 (…) y no vino al … (…). Salió del protocolo…» (`AVISO_IMPLANTE`), una sola vez (aunque se haya visto). Si
  después volvió o se pasó a otro protocolo, la que no se vio se quita sola. Espera a que se lean las alertas
  (`alertasMangaLeidas`).
- **Trabajadas con lista elegida** (la OPU de donantes Nelore vacías: se leyó a toda la tropa y «Trabajadas» daba todas las
  que vinieron): `listaElegida(j)` = jornada con lista de animales o de una campaña. En la manga, el que pasa fuera de esa
  lista ya no recibe los ✓ solos (`hechos: []`, `hechosAMano: true`); tocar una tarea o «Trabajar de todos modos» marca
  `hechosAMano`. `hechoEnPasada` / `pasadaConTrabajo` (tipoTrabajo.ts): trabajada = se le hizo al menos un trabajo (los ✓
  que se pusieron solos a los de fuera de la lista, antes de la 0.9.34, no cuentan; los días de protocolo no cambian); en
  una jornada de solo asistencia, venir. `resumirJornada` suma `soloVinieron` y `vinieronDeLista`; el Avance lo dice;
  `pasadaTrabajada` (campañas, selección por trabajos) usa lo mismo.
- Sin migración ni Rust. Pruebas en protocolo.test.ts y jornada.test.ts; recorrido con dos FIV sembradas sobre el inventario
  real (fuera del repo): A Día 6 en lista 4 · vinieron 3 · no asistió 1 · pasaron 1 · 5 sin ser del día; retiro 3; B Día 0 = 3.

## Aspiraciones: donantes por raza, trabajadas sin ovocitos y segunda lectura (19/11/2026; v0.9.35)
- Respuestas del dueño: **no se cambia ningún sonido**; uno nuevo para la **segunda lectura** de un animal que sí es de la
  jornada (en todas las jornadas): `sonar('segunda')` (dos pares de notas iguales que suben). Si al volver a leerlo no es de
  la jornada (otra tropa, baja, no es del día), suena el de error. Banda verde «Segunda lectura: es de esta jornada ·
  <registro>» o roja «Segunda lectura: <porqué>». El segundo escaneo se hace para ver el registro de cada donante.
- **OPU**: trabajada = de la lista elegida y vino (los ovocitos no hacen falta: se conocen después en el laboratorio); faltan
  = de la lista y no vino. Fuera de la lista solo es asistencia, salvo que se toque la tarea («Toca si se aspiró igual»).
  `esAspiracion`, `aspiradaEn` (tipoTrabajo.ts; `hechoEnPasada` la usa); `eventosDePasada` deja el evento `aspiracion`
  aunque no tenga números. Los ovocitos se anotan a mano en REPRODUCCIÓN › Aspiraciones › «Ovocitos de las aspiraciones
  de la manga» (`repro/OvocitosManga.tsx`: elegir la jornada, totales y viables por donante aspirada —enteros 0–999,
  viables ≤ totales—, guarda con `guardarPasada`). No hay Excel para esto.
- **Elegir donantes por raza** (`packages/reglas/src/aspiracion.ts`, `jornada/ElegirAspiracion.tsx`): en una jornada (un
  día) cuyo trabajo es Aspiración, el paso «Qué animales» ofrece «Donantes para aspirar, por raza» (o los filtros de
  siempre). Se eligen una o más razas; un bloque por raza con la cantidad y sus tropas (algunas están en lechería).
  Donante = Primípara o Multípara activa con RGD de esa raza. Entran: vacías (o en anestro) o preñadas de **3 meses o
  menos** (`MAX_GESTACION_OPU` 91 días), con **30 días o más posparto** (`MIN_POSPARTO_OPU`). No entran: pendientes de
  confirmación, parto dudoso (preñez atrasada o con la fecha pasada sin parto, de `cumplimientoDe`), preñadas sin fecha
  de servicio. Las **L.A.** normalmente no se aspiran: casilla «Sumar las L.A. de <raza>» y, de a una, «Quitar» y, en «Ver
  las que no entran» (con el porqué), «Agregar». La jornada queda con esa lista (`alcance.animales`) y la nota lo resume.
- Títulos sin espacios: `eq` de columnas.ts también reconoce el título escrito todo junto («ESTADOREPRODUCTIVO» =
  «ESTADO REPRODUCTIVO»; en una copia del inventario el estado reproductivo quedaba vacío).
- Recorrido con el inventario real (fuera del repo): Nelore 10 · Gyr 20 · Girolando 11 · Holstein 3; quitar y agregar;
  manga con 2 de la lista y 1 de lechería (Trab. 2 · Faltan 8 · Otra tropa 1), segunda lectura verde y roja; ovocitos
  guardados (14 y 9). Sin migración ni Rust.

## Trabajos aislados aparte y vacía al palpar = aborto (19/11/2026; v0.9.36)
- Error de la piloto: en un día de protocolo «Trabajadas» dio 54 en lugar de 53 porque a una vaca de otra tropa (L.A.
  VACIAS) se le hizo una palpación como trabajo aislado (para eso se tocó «Trabajar de todos modos»), y el aislado la
  contaba como trabajada. Pedido del dueño: **«+ Trabajo aislado» siempre a la vista** (aunque el animal no sea de la
  jornada, no sea de ese día o tenga «No trabajar»), **no suma en trabajadas** y al terminar se detalla aparte.
- `pasadaConTrabajo` ya no cuenta los `extras` (solo los trabajos de la jornada); `hechoEnPasada` no les quita los ✓ a
  los aislados. `agregarAislado` (Manga) ya no borra el `noTrab`: la vaca sigue «No es de este día» y el aislado se ve
  como tarea «aislado» con ×. `eventosDePasada` deja lo de un aislado aunque la pasada no se trabajó (`datosDeAislados`:
  peso, CC, diagnóstico, aborto, secado, celo, revisión, casos, curaciones, hormonal, los de solo el check);
  `sanidadDePasada` también; `cambiosReproDeJornada` toma el diagnóstico o el aborto aislado de una no trabajada.
  `resumirJornada` no cuenta en diagnósticos ni en pesadas lo que vino de un aislado. En un día de protocolo, la pasada
  con solo aislados queda «Vino sin aplicar» con «Solo trabajo aislado: …» (`soloAisladoEn` en protocolo.ts). Se arregla
  solo hacia atrás (la vaca de la piloto pasa a no contar: 53).
- AVANCE: «Trabajos aislados de esta jornada» (`aisladosDeJornada`, `detalleAislado`): hora, animal, tropa, trabajo, lo que
  se registró y si vino solo para eso; la tarjeta Trabajadas lo menciona; hoja «Trabajos aislados» en el Excel. «En lista»
  dice «animales elegidos» cuando la lista se eligió animal por animal (antes «todos los activos»).
- **Vacía al palpar**: la ficha preñada con un diagnóstico Vacía (o un aborto) de la manga después de su servicio se ve
  **Vacía** al momento en toda la app (`animalesEf` en App; se guarda en la ficha al terminar la jornada, como siempre).
  `abortosDetectados`: un vacío de la manga (origen «Manga…») cuenta como aborto hasta 365 días después del servicio (antes
  265, para no confundirlo con un parto sin anotar; el veterinario que palpa lo confirma). Así la vaca con «Parto atrasado»
  que se palpa vacía suma un aborto y la alerta se va (Cumplimiento de partos la da como aborto). Un vacío del Excel sigue
  con el límite de 265. Si parió después del servicio, no es aborto.
- Recorrido: OPU de 10 donantes + una vaca de LOTE MATERNIDAD con parto atrasado palpada vacía como trabajo aislado →
  Trab. 1, «Vacía», «Abortos» en su ficha, sin «Parto atrasado» y la fila en «Trabajos aislados». Sin migración ni Rust.

## Aspiraciones por fecha y por donante, ovocitos que se cierran, bajas del despacho (19/11/2026; v0.9.37)
- **Ovocitos** (`repro/OvocitosManga.tsx`): solo se ofrecen las aspiraciones de la manga con ovocitos por anotar (una donante
  con baja no la deja pendiente); al guardar, si quedó completa, la ventana se cierra y queda el aviso. «Corregir los
  ovocitos de una aspiración ya cargada» la reabre con todas. Casilla «Empresa que aspiró» (se guarda en la jornada).
- **Empresa**: `TrabajoJornada.empresa` en el trabajo de aspiración (al crear la jornada, al anotar los ovocitos o en el
  detalle de la aspiración: `cambioEmpresa` → `guardar_jornada` con actividades); App la pone en el `empresa` de los eventos
  de aspiración de la manga (`empresaDe` por nombre de jornada). Sin migración.
- **REPRODUCCIÓN › Aspiraciones rehecho** (`repro/Aspiraciones.tsx`, reemplaza a SubTrabajos para aspiraciones): filtros
  raza (botones con donantes), desde/hasta y empresa; tarjetas «Con 4 o más aspiraciones seguidas» y 1/2/3 (donantes
  activas); pestañas **Aspiraciones por fecha** (cada sesión: fecha, trabajo, raza(s), empresa, quién aspiró, donantes,
  ovocitos, viables y por donante; al tocarla, su detalle con cada donante, «Aspiración seguida N.º» y Excel) y **Donantes**
  (seguidas sin servir —en rojo desde 4, «servirla»—, desde qué servicio o parto, en el período, ovocitos, viables, por
  aspiración, última, total; filtro «Con 4 o más seguidas»; Excel).
- Reglas (`aspiracion.ts`, con prueba): `MAX_ASPIRACIONES_SEGUIDAS` = 4 (lo recomendado: aspirar 4 veces y después servirla
  para preñarla), `sesionesAspiracion` (por trabajo y fecha), `donantesAspiradas` (seguidas = aspiraciones después de su
  último servicio —inseminación, transferencia, monta— o parto, sin importar el filtro de fechas), `numeroEnSerie`,
  `distribucionSeguidas`.
- **Despacho de animales** (venta o descarte en la manga): `resumirJornada.bajas` = los dados de baja EN ESTA jornada
  (`datos.baja` de la pasada), con su peso; cuentan en vinieron y trabajadas (antes la baja los sacaba de todo y el despacho
  mostraba «0 Trab.»). Píldora roja «N Bajas · kg» en la barra de la manga, tarjeta «Dados de baja hoy» y tabla en el Avance
  (raza, categoría, destino, comprador, peso), hoja «Dados de baja» en el Excel.
- Pendiente de respuesta del dueño: jornada con trabajos distintos para vacas y sus terneros al pie («¿A quiénes?» por
  trabajo y «Sumar a sus terneros al pie»).

## Correcciones del documento CORRECCIONES_APP (23/11/2026; v0.9.38)
- Regla del dueño: hace más de un mes que no usa el Excel; **la única fuente es lo que guarda la app**. Las correcciones se
  calculan sobre lo guardado (nada del Excel se vuelve a pasar).
- **Una sola situación de la preñez** (puntos 1, 7, 10, 11): App calcula `cumplimientoDe` sobre los animales (`cumpBase`) y
  con eso: la ficha preñada cuya preñez terminó (parió, abortó o la perdió) se ve **Vacía**; una vaca que no está preñada no
  tiene parto probable en ninguna parte (`animalesEf`; lo guardado no cambia); la alerta «Parto atrasado» sale de las
  atrasadas del cumplimiento; Partos pendientes = solo preñadas (`partosPendientes`) y los números de arriba de NACIMIENTOS
  salen de la misma lista (`pendientesDe` en nacimientos/Pendientes.tsx).
- **Preñez perdida = aborto** (cumplimiento.ts, `perdida`): la señal más temprana entre un vacío (de cualquier origen), un
  servicio nuevo, un Día 0 trabajado de otro protocolo o la ficha que pasó a Vacía (auditoría `auditoria_repro`:
  `SQL_AUDITORIA_REPRO`, solo los cambios reales de estado_repro → `datos.fichas`). App agrega el evento «Aborto
  (detectado)» (`perd|animal|fecha`). Si la ficha volvió a decir preñada después, queda «Por confirmar en la próxima
  palpación» (alerta `Preñez por confirmar…`), no aborto. «Anotar aborto» abre un cuadro flotante.
- **Revisión por gestación** (puntos 3 y 4, `revisarPorGestacion` en revisionRepro.ts): la palpación con gestación estimada
  da la concepción (palpación − días); el servicio a ±20 días (TE −7) es el que la preñó (el diagnóstico se enlaza a él); si
  no hay, «Servicio no registrado (monta natural)» (`palp|…`, `datos.desdePalpacion`). Un vacío o aborto entre la concepción
  + 55 días y la palpación, y un «preñada» anterior a la concepción − 20 sin parto ni pérdida en medio, quedan «Error de
  diagnóstico» (no suman aborto); un servicio después de la concepción + 25 = «Registro imposible». Todo queda en la hoja de
  vida y en REPRODUCCIÓN › Registros para revisar. La ficha toma la fecha de servicio y el parto de la palpación más nueva.
- **Transferencia en la manga** (punto 5): Donante (madre) y Toro (padre) en casillas separadas («ROI-697 × KORINGA»,
  `embrionDe`, `partesEmbrion`; el evento lleva `datos.donante` y `datos.toro`); la vaca siguiente trae el mismo
  acasalamiento (`transferenciaAnterior`) hasta que se cambie; sin «Toro asignado»; **REFUGO** con motivo opcional
  (`noTrab` «Refugo en la transferencia…», `refugo: true`, cuenta en refugadas, tarea en rojo y «Refugo» en Últimos leídos).
- **Fecha real de cada pasada** (punto 6): `Pasada.creadoEn` (`creado_en`); el servicio y la transferencia van con el día en
  que pasó la vaca (`diaDePasada`). Una jornada abierta otro día pasa a la fecha de hoy con la primera pasada. JORNADA avisa
  las jornadas cuyas pasadas son todas de otro día y las corrige con un toque («Corregir las fechas»: jornada, pasadas y la
  fecha de servicio y el parto de la ficha). En la base del dueño: FIV N°9 Transferencia 20/11 → 21/11 e IATF N.º 9 IA
  12/11 → 13/11.
- **«No se aspiró»** (punto 2) en REPRODUCCIÓN › Aspiraciones › ovocitos: saca a la donante de la aspiración (motivo opcional).
- **Tipo del protocolo** (punto 8): el tipo (IATF o FIV) sale de la campaña (`plan.protocolo.tipo` → `EventoRepro.tipoProt`,
  `tipoDePrograma` lo prefiere al nombre). En el detalle de la campaña, «En REPRODUCCIÓN aparece en … como «…»» con «Cambiar
  el tipo o el nombre» (`TipoDelProtocolo`; el nombre de uno del Excel no se cambia). «FIN N°11» se arregla con «Usar el
  nombre de la campaña».
- **NACIMIENTOS** (punto 9): dos pestañas (Partos pendientes · Partos y nacimientos) y un solo botón «+ Registrar parto» a
  la derecha. «Partos y nacimientos» = Cumplimiento (con `plegado`: la lista de cada vaca se abre al tocar un número) +
  `nacimientos/Nacidos.tsx`: todos los nacimientos (inventario y app; comprados sin madre en el hato no), del más nuevo al
  más viejo, con filtro por fecha y trabajo reproductivo (IATF, IA, FIV, TE, MN, sin dato: servicio de la madre a 245–310
  días o el método del parto registrado), nacidos por mes y peso al nacer de lo filtrado, Excel y «Anular parto».
  Reemplaza a «Historial de partos» y «Nacidos y peso al nacer».
- Sin migración. Rust: `listar` acepta `auditoria_repro`. Recorridos con la base real del dueño (fuera del repo, en una vista
  sembrada con `sembrar()` de simulado.ts).

## Parto FIV propuesto, CDS FIV desde las transferencias y nombre del toro en el PDF (25/11/2026; v0.9.39)
- **Registrar un parto**: una Gyr receptora de FIV parió 297 días después de la transferencia y la app ya no proponía la
  donante, el toro ni el método (la ventana era TE 250–295). `GESTACION` (revisionRepro.ts) pasa a **IA y monta 265–310,
  transferencia 250–305** (lo usan la propuesta, los errores de diagnóstico y los registros imposibles).
  `propuestaDelServicio` devuelve también la raza esperada del servicio (`raza`). En el formulario, lo propuesto (padre,
  método, donante y raza de la cría) sigue a la fecha del parto que se escribe mientras no se haya cambiado a mano, y se
  explica que la cría sale de la raza de la donante (la madre es la receptora).
- **CDS FIV solo desde las transferencias** (pedido del dueño): `transferenciasParaCds` (asocebu.ts, con prueba): cada
  transferencia con donante (Excel, manga o sesión de embriones), una vez por receptora y día, agrupada por trabajo y raza
  del embrión (la de la donante; si no, la raza esperada). Pares = donante × toro con sus receptoras; sin aspiración ni
  producción de embriones (la fecha de OPU/FIV, dosis, viables, congelados y stock quedan vacíos). Claves del documento:
  `CDS|FIV|<receptora>|<fecha>` (la que busca la CDN del ternero) y `FIV|<sesión>` si salió de una sesión. Las FIV viejas
  del Excel también salen: se marcan con «Ya enviada» o «Marcar las N de la lista…».
- **Nombre del toro (o cualquier dato sobre una raya) en el PDF**: si no entra, ocupa las casillas vacías de al lado y, si
  igual no entra, se achica la letra (script de `htmlDocumento`, `div.dato.n:not(.caja)`); nunca pisa el texto de al lado.

## CDN y CDS FIV: receptora por su chip, sin padre no va, N.º de CDS solo (25/11/2026; v0.9.40)
- La receptora va en la CDN (FIV / TE) y en la CDS FIV con los **últimos 4 números de su chip** (`identReceptora` en
  asocebu.ts; sin chip, arete del chip perdido, lomo o registro).
- **Un ternero sin padre conocido no va a ASOCEBÚ** (hacen falta padre y madre): `nacimientosParaCdn` toma el padre del
  inventario o, si falta, el toro del servicio de su madre que lo dio; si igual no hay padre, queda fuera (`fuera`: «toro
  desconocido»). Antes salía en ámbar con «falta el padre».
- **El N.º de CDS de cada ternero se llena solo** cuando la CDS de su servicio está en la app (creada o marcada como ya
  enviada con su N.º): la clave del servicio de la madre (`CDS|IA|…|fecha`, `CDS|FIV|<receptora>|<fecha>`) está en las
  claves del documento (`cdsDeNacimiento`). Escrito a mano, se copia a las del mismo toro y día; en FIV, a todas las del
  mismo trabajo. Probado con la base del dueño: FIV N.º 6 marcada como enviada con N.º 5 → los 5 terneros con «FIV-5».

## Fecha del parto en blanco (25/11/2026; v0.9.41)
- Pedido del dueño: el parto se suele anotar días después; la fecha de hoy puesta sola llevaba a errores. En NACIMIENTOS ›
  Registrar parto, **la fecha del parto empieza en blanco** (con el cursor ahí, en ámbar y «El día en que parió…»); no se
  guarda sin fecha. Mientras está en blanco, lo propuesto (padre, método, donante, raza) sale del servicio que cuadra con el
  parto probable de la vaca (si ya pasó) o con hoy. Los errores del formulario van con mayúscula en cada oración.

## CDN: «PENDIENTE» no es un padre ni una madre (25/11/2026; v0.9.42)
- En el inventario el padre o la madre escritos «PENDIENTE», «DESCONOCIDO», «S/D», «?» o «-» = no se sabe (`sinDato` en
  asocebu.ts). Un ternero sin padre conocido (ni del inventario ni del servicio de su madre) o sin madre conocida no va a
  la CDN (`fuera`); con la madre escrita pero no encontrada en la base, sigue marcado para corregir. Con la base del dueño:
  terneros 260 (padre PENDIENTE) y 265 (padre y madre PENDIENTE) de la IATF N.º 1 Girolando quedan fuera.

## CDN: terneros que no van y madre repetida (25/11/2026; v0.9.43)
- Pregunta del dueño: la CDN Gyr de la FIV N.º 6 tenía 9 terneros y NACIMIENTOS mostraba 10. El 10.º era el ternero 319
  (Gyr, sin padre ni donante anotados): su madre …0955 es receptora (comercial) y también figura como madre del ternero 331
  (Nelore, una semana después). La CDN lo dejaba fuera en silencio.
- `nacimientosParaCdn`: la madre comercial que es receptora de una transferencia da el motivo «falta la donante: su madre
  …XXXX es receptora de una transferencia (anota la donante y el padre con el lápiz)»; si la madre parió otra cría a más de
  2 y menos de 200 días, el ternero lleva el problema «su madre también parió al ternero X el …: revisa cuál es la madre de
  cada uno».
- Comunicaciones de nacimiento: debajo de las camadas, «Terneros <raza> que no van a ASOCEBÚ (N)» con «Ver cuáles y por
  qué» (ternero, nació, padre, madre, por qué no va; sin los ya comunicados ni los del archivo de terneros).

## Protocolo activo de cada animal y madre repetida (25/11/2026; v0.9.44)
- Pedido del dueño: las FIV N°10 (transferencia hoy, 89 vacas) y N°11 (mañana, 53) se mezclaron en la tropa; antes de
  trabajar las separan en la manga. `protocolosActivos` (protocolo.ts, con prueba): por animal, las campañas abiertas con
  protocolo en que sigue = entró (trabajada) en su Día 0, no salió (`fueraDelProtocolo`: faltó o se pasó a otro), no se
  sirvió ni quedó sin servir el día del servicio y ese día no pasó; o es de la lista de la campaña, no se refugó y hay un
  Día 0 por delante. Con `proximo` (el próximo día que le toca). `src/datos/protocolosActivos.ts` (`activosDe` con caché,
  `otrosProtocolos`, `textoPertenece`).
- AVANCE: la pasada no trabajada (sin «no trabajar» o con uno automático «No es de…»/«No aplica…») de un animal que sigue
  en otro protocolo dice «No se trabajó: Pertenece al protocolo FIV N°11 (FERTILIZA)» en «Qué se cargó» (`cargadoEn`;
  filtrable con ▾) y columna nueva «Protocolo activo» (también en el Excel de la jornada y de asistentes).
- Manga: loseta «Protocolo activo · Transferencia hoy» (en rojo «¡Es de otro protocolo! · Transferencia mañana (…)» si
  no es el de la jornada); la banda y el motivo de «no es de este día» dicen «pertenece al protocolo …» antes que el
  porqué de siempre; la línea del protocolo de la vaca muestra el suyo (`LineaProtocolo prefiere`). La que salió del
  protocolo por faltar no se muestra como parte de él.
- NACIMIENTOS › Registrar parto: aviso «Esta vaca ya tiene un hijo anotado de menos de 11 meses» (`hijosRecientes`,
  `DIAS_ENTRE_PARTOS` 335; crías del inventario y partos de la app) en la lista para elegir la madre y en el formulario
  (contra la fecha del parto escrita o hoy).

## FIV: el registro es el de la donante, no el de la receptora (25/11/2026; v0.9.45)
- Pedido del dueño: algunas receptoras tienen registro L.A.; en un ternero FIV se mostraba el registro de la receptora.
  En FIV (y TE) la madre genética es la **donante**; en IATF, IA o monta, la madre (no hay donante).
- `nacimientosParaCdn`: si la madre tuvo una transferencia que da este nacimiento (`servicioDelTernero`), es la receptora
  aunque tenga registro; la donante sale de la ficha del ternero, del `donanteId` de la transferencia o de su registro
  escrito en ella (y tiene que ser de la raza del ternero). Sin donante: no va («falta la donante: su madre …XXXX es
  receptora…»); con la donante escrita pero no encontrada, va marcada «no se encontró la donante …».
- NACIMIENTOS › Partos y nacimientos: columnas «Madre (en FIV, la receptora)», «Donante (FIV)» y «Registro de la madre»
  = el de la donante en FIV (`registroMadreGenetica`; «Falta la donante» en rojo), el de la madre en lo demás; igual en
  el Excel.

## Contador «Del protocolo» (25/11/2026; v0.9.46)
- Pedido del dueño: en la transferencia de la FIV N°10 solo se leyó a cada vaca para separar las de hoy (sin cargar el
  embrión todavía): la barra decía 162 Vinieron · 0 Trab. · 75 Sin trab. y no había cuántas de las que vinieron son del
  día. Píldora **«N Del protocolo»** (o «De la lista» en una jornada con lista elegida o por tropas) = `vinieronDeLista`
  de `resumirJornada`, junto a «Vinieron»; en el AVANCE, tarjeta «Vinieron del protocolo» («de las N de la lista, aunque
  todavía no se les haya cargado nada · M vinieron sin ser de la lista»).
- Últimos leídos y el cajón de pasadas dicen «No se trabajó: Pertenece al protocolo …» (`resumenDe` en Manga.tsx) para
  las pasadas guardadas con un «no es de este día» automático de un animal que sigue en otro protocolo.

## ASOCEBÚ: transferencia de embriones = FIV (25/11/2026; v0.9.47)
- Pedido del dueño: en Comunicaciones de nacimiento había un apartado «Transferencia de embriones» y otro «Fecundación in
  vitro», y para él son lo mismo; además prefiere «FIV» a «Fecundación in vitro». `METODOS_CDN` = IA, MN, FIV;
  `NOMBRE_METODO` FIV (y TE, por lo guardado antes) = «FIV». `nacimientosParaCdn` nunca da TE (pasa a FIV; la receptora va
  en toda CDN FIV). «Ya emitidas» de FIV también muestra las CDN guardadas antes como TE.

## Corregir donantes y toros de las transferencias (25/11/2026; v0.9.48)
- Pedido del dueño: en las transferencias de la manga (FIV N°9) el acasalamiento se escribió «DONANTE x TORO» a mano: toros
  que no estaban en el catálogo, donantes de otras cabañas y el mismo toro de dos maneras («DORITOS» y «DORITOS SEX»). El
  lápiz de cada fila edita el animal, no el trabajo, y corregir vaca por vaca era muy largo.
- `packages/reglas/src/acasalamientos.ts` (con prueba): `escritosEnTransferencias` (cada toro y cada donante escritos, con
  cuántas transferencias; `claveToro` deja «DORITOS» y «DORITOS SEX» aparte, mayúsculas y acentos no importan),
  `corregirTransferencia` (aplica lo corregido por cada forma escrita; separar las casillas solo no cuenta como cambio),
  `esSexado` / `sinSexado` («DORITOS SEX» → DORITOS + semen sexado).
- `src/pantallas/repro/CorregirAcasalamientos.tsx`: «Corregir donantes y toros de las N transferencias…» en REPRODUCCIÓN ›
  FIV (trabajo elegido; `SubTrabajos accion`) y en ASOCEBÚ › Comunicaciones de servicio › FIV (cada trabajo). Toros: toro
  correcto (propone el nombre del catálogo, sin «SEX»), semen, RGD, y si se agrega al catálogo. Donantes: registro correcto,
  si está en el hato y, si es de otra cabaña, su nombre y la raza del embrión. Guarda el catálogo (toros nuevos y RGD con
  `rgdParaGuardar` / `torosAlCatalogo`, origen «Corrección de acasalamientos · …») y cada pasada que cambia
  (`guardarPasada`).
- `DatosPasada.transferencia` suma `semen`, `donanteNombre` y `raza` (raza del embrión) → `eventos_trabajo.datos` →
  `reproDeManga` (`razaEsperada`, `datos.donanteNombre`, semen) → la CDS FIV usa el nombre de la donante de otra cabaña
  (`ParTransferido.nombre`) y agrupa por la raza del embrión. Sin migración ni Rust. Probado con la base del 23/11: FIV N°9
  con 116 transferencias, 57 cambian (DORITOS SEX → DORITOS sexado, KORINGA → «Koringa FIV Tol» del catálogo…), 5 toros
  nuevos al catálogo.

## Corregir la transferencia desde la lista del trabajo y tablas que no se salen (27/11/2026; v0.9.49)
- Pedido del dueño (REPRODUCCIÓN › FIV, «Vacas trabajadas: todo lo registrado»): modificar desde esa lista los toros y las
  donantes de las transferencias, que los toros nuevos vayan solos al catálogo con su registro, para armar bien la CDS FIV.
  `AnalisisProtocolo`: columna «Donante» (cuando hay transferencias; `FilaAnalisis.servicio.donante`, `EvProt.donante`) y
  ✎ en Donante y Toro del servicio de cada transferencia de la manga (`transferenciaDe`: la pasada del día del servicio) →
  `CorregirUnaTransferencia` (CorregirAcasalamientos.tsx): toro (lista del catálogo), semen, RGD; registro de la donante
  (si no está en el hato: nombre y raza del embrión); «Cambiar también en las otras N transferencias con …» (marcado de
  entrada). El botón «Corregir donantes y toros de las N transferencias…» también está arriba de la lista. Contexto
  `CorregirTransferencias` (datos y recargar) lo da Reproduccion.tsx. `guardarCatalogo` (compartido): toro que no está
  se agrega con su RGD (`rgdParaGuardar` nuevos), RGD que faltaba se completa.
- `toroParecido` (src/datos/toros.ts, con prueba): si lo escrito no es un toro del catálogo, se propone el único cuyo
  nombre empieza con eso («JAMBU» → «Jambu FIV da Garoupa»); con dos posibles no se adivina. Lo usan los dos diálogos.
- Manga: el toro (padre del embrión) escrito en una transferencia también se agrega solo al catálogo (`cambiar`).
- «Preñez según cada condición»: las tarjetas eran más angostas que su tabla y el texto se salía. Ahora 2 columnas
  (`minmax(min(100%, 440px), 1fr)`), títulos que bajan de renglón y la tarjeta se desliza si igual no entra. Revisión de
  toda la app (fuera del repo, `prueba/real/desborde.py` y `desb2.py`): busca cajas con borde, fondo o sombra cuyo
  contenido es más ancho que ellas, y la página más ancha que la ventana, en 1920×1080 y 1366×768: 90 pantallas
  (módulos, submódulos, pestañas, primer trabajo), los dos diálogos de corrección, la manga, el Avance, campañas, nueva
  jornada, registrar parto y ANIMALES: 0 desbordes después del arreglo.

## Trabajos aislados fuera de la manga, notas permanentes, potencial maternal, partos y comunicaciones (27/11/2026; v0.9.50)
- **Trabajos aislados fuera de la manga** (pedido del dueño: «desde ANIMALES todo lo que se hace en la manga» y en cada
  módulo solo lo suyo). `src/datos/aislados.ts`: cada uno queda en una pasada de una **jornada oculta por fecha**
  («Trabajos aislados · dd/mm/aaaa», `actividades.fueraDeManga`, estado cerrada; `esFueraDeManga`, `POR_FUERA_DE_MANGA`),
  así va a la hoja de vida, SANIDAD, PESAJES y LECHE con las mismas reglas (`eventosDePasada`, `sanidadDePasada`). App las
  saca de `datos.jornadas` / `datos.pasadas` (no son jornadas, asistencias ni faltas) y las da en `datos.aisladas`;
  `eventosDePasada` no deja asistencia en ellas; en REPRODUCCIÓN el detalle dice «Anotado fuera de la manga». Un diagnóstico
  o un aborto actualiza el estado reproductivo al momento (`cambiosReproDeJornada` + `guardarCambios`). Quitar =
  `quitarAislado` (reglas, compartido con la manga); una pasada sin nada se anula. Sin migración ni Rust.
- `competenciaDe(pantalla)`: ANIMALES = reproductivo, sanitario, pesaje, leche y descarte; SANIDAD sanitario; REPRODUCCIÓN
  reproductivo; PESAJES pesaje; LECHE leche; NACIMIENTOS solo el potencial maternal; PARA VENTA el descarte.
  `AgregarAislado` acepta `soloClases` / `soloSubs`. UI (`src/pantallas/aislados/AccionesAnimal.tsx`): el lápiz ✎
  (EditarAnimal recibe `pantalla` de App) muestra notas, «+ Trabajo aislado» (fecha editable, por defecto hoy), lo anotado
  fuera de la manga con «Quitar» y «Marcar candidata a descarte…» (`DescarteAnimal`); cada módulo y ANIMALES tienen
  «+ Trabajo aislado» con buscador de animal (`BotonTrabajoAislado`). `productoAlCatalogo` (el producto escrito que no
  estaba va a SANIDAD › Productos) es compartido con la manga.
- **Notas permanentes** (`src/datos/notas.ts`): eventos_trabajo tipo `notaPermanente` (origen «Manga · Nota permanente»,
  `nota` = desde dónde se escribió); se quita anulándola con motivo. En la manga, en ámbar debajo de las alertas cada vez que
  se lee (`NotasAnimal soloLista`) y «+ Nota permanente» en los botones de la ficha; en ANIMALES columna «Nota permanente»
  y filtro; en el lápiz de cualquier pantalla.
- **Potencial maternal (ubre)**: Buena, Regular o Mala (`CALIF_UBRE`). Trabajo `reproductivo › ubre` (en jornadas y como
  aislado), `DatosPasada.ubre`, evento `potencialMaternal` (texto = calificación). Manga: botones en «Trabajo de hoy» y
  loseta con el más nuevo; ANIMALES: columnas «Potencial maternal (ubre)» y su fecha, filtro; NACIMIENTOS › Registrar
  parto: opcional para la madre (se guarda como aislado en la fecha del parto).
- **Parto con crías separadas**: «Se separan de la madre» pregunta la tropa de la madre y de cada cría viva con N.º o chip
  (`revisarTropasSeparadas`, con prueba; «+ Otra tropa»); al guardar, la madre cambia de tropa (con auditoría) y cada cría
  nace en la suya.
- **Partos en la hoja de vida reproductiva** (`src/pantallas/partosHoja.ts`, `eventosDeParto`, contexto `DatosPartosCtx`
  que da App): cada parto con su fecha (crías del inventario de las que es madre —mellizos a ≤ 3 días = un parto— y partos
  de NACIMIENTOS, sin repetir), con cada cría (sexo, raza, viva o muerta, peso al nacer), padre y donante si fue
  receptora. Solo para mostrar (HojaDeVida); no cambia ningún cálculo.
- **Quitar un animal de una comunicación de ASOCEBÚ** (`src/datos/asocebuQuitados.ts`): «Quitar» en cada fila de la CDS,
  de las receptoras de la CDS FIV y de la CDN (un ternero muerto propone «Murió»), con motivo → eventos_trabajo tipo
  `asocebuQuitado` con `datos.clave` (la clave estable de la fila); `clavesHechas` lo suma a lo comunicado (también en el
  hub de ASOCEBÚ y el CALENDARIO). «Quitados de las comunicaciones (N)» con «Volver a poner» (anula). El documento abierto
  sigue a la lista y se cierra si queda vacío.
- Revisión: tsc, 290 pruebas, recorridos con la base del dueño fuera del repo (`prueba/real/ais*.py`, `quitar*.py`) y el
  buscador de desbordes en 1366×768 (0).

## Raza del ternero por nacer = raza genética del padre y la madre (01/12/2026; v0.9.51)
- Error de la piloto: la CDS FIV ponía Gyr a acasalamientos que dan Girolando (la raza del embrión salía de la donante, y
  si no había, Gyr). Regla del dueño: **«si no se tiene clara la raza de alguno de los padres genéticos no se debe asumir
  nada»**. `razaDeCria(padre, madre, cruzas)` (packages/reglas/src/razaCria.ts, con prueba): misma raza = esa; Gyr, Holstein y
  Girolando entre sí = Girolando; madre Criolla × toro X = «Criolla de X»; otra cruza = el nombre que el dueño le dio
  (se pregunta una vez); falta una raza = `RAZA_POR_DEFINIR` («Por definir») con lo que falta.
- App (`conRazaEsperada`, src/datos/razaTernero.ts) pone la `razaEsperada` de cada inseminación, transferencia y monta:
  toro = raza del catálogo (`razaDelToro`; «A / B» solo si las dos dan la misma; «DORITOS SEX» = DORITOS); madre genética =
  la donante del hato (FIV), la raza anotada de una donante de otra cabaña (`razaDonante` de la manga o config
  `cruzas_raza` con clave `donante|<registro>`, `claveDonanteExt`) o la vaca (IA, monta). Si falta: «Por definir» y
  `datos.faltaRaza`. Los nombres de las cruzas y las razas de donantes externas van en `config.cruzas_raza` (Rust
  `guardar_trabajos` con `cruzas_raza`, auditoría, prueba; `info.cruzasRaza`).
- `transferenciasParaCds` agrupa por esa raza (sin el Gyr por defecto); las de «Por definir» salen en su chip con el porqué y
  sin «Crear CDS FIV» hasta completar.
- Completar: `AvisoRazas` / `CompletarRazas` (src/pantallas/repro/CompletarRazas.tsx) en ASOCEBÚ › Comunicaciones de
  servicio, REPRODUCCIÓN, NACIMIENTOS › Partos pendientes y alerta en INICIO: raza del toro (`guardarRazaToro`: catálogo o
  toro nuevo), de la donante de otra cabaña, de la madre del hato (`guardarCambios`) y nombre de la cruza.
  Manga (`RazaEsperadaManga`, debajo de «Trabajo de hoy» en servicio y transferencia): «Raza esperada del ternero» en
  verde, o en rojo lo que falta con su lista para elegir. El servicio se guarda igual (no se pierde lo cargado).
  Corregir acasalamientos pide también la raza del toro y de la donante.
- NACIMIENTOS › Registrar parto: la raza propuesta de la cría es la raza esperada del servicio; si no se sabe, «Pendiente»
  y `revisarParto` pide elegirla para una cría viva.
- Con la base del 23/11: 223 servicios sin raza (toros Valente, DORITOS, JAMBU, LANDROVER, ROLEX… y donantes de otras
  cabañas de las FIV N.º 8 y N°9); FIV N°9 Gyr 21 / Girolando 7 / Por definir 88 → con DORITOS = Gyr y dos donantes, Gyr 49.

## PESAJES reestructurado y formulario de nuevo animal (01/12/2026; v0.9.52)
- Pedido del dueño (documento «Reestructuración integral del módulo de PESAJES»): PESAJES es **solo pesos**. La CC y la
  calificación del Día 0 siguen guardadas igual (eventos_trabajo `cc` / `calificacion`, nada se movió ni se borró) pero son de
  REPRODUCCIÓN (submódulo nuevo «Día 0: calificación y condición corporal» = el antiguo `PestanaDia0`); las asistencias, de
  ASISTENCIAS. El peso tomado en un Día 0 sigue siendo un pesaje (un solo registro). **Corrección del 01/12 (v0.9.53):** no hay
  tarjeta aparte para la calificación y la CC del Día 0: van ligadas al servicio y se ven solo dentro de cada IATF o FIV
  (REPRODUCCIÓN › IATF / FIV › «Vacas trabajadas: todo lo registrado»); se quitó `pesajes/Dia0.tsx`. Respuestas: los trabajos de pesaje se crean
  en PESAJES y se cargan **en la manga o en una tabla** (es la misma jornada); en los planes de pesaje la CC queda **solo lectura**
  (se anota en REPRODUCCIÓN o en la manga; el plan nuevo no la marca de entrada).
- Reglas puras `packages/reglas/src/analisisPesos.ts` (pruebas en analisisPesos.test.ts, con el ejemplo del dueño): `pesosValidos`
  (animal, fecha y 20–1.300 kg), `indiceHistorial` (por animal y día; dos pesos distintos el mismo día = ambiguo), `anteriorDe`
  (último peso de una fecha ANTERIOR, nunca el mismo día ni futuro), `comparar`, `compararTrabajo`, `compararTropa` (la tropa que
  tenía ese día: `tropaEnFecha` con los cambios de tropa auditados), `resumirGrupo` (promedio de todos; anterior y actual
  comparables de los MISMOS animales; variación kg y %; GDP = promedio de las individuales; aumentaron / disminuyeron / sin
  variación con `SIN_VARIACION_KG` 0,5), `ranking`, `historialDe`, `ultimoClaro`, `evolucionPromedio` (por trabajo, con n),
  `TIPOS_PESAJE`, `tipoPesajeDe` (los viejos por su nombre). Un animal sin peso anterior aparece pero no cuenta como ganancia 0;
  los con baja se ven en rojo y no cuentan.
- Pantallas (`src/pantallas/Pesajes.tsx` y `src/pantallas/pesajes/`): `base.ts` (`usePesos`: válidos, historial, trabajos con tipo y
  estado —En preparación = jornada abierta—, `tropaDe`), **Panel** (`PanelPesos`: promedio actual con el último peso de cada
  activo, GDP, con/sin peso, ▲▼=, último trabajo, evolución del promedio y GDP por tropa con n; filtros período y tropa),
  **Trabajos de pesaje** (`TrabajosPesaje`: lista, «+ NUEVO TRABAJO DE PESAJE» → jornada tipo Pesaje con
  `actividades.tipoPesaje` y las tropas; detalle con `CuadrosGrupo`, `Rankings` Top 5/10/20/Todos mejores y menores,
  `TablaComparacion`, Excel; sección Planes de pesaje), `CargarPesos` (tabla editable: cada animal = una pasada con su peso,
  se guarda al escribir, agregar por cualquier identificación, avisa duplicado y otro peso el mismo día, +15 % pide un segundo
  Enter, pegar «identificación ⇥ peso» de Excel, finalizar / volver a abrir; corregir uno finalizado pide motivo, que va a la nota),
  `ImportarPesos` (+ `packages/reglas/src/importarPesos.ts`: `proponerColumnas` por título —identificación, raza, fecha, PESO o
  «PESO dd/mm/aaaa»—, `revisarFilasPeso`: no existe, varios, peso inválido, sin fecha, repetido en el archivo, ya guardado igual,
  dudoso; la raza de la fila decide entre N.º de ternero repetidos; origen «Manga · Excel de pesos «archivo» · fila N» para que una
  importación nueva del inventario no lo anule), **Historial individual** (`HistorialIndividual`: cronológico con tropa de ese
  día, diferencia y GDP; comparar hasta 8 animales con `GraficoLineas`, nuevo en Graficos.tsx), **Análisis grupal**
  (`AnalisisGrupal`: por tropa con período y evolución, o por trabajo) y **Reportes** (`Reportes`: historial completo, un
  trabajo, una tropa, evolución del promedio; «Revisión de los registros» = reporte de auditoría calculado, sin cambiar datos:
  a dónde va cada tipo, duplicados, inválidos, ambiguos y `pesosRepetidos` —el mismo peso exacto en dos trabajos a ≤ 7 días—).
  Excel con `src/datos/libroPesos.ts` (resumen + hojas de animales, escritor con estilos). Se quitaron Panel.tsx, Trabajos.tsx y
  Hoja.tsx viejos. JORNADA acepta `ir('jornada', 'manga:<id>')` para abrir la manga en esa jornada.
- Hallazgo con la base del dueño del 01/12: 140 vacas tienen el mismo peso exacto el 04/11 («Dia O Genevitro vacas comerciales
  Transferencia») y el 08/11 («FIV N°9 (GENEVITRO) · Día 0»): probablemente el mismo pesaje anotado dos veces (se le avisó; la app
  no borra nada sola). Panel: 879 activos con peso, promedio 299,3 kg.
- **ANIMALES › «+ Nuevo animal»** abre `src/pantallas/animales/NuevoAnimal.tsx` (antes agregaba una fila vacía): chip, N.º,
  lomo, nombre, sexo, raza, categoría, tropa (o una nueva), nacimiento / carimbo, **de qué lugar viene** (obligatorio; «Nacido en
  EL REINO» o lo escrito antes), **marcas de fuego**, fecha de ingreso, RGD / RGN / L.A., madre y padre, nota. Guarda con
  `guardar_cambios` y muestra el animal de inmediato (búsqueda por su identificación + aviso). La fila vacía queda como «Agregar
  fila vacía» (para pegar de Excel). Sin migración ni Rust.

## CDS FIV frescos o congelados, quitar terneros de la lista y el ternero sigue a su madre en la manga (01/12/2026; v0.9.53)
- **CDS FIV** (`CrearFiv` en asocebu/Comunicaciones.tsx): se pregunta (obligatorio) si los embriones transferidos eran
  **frescos o congelados**. Congelados: «Cantidad de embriones congelados» y «Stock a transferir» = transferencias de cada
  acasalamiento (`p.receptoras.length`); fechas de aspiración y FIV vacías. Frescos: aspiración = día 1, FIV = día 2,
  transferencia = día 9 (aspiración = primera transferencia − 8 días, FIV − 7), solo el stock; congelados y viables vacíos.
- **Quitar un ternero de la CDN sin abrirla**: en «Por comunicar» la columna Terneros despliega cada ternero con «Quitar»
  (`BotonQuitarFila` tipo CDN; a un muerto le propone «Murió»). Caso del ternero 316 (muerto 15/11): estaba en un grupo de
  método «Por definir» y el 27/11 se marcó el grupo como ya enviado porque no se podía quitar solo a él.
- **Manga: el ternero al pie va a la tropa de su madre** (pedido del dueño: tras el diagnóstico las preñadas y vacías van a
  tropas distintas y los terneros pasan detrás). `madreDelTernero` (Manga.tsx: madre por `familia.madreId`, solo si es su
  ternero al pie): aviso grande `AvisoMadreDelTernero` (Historiales.tsx) «VA CON SU MADRE A …» (verde) o «SU MADRE TODAVÍA NO
  PASÓ» (rojo); en una jornada que divide tropas, banda ámbar «que dé la vuelta» y, cuando la madre ya tiene tropa (su pasada
  de hoy o el destino de la campaña), el ternero la toma solo al leerlo (nuevo o de vuelta), `tropaPor: 'madre'` (el peso no
  la cambia). La vaca muestra a dónde va su ternero. Probado con la base del dueño: ASISTENCIA DONANTES, ternero 268 y su
  madre …3220 a LOTE PREÑADAS.
- Excel de ASOCEBÚ igual al PDF y marca de agua: con la plantilla oficial cargada en ASOCEBÚ › Plantillas y datos, la app ya
  llena el formulario oficial conservando su formato (la marca de agua viaja dentro del archivo). Para la marca de agua en el
  PDF hace falta la imagen: se le pidió al dueño el formulario oficial vacío (no va al repositorio).
