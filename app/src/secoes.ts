import type { Tipo } from "./types";

// Seções do app. A ordem desta lista é a ordem das abas e dos cards.
// "id" precisa bater com o campo "tipo" dos canais (definido no parseM3U).
export const SECOES: { id: Tipo; rotulo: string; icone: string }[] = [
  { id: "aovivo", rotulo: "Ao Vivo", icone: "📺" },
  { id: "filmes", rotulo: "Filmes", icone: "🎬" },
  { id: "series", rotulo: "Séries", icone: "🎞️" },
];