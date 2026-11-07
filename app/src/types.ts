// Define o formato dos dados usados pelo app. Não tem lógica, só tipos.

// Tipo de conteúdo de cada canal da lista
export type Tipo = "aovivo" | "filmes" | "series";

// Um item da lista M3U, como ele sai do parseM3U
export interface Canal {
  id: number; // posição do canal na lista (único dentro da lista carregada)
  nome: string; // nome original, como vem na lista
  grupo: string; // group-title da lista
  logo: string; // endereço da imagem do logo (pode ser vazio)
  url: string; // endereço do stream
  tipo: Tipo;
  epgId: string; // tvg-id, usado para achar a programação no guia
}

// Forma de conectar a uma playlist
export type ModoPlaylist = "xtream" | "url";

// Uma lista salva pelo usuário no navegador da TV
export interface Playlist {
  id: string;
  nome: string;
  modo: ModoPlaylist;
  host: string; // usado no modo Xtream
  usuario: string; // usado no modo Xtream
  senha: string; // usado no modo Xtream (fica salva no armazenamento local)
  url: string; // lista M3U (modo URL)
  epgUrl: string; // endereço do guia (EPG), opcional
}

// Um programa do guia de programação
export interface Programa {
  inicio: number; // milissegundos desde 1970
  fim: number; // milissegundos desde 1970
  titulo: string;
  descricao: string;
}

// Guia de programação já lido
export interface Epg {
  porId: Map<string, Programa[]>; // id do canal no guia -> programas (ordenados por início)
  idPorNome: Map<string, string>; // nome do canal (normalizado) -> id do canal no guia
}

// Uma versão de um canal (FHD, HD, SD...)
export interface Variante {
  id: number; // id do Canal de origem
  nome: string;
  url: string;
}

// Um item exibido na tela: um canal, com uma ou mais versões
export interface Entrada {
  id: number; // id da melhor versão
  nome: string; // nome já sem etiquetas de qualidade
  grupo: string;
  logo: string;
  variantes: Variante[]; // ordenadas da melhor para a pior qualidade
  // Não é preenchido por agruparVariantes. O Painel calcula favoritos à parte.
  favorito?: boolean;
}