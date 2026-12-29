import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { atenderProxy, ROTA_PROXY } from "./proxy-pc.mjs";

const proxyPc: Plugin = {
  name: "proxy-cinebeco-pc",
  configureServer(server) {
    server.middlewares.use(ROTA_PROXY, atenderProxy);
  },
};

// O webOS abre o pacote por file://. O script da TV é um IIFE clássico.
const scriptClassico: Plugin = {
  name: "script-classico-webos",
  apply: "build",
  transformIndexHtml: {
    order: "post",
    handler(html) {
      return html
        .replace(/\s+type="module"/g, "")
        .replace(/\s+crossorigin/g, "")
        .replace(/<script src="([^"]+)"><\/script>/g, '<script defer src="$1"></script>');
    },
  },
};

export default defineConfig(({ mode }) => {
  const pc = mode === "pc";
  const firetv = mode === "firetv";
  return {
    base: "./",
    plugins: [
      react(), proxyPc,
      ...(!pc && !firetv ? [scriptClassico] : []),
      ...(firetv ? [{
        name: "viewport-firetv",
        transformIndexHtml: (html: string) => html.replace("width=device-width, initial-scale=1.0", "width=1920"),
      }] : []),
    ],
    server: { host: "127.0.0.1" },
    build: pc || firetv
      ? { outDir: firetv ? "dist-firetv" : "dist-pc", ...(firetv ? { target: "chrome68" } : {}), chunkSizeWarningLimit: 800 }
      : {
          target: "chrome68",
          outDir: "dist",
          assetsDir: "assets",
          chunkSizeWarningLimit: 800,
          modulePreload: false,
          rollupOptions: {
            output: {
              format: "iife",
              entryFileNames: "assets/[name]-[hash].js",
            },
          },
        },
  };
});
