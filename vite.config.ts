import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    rollupOptions: {
      output: {
        onlyExplicitManualChunks: true,
        manualChunks(id) {
          if (/[\\/]node_modules[\\/](@base-ui|@floating-ui)[\\/]/.test(id)) return 'controls';
          if (/[\\/]node_modules[\\/](gsap|lenis|swiper)[\\/]/.test(id)) return 'motion';
        },
      },
    },
  },
  server: { host: '127.0.0.1', port: 5187, strictPort: true },
  test: { include: ['tests/typography.test.ts', 'tests/workspace.test.ts'], environment: 'node' },
} as Parameters<typeof defineConfig>[0]);
