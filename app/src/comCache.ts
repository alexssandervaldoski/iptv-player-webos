import { baixarLista, baixarEpg } from "./carregarLista";
import type { Canal, Epg } from "./types";
import { lerCache, gravarCache } from "./cache";

// Tempo até a cópia guardada vencer
const TTL_LISTA = 24 * 3600000; // 24 horas
const TTL_EPG = 2 * 3600000; // 2 horas

// Baixa a lista, preferindo a cópia do cache. Com forcar = true
// (reconectar a playlist), ignora o cache e regrava.
export async function listaComCache(
  url: string,
  forcar: boolean
): Promise<{ canais: Canal[]; doCache: boolean }> {
  if (!forcar) {
    const salvo = await lerCache<Canal[]>("lista:" + url);
    if (salvo && Date.now() - salvo.quando < TTL_LISTA) {
      return { canais: salvo.dados, doCache: true };
    }
  }

  const canais = await baixarLista(url);
  gravarCache("lista:" + url, canais);
  return { canais, doCache: false };
}

// Mesma ideia para o guia. Se a rede falhar, usa a última cópia
// guardada, mesmo vencida: guia velho é melhor que guia nenhum.
export async function epgComCache(
  url: string,
  forcar: boolean
): Promise<{ epg: Epg; doCache: boolean }> {
  if (!forcar) {
    const salvo = await lerCache<Epg>("epg:" + url);
    if (salvo && Date.now() - salvo.quando < TTL_EPG) {
      return { epg: salvo.dados, doCache: true };
    }
  }

  try {
    const epg = await baixarEpg(url);
    gravarCache("epg:" + url, epg);
    return { epg, doCache: false };
  } catch (e) {
    const salvo = await lerCache<Epg>("epg:" + url);
    if (salvo) return { epg: salvo.dados, doCache: true };
    throw e;
  }
}