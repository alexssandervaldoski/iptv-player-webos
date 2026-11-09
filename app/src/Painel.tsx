import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBlocker, useNavigate } from "react-router-dom";
import type { Canal, Entrada, Epg, Tipo } from "./types";
import Player from "./Player";
import Logo from "./Logo";
import OverlayCanal from "./OverlayCanal";
import ColunaGrupos from "./ColunaGrupos";
import ColunaCanais from "./ColunaCanais";
import BlocoEpg from "./BlocoEpg";
import { useNavegacao } from "./useNavegacao";
import { useFocoEspacial, focarPrimeiro } from "./useFocoEspacial";
import { agruparVariantes } from "./agrupar";
import { epgIdDe, programaAgora } from "./epg";
import { qualidade } from "./texto";
import { useFavoritos } from "./favoritos";
import {
  SEGUNDOS_TROCA,
  pesoFixo,
  lerSegundosTroca,
  gravarSegundosTroca,
} from "./painelUtil";
import { EVENTO_IR_PARA } from "./ListaVirtual";
import { consumirPedido } from "./pedidoAbrir";
import { gravarRecente } from "./recentes";
import { posicaoDe, gravarPosicao, usePosicoes } from "./posicoesFilmes";
import type { Modo } from "./painelUtil";

interface Props {
  canais: Canal[];
  epg: Epg | null;
  tipo?: Tipo;
}

export default function Painel({ canais, epg, tipo }: Props) {
  const navigate = useNavigate();
  const { favoritos, alternar } = useFavoritos();
  const posicoes = usePosicoes();
  useFocoEspacial();

  const [grupo, setGrupo] = useState("Todos");
  const [soFavoritos, setSoFavoritos] = useState(false);
  const [busca, setBusca] = useState("");
  const [agrupar, setAgrupar] = useState(true);
  const [ordenar, setOrdenar] = useState(false);
  const [modo, setModo] = useState<Modo>(tipo === "aovivo" ? "lista" : "poster");
  const [atual, setAtual] = useState<Entrada | null>(null);
  const [varianteId, setVarianteId] = useState<number | null>(null);
  const [agora, setAgora] = useState(() => Date.now());
  const [pendente, setPendente] = useState<Entrada | null>(null);
  const [segundos, setSegundos] = useState(SEGUNDOS_TROCA);
  const [imersivo, setImersivo] = useState(false);
  const [segundosTroca, setSegundosTroca] = useState(lerSegundosTroca);
  const [avisoSeek, setAvisoSeek] = useState("");
  const [debugTecla, setDebugTecla] = useState("");
  const [faixasLegenda, setFaixasLegenda] = useState(0);
  const [legendaAtiva, setLegendaAtiva] = useState(-1);

  const videoRef = useRef<HTMLVideoElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);

  // Relógio para o EPG se atualizar sozinho
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  // Ao entrar na seção, o foco vai ao primeiro botão da coluna de
  // grupos (Favoritos); sem a coluna, cai no primeiro focável da tela
  useEffect(() => {
    const t = setTimeout(() => {
      const grupo = document.querySelector<HTMLElement>(
        ".coluna-grupos [data-nav]"
      );
      if (grupo) grupo.focus({ preventScroll: true });
      else focarPrimeiro();
    }, 50);
    return () => clearTimeout(t);
  }, []);

  const urlsFavoritas = useMemo(
    () => new Set(favoritos.map((f) => f.url)),
    [favoritos]
  );

  const entradas = useMemo(() => {
    const base = agruparVariantes(canais, agrupar);
    // Escudo contra entradas repetidas (alguns servidores devolvem o
    // mesmo filme mais de uma vez): uma linha por id. Ids repetidos
    // também bagunçam o foco, porque o getElementById acha só o primeiro.
    const vistas = new Set<number>();
    const unicas = base.filter((e) => {
      if (vistas.has(e.id)) return false;
      vistas.add(e.id);
      return true;
    });
    return unicas.map((e) => ({
      ...e,
      favorito: e.variantes.some((v) => urlsFavoritas.has(v.url)),
    }));
  }, [canais, agrupar, urlsFavoritas]);

  const ordenadas = useMemo(
    () =>
      ordenar
        ? [...entradas].sort((a, b) =>
            a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base", numeric: true })
          )
        : entradas,
    [entradas, ordenar]
  );

  // Índice: id da entrada -> id do canal no guia (EPG)
  const idEpg = useMemo(() => {
    const mapa = new Map<number, string>();
    if (!epg) return mapa;
    const porId = new Map(canais.map((c) => [c.id, c]));
    for (const e of entradas) {
      const completos = e.variantes
        .map((v) => porId.get(v.id))
        .filter((c): c is Canal => Boolean(c));
      const id = epgIdDe(completos, epg);
      if (id) mapa.set(e.id, id);
    }
    return mapa;
  }, [entradas, canais, epg]);

  function programasDa(e: Entrada) {
    const id = idEpg.get(e.id);
    const lista = id ? epg?.porId.get(id) : undefined;
    return lista ?? [];
  }

  // Grupos com os fixos no topo, mantendo a ordem original dos demais
  const grupos = useMemo(() => {
    const contagem = new Map<string, number>();
    for (const e of entradas) {
      contagem.set(e.grupo, (contagem.get(e.grupo) ?? 0) + 1);
    }
    const lista = [...contagem] as [string, number][];
    return lista.sort((a, b) => {
      const pa = pesoFixo(a[0]);
      const pb = pesoFixo(b[0]);
      if (pa !== -1 && pb !== -1) return pa - pb;
      if (pa !== -1) return -1;
      if (pb !== -1) return 1;
      return 0;
    });
  }, [entradas]);

  const totalFavoritos = useMemo(
    () => entradas.filter((e) => e.favorito).length,
    [entradas]
  );

  const grupoAtual = grupos.some(([nome]) => nome === grupo) ? grupo : "Todos";

  const filtrados = useMemo(
    () =>
      ordenadas.filter(
        (e) =>
          (soFavoritos
            ? e.favorito
            : grupoAtual === "Todos" || e.grupo === grupoAtual) &&
          e.nome.toLowerCase().includes(busca.toLowerCase())
      ),
    [ordenadas, grupoAtual, busca, soFavoritos]
  );

  const variante = atual
    ? (atual.variantes.find((v) => v.id === varianteId) ?? atual.variantes[0])
    : null;

  // Ao trocar de vídeo, zera as legendas
  useEffect(() => {
    setFaixasLegenda(0);
    setLegendaAtiva(-1);
  }, [variante?.id]);

  // ▶/⏸: o botão acompanha o estado real do vídeo
  const [tocando, setTocando] = useState(true);
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const aoPlay = () => setTocando(true);
    const aoPause = () => setTocando(false);
    setTocando(!v.paused);
    v.addEventListener("play", aoPlay);
    v.addEventListener("pause", aoPause);
    return () => {
      v.removeEventListener("play", aoPlay);
      v.removeEventListener("pause", aoPause);
    };
  }, [variante?.id, imersivo]);

  // Pausa e retoma de verdade
  const alternarTocando = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  }, []);

  // ===== Continuar assistindo (filmes) =====
  // Retomada: ao abrir um filme com posição salva, salta para o ponto.
  // Servidores preparam o vídeo com atraso: tenta por até 8 segundos.
  useEffect(() => {
    if (tipo !== "filmes" || !variante) return;
    const salva = posicaoDe(variante.url);
    if (salva <= 1) return;

    const t = setInterval(() => {
      const v = videoRef.current;
      if (!v) return;
      if (v.readyState >= 1 && isFinite(v.duration) && v.duration > 0) {
        clearInterval(t);
        // Nunca salta além do fim (durações erradas de alguns servidores)
        v.currentTime = Math.min(salva, Math.max(0, v.duration - 5));
      }
    }, 250);
    const pare = setTimeout(() => clearInterval(t), 8000);

    return () => {
      clearInterval(t);
      clearTimeout(pare);
    };
  }, [variante?.id, tipo]);

  // Gravação: a cada 5s, ao pausar e ao fechar o vídeo. Filme terminado
  // (ou chegando ao fim) zera o registro.
  useEffect(() => {
    if (tipo !== "filmes" || !variante) return;
       const url = variante.url;

    // Lê o vídeo do ref a cada chamada: usa sempre o elemento atual
    // e mantém o TypeScript seguro quanto ao nulo.
    function salvar() {
      const v = videoRef.current;
      if (!v) return;
      if (!isFinite(v.duration) || v.duration <= 0) return;
      if (v.ended || v.duration - v.currentTime < 5) {
        gravarPosicao(url, 0);
      } else if (v.currentTime > 1) {
        gravarPosicao(url, v.currentTime);
      }
    }

    const intervalo = setInterval(salvar, 5000);
    const aoPausar = () => salvar();
    const aoTerminar = () => gravarPosicao(url, 0);
    const v = videoRef.current;
    if (v) {
      v.addEventListener("pause", aoPausar);
      v.addEventListener("ended", aoTerminar);
    }

    return () => {
      clearInterval(intervalo);
      if (v) {
        v.removeEventListener("pause", aoPausar);
        v.removeEventListener("ended", aoTerminar);
      }
      salvar(); // fecha o vídeo: grava a última posição conhecida
    };
  }, [variante?.id, tipo]);

  function escolher(e: Entrada) {
    // Item aberto entra nos recentes ("Continuar assistindo" da Home)
    const url = e.variantes[0]?.url ?? "";
    if (url) gravarRecente({ url, nome: e.nome, grupo: e.grupo, logo: e.logo });
    setAtual(e);
    setVarianteId(null);
    setPendente(null);
  }

  function alternarAgrupar() {
    setAgrupar((a) => !a);
    setAtual(null);
    setVarianteId(null);
    setPendente(null);
  }

  function proximoModo() {
    setModo((m) => (m === "lista" ? "poster" : "lista"));
  }

  const abrirTelaCheia = useCallback(async () => {
    const alvo = videoRef.current ?? areaRef.current;
    try {
      if (alvo) {
        if (alvo.requestFullscreen) {
          await alvo.requestFullscreen();
        } else if ((alvo as any).webkitRequestFullscreen) {
          await (alvo as any).webkitRequestFullscreen();
        } else if ((alvo as any).webkitEnterFullscreen) {
          (alvo as any).webkitEnterFullscreen();
        } else {
          setImersivo(true);
        }
      } else {
        setImersivo(true);
      }
    } catch {
      setImersivo(true);
    }
    videoRef.current?.play?.().catch(() => {});
  }, []);

  const sairTelaCheia = useCallback(async () => {
    setImersivo(false);
    if (!document.fullscreenElement) return;
    try {
      await document.exitFullscreen();
    } catch {
      // ignora
    }
  }, []);

  // O aviso de seek desaparece sozinho
  useEffect(() => {
    if (!avisoSeek) return;
    const t = setTimeout(() => setAvisoSeek(""), 900);
    return () => clearTimeout(t);
  }, [avisoSeek]);

  // Ajusta os segundos de espera da troca de canal (0 = instantânea)
  function ajustarTroca(delta: number) {
    const novo = Math.min(15, Math.max(0, segundosTroca + delta));
    setSegundosTroca(novo);
    gravarSegundosTroca(novo);
    if (pendente) setSegundos(novo);
  }

  // CH+ e CH-: prepara o próximo canal e espera a confirmação
  const navegarCanal = useCallback(
    (direcao: 1 | -1) => {
      const base = pendente ?? atual;
      if (!base) return;
      const i = filtrados.findIndex((x) => x.id === base.id);
      if (i < 0) return;
      const alvo = filtrados[i + direcao];
      if (!alvo) return;
      setPendente(alvo);
      setSegundos(segundosTroca);
    },
    [pendente, atual, filtrados, segundosTroca]
  );

  useEffect(() => {
    if (!pendente) return;
    if (segundos <= 0) {
      escolher(pendente);
      return;
    }
    const t = setTimeout(() => setSegundos((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [pendente, segundos]);

  const navegar = useNavigate();

  // Botão Voltar (controle, navegador ou Alt+←) com vídeo aberto: chegava
  // como navegação de histórico, invisível para o tratamento de teclas —
  // era o pulo direto ao menu. O bloqueador intercepta, fecha o vídeo e
  // devolve o foco ao canal na lista.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation, historyAction }) =>
      historyAction === "POP" &&
      atual !== null &&
      currentLocation.pathname !== nextLocation.pathname
  );

  useEffect(() => {
    if (blocker.state !== "blocked") return;
    blocker.reset(); // fica na seção; o vídeo fechamos nós mesmos
    if (pendente) {
      setPendente(null);
      return;
    }
    if (atual) {
      window.dispatchEvent(
        new CustomEvent(EVENTO_IR_PARA, { detail: "canal-" + atual.id })
      );
      setAtual(null);
      setVarianteId(null);
    }
  }, [blocker.state]);

  // Pedido vindo da busca global ou da Home: quando a lista desta seção
  // estiver em cena, abre o canal pedido pela URL e leva o foco até ele.
  // Espera a seção ter dados (entradas vazias = ainda carregando).
  useEffect(() => {
    if (entradas.length === 0) return;
    const url = consumirPedido();
    if (!url) return;
    const alvo = entradas.find((e) => e.variantes.some((v) => v.url === url));
    if (!alvo) return;
    escolher(alvo);
    window.dispatchEvent(
      new CustomEvent(EVENTO_IR_PARA, { detail: "canal-" + alvo.id })
    );
  }, [entradas]);

  useNavegacao(() => {
    if (imersivo || document.fullscreenElement) {
      sairTelaCheia();
      return true;
    }
    if (pendente) {
      setPendente(null);
      return true;
    }
    if (atual) {
      window.dispatchEvent(
        new CustomEvent(EVENTO_IR_PARA, { detail: "canal-" + atual.id })
      );
      setAtual(null);
      setVarianteId(null);
      return true;
    }
    navigate("/");
    return true;
  });

  // CH+/CH- com diagnóstico na tela: toda tecla mostra um aviso de 3s
  // no canto do vídeo (key e código), para ler na TV sem DevTools.
  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      const k = (e.key || "").toLowerCase();
      const avancar =
        k === "pageup" || k === "channelup" || e.keyCode === 427 || e.code === "PageUp";
      const voltar =
        k === "pagedown" || k === "channeldown" || e.keyCode === 428 || e.code === "PageDown";
      if (e.repeat) return;
      setDebugTecla("tecla: " + (e.key || "?") + " (" + e.keyCode + ")");
      // Vídeo aberto: ←/→ controlam o vídeo. Filme (duração finita): seek
      // ±10s. Ao vivo (sem duração): troca de canal, como o controle de
      // TV faz. Campos de texto não são interceptados (cursor livre).
      useEffect(() => {
        if (!atual) return;
        function aoSeta(e: KeyboardEvent) {
          const esq = e.key === "ArrowLeft";
          const dir = e.key === "ArrowRight";
          if (!esq && !dir) return;
          const alvo = e.target as HTMLElement | null;
          if (alvo && (alvo.tagName === "INPUT" || alvo.tagName === "TEXTAREA")) return;
          const v = videoRef.current;
          if (!v) return;
          e.preventDefault();
          e.stopPropagation();
          if (isFinite(v.duration) && v.duration > 0) {
            const t = v.currentTime + (dir ? 10 : -10);
            v.currentTime = Math.max(0, Math.min(v.duration - 1, t));
            setAvisoSeek(esq ? "⏪ 10s" : "10s ⏩");
            return;
          }
          // Ao vivo: as setas viram CH- / CH+
          navegarCanal(dir ? 1 : -1);
        }
        window.addEventListener("keydown", aoSeta, true);
        return () => window.removeEventListener("keydown", aoSeta, true);
      }, [atual, navegarCanal]);
      if (!avancar && !voltar) return;
      if (!atual && !pendente) return;
      e.preventDefault();
      e.stopPropagation();
      navegarCanal(avancar ? 1 : -1);
    }
    window.addEventListener("keydown", aoTeclar, true);
    return () => window.removeEventListener("keydown", aoTeclar, true);
  }, [atual, pendente, navegarCanal]);

  // O aviso de diagnóstico some sozinho
  useEffect(() => {
    if (!debugTecla) return;
    const t = setTimeout(() => setDebugTecla(""), 3000);
    return () => clearTimeout(t);
  }, [debugTecla]);

  if (canais.length === 0) {
    return (
      <p className="vazio">
        Nenhum item nesta seção. Verifique os nomes dos grupos da sua lista.
      </p>
    );
  }

  const prog = atual ? programaAgora(programasDa(atual), agora) : null;
  const favoritoAtual = variante ? urlsFavoritas.has(variante.url) : false;
  const indicePendente = pendente
    ? filtrados.findIndex((x) => x.id === pendente.id)
    : -1;

  if (imersivo && atual && variante) {
    return (
      <div className="modo-imersivo">
        <Player ref={videoRef} key={variante.id} url={variante.url} />
        <div className="imersivo-info">
          <strong>{atual.nome}</strong>
          <span>{atual.grupo}</span>
        </div>
        {avisoSeek && <div className="aviso-seek">{avisoSeek}</div>}
        <button className="botao imersivo-sair" data-nav onClick={sairTelaCheia}>
          ✕ Sair
        </button>
      </div>
    );
  }

  return (
    <main className="painel-tres">
      <ColunaGrupos
        grupos={grupos}
        totalTodos={entradas.length}
        totalFavoritos={totalFavoritos}
        soFavoritos={soFavoritos}
        grupoAtual={grupoAtual}
        aoVerFavoritos={() => setSoFavoritos(true)}
        aoVerTodos={() => {
          setSoFavoritos(false);
          setGrupo("Todos");
        }}
        aoEscolherGrupo={(nome) => {
          setSoFavoritos(false);
          setGrupo(nome);
        }}
      />

      <ColunaCanais
        itens={filtrados.map((e) => ({
          entrada: e,
          noAr: programaAgora(programasDa(e), agora).atual,
          posicao: posicoes[e.variantes[0]?.url ?? ""] ?? 0,
        }))}
        chaveLista={(soFavoritos ? "F:" : "") + grupoAtual}
        atualId={atual?.id ?? null}
        busca={busca}
        aoDigitarBusca={setBusca}
        agrupar={agrupar}
        ordenar={ordenar}
        modo={modo}
        aoAlternarAgrupar={alternarAgrupar}
        aoAlternarOrdenar={() => setOrdenar((o) => !o)}
        aoTrocarModo={proximoModo}
        aoAbrirSerie={(idSerie) => navegar("/serie/" + idSerie)}
        aoEscolher={escolher}
        textoVazio={soFavoritos ? "Nenhum favorito nesta seção." : "Nada encontrado"}
      />

      <section className="painel coluna-player">
        {atual && variante ? (
          <>
            <div className="area-video" ref={areaRef}>
              <Player
                ref={videoRef}
                key={variante.id}
                url={variante.url}
                aoLegendas={setFaixasLegenda}
                legenda={legendaAtiva}
              />
              {pendente && (
                <OverlayCanal
                  atual={atual}
                  pendente={pendente}
                  segundos={segundos}
                  total={filtrados.length}
                  indice={indicePendente}
                  onConfirmar={() => escolher(pendente)}
                  onCancelar={() => setPendente(null)}
                />
              )}
              {pendente && pendente.variantes[0] && (
                <div className="preload-canal" aria-hidden="true">
                  <Player url={pendente.variantes[0].url} silencioso />
                </div>
              )}
              {avisoSeek && <div className="aviso-seek">{avisoSeek}</div>}
              {debugTecla && <div className="debug-tecla">{debugTecla}</div>}
            </div>
            <div className="titulo-canal">
              <Logo src={atual.logo} nome={atual.nome} tamanho={56} />
              <div className="titulo-dados">
                <h2>{atual.nome}</h2>
                <p>{atual.grupo}</p>
              </div>
              <button
                className="botao botao-play"
                data-nav
                onClick={alternarTocando}
                title={tocando ? "Pausar" : "Continuar"}
              >
                {tocando ? "⏸" : "▶"}
              </button>
              <button
                className="botao botao-play"
                data-nav
                onClick={abrirTelaCheia}
                title="Assistir em tela cheia"
              >
                ⛶
              </button>
              {faixasLegenda > 0 && (
                <button
                  className={"botao botao-play" + (legendaAtiva >= 0 ? " ativo" : "")}
                  data-nav
                  onClick={() =>
                    setLegendaAtiva((l) => (l + 1 >= faixasLegenda ? -1 : l + 1))
                  }
                  title="Legendas"
                >
                  CC{legendaAtiva >= 0 ? " " + (legendaAtiva + 1) : ""}
                </button>
              )}
              <div className="troca-tempo">
                <button
                  className="botao botao-mini"
                  data-nav
                  onClick={() => ajustarTroca(-1)}
                  title="Menos espera ao trocar"
                >
                  −
                </button>
                <span title="Espera antes de trocar de canal">⏱ {segundosTroca}s</span>
                <button
                  className="botao botao-mini"
                  data-nav
                  onClick={() => ajustarTroca(1)}
                  title="Mais espera ao trocar"
                >
                  +
                </button>
              </div>
              <button
                className={"botao botao-favorito" + (favoritoAtual ? " ativo" : "")}
                data-nav
                onClick={() =>
                  alternar({
                    url: variante.url,
                    nome: atual.nome,
                    grupo: atual.grupo,
                    logo: atual.logo,
                  })
                }
              >
                {favoritoAtual ? "★ Favorito" : "☆ Favoritar"}
              </button>
            </div>
            {atual.variantes.length > 1 && (
              <div className="variantes">
                {atual.variantes.map((v, i) => (
                  <button
                    key={v.id}
                    className={"botao" + (v.id === variante.id ? " ativo" : "")}
                    data-nav
                    onClick={() => setVarianteId(v.id)}
                  >
                    {qualidade(v.nome) || "Versão " + (i + 1)}
                  </button>
                ))}
              </div>
            )}
            <BlocoEpg
              prog={prog ?? { atual: null, proximo: null }}
              agora={agora}
              mostrarAviso={Boolean(epg)}
            />
          </>
        ) : (
          <div className="player-vazio">
            <span className="player-vazio-icone">▶</span>
            <strong>Pronto para assistir</strong>
            <p>Selecione um canal na lista ao lado.</p>
          </div>
        )}
      </section>
    </main>
  );
}