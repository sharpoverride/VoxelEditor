import { defineConfig } from 'vite';

export default defineConfig({
  root: '.',
  publicDir: 'public',
  build: {
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: {
      input: {
        main: './index.html'
      }
    }
  },
  server: {
    port: 8000,
    open: true
  },
  optimizeDeps: {
    include: ['three', 'cannon-es', 'dat.gui', 'nipplejs']
  }
});
