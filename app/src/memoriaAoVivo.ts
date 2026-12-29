export interface MemoriaAoVivo {
  grupo: string;
  favoritos: boolean;
  canal: string | null;
}

function chave(playlist: string) {
  return "cinebeco:aovivo:" + playlist;
}

export function lerAoVivo(playlist: string | null): MemoriaAoVivo {
  if (playlist) {
    try {
      const dados = JSON.parse(localStorage.getItem(chave(playlist)) ?? "null");
      if (typeof dados?.grupo === "string" && typeof dados.favoritos === "boolean") {
        return { grupo: dados.grupo, favoritos: dados.favoritos, canal: typeof dados.canal === "string" ? dados.canal : null };
      }
    } catch {
      // Usa a configuração inicial quando o armazenamento não estiver disponível.
    }
  }
  return { grupo: "Todos", favoritos: false, canal: null };
}

export function gravarAoVivo(playlist: string | null, dados: MemoriaAoVivo): void {
  if (!playlist) return;
  try {
    localStorage.setItem(chave(playlist), JSON.stringify(dados));
  } catch {
    // A retomada é opcional.
  }
}
