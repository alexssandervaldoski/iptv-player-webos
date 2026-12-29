import { useEffect, useMemo, useRef, useState } from "react";
import { enderecoPc } from "./enderecoPc";
import { useBlocker, useNavigate, useParams } from "react-router-dom";
import { carregarInfoSerie } from "./xtream";
import type { Episodio, InfoSerie } from "./xtream";
import type { Canal, Playlist } from "./types";
import { mensagemDeErro } from "./carregarLista";
import { useNavegacao } from "./useNavegacao";
import { useFocoEspacial, focarPrimeiro } from "./useFocoEspacial";
import { gravarRecente } from "./recentes";
import { useFavoritos } from "./favoritos";

// 75 segundos viram "1:15"; 3700 viram "1:01:40"
function formatoTempo(segundos: number): string {
  const h = Math.floor(segundos / 3600);
  const m = Math.floor((segundos % 3600) / 60);
  const s = Math.floor(segundos % 60);
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? h + ":" + mm + ":" + ss : mm + ":" + ss;
}

interface Props {
  ativa: Playlist | null;
  canais: Canal[];
}

export default function TelaSerie({ ativa, canais }: Props) {
  const navegar = useNavigate();
  const { id } = useParams();
  const serieId = Number(id);

  // O catálogo já nos deu nome e logo: servem como primeiro pincel
  const doCatalogo: Canal | null = useMemo(
    () => canais.find((c) => c.id === 2000000 + serieId) ?? null,
    [canais, serieId]
  );

    const { favoritos, alternar } = useFavoritos();
  useFocoEspacial();
  const [info, setInfo] = useState<InfoSerie | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [temporadaAtiva, setTemporadaAtiva] = useState<number | null>(null);
  const [ultimoId, setUltimoId] = useState(0);
  const [posUltimo, setPosUltimo] = useState(0);
  const [episodio, setEpisodio] = useState<Episodio | null>(null);
  const [posicaoInicial, setPosicaoInicial] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  // Controle da retomada: acontece uma única vez, no máximo em 3 tentativas
  const retomouRef = useRef(false);
  const tentativasRetomada = useRef(3);

  const chaveUltimo = "cinebeco:serie:" + serieId;
  // Chave da posição salva de um episódio (em segundos)
  const chavePos = (idEp: number) =>
    "cinebeco:serie:" + serieId + ":pos:" + idEp;

  function salvarPos(idEp: number, segundos: number) {
    try {
      localStorage.setItem(chavePos(idEp), String(Math.floor(segundos)));
    } catch {
      // sem storage: a retomada só vale nesta sessão
    }
  }

  // Carrega as temporadas e episódios (com cache)
  useEffect(() => {
    setInfo(null);
    setEpisodio(null);
    setPosicaoInicial(0);
    setPosUltimo(0);
    setErro("");
    setUltimoId(0);
    setTemporadaAtiva(null);

    if (!ativa || ativa.modo !== "xtream" || !Number.isFinite(serieId)) {
      setCarregando(false);
      setErro("Esta tela funciona com playlists no modo Xtream.");
      return;
    }

    let cancelado = false;
    setCarregando(true);

    carregarInfoSerie(ativa, serieId, false)
      .then((i) => {
        if (cancelado) return;
        setInfo(i);
        setTemporadaAtiva(i.temporadas[0]?.numero ?? null);
        try {
          const salvo = Number(localStorage.getItem(chaveUltimo) ?? 0);
          if (salvo > 0) {
            setUltimoId(salvo);
            setPosUltimo(Number(localStorage.getItem(chavePos(salvo)) ?? 0));
            const t = i.temporadas.find((x) =>
              x.episodios.some((e) => e.id === salvo)
            );
            if (t) setTemporadaAtiva(t.numero);
          }
        } catch {
          // sem storage: segue sem continuidade
        }
      })
      .catch((e) => {
        if (!cancelado) setErro(mensagemDeErro(e));
      })
      .finally(() => {
        if (!cancelado) setCarregando(false);
      });

    return () => {
      cancelado = true;
    };
  }, [ativa, serieId, chaveUltimo]);

  // Espelho do episódio em reprodução, para os tratadores de voltar e
  // para o cleanup distinguirem sair da tela de trocar de episódio
  const episodioRef = useRef<Episodio | null>(null);
  episodioRef.current = episodio;

  // Foco na tela: ao carregar a série vai ao último episódio assistido
  // (continuidade, como o "Continuar"), ou ao botão da primeira
  // temporada; ao fechar o vídeo, volta ao episódio que estava tocando
  useEffect(() => {
    if (!info || episodio) return;
    const t = setTimeout(() => {
      const alvo =
        (ultimoId > 0 ? document.getElementById("ep-" + ultimoId) : null) ??
        document.querySelector<HTMLElement>(".tela-serie-temporadas [data-nav]") ??
        document.querySelector<HTMLElement>(".tela-serie-episodios [data-nav]");
      if (alvo) alvo.focus({ preventScroll: true });
      else focarPrimeiro();
    }, 50);
    return () => clearTimeout(t);
  }, [info, episodio]);

  // Guarda a posição do episódio: a cada 5 segundos, ao pausar e ao sair.
  // (NO NÍVEL DO COMPONENTE — dentro de outra função não roda nunca.)
  useEffect(() => {
    const ep = episodio;
    if (!ep) return;
    const v = videoRef.current;
    if (!v) return;

    let terminou = false;
    let ultimo = -10;

    const aoTempo = () => {
      const s = v.currentTime;
      if (s - ultimo >= 5) {
        ultimo = s;
        salvarPos(ep.id, s);
      }
    };
    const aoPausar = () => {
      if (v.currentTime > 1) salvarPos(ep.id, v.currentTime);
    };
    const aoEncerrar = () => {
      terminou = true;
      salvarPos(ep.id, 0); // assistiu até o fim: da próxima vez recomeça
    };

    v.addEventListener("timeupdate", aoTempo);
    v.addEventListener("pause", aoPausar);
    v.addEventListener("ended", aoEncerrar);

    return () => {
      v.removeEventListener("timeupdate", aoTempo);
      v.removeEventListener("pause", aoPausar);
      v.removeEventListener("ended", aoEncerrar);
      // Ao SAIR da tela guarda o ponto; ao TROCAR de episódio não,
      // porque a troca já guardou o ponto exato dentro de tocar()
      if (!terminou && episodioRef.current === ep && v.currentTime > 1) {
        salvarPos(ep.id, v.currentTime);
      }
    };
  }, [episodio, serieId]);

  // Voltar um nível: com episódio aberto, fecha o vídeo salvando o ponto;
  // sem episódio, volta para a lista de séries.
  // Devolve true sempre: esta tela trata o voltar em todos os casos.
  function voltarUmNivel(): boolean {
    const v = videoRef.current;
    if (episodioRef.current && v) {
      if (v.currentTime > 1 && !v.ended) {
        salvarPos(episodioRef.current.id, v.currentTime);
      }
      setEpisodio(null);
      setPosicaoInicial(0);
      return true;
    }
    navegar(-1);
    return true;
  }

  // Voltar do histórico (botão do navegador, Alt+←) com episódio aberto:
  // fecha o vídeo em vez de sair da série, como no Painel
  const blocker = useBlocker(
    ({ currentLocation, nextLocation, historyAction }) =>
      historyAction === "POP" &&
      episodio !== null &&
      currentLocation.pathname !== nextLocation.pathname
  );

  useEffect(() => {
    if (blocker.state !== "blocked") return;
    blocker.reset(); // fica na série; o vídeo fechamos nós mesmos
    const v = videoRef.current;
    if (episodioRef.current && v && v.currentTime > 1 && !v.ended) {
      salvarPos(episodioRef.current.id, v.currentTime);
    }
    setEpisodio(null);
    setPosicaoInicial(0);
  }, [blocker.state]);

  // Episódio aberto: ←/→ fazem o seek ±10s no vídeo e ficam com o
  // controle — o foco espacial não escapa para a barra superior
  useEffect(() => {
    if (!episodio) return;
    function aoTecla(e: KeyboardEvent) {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      e.stopPropagation();
      const v = videoRef.current;
      if (!v || !isFinite(v.duration) || v.duration <= 0) return;
      const salto = e.key === "ArrowRight" ? 10 : -10;
      v.currentTime = Math.max(0, Math.min(v.duration - 1, v.currentTime + salto));
    }
    window.addEventListener("keydown", aoTecla, true);
    return () => window.removeEventListener("keydown", aoTecla, true);
  }, [episodio]);

  // Teclas de voltar do controle (LG/Samsung/GoBack) e Escape/Backspace
  useNavegacao(voltarUmNivel);

  const temporada = useMemo(() => {
    if (!info) return null;
    return (
      info.temporadas.find((t) => t.numero === temporadaAtiva) ??
      info.temporadas[0] ??
      null
    );
  }, [info, temporadaAtiva]);

  function tocar(e: Episodio) {
    retomouRef.current = false;
    tentativasRetomada.current = 3;
    // A série entra nos recentes ("Continuar assistindo" da Home)
    gravarRecente({
      url: "xtream-series:" + serieId,
      nome: info?.nome || doCatalogo?.nome || "Série",
      grupo: info?.genero || "",
      logo: info?.capa || doCatalogo?.logo || undefined,
    });

    // Guarda o ponto exato do episódio que estava tocando antes de trocar
    const v = videoRef.current;
    if (episodio && v && !v.ended && v.currentTime > 1) {
      salvarPos(episodio.id, v.currentTime);
    }

    try {
      localStorage.setItem(chaveUltimo, String(e.id));
    } catch {
      // sem storage: a continuidade só vale nesta sessão
    }
    setUltimoId(e.id);

    // Retoma do ponto onde parou, se houver um ponto válido
    let pos = 0;
    try {
      pos = Number(localStorage.getItem(chavePos(e.id)) ?? 0);
      if (!Number.isFinite(pos) || pos < 0) pos = 0;
    } catch {
      pos = 0;
    }
    setPosicaoInicial(pos);
    setEpisodio(e);
  }

  // Pula para o ponto salvo. Repete em alguns eventos porque cada
  // navegador prepara o vídeo numa hora diferente; após 3 tentativas
  // desiste (alguns servidores de IPTV não aceitam o salto).
  function tentarRetomar(v: HTMLVideoElement) {
    if (posicaoInicial <= 5 || retomouRef.current) return;
    if (v.currentTime > 2) {
      retomouRef.current = true; // já longe do começo: retomou
      return;
    }
    if (!v.duration || posicaoInicial >= v.duration - 15) return;
    if (tentativasRetomada.current === 0) {
      retomouRef.current = true; // desiste sem brigar com o servidor
      return;
    }
    tentativasRetomada.current -= 1;
    v.currentTime = posicaoInicial;
  }

  const nome = info?.nome || doCatalogo?.nome || "Série";
  const capa = info?.capa || doCatalogo?.logo || "";
  const urlSerie = "xtream-series:" + serieId;
  const favorita = favoritos.some((f) => f.url === urlSerie);

  return (
    <div className="tela-serie">
      <header className="tela-serie-topo">
        <button className="botao" data-nav onClick={voltarUmNivel}>
          ‹ Voltar
        </button>
        <h2 className="tela-serie-nome">{nome}</h2>
        <button
          className={"botao botao-favorito" + (favorita ? " ativo" : "")}
          data-nav
          onClick={() =>
            alternar({
              url: urlSerie,
              nome,
              grupo: info?.genero || doCatalogo?.grupo || "",
              logo: capa || undefined,
            })
          }
        >
          {favorita ? "★ Favorito" : "☆ Favoritar"}
        </button>
      </header>

      {carregando && <p className="carregando">Carregando série…</p>}
      {erro && <p className="erro">{erro}</p>}

      {info && (
        <>
          {episodio ? (
            <video
              ref={videoRef}
              className="tela-serie-video"
              src={enderecoPc(episodio.url)}
              controls
              autoPlay
              playsInline
              onLoadedMetadata={(e) => tentarRetomar(e.currentTarget)}
              onPlaying={(e) => tentarRetomar(e.currentTarget)}
              onTimeUpdate={(e) => tentarRetomar(e.currentTarget)}
            />
          ) : (
            capa && <img className="tela-serie-capa" src={capa} alt="" />
          )}

          {(info.genero || info.sinopse || info.elenco) && (
            <div className="tela-serie-info">
              {info.genero && <p className="tela-serie-genero">{info.genero}</p>}
              {info.sinopse && <p className="tela-serie-sinopse">{info.sinopse}</p>}
              {info.elenco && <p className="tela-serie-elenco">Elenco: {info.elenco}</p>}
            </div>
          )}

          {info.temporadas.length > 1 && (
            <div className="tela-serie-temporadas">
              {info.temporadas.map((t) => (
                <button
                  key={t.numero}
                  className={"botao" + (t.numero === temporada?.numero ? " ativo" : "")}
                  data-nav
                  onClick={() => setTemporadaAtiva(t.numero)}
                >
                  Temporada {t.numero}
                </button>
              ))}
            </div>
          )}

          <ul className="tela-serie-episodios">
            {(temporada?.episodios ?? []).map((e) => (
              <li key={e.id}>
                <button
                  id={"ep-" + e.id}
                  className={"episodio" + (episodio?.id === e.id ? " ativo" : "")}
                  data-nav
                  onClick={() => tocar(e)}
                >
                  <span className="episodio-numero">{e.numero}</span>
                  <span className="episodio-texto">
                    {e.id === ultimoId && (
                      <span className="epg-linha">
                        ▶ Continuar
                        {posUltimo > 5 ? " (" + formatoTempo(posUltimo) + ")" : ""}{" "}
                      </span>
                    )}
                    {e.titulo}
                  </span>
                  {e.duracao && <span className="episodio-duracao">{e.duracao}</span>}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
