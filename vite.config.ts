import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Use relative base so builds work cleanly on GitHub Pages, Vercel, or local preview
export default defineConfig({
  base: './',
  plugins: [react()],
})
