// Cache de respostas grandes (listas M3U, guias EPG, catálogos) no banco local
// do navegador (IndexedDB), que aguenta o que o localStorage não aguenta.
// Se o banco não estiver disponível, tudo segue funcionando baixando da rede.

const NOME_BANCO = "cinebeco-cache";
const LOJA = "respostas";

export interface EntradaCache<T> {
  dados: T;
  quando: number; // milissegundos desde 1970
}

let promessaBanco: Promise<IDBDatabase> | null = null;

function abrirBanco(): Promise<IDBDatabase> {
  if (!promessaBanco) {
    promessaBanco = new Promise((resolver, rejeitar) => {
      const pedido = indexedDB.open(NOME_BANCO, 1);

      pedido.onupgradeneeded = () => {
        pedido.result.createObjectStore(LOJA);
      };

      pedido.onsuccess = () => resolver(pedido.result);
      pedido.onerror = () => rejeitar(pedido.error);
    });

    promessaBanco.catch(() => {
      promessaBanco = null; // permite tentar de novo na próxima chamada
    });
  }
  return promessaBanco;
}

export async function lerCache<T>(chave: string): Promise<EntradaCache<T> | null> {
  try {
    const banco = await abrirBanco();
    return await new Promise((resolver, rejeitar) => {
      const pedido = banco
        .transaction(LOJA, "readonly")
        .objectStore(LOJA)
        .get(chave);
      pedido.onsuccess = () => resolver(pedido.result ?? null);
      pedido.onerror = () => rejeitar(pedido.error);
    });
  } catch {
    return null; // sem banco: segue sem cache
  }
}

export async function gravarCache<T>(chave: string, dados: T): Promise<void> {
  try {
    const banco = await abrirBanco();
    await new Promise<void>((resolver, rejeitar) => {
      const tx = banco.transaction(LOJA, "readwrite");
      tx.objectStore(LOJA).put({ dados, quando: Date.now() }, chave);
      tx.oncomplete = () => resolver();
      tx.onerror = () => rejeitar(tx.error);
    });
  } catch {
    // sem banco: ignora
  }
}