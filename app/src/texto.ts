// Etiquetas entre colchetes ou parênteses que indicam qualidade: [HD], (1080p), [24H]...
const ETIQUETA =
  /[\[(]\s*(4k|uhd|fhd|hd|sd|h265|hevc|h264|(?:2160|1080|720|576|480)p?|24h|24hr)\s*[\])]/gi;

// Qualidade solta no meio do nome: "Canal HD", "Canal 1080p"
const QUALIDADE_SOLTA =
  /\b(?:4k|uhd|fhd|hd|sd|hevc|h265|h264|(?:2160|1080|720|576|480)p)\b/g;

// Etiquetas removidas do nome exibido na tela
const ETIQUETA_QUALIDADE =
  /\s*[\[(]\s*(?:4k|uhd|fhd|hd|sd|h265|hevc|h264|(?:2160|1080|720|576|480)p?)\s*[\])]/gi;

const NAO_ALFANUM = /[^a-z0-9]+/g;
const ACENTOS = /[\u0300-\u036f]/g;
const TEM_NAO_ASCII = /[^\x00-\x7f]/;
const ESPACOS = /\s+/g;

// Buscas de qualidade (sem /g, para não guardar posição entre chamadas)
const QUALIDADE_TEXTO = /\b(4k|uhd|fhd|hd|sd)\b/i;
const QUALIDADE_NUMERO = /\b(2160|1080|720|576|480)p?\b/i;

// Pesos para escolher a melhor versão de um canal
const PESO: Record<string, number> = {
  "4K": 5,
  UHD: 5,
  "2160P": 5,
  FHD: 4,
  "1080P": 4,
  HD: 3,
  "720P": 3,
  SD: 2,
  "576P": 2,
  "480P": 2,
};

// Minúsculas, sem acento e sem símbolos.
// O NFD só é usado quando há caractere fora do ASCII, o que é o caso mais raro.
export function normalizar(texto: string): string {
  let s = texto.toLowerCase();
  if (TEM_NAO_ASCII.test(s)) {
    s = s.normalize("NFD").replace(ACENTOS, "");
  }
  return s.replace(ETIQUETA, " ").replace(NAO_ALFANUM, " ").trim();
}

// O "miolo" do nome, sem a qualidade. Serve para comparar versões do mesmo canal.
export function nomeBase(texto: string): string {
  return normalizar(texto).replace(QUALIDADE_SOLTA, " ").replace(ESPACOS, " ").trim();
}

// Nome para exibir na tela, sem as etiquetas de qualidade
export function nomeLimpo(nome: string): string {
  return nome.replace(ETIQUETA_QUALIDADE, " ").replace(ESPACOS, " ").trim();
}

// Devolve "FHD", "HD", "SD", "1080P"... ou "" se o nome não tiver qualidade
export function qualidade(nome: string): string {
  const achou = nome.match(QUALIDADE_TEXTO) ?? nome.match(QUALIDADE_NUMERO);
  if (!achou) return "";
  const q = achou[1].toUpperCase();
  return /^\d/.test(q) ? q + "P" : q;
}

// Peso da qualidade do nome. Nome sem qualidade vale 0.
export function pesoQualidade(nome: string): number {
  return PESO[qualidade(nome)] ?? 0;
}

// Nome normalizado para comparar canais e favoritos entre playlists
export function chaveNome(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}