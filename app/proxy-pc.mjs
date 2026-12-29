import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

export const ROTA_PROXY = "/proxy-stream";

const ACESSOS_LOCAIS = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const HOST_LOCAL = /^(localhost|127\.0\.0\.1)(:\d+)?$/i;

export async function atenderProxy(requisicao, resposta) {
  const host = requisicao.headers.host ?? "";
  const origem = requisicao.headers.origin;
  const relacao = requisicao.headers["sec-fetch-site"];
  if (
    !ACESSOS_LOCAIS.has(requisicao.socket.remoteAddress) ||
    !HOST_LOCAL.test(host) ||
    (origem && origem !== `http://${host}`) ||
    (relacao && relacao !== "same-origin" && relacao !== "none")
  ) {
    resposta.writeHead(403).end("O proxy aceita apenas o CineBeco local.");
    return;
  }

  const metodo = requisicao.method;
  if (metodo !== "GET" && metodo !== "HEAD") {
    resposta.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }

  let alvo;
  try {
    const endereco = new URL(requisicao.url ?? "", "http://localhost").searchParams.get("u");
    alvo = new URL(endereco);
  } catch {
    resposta.writeHead(400).end("URL HTTP(S) inválida.");
    return;
  }
  if (!["http:", "https:"].includes(alvo.protocol) || alvo.username || alvo.password) {
    resposta.writeHead(400).end("URL HTTP(S) inválida.");
    return;
  }

  const controle = new AbortController();
  const cancelar = () => controle.abort();
  resposta.once("close", cancelar);
  try {
    const cabecalhos = { "User-Agent": "CineBeco Player", "Accept-Encoding": "identity" };
    if (requisicao.headers.range) cabecalhos.Range = requisicao.headers.range;
    const retorno = await fetch(alvo, { method: metodo, headers: cabecalhos, signal: controle.signal });
    const saida = {
      "Cache-Control": "no-store",
      "Content-Security-Policy": "sandbox; default-src 'none'",
      "X-Content-Type-Options": "nosniff",
      "X-CineBeco-URL-Final": retorno.url,
      "Content-Type": retorno.headers.get("content-type") ?? "application/octet-stream",
    };
    const codificacao = retorno.headers.get("content-encoding");
    if (!codificacao || codificacao === "identity") {
      for (const nome of ["content-length", "content-range", "accept-ranges"]) {
        const valor = retorno.headers.get(nome);
        if (valor) saida[nome] = valor;
      }
    }
    resposta.writeHead(retorno.status, saida);
    if (retorno.body) await pipeline(Readable.fromWeb(retorno.body), resposta);
    else resposta.end();
  } catch {
    if (resposta.destroyed) return;
    if (!resposta.headersSent) resposta.writeHead(502).end("Falha ao acessar o provedor.");
    else resposta.destroy();
  } finally {
    resposta.off("close", cancelar);
  }
}
