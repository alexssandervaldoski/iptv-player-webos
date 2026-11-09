import type { Canal, Playlist, Tipo } from "./types";
import { lerCache, gravarCache } from "./cache";

// Tempo até a cópia guardada vencer
const TTL = 24 * 3600000; // 24 horas

interface Categoria {
  category_id?: string;
  category_name?: string;
}

interface Fluxo {
  stream_id?: number;
  name?: string;
  stream_icon?: string;
  cover?: string;
  epg_channel_id?: string;
  category_id?: string;
  container_extension?: string;
}

interface Serie {
  series_id?: number;
  name?: string;
  cover?: string;
  category_id?: string;
}

function hostDe(p: Playlist): string {
  let host = p.host.trim().replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(host)) host = "http://" + host;
  return host;
}

function baseDe(p: Playlist): string {
  return (
    hostDe(p) +
    "/player_api.php?username=" +
    encodeURIComponent(p.usuario) +
    "&password=" +
    encodeURIComponent(p.senha)
  );
}

// Descobre a extensão dos canais ao vivo pela URL que a playlist já usava
// (get.php ...&output=ts ou &output=hls). Sem pista: ts.
function extensaoAoVivo(p: Playlist): string {
  const saida = /output=([a-z0-9]+)/i.exec(p.url ?? "");
  const valor = (saida?.[1] ?? "ts").toLowerCase();
  return valor === "hls" || valor === "m3u8" ? "m3u8" : "ts";
}

function erroAcesso(): Error {
  return new Error(
    "O servidor recusou o acesso. Confira o usuário e a senha da playlist."
  );
}

// Alguns servidores mandam lixo antes do JSON; achamos o primeiro [ ou {
async function pedir(url: string): Promise<unknown> {
  const r = await fetch(url);
  if (!r.ok) throw new Error("HTTP " + r.status);
  const texto = await r.text();
  const inicio = texto.search(/[[{]/);
  if (inicio < 0) throw new Error("A resposta do servidor não é um catálogo válido");
  return JSON.parse(texto.slice(inicio));
}

function grupoDe(categorias: Categoria[], categoryId: string | undefined): string {
  if (!categoryId) return "Sem grupo";
  return categorias.find((c) => c.category_id === categoryId)?.category_name ?? "Sem grupo";
}

async function baixarAoVivo(p: Playlist): Promise<Canal[]> {
  const base = baseDe(p);

  const categorias = (await pedir(base + "&action=get_live_categories")) as Categoria[];
  if (!Array.isArray(categorias)) throw erroAcesso();

  const fluxos = (await pedir(base + "&action=get_live_streams")) as Fluxo[];
  if (!Array.isArray(fluxos)) throw erroAcesso();

  const ext = extensaoAoVivo(p);
  const host = hostDe(p);

  return fluxos
    .filter((f) => typeof f.stream_id === "number")
    .map((f) => ({
      id: f.stream_id as number,
      nome: f.name ?? "Sem nome",
      grupo: grupoDe(categorias, f.category_id),
      logo: f.stream_icon || f.cover || "",
      url: `${host}/live/${encodeURIComponent(p.usuario)}/${encodeURIComponent(p.senha)}/${f.stream_id}.${ext}`,
      tipo: "aovivo" as const,
      epgId: f.epg_channel_id ?? "",
    }));
}

async function baixarFilmes(p: Playlist): Promise<Canal[]> {
  const base = baseDe(p);

  const categorias = (await pedir(base + "&action=get_vod_categories")) as Categoria[];
  if (!Array.isArray(categorias)) throw erroAcesso();

  const fluxos = (await pedir(base + "&action=get_vod_streams")) as Fluxo[];
  if (!Array.isArray(fluxos)) throw erroAcesso();

  const host = hostDe(p);

  return fluxos
    .filter((f) => typeof f.stream_id === "number")
    .map((f) => ({
      // O 1000000 separa os ids dos filmes dos ids dos canais ao vivo
      id: 1000000 + (f.stream_id as number),
      nome: f.name ?? "Sem nome",
      grupo: grupoDe(categorias, f.category_id),
      logo: f.stream_icon || f.cover || "",
      url: `${host}/movie/${encodeURIComponent(p.usuario)}/${encodeURIComponent(p.senha)}/${f.stream_id}.${f.container_extension || "mp4"}`,
      tipo: "filmes" as const,
      epgId: "",
    }));
}

async function baixarSeries(p: Playlist): Promise<Canal[]> {
  const base = baseDe(p);

  const categorias = (await pedir(base + "&action=get_series_categories")) as Categoria[];
  if (!Array.isArray(categorias)) throw erroAcesso();

  const series = (await pedir(base + "&action=get_series")) as Serie[];
  if (!Array.isArray(series)) throw erroAcesso();

  return series
    .filter((s) => typeof s.series_id === "number")
    .map((s) => ({
      // O 2000000 separa os ids das séries dos demais
      id: 2000000 + (s.series_id as number),
      nome: s.name ?? "Sem nome",
      grupo: grupoDe(categorias, s.category_id),
      logo: s.cover || "",
      // A abertura por temporadas e episódios chega na Fase 2
      url: `xtream-series:${s.series_id}`,
      tipo: "series" as const,
      epgId: "",
    }));
}

// Carrega os dados de uma seção pela API nativa do Xtream, com cache
export async function carregarXtream(
  p: Playlist,
  tipo: Tipo,
  forcar: boolean
): Promise<{ canais: Canal[]; doCache: boolean }> {
  const chave = `xtream:${tipo}:${p.host}|${p.usuario}|${p.senha}`;

  if (!forcar) {
    const salvo = await lerCache<Canal[]>(chave);
    if (salvo && Date.now() - salvo.quando < TTL) {
      return { canais: salvo.dados, doCache: true };
    }
  }

  const baixar =
    tipo === "aovivo" ? baixarAoVivo : tipo === "filmes" ? baixarFilmes : baixarSeries;
  const canais = await baixar(p);
  gravarCache(chave, canais);
  return { canais, doCache: false };
}