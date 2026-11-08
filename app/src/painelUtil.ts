// Constantes e funções compartilhadas pelas partes do Painel

// Quantidade máxima de canais renderizados por vez; a pesquisa refina o resto
export const LIMITE = 300;

// Segundos de confirmação antes de trocar de canal (CH+ / CH-)
export const SEGUNDOS_TROCA = 5;

// Grupos que ficam no topo da primeira coluna, nesta ordem
const GRUPOS_FIXOS = ["suporte", "suporte base", "suporte tecnico"];

function semAcento(s: string): string {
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

export type Modo = "lista" | "pequeno" | "medio";

export const ROTULO_MODO: Record<Modo, string> = {
  lista: "Lista",
  pequeno: "Ícones pequenos",
  medio: "Ícones médios",
};