import { gunzipSync } from "fflate";
import { parseM3U } from "./parseM3U";
import { parseEpg } from "./epg";
import type { Canal, Epg } from "./types";

// Tempo máximo de download. Ajuste se o guia (EPG) for muito grande.
const TEMPO_LIMITE_MS = 120000;

// Baixa os bytes do endereço, com tempo limite
async function buscar(url: string): Promise<ArrayBuffer> {
  const controle = typeof AbortController !== "undefined" ? new AbortController() : null;
  const relogio = controle ? setTimeout(() => controle.abort(), TEMPO_LIMITE_MS) : null;

  try {
    const resposta = await fetch(url, {
      cache: "no-cache",
      signal: controle ? controle.signal : undefined,
    });
    if (!resposta.ok) throw new Error("HTTP " + resposta.status);
    return await resposta.arrayBuffer();
  } catch (e) {
    if (controle && controle.signal.aborted) {
      throw new Error("O download demorou demais (tempo esgotado).");
    }
    throw e;
  } finally {
    if (relogio) clearTimeout(relogio);
  }
}

// Tenta baixar direto. Em desenvolvimento, se falhar por CORS, usa o servidor local.
async function baixarBytes(url: string): Promise<ArrayBuffer> {
  try {
    return await buscar(url);
  } catch (e) {
    if (import.meta.env.DEV && e instanceof TypeError && /^https?:\/\//i.test(url)) {
      return buscar("/proxy?url=" + encodeURIComponent(url));
    }
    throw e;
  }
}

// Converte os bytes em texto. Trata arquivos compactados (.gz) pela assinatura 1f 8b.
async function paraTexto(dados: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(dados);

  if (bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    // WebOS antigo não tem DecompressionStream: usa fflate
    if (typeof DecompressionStream === "undefined") {
      return new TextDecoder().decode(gunzipSync(bytes));
    }
    const fluxo = new Blob([dados]).stream().pipeThrough(new DecompressionStream("gzip"));
    return await new Response(fluxo).text();
  }

  return new TextDecoder().decode(bytes);
}

// Baixa e converte a lista M3U em canais
export async function baixarLista(url: string): Promise<Canal[]> {
  const texto = await paraTexto(await baixarBytes(url));
  // Para no primeiro #EXTINF, sem varrer o arquivo inteiro
  if (!texto.includes("#EXTINF")) {
    throw new Error("O endereço não parece ser uma lista M3U.");
  }
  return parseM3U(texto);
}

// Baixa e converte o guia de programação (EPG)
export async function baixarEpg(url: string): Promise<Epg> {
  return parseEpg(await paraTexto(await baixarBytes(url)));
}

// Mensagem amigável para mostrar na tela
export function mensagemDeErro(e: unknown): string {
  if (e instanceof TypeError) {
    return "Não foi possível acessar o endereço (rede ou CORS).";
  }
  if (e instanceof Error) return e.message;
  return "Erro desconhecido.";
}