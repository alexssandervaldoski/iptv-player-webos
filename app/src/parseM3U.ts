import type { Canal, Tipo } from "./types";

// Expressões criadas uma única vez (antes eram recriadas a cada linha da lista)
const EPISODIO = /\bS\d{1,2}\s*E\d{1,2}\b/i;
const TEMPORADA = /\b(?:temporada|season)\b/i;
const ARQUIVO = /\.(?:mp4|mkv|avi|mov|wmv|flv|webm|m4v)(?:\?|$)/i;
const ACENTOS = /[\u0300-\u036f]/g;
const NAO_ASCII = /[^\x00-\x7f]/;
const SEPARADOR_PREFIXO = /[|\-–—/:>]/;

// Grupos que claramente são de canais ao vivo
const PREFIXOS_AOVIVO = ["canais", "canal", "tv", "ao vivo", "aovivo", "live"];

// Palavras que indicam filme no nome do grupo
const PALAVRAS_FILME = [
  "filme", "filmes", "movie", "movies", "vod", "lancamento", "lancamentos",
  "cinema", "acao", "comedia", "drama", "terror", "suspense", "aventura",
  "animacao", "documentario", "romance", "ficcao", "guerra", "policial",
  "misterio", "fantasia", "classicos", "legendado", "dublado",
];

// Palavras que indicam série no nome do grupo
const PALAVRAS_SERIE = [
  "serie", "series", "seriado", "seriados", "temporada", "temporadas",
  "novela", "novelas", "sitcom", "anime", "animes", "desenho", "desenhos",
];

// Resultado da classificação feita só pelo nome do grupo
const GRUPO_NEUTRO = 0;
const GRUPO_AOVIVO = 1;
const GRUPO_SERIE = 2;
const GRUPO_FILME = 3;

// Minúsculas e sem acento. O NFD só roda quando há caractere fora do ASCII.
function minusculoSemAcento(texto: string): string {
  let s = texto.toLowerCase();
  if (NAO_ASCII.test(s)) s = s.normalize("NFD").replace(ACENTOS, "");
  return s;
}

// Classifica o grupo. Como o grupo se repete em milhares de canais,
// o resultado é guardado e reutilizado.
function codigoDoGrupo(grupo: string): number {
  const g = minusculoSemAcento(grupo);
  const primeiroTermo = g.split(SEPARADOR_PREFIXO)[0].trim();

  if (PREFIXOS_AOVIVO.some((p) => primeiroTermo === p || primeiroTermo.startsWith(p + " ")))
    return GRUPO_AOVIVO;
  if (PALAVRAS_SERIE.some((p) => g.includes(p))) return GRUPO_SERIE;
  if (PALAVRAS_FILME.some((p) => g.includes(p))) return GRUPO_FILME;
  return GRUPO_NEUTRO;
}

// Decide o tipo do canal. A ordem das regras importa:
// 1. grupo de ao vivo; 2. nome com S01E01 ou "temporada"; 3. grupo de série;
// 4. URL de arquivo (mp4, mkv...); 5. grupo de filme; 6. padrão: ao vivo.
function classificar(codigo: number, nome: string, url: string): Tipo {
  if (codigo === GRUPO_AOVIVO) return "aovivo";
  if (EPISODIO.test(nome) || TEMPORADA.test(nome)) return "series";
  if (codigo === GRUPO_SERIE) return "series";
  if (ARQUIVO.test(url)) return "filmes";
  if (codigo === GRUPO_FILME) return "filmes";
  return "aovivo";
}

// Lê o valor de um atributo, como group-title="Filmes", sem criar regex
function pegarAtributo(linha: string, nome: string): string {
  const marca = nome + '="';
  const inicio = linha.indexOf(marca);
  if (inicio < 0) return "";
  const valor = inicio + marca.length;
  const fim = linha.indexOf('"', valor);
  return fim < 0 ? "" : linha.slice(valor, fim);
}

export function parseM3U(texto: string): Canal[] {
  const canais: Canal[] = [];
  const cacheGrupo = new Map<string, number>();
  let pendente: { nome: string; grupo: string; logo: string; epgId: string } | null = null;

  // Percorre o texto linha a linha, sem criar um array com todas as linhas
  const total = texto.length;
  let inicio = 0;

  while (inicio < total) {
    let fim = texto.indexOf("\n", inicio);
    if (fim < 0) fim = total;
    const linha = texto.slice(inicio, fim).trim();
    inicio = fim + 1;

    if (linha.startsWith("#EXTINF")) {
      const fimAtributos = linha.lastIndexOf('"');
      const virgula = linha.indexOf(",", fimAtributos >= 0 ? fimAtributos : 0);
      pendente = {
        nome: virgula >= 0 ? linha.slice(virgula + 1).trim() : "Sem nome",
        grupo: pegarAtributo(linha, "group-title") || "Sem grupo",
        logo: pegarAtributo(linha, "tvg-logo"),
        epgId: pegarAtributo(linha, "tvg-id"),
      };
    } else if (linha !== "" && !linha.startsWith("#") && pendente) {
      let codigo = cacheGrupo.get(pendente.grupo);
      if (codigo === undefined) {
        codigo = codigoDoGrupo(pendente.grupo);
        cacheGrupo.set(pendente.grupo, codigo);
      }

      canais.push({
        id: canais.length,
        nome: pendente.nome,
        grupo: pendente.grupo,
        logo: pendente.logo,
        epgId: pendente.epgId,
        url: linha,
        tipo: classificar(codigo, pendente.nome, linha),
      });
      pendente = null;
    }
  }

  return canais;
}