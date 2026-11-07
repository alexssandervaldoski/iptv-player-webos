import { useEffect, useMemo, useState } from "react";

const CHAVE = "cinebeco:favoritos";

// Tempo de espera antes de gravar no armazenamento (junta vários toques seguidos)
const ATRASO_GRAVACAO_MS = 300;

// Um favorito é identificado pela URL do canal, então funciona entre playlists
export type Favorito = {
  url: string;
  nome: string;
  grupo: string;
  logo?: string;
};

// Lê a lista salva. Descarta itens sem url ou nome.
function ler(): Favorito[] {
  try {
    const bruto = localStorage.getItem(CHAVE);
    if (!bruto) return [];
    const lista: unknown = JSON.parse(bruto);
    if (!Array.isArray(lista)) return [];
    return lista.filter(
      (f): f is Favorito =>
        !!f && typeof f.url === "string" && typeof f.nome === "string"
    );
  } catch {
    return [];
  }
}

// Estado compartilhado entre as telas da mesma aba
let cache: Favorito[] = ler();
// Conjunto de urls, reconstruído só quando a lista muda
let urls = new Set(cache.map((f) => f.url));
const ouvintes = new Set<(f: Favorito[]) => void>();
let gravacaoAgendada: ReturnType<typeof setTimeout> | null = null;

// Grava no armazenamento com atraso, juntando mudanças seguidas
function agendarGravacao() {
  if (gravacaoAgendada !== null) clearTimeout(gravacaoAgendada);
  gravacaoAgendada = setTimeout(() => {
    gravacaoAgendada = null;
    try {
      localStorage.setItem(CHAVE, JSON.stringify(cache));
    } catch {
      // armazenamento cheio ou bloqueado: ignora
    }
  }, ATRASO_GRAVACAO_MS);
}

// Atualiza o estado em memória, avisa as telas e agenda a gravação
function atualizar(nova: Favorito[]) {
  cache = nova;
  urls = new Set(cache.map((f) => f.url));
  agendarGravacao();
  // Todos os ouvintes recebem o mesmo array (sem uma cópia por tela)
  for (const fn of ouvintes) fn(cache);
}

export function useFavoritos() {
  const [favoritos, setFavoritos] = useState<Favorito[]>(cache);

  useEffect(() => {
    ouvintes.add(setFavoritos);
    // Garante o valor mais recente caso a lista tenha mudado antes do efeito
    setFavoritos(cache);
    return () => {
      ouvintes.delete(setFavoritos);
    };
  }, []);

  // Conjunto de urls para consulta rápida (usado pelas telas)
  const conjunto = useMemo(() => urls, [favoritos]);

  function alternar(f: Favorito) {
    const existe = urls.has(f.url);
    atualizar(
      existe ? cache.filter((x) => x.url !== f.url) : [...cache, f]
    );
  }

  function remover(url: string) {
    if (!urls.has(url)) return;
    atualizar(cache.filter((x) => x.url !== url));
  }

  function limpar() {
    if (cache.length === 0) return;
    atualizar([]);
  }

  // Consulta direta no conjunto: não percorre a lista
  const ehFavorito = (url: string) => conjunto.has(url);

  return { favoritos, alternar, remover, limpar, ehFavorito };
}