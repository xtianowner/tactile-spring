import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const here = dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  base: './',
  plugins: [react()],
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      'tactile-spring/react': resolve(here, '../src/react.ts'),
      'tactile-spring': resolve(here, '../src/index.ts'),
    },
  },
  server: {
    port: 36601,
    strictPort: true,
  },
  preview: {
    port: 36601,
    strictPort: true,
  },
})
