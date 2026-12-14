import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const djangoBuild = mode === 'django';
  return {
    root: 'frontend',
    envDir: '..',
    base: djangoBuild ? '/static/store/react/' : '/',
    plugins: [react()],
    server: {
      host: '127.0.0.1',
      proxy: {
        '/api': 'http://127.0.0.1:8000',
        '/media': 'http://127.0.0.1:8000',
        '/static': 'http://127.0.0.1:8000',
      },
    },
    build: {
      outDir: djangoBuild ? '../store/static/store/react' : 'dist',
      emptyOutDir: true,
    },
  };
});
