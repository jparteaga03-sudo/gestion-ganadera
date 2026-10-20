# Herramientas para trabajar sin npm install

Las sesiones de Claude en la nube no siempre llegan a registry.npmjs.org ni a crates.io. Con esto se revisan los tipos,
se arma la interfaz y se recorre en un navegador igual:

- `tsc -p herramientas/sin-npm/tsconfig.json`: revisión de tipos con `tipos-react.d.ts` (tipos mínimos de React y Tauri)
  y los `@types/node` de `/opt/npm-tools`. La CI usa los tipos de verdad (`npm run tipos`).
- `herramientas/sin-npm/construir-vista.sh /carpeta`: arma `app.js` y `app.css` con el esbuild de `/opt/npm-tools`; la
  app abre en el navegador con la base simulada (`src/datos/simulado.ts`).
- `recorrido-sanidad.py /carpeta/`: recorrido con Playwright (importar una copia del Excel, pasar lo sanitario,
  pestañas, capturas). Los Excel reales van siempre fuera del repositorio.
- `recorrido-pesajes.py /carpeta/`: lo mismo para PESAJES (importar, pasar los pesos con `datos/destetes.xlsx`, pestañas,
  hoja de pesos, ficha, capturas).
- `recorrido-jornada.py /carpeta/`: lo mismo para JORNADA DE TRABAJO (crear una jornada, leer animales como el bastón,
  calificar con 1/2/3, peso con el aviso del 15 %, condición, no trabajar, anular, avance, PESAJES y ficha).
- Pruebas: `ln -sfn ../vendor/xlsx node_modules/xlsx && npm test`.
