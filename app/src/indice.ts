import type { Canal, Tipo } from "./types";
import type { Favorito } from "./favoritos";
import { chaveNome } from "./texto";

// Dados calculados uma vez por carregamento da lista.
// Evita refazer a varredura de centenas de milhares de canais em cada tela.
export interface Indice {
  porTipo: Map<Tipo, number>; // quantos itens existem em cada seção
  urls: Set<string>; // todas as URLs da lista
  nomes: Set<string>; // todos os nomes normalizados, para favoritos de outra URL
}

// Faz uma única passada pela lista
export function criarIndice(canais: Canal[]): Indice {
  const porTipo = new Map<Tipo, number>();
  const urls = new Set<string>();
  const nomes = new Set<string>();

  for (const c of canais) {
    porTipo.set(c.tipo, (porTipo.get(c.tipo) ?? 0) + 1);
    urls.add(c.url);
    nomes.add(chaveNome(c.nome));
  }
  return { porTipo, urls, nomes };
}

// Quantos favoritos existem na lista carregada.
// Um favorito conta se a URL ou o nome normalizado aparecer na lista.
export function contarFavoritos(favoritos: Favorito[], indice: Indice): number {
  let total = 0;
  for (const f of favoritos) {
    if (indice.urls.has(f.url) || indice.nomes.has(chaveNome(f.nome))) total++;
  }
  return total;
}