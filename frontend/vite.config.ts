import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// https://vite.dev/config/
export default defineConfig({
  plugins: [tailwindcss(), react()],
  envDir: '../',
  test: {
    environment: 'jsdom',
    pool: 'vmThreads',
    globals: true,
    setupFiles: './src/tests/setup.ts',
    // react-three ships no package exports, so Node would pick its CommonJS builds, which
    // cannot require three's ES modules inside the test VM.
    alias: {
      '@react-three/fiber': '@react-three/fiber/dist/react-three-fiber.esm.js',
      '@react-three/test-renderer': '@react-three/test-renderer/dist/react-three-test-renderer.esm.js',
    },
    server: { deps: { inline: ['three', /@react-three/] } },
  },
});
