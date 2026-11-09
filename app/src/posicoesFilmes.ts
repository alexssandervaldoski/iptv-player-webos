import { useEffect, useState } from "react";

// Posição assistida de filmes, por URL. Alimenta o selo "▶ Continuar"
// e a retomada automática. Mesmo padrão dos favoritos: cache em memória,
// ouvintes por tela e gravação com atraso no armazenamento.

const CHAVE = "cinebeco:posicoes";
const ATRASO_GRAVACAO_MS = 300;
const MAX_POSICOES = 200;

export type Posicao = { url: string; seg: number; quando: number };

function ler(): Posicao[] {
  try {
    const bruto = localStorage.getItem(CHAVE);
    if (!bruto) return [];
    const lista: unknown = JSON.parse(bruto);
    if (!Array.isArray(lista)) return [];
    return lista.filter(
      (p): p is Posicao =>
        !!p && typeof p.url === "string" && typeof p.seg === "number"
    );
  } catch {
    return [];
  }
}

let cache = ler();
const ouvintes = new Set<(p: Record<string, number>) => void>();
let gravacaoAgendada: ReturnType<typeof setTimeout> | null = null;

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

// Avisa as telas com um mapa pronto (url -> segundos)
function avisar() {
  const mapa: Record<string, number> = {};
  for (const p of cache) mapa[p.url] = p.seg;
  for (const fn of ouvintes) fn(mapa);
}

// Segundos salvos para a URL (0 = nenhum)
export function posicaoDe(url: string): number {
  if (!url) return 0;
  return cache.find((p) => p.url === url)?.seg ?? 0;
}

// Grava a posição (seg > 1) ou apaga o registro (seg <= 1 = terminou)
export function gravarPosicao(url: string, seg: number): void {
  if (!url) return;
  const restantes = cache.filter((p) => p.url !== url);
  if (seg > 1) {
    cache = [{ url, seg, quando: Date.now() }, ...restantes].slice(0, MAX_POSICOES);
  } else {
    if (restantes.length === cache.length) return; // nada para apagar
    cache = restantes;
  }
  agendarGravacao();
  avisar();
}

// Registro pronto (url -> segundos) para as telas; atualiza ao vivo
export function usePosicoes(): Record<string, number> {
  const [mapa, setMapa] = useState<Record<string, number>>(() => {
    const m: Record<string, number> = {};
    for (const p of cache) m[p.url] = p.seg;
    return m;
  });

  useEffect(() => {
    ouvintes.add(setMapa);
    setMapa(() => {
      const m: Record<string, number> = {};
      for (const p of cache) m[p.url] = p.seg;
      return m;
    });
    return () => {
      ouvintes.delete(setMapa);
    };
  }, []);

  return mapa;
}

// 75 -> "1:15"; 3725 -> "1:02:05"
export function tempoCurto(seg: number): string {
  const s = Math.max(0, Math.floor(seg));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  const ss = String(r).padStart(2, "0");
  return (h > 0 ? h + ":" : "") + mm + ":" + ss;
}