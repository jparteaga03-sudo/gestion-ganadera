import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// La app corre dentro de Tauri (WebView2 en Windows); en el navegador usa una base simulada.
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  envPrefix: ['VITE_', 'TAURI_ENV_'],
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
});
