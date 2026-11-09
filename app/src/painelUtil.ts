// Constantes e funções compartilhadas pelas partes do Painel

// Segundos de confirmação antes de trocar de canal (CH+ / CH-)
export const SEGUNDOS_TROCA = 5;

// Espera configurável: guardada no armazenamento do navegador/TV
const CHAVE_SEG_TROCA = "cinebeco:segundosTroca";
const MIN_SEG_TROCA = 0;
const MAX_SEG_TROCA = 15;

export function lerSegundosTroca(): number {
  try {
    const bruto = localStorage.getItem(CHAVE_SEG_TROCA);
    if (!bruto) return SEGUNDOS_TROCA;
    const n = Number(bruto);
    if (!isFinite(n)) return SEGUNDOS_TROCA;
    return Math.min(MAX_SEG_TROCA, Math.max(MIN_SEG_TROCA, Math.round(n)));
  } catch {
    return SEGUNDOS_TROCA;
  }
}

export function gravarSegundosTroca(seg: number): void {
  try {
    localStorage.setItem(CHAVE_SEG_TROCA, String(seg));
  } catch {
    // armazenamento cheio ou bloqueado: ignora
  }
}

// Grupos que ficam no topo da primeira coluna, nesta ordem
const GRUPOS_FIXOS = ["suporte", "suporte base", "suporte tecnico"];

export function semAcento(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

// Posição do grupo na lista de fixos; -1 se não for fixo
export function pesoFixo(nome: string): number {
  const n = semAcento(nome);
  return GRUPOS_FIXOS.findIndex((f) => n === f || n.startsWith(f + " "));
}

export function hora(ms: number): string {
  return new Date(ms).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export type Modo = "lista" | "poster";

export const ROTULO_MODO: Record<Modo, string> = {
  lista: "Lista",
  poster: "Pôsteres",
};