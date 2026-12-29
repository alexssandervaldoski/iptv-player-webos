import { createReadStream, existsSync } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, isAbsolute, relative, resolve, sep } from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { atenderProxy, ROTA_PROXY } from "./proxy-pc.mjs";

const porta = 4173;
const host = "127.0.0.1";
const endereco = `http://${host}:${porta}`;
const raiz = fileURLToPath(new URL("./dist-pc/", import.meta.url));
const tipos = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

if (!existsSync(resolve(raiz, "index.html"))) {
  console.error("Build do PC ausente. Rode npm run build:pc e tente novamente.");
  process.exit(1);
}

const servidor = createServer(async (requisicao, resposta) => {
  try {
    const url = new URL(requisicao.url ?? "/", endereco);
    if (url.pathname === ROTA_PROXY) {
      await atenderProxy(requisicao, resposta);
      return;
    }
    if (requisicao.method !== "GET" && requisicao.method !== "HEAD") {
      resposta.writeHead(405, { Allow: "GET, HEAD" }).end();
      return;
    }
    const rota = decodeURIComponent(url.pathname);
    const arquivo = resolve(raiz, rota === "/" ? "index.html" : "." + rota);
    const caminho = relative(raiz, arquivo);
    if (isAbsolute(caminho) || caminho === ".." || caminho.startsWith(".." + sep)) {
      resposta.writeHead(403).end();
      return;
    }
    const info = await stat(arquivo);
    if (!info.isFile()) {
      resposta.writeHead(404).end();
      return;
    }
    resposta.writeHead(200, {
      "Content-Type": tipos[extname(arquivo)] ?? "application/octet-stream",
      "Content-Length": info.size,
      "X-Content-Type-Options": "nosniff",
    });
    if (requisicao.method === "HEAD") resposta.end();
    else await pipeline(createReadStream(arquivo), resposta);
  } catch {
    if (resposta.destroyed) return;
    if (!resposta.headersSent) resposta.writeHead(404).end();
    else resposta.destroy();
  }
});

servidor.on("error", (erro) => {
  console.error(erro.code === "EADDRINUSE" ? `A porta ${porta} está ocupada.` : erro.message);
  process.exitCode = 1;
});
servidor.listen(porta, host, () => {
  console.log(`CineBeco no PC: http://localhost:${porta}`);
  console.log("Abra o endereço no navegador. Pressione Ctrl+C para encerrar.");
});
