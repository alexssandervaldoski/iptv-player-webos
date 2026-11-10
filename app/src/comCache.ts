import { baixarLista, baixarEpg } from "./carregarLista";
import type { Canal, Epg } from "./types";

// Tempo até a cópia guardada vencer
const TTL_LISTA = 24 * 3600000; // 24 horas
const TTL_EPG = 2 * 3600000; // 2 horas

// ============================================================
// Cache em IndexedDB
// O localStorage estoura a cota (~5 MB) com catálogos grandes
// (55 mil itens viram um JSON de 10+ MB): a gravação falhava em
// silêncio e todo arranque baixava tudo de novo. O IndexedDB
// aceita centenas de MB e existe em todos os Chromiums do webOS.
// Se o IndexedDB não existir ou falhar, o fluxo segue sem cache
// (baixa da rede) — nunca trava o app.
// ============================================================

const NOME_DB = "cinebeco-cache";
const LOJA = "cache";
let dbPromessa: Promise<IDBDatabase | null> | null = null;

function abrirDb(): Promise<IDBDatabase | null> {
  if (dbPromessa) return dbPromessa;
  dbPromessa = new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") {
        resolve(null);
        return;
      }
      const pedido = indexedDB.open(NOME_DB, 1);
      pedido.onupgradeneeded = () => {
        const db = pedido.result;
        if (!db.objectStoreNames.contains(LOJA)) {
          db.createObjectStore(LOJA, { keyPath: "chave" });
        }
      };
      pedido.onsuccess = () => resolve(pedido.result);
      pedido.onerror = () => resolve(null);
      pedido.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromessa;
}

// Formato do registro: a hora da gravação junto dos dados
interface Registro<T> {
  chave: string;
  quando: number;
  dados: T;
}

// Lê um registro; sem cache ou com erro, devolve null
export async function lerCache<T>(chave: string): Promise<Registro<T> | null> {
  const db = await abrirDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(LOJA, "readonly");
      const pedido = tx.objectStore(LOJA).get(chave);
      pedido.onsuccess = () =>
        resolve((pedido.result as Registro<T> | undefined) ?? null);
      pedido.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

// Grava um registro. Erro de quota ou transação abortada é silencioso:
// o app segue funcionando e a próxima abertura baixa de novo.
export async function gravarCache<T>(chave: string, dados: T): Promise<void> {
  const db = await abrirDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(LOJA, "readwrite");
      tx.objectStore(LOJA).put({ chave, quando: Date.now(), dados } as Registro<T>);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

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