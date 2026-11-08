import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteStaticCopy } from 'vite-plugin-static-copy'

// Remove type="module" e crossorigin do index.html gerado.
// Vale só no build: o webOS abre o app por file:// e não aceita scripts module.
// No npm run dev o script precisa continuar como módulo.
function removerModuleType() {
  return {
    name: 'remover-module-type',
    enforce: 'post' as const,
    apply: 'build' as const,
    transformIndexHtml(html: string) {
      return html
        .replace(/\s+type="module"/g, '')
        .replace(/\s+crossorigin/g, '')
        .replace(/<script src="([^"]+)"><\/script>/g, '<script defer src="$1"></script>');
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [
    react(),
    removerModuleType(),
    viteStaticCopy({
      targets: [
        { src: '../appinfo.json', dest: '.' },
        { src: '../icon.png', dest: '.' },
        { src: '../largeIcon.png', dest: '.' },
      ],
    }),
  ],
  build: {
    target: 'chrome68',
    outDir: 'dist',
    assetsDir: 'assets',
    chunkSizeWarningLimit: 800,
    modulePreload: false,
    rollupOptions: {
      output: {
        format: 'iife',
        inlineDynamicImports: true,
        entryFileNames: 'assets/[name]-[hash].js',
      },
    },
  },
})