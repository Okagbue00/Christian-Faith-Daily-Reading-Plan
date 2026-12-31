import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  // Stop here with a clear message instead of building a site that can't sign anyone in.
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  for (const name of ['VITE_SUPABASE_PROJECT_ID', 'VITE_SUPABASE_ANON_KEY']) {
    if (!env[name]) throw new Error(`${name} is missing. Add it to .env.local, or to your host's environment variables.`)
  }
  return { plugins: [react(), tailwindcss()] }
})
