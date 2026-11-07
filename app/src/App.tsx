import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { parseM3U } from "./parseM3U";
import { baixarEpg, baixarLista, mensagemDeErro } from "./carregarLista";
import { gravarAtiva, gravarPlaylists, lerAtiva, lerPlaylists } from "./armazenamento";
import type { Canal, Epg, Playlist } from "./types";
import Menu from "./Menu";
import Secao from "./Secao";
import Playlists from "./Playlists";
import TelaFavoritos from "./TelaFavoritos";
import { criarIndice } from "./indice";
import "./App.css";

export default function App() {
  // Playlists salvas no navegador da TV
  const [playlists, setPlaylists] = useState<Playlist[]>(lerPlaylists);

  // Id da playlist em uso. Começa com a última usada ou a primeira da lista.
  const [ativaId, setAtivaId] = useState<string | null>(() => {
    const salva = lerAtiva();
    if (salva) return salva;
    return lerPlaylists()[0]?.id ?? null;
  });

  const [canais, setCanais] = useState<Canal[]>([]);
  const [epg, setEpg] = useState<Epg | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [avisoEpg, setAvisoEpg] = useState("");
  // Mudar este número força o app a baixar a lista de novo
  const [recarga, setRecarga] = useState(0);

  const arquivoRef = useRef<HTMLInputElement>(null);
  // Conta as escolhas de arquivo. Serve para descartar downloads que começaram antes.
  const versaoArquivoRef = useRef(0);

  const ativa = playlists.find((p) => p.id === ativaId) ?? null;
  const urlLista = ativa?.url ?? "";
  const urlEpg = ativa?.epgUrl ?? "";

  // Índice de contagens e nomes: calculado uma vez por carregamento de lista
  const indice = useMemo(() => criarIndice(canais), [canais]);

  // Grava as playlists quando mudam
  useEffect(() => {
    gravarPlaylists(playlists);
  }, [playlists]);

  // Grava qual playlist está ativa
  useEffect(() => {
    gravarAtiva(ativaId);
  }, [ativaId]);

  // Baixa a lista quando a URL muda ou quando o usuário pede para atualizar
  useEffect(() => {
    if (!urlLista) {
      setCanais([]);
      setErro("");
      setCarregando(false);
      return;
    }

    let cancelado = false;
    // Se o usuário abrir um arquivo enquanto este download roda, o resultado do download é ignorado
    const versaoInicial = versaoArquivoRef.current;
    setCarregando(true);
    setErro("");

    baixarLista(urlLista)
      .then((lista) => {
        if (!cancelado && versaoInicial === versaoArquivoRef.current) setCanais(lista);
      })
      .catch((e) => {
        if (!cancelado && versaoInicial === versaoArquivoRef.current) {
          setCanais([]);
          setErro(mensagemDeErro(e));
        }
      })
      .finally(() => {
        if (!cancelado) setCarregando(false);
      });

    // Se a URL mudar antes do download terminar, a resposta antiga é descartada
    return () => {
      cancelado = true;
    };
  }, [urlLista, recarga]);

  // O guia (EPG) carrega em separado, para não travar a lista
  useEffect(() => {
    setEpg(null);
    setAvisoEpg("");
    if (!urlEpg) return;

    let cancelado = false;
    baixarEpg(urlEpg)
      .then((guia) => {
        if (!cancelado) setEpg(guia);
      })
      .catch((e) => {
        if (!cancelado) setAvisoEpg("Guia (EPG): " + mensagemDeErro(e));
      });

    return () => {
      cancelado = true;
    };
  }, [urlEpg, recarga]);

  // Adiciona ou atualiza uma playlist. Se não houver ativa, esta passa a ser.
  function salvarPlaylist(p: Playlist) {
    setPlaylists((lista) =>
      lista.some((x) => x.id === p.id)
        ? lista.map((x) => (x.id === p.id ? p : x))
        : [...lista, p]
    );
    setAtivaId((a) => a ?? p.id);
  }

  // Remove uma playlist. Se era a ativa, escolhe a primeira que sobrar.
  function removerPlaylist(id: string) {
    const restantes = playlists.filter((p) => p.id !== id);
    setPlaylists(restantes);
    if (ativaId === id) setAtivaId(restantes[0]?.id ?? null);
  }

  // Conecta a uma playlist. Se já é a ativa, baixa de novo.
  function conectarPlaylist(id: string) {
    if (id === ativaId) setRecarga((n) => n + 1);
    else setAtivaId(id);
  }

  // Lê um arquivo M3U escolhido pelo usuário
  async function aoEscolherArquivo(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const arquivo = input.files?.[0];
    // Limpa o campo, para escolher o mesmo arquivo outra vez
    input.value = "";
    if (!arquivo) return;

    const minha = ++versaoArquivoRef.current;
    setCarregando(true);
    setErro("");

    try {
      const texto = await arquivo.text();
      // Pausa curta para a tela mostrar "Carregando…" antes do processamento
      await new Promise((r) => setTimeout(r, 50));
      const lista = parseM3U(texto);
      if (minha === versaoArquivoRef.current) setCanais(lista);
    } catch (err) {
      if (minha === versaoArquivoRef.current) {
        setCanais([]);
        setErro("Não foi possível ler o arquivo: " + mensagemDeErro(err));
      }
    } finally {
      if (minha === versaoArquivoRef.current) setCarregando(false);
    }
  }

  return (
    <HashRouter>
      <div className="app">
        <header className="barra">
          <div className="marca">
            <img src="./icon.png" alt="" className="marca-icone" />
            <h1 className="marca-nome">CineBeco IPTV</h1>
          </div>
          {import.meta.env.DEV && (
            <button
              className="botao botao-arquivo"
              data-nav
              onClick={() => arquivoRef.current?.click()}
            >
              Abrir arquivo
            </button>
          )}

          {carregando && <span className="carregando">Carregando…</span>}
          {import.meta.env.DEV && (
          <input
            ref={arquivoRef}
            type="file"
            accept=".m3u,.m3u8,text/plain"
            onChange={aoEscolherArquivo}
            hidden
          />
          )}
        </header>

        {erro && <p className="erro">{erro}</p>}
        {avisoEpg && <p className="erro">{avisoEpg}</p>}

        <Routes>
          <Route
            path="/"
            element={<Menu indice={indice} totalPlaylists={playlists.length} />}
          />
          <Route
            path="/playlists"
            element={
              <Playlists
                playlists={playlists}
                ativaId={ativaId}
                onSalvar={salvarPlaylist}
                onRemover={removerPlaylist}
                onConectar={conectarPlaylist}
              />
            }
          />
          <Route path="/favoritos" element={<TelaFavoritos canais={canais} />} />
          <Route
            path="/:secao"
            element={<Secao canais={canais} epg={epg} indice={indice} />}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </HashRouter>
  );
}