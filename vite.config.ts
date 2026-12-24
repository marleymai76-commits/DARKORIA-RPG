import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vitest/config';

export default defineConfig(() => {
  return {
    base: '/',
    plugins: [
      react(),
      tailwindcss(),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    test: {
      // Sem limite, o Vitest sobe um worker por arquivo (29); com os
      // testes 3D pesados disputando CPU, o teste HTTP de currencySync
      // estourar o timeout mesmo passando isolado em ~0,5s. Metade dos
      // núcleos mantém paralelismo sem contenção extrema.
      maxWorkers: '50%',
    },
    server: {
      allowedHosts: [
        '.run.app',
        'localhost',
        '127.0.0.1',
        ...(process.env.NG_ALLOWED_HOSTS
          ? process.env.NG_ALLOWED_HOSTS.split(',').map((h) => h.trim()).filter(Boolean)
          : []),
      ],
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
