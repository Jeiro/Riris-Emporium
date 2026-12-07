import path from "path"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"
import { inspectAttr } from 'kimi-plugin-inspect-react'
import { validatePublicConfig } from './src/lib/publicConfig'

// https://vite.dev/config/
export default defineConfig(({ mode, command }) => {
  const context = process.env.VERCEL_ENV === 'preview' ? 'preview' : mode;
  const env: Record<string, string> = { ...loadEnv(mode, process.cwd(), 'VITE_'), VITE_DEPLOYMENT_CONTEXT: context };
  // Preview builds must fail before emitting deployable files with production settings.
  if (command === 'build' && (['preview', 'staging', 'isolated'].includes(context)
    || ['staging', 'development'].includes(env.VITE_APP_ENV))) {
    const config = validatePublicConfig(env, false, context);
    if (config.issues.length) throw new Error(`Nonproduction configuration rejected: ${config.issues.join(' ')}`);
  }
  return {
  base: '/',
  define: { 'import.meta.env.VITE_DEPLOYMENT_CONTEXT': JSON.stringify(context) },
  plugins: [inspectAttr(), react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    // increase warning limit to avoid noisy warnings for large bundles
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('node_modules')) {
            if (id.includes('@supabase') || id.includes('gotrue') || id.includes('postgrest')) {
              return 'vendor_supabase';
            }
            return 'vendor';
          }
        }
      }
    }
  }
  };
});
