# Gestión Ganadera · Cabaña El Reino

App de escritorio para registrar y trazar el ganado de registro de la Cabaña El Reino (Santa Cruz, Bolivia).
Funciona sin internet: los datos quedan en una base SQLite en la computadora donde se instala.

**Versión 0.9.22 (prueba piloto):** partos con la madre mal escrita en el Excel, errores de diagnóstico y servicios imposibles detectados; terneros separados de la madre; Día 0 sin calificación ya no es refugo; secar desde la manga; tropa editable con lista; sanitario aislado ordenado; sonidos más fuertes; formulario de jornadas compacto y editable después de crear; eliminar jornadas y campañas; quiénes faltan con su última pasada y módulo ASISTENCIAS; ANIMALES con más columnas y Excel con estilos y gráfico; baja que se borraba al guardar.

**Versión 0.9.12 (prueba piloto):** aviso en INICIO, REPRODUCCIÓN y la manga cuando el historial del Excel se pasó con una versión anterior (sin los grupos de la IATF ni los toros asignados).

**Versión 0.9.10:** toro asignado solo a la derecha y en una línea; botón «NO INSEMINADA» (o «NO TRANSFERIDA») con motivo que deja solo la asistencia; botón «Marcar candidata a descarte» junto a «Ver ficha completa» (0.9.11).

**Versión 0.9.9:** toro asignado (campaña, Día 0, Excel o REPRODUCCIÓN › Toros asignados con filtros)
que aparece en la manga el día de la inseminación con botón para cambiarlo; gráfico del protocolo más chico y solo en
trabajos de protocolo (IATF, FIV); aviso grande de ternero al pie; candidata a descarte desde la manga con motivo (y las
del Excel), avisada cada vez que pasa; motivo obligatorio en los tratamientos.

**Versión 0.9.8:** gestación estimada al palpar (en la manga, el lápiz y el historial) con el servicio
que la preñó, el parto esperado y la gestación hoy en la ficha de la manga; el cursor vuelve solo a la casilla de lectura,
con sonido y animación al leer; últimos leídos en una línea; gráfico grande de asistencia al protocolo; trabajos aislados de
cualquier tipo; historiales editables desde la manga; jornadas y campañas en un solo formulario con filtros por cada dato;
AVANCE con asistentes por tropa y por horario; la IATF N.º 8 en tres grupos (tres Día 0) se lee completa.

**Versión 0.9.7:** cada oración, frase o palabra suelta empieza con mayúscula en toda la app y en
los documentos que genera.

**Versión 0.9.6:** el informe del control lechero suma la producción en cada control (litros del día y promedio por vaca) y
en la segunda hoja todas las vacas del control, de la más a la menos productiva.

**Versión 0.9.5:** control lechero con turnos de mañana y tarde revisados en Avance, total del día
y control anterior bajo cada casilla en la manga, e informe para el dueño más simple.

**Versión 0.9.4:** PRODUCCIÓN LECHERA lista para el piloto (pico 75–105 días en leche, quitar vacas
de un control, secar con menos de 6 L o 60 días antes del parto, control anterior o nuevo ingreso en la manga,
informe en PDF para el dueño), FIV de punta a punta (sesión → CDS FIV → partos → CDN), Volver regresa a los
submódulos y «✓ Guardado» en toda la app.

**Versión 0.9.3:** comunicación de nacimiento igual a la del criador (ARETE, nombre «DEL REINO»,
RGD del toro, columna CDS como «IA-17») y el resumen del hato en una sola imagen (PNG, copiar o PDF).

**Versión 0.9.2:** documentos de ASOCEBÚ idénticos a los formularios oficiales (PDF, con hojas extra
con el mismo N.º), RGN correlativos por serie (REI, REIG, REIL) guardados como pendientes, y ningún ternero de padres
con registro queda fuera de las comunicaciones de nacimiento.

**Versión 0.9.1:** INICIO con los módulos en una barra lateral, la franja de jornada como acceso a
la manga y la pregunta y las alertas más discretas; filtros como en Excel con Enter; inseminaciones de la manga en
REPRODUCCIÓN y «Pendiente de confirmación»; plan de campaña editable; resultados de pruebas en SANIDAD.

**Versión 0.9.0:** TIPO DE TRABAJO (jornada, campaña o trabajo programado, con varios trabajos a la
vez: reproductivo, sanitario, pesaje, control lechero, ASOCEBÚ, baja, alta, solo asistencia y dividir tropas) y datos
extra configurables en la manga; ANIMALES como el boceto (solo activos de entrada) y «Preguntar a la app»; NACIMIENTOS
con filtros y planilla para el potrero; PRODUCCIÓN LECHERA, ASOCEBÚ y BAJAS por submódulos; planes de pesaje;
calendario con lo pasado; vacunas obligatorias con alertas; categoría por número de partos; carimbo; alertas para la
próxima pasada; animales con baja en rojo en todas las listas.

**Desde la 0.8.0:** importa el Excel de la cabaña (INVENTARIO GENERAL, MUERTES-VENTAS) y el
registro de terneros de ASOCEBÚ buscando cada columna por su título y mostrando de dónde sale cada dato
antes de guardar. Los animales se ven y se corrigen en una planilla tipo Excel (filtrar, ordenar, copiar,
pegar, deshacer). REPRODUCCIÓN arma la hoja de vida reproductiva (IATF, FIV, aspiraciones, controles) y
SANIDAD pasa del Excel las vacunas, desparasitaciones, vitaminas, tratamientos y la prueba de brucelosis, con
refuerzos («cuándo volver a aplicar»), positivas a brucelosis, terneras sin cepa 19 y retiro de leche y carne.
PESAJES pasa los pesos de cada pesaje (también los del archivo de destetes), la condición corporal y la
calificación del Día 0, y muestra el último peso con la ganancia diaria de cada animal.
BAJAS reúne las muertes, descartes y ventas de la hoja MUERTES-VENTAS (los animales que solo están ahí
entran a la app con su fecha y su causa) por causa, mes y categoría.
JORNADA DE TRABAJO es la manga: se crea una jornada (Día 0, pesaje o asistencia) con sus lotes, se lee
cada animal con el bastón (chip, 4 números, lomo, N.º de ternero o registro), aparece su ficha corta (último
peso y ganancia, condición, calificación, reproducción, avisos) y se carga la calificación con 1/2/3, el peso
(con aviso si difiere más del 15 %) y la condición corporal; cada pasada se guarda sola y sobrevive a una
importación nueva del Excel. El avance muestra quiénes vinieron y quiénes faltan por lote.
Desde la 0.5.1 la app tiene la cara del prototipo aprobado: cabecera oscura con «EL REINO» y las migas, INICIO con la
franja de jornada y las tarjetas de módulos, subnavegación de JORNADA DE TRABAJO y la manga con la distribución del
lienzo (ficha corta a la izquierda, «Trabajo de hoy» a la derecha).
Cada trabajo se puede bajar a Excel. Calcula las alertas y crea respaldos; cada cambio queda registrado.

## Descargar e instalar (Windows 10/11)

1. Entra a https://github.com/jparteaga03-sudo/gestion-ganadera/releases/latest (la versión más nueva).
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
| `packages/reglas` | Reglas en TypeScript puro: importador, historial reproductivo, sanidad, búsqueda, alertas (con pruebas `node:test`) |
| `src` | Interfaz en React: Inicio, Animales (planilla), Reproducción, Sanidad, Importar |
| `src-tauri` | Parte nativa en Rust: base SQLite, migraciones, respaldos |
| `test/fixtures` | Libros de Excel de prueba con datos inventados y su resultado esperado |
| `vendor/xlsx` | SheetJS 0.20.3 (lectura de Excel), incorporado al repositorio |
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
