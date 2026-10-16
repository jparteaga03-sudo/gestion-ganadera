#!/bin/sh
# Arma la interfaz para abrirla en un navegador (base simulada en memoria) sin npm install, con el esbuild y el React
# que ya traen las sesiones de Claude en /opt/npm-tools. Uso: herramientas/sin-npm/construir-vista.sh [carpeta de salida]
set -e
RAIZ=$(cd "$(dirname "$0")/../.." && pwd)
SALIDA=${1:-/tmp/vista-ganadera}
mkdir -p "$SALIDA"
cp "$RAIZ/herramientas/sin-npm/index.html" "$SALIDA/index.html"
cd "$RAIZ"
NODE_PATH=/opt/npm-tools/node_modules /opt/npm-tools/node_modules/.bin/esbuild src/main.tsx --bundle --format=iife --jsx=automatic \
  --alias:@tauri-apps/api/core="$RAIZ/herramientas/sin-npm/stub-tauri.ts" \
  --alias:xlsx="$RAIZ/vendor/xlsx/xlsx.mjs" \
  --define:process.env.NODE_ENV='"development"' \
  --outfile="$SALIDA/app.js" --log-level=error
echo "Listo: abre file://$SALIDA/index.html"
