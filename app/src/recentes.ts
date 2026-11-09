import type { Tipo } from "./types";

const CHAVE = "cinebeco.recentes";
// Quantos itens ficam na linha "Continuar assistindo"
const MAX_RECENTES = 10;

export type Recente = {
  url: string;
  nome: string;
  grupo: string;
  logo?: string;
  quando: number;
};

// Lê a lista salva. Descarta registros quebrados; mais recentes primeiro.
export function lerRecentes(): Recente[] {
  try {
    const bruto = localStorage.getItem(CHAVE);
    if (!bruto) return [];
    const lista: unknown = JSON.parse(bruto);
    if (!Array.isArray(lista)) return [];
    return lista
      .filter(
        (r): r is Recente =>
          !!r && typeof r.url === "string" && typeof r.nome === "string"
      )
      .sort((a, b) => (b.quando ?? 0) - (a.quando ?? 0));
  } catch {
    return [];
  }
}

// Tipo da seção a que o item pertence, deduzido da própria URL
export function tipoDaUrl(url: string): Tipo {
  if (url.startsWith("xtream-series:")) return "series";
  if (
    /\/movie\//i.test(url) ||
    /\.(mp4|m4v|mkv|avi|mov|webm|flv|ogv)(\?|$)/i.test(url)
  )
    return "filmes";
  return "aovivo";
}

// Coloca o item no topo (sem duplicar) e corta no máximo.
// Falhas de armazenamento são ignoradas em silêncio.
export function gravarRecente(item: {
  url: string;
  nome: string;
  grupo: string;
  logo?: string;
}): void {
  if (!item.url || !item.nome) return;
  const atual = lerRecentes().filter((r) => r.url !== item.url);
  const lista: Recente[] = [{ ...item, quando: Date.now() }, ...atual].slice(
    0,
    MAX_RECENTES
  );
  try {
    localStorage.setItem(CHAVE, JSON.stringify(lista));
  } catch {
    // armazenamento cheio ou bloqueado: ignora
  }
}