import type { Playlist } from "./types";
import { migrar } from "./playlist";

const CHAVE_PLAYLISTS = "cinebeco.playlists";
const CHAVE_ATIVA = "cinebeco.ativa";

// Último texto gravado nas playlists. Evita regravar o mesmo conteúdo.
let ultimoGravado: string | null = null;

// Lê uma chave do armazenamento. Se o navegador bloquear o acesso, devolve null.
function ler(chave: string): string | null {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}

// Grava uma chave. Se falhar (armazenamento cheio, por exemplo), ignora em silêncio.
function gravar(chave: string, valor: string): void {
  try {
    localStorage.setItem(chave, valor);
  } catch {
    // silencioso
  }
}

// Lê as playlists salvas. Converte formatos antigos e descarta registros quebrados
// e ids repetidos (que causariam erro de chave na tela).
export function lerPlaylists(): Playlist[] {
  const bruto = ler(CHAVE_PLAYLISTS);
  if (!bruto) return [];

  try {
    const lista: unknown = JSON.parse(bruto);
    if (!Array.isArray(lista)) return [];

    const vistos = new Set<string>();
    const saida: Playlist[] = [];
    for (const item of lista) {
      const p = migrar(item);
      if (!p || vistos.has(p.id)) continue;
      vistos.add(p.id);
      saida.push(p);
    }
    return saida;
  } catch {
    return [];
  }
}

// Grava as playlists. Pula a escrita quando o conteúdo não mudou.
export function gravarPlaylists(lista: Playlist[]): void {
  let texto: string;
  try {
    texto = JSON.stringify(lista);
  } catch {
    return;
  }
  if (texto === ultimoGravado) return;
  ultimoGravado = texto;
  gravar(CHAVE_PLAYLISTS, texto);
}

// Id da playlist ativa, somente se ela ainda existir na lista salva.
export function lerAtiva(): string | null {
  const id = ler(CHAVE_ATIVA);
  if (!id) return null;
  return lerPlaylists().some((p) => p.id === id) ? id : null;
}

// Grava qual playlist está ativa. Com null, apaga a marcação.
export function gravarAtiva(id: string | null): void {
  if (id === null) {
    try {
      localStorage.removeItem(CHAVE_ATIVA);
    } catch {
      // silencioso
    }
    return;
  }
  gravar(CHAVE_ATIVA, id);
}