import Icone from "./Icone";
import { EH_WEBOS } from "./ambiente";
import BarraReproducao from "./BarraReproducao";
import { useBotaoSairTemporario } from "./useBotaoSairTemporario";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBlocker, useNavigate } from "react-router-dom";
import type { Canal, Entrada, Epg, Tipo } from "./types";
import Player from "./Player";
import Logo from "./Logo";
import ColunaGrupos from "./ColunaGrupos";
import ColunaCanais from "./ColunaCanais";
import BlocoEpg from "./BlocoEpg";
import { useNavegacao } from "./useNavegacao";
import { useFocoEspacial, focarPrimeiro } from "./useFocoEspacial";
import { agruparVariantes } from "./agrupar";
import { epgIdDe, programaAgora } from "./epg";
import { qualidade } from "./texto";
import { useFavoritos } from "./favoritos";
import { pesoFixo } from "./painelUtil";
import type { Modo } from "./painelUtil";
import { EVENTO_IR_PARA } from "./ListaVirtual";
import { consumirPedido } from "./pedidoAbrir";
import { gravarRecente } from "./recentes";
import { posicaoDe, gravarPosicao, usePosicoes } from "./posicoesFilmes";
import { chaveBloqueio, chaveCanal, gravarCanaisBloqueados, lerBloqueados, lerCanaisBloqueados } from "./parental";
import ParentalRapido from "./ParentalRapido";
import type { AlvoParental } from "./ParentalRapido";
import { gravarAoVivo, lerAoVivo } from "./memoriaAoVivo";

interface Props {
  canais: Canal[];
  epg: Epg | null;
  tipo?: Tipo;
  aoVivoCompleto: Canal[];
  aoParentalMudou(): void;
  playlistId: string | null;
}

const EH_TV = import.meta.env.MODE === "firetv" || EH_WEBOS;
const INTERVALO_DUPLO_CLIQUE_MS = 550;
const TEMPO_GUIA_MS = 5000;

const TECLAS_CONTROLE: Record<number, string> = {
  13: "Enter",
  37: "ArrowLeft",
  38: "ArrowUp",
  39: "ArrowRight",
  40: "ArrowDown",
};

export default function Painel({ canais: visiveis, epg, tipo, aoVivoCompleto, aoParentalMudou, playlistId }: Props) {
  const navigate = useNavigate();
  const { favoritos, alternar } = useFavoritos();
  const posicoes = usePosicoes();
  useFocoEspacial();

  const [teatro, setTeatro] = useState(false);
  const aoVivo = tipo === "aovivo";
  const [memoria] = useState(() => lerAoVivo(aoVivo ? playlistId : null));
  const ultimaMemoria = useRef(memoria);
  const retomadaFeita = useRef(false);
  const [grupo, setGrupo] = useState(memoria.grupo);
  const [soFavoritos, setSoFavoritos] = useState(memoria.favoritos);
  const [busca, setBusca] = useState("");
  const [agrupar, setAgrupar] = useState(true);
  const [ordenar, setOrdenar] = useState(false);
  const [modo, setModo] = useState<Modo>(tipo === "aovivo" ? "lista" : "poster");
  const [atual, setAtual] = useState<Entrada | null>(null);
  const [varianteId, setVarianteId] = useState<number | null>(null);
  const [agora, setAgora] = useState(() => Date.now());
  const [imersivo, setImersivo] = useState(false);
  const [guiaAberto, setGuiaAberto] = useState(false);
  const [avisoSeek, setAvisoSeek] = useState("");
  const [faixasLegenda, setFaixasLegenda] = useState(0);
  const [legendaAtiva, setLegendaAtiva] = useState(-1);
  const [liberado, setLiberado] = useState<AlvoParental | null>(null);
  const [modal, setModal] = useState<{ alvo: AlvoParental | null } | null>(null);
  const focoParental = useRef<HTMLElement | null>(null);
  const canais = useMemo(() => {
    if (!liberado) return visiveis;
    const ids = new Set(visiveis.map((c) => c.id));
    const bloqueados = new Set(lerCanaisBloqueados());
    return [...visiveis, ...aoVivoCompleto.filter((c) => {
      if (ids.has(c.id) || c.grupo !== liberado.grupo) return false;
      const chave = chaveCanal(playlistId, c);
      return liberado.tipo === "canal" ? chave === liberado.id : !bloqueados.has(chave);
    })];
  }, [aoVivoCompleto, liberado, playlistId, visiveis]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const telaCheiaRef = useRef<HTMLButtonElement>(null);
  const guiaRef = useRef<HTMLButtonElement>(null);
  const sairRef = useRef<HTMLButtonElement>(null);
  const tempoGuiaRef = useRef<number | undefined>(undefined);
  const telaCheiaAoVivo = imersivo && EH_TV && tipo === "aovivo";
  const telaCheiaFilmeTv = imersivo && EH_TV && tipo === "filmes";
  // O título precisa ficar no mesmo lugar entre os dois cliques do Magic Remote.
  const catalogoAmplo = tipo !== "aovivo" && !atual && !(EH_WEBOS && tipo === "filmes");
  const mostrarSaida = useBotaoSairTemporario(telaCheiaFilmeTv);
  const ultimoCliqueFilme = useRef<{ id: number; instante: number } | null>(null);

  // Relógio para o EPG se atualizar sozinho
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  // No PC, Esc sai do modo teatro
  useEffect(() => {
    if (!teatro) return;
    function aoEsc(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        setTeatro(false);
      }
    }
    window.addEventListener("keydown", aoEsc, true);
    return () => window.removeEventListener("keydown", aoEsc, true);
  }, [teatro]);

  // Começa no filtro selecionado para manter a lista disponível ao entrar.
  useEffect(() => {
    if (aoVivo) return;
    const t = setTimeout(() => {
      const grupoEl = document.querySelector<HTMLElement>(
        ".coluna-grupos .item.ativo"
      );
      if (grupoEl) grupoEl.focus({ preventScroll: true });
      else focarPrimeiro();
    }, 50);
    return () => clearTimeout(t);
  }, [aoVivo]);

  const urlsFavoritas = useMemo(
    () => new Set(favoritos.map((f) => f.url)),
    [favoritos]
  );

  const entradas = useMemo(() => {
    const base = agruparVariantes(canais, agrupar);
    // Escudo contra entradas repetidas (alguns servidores devolvem o
    // mesmo filme mais de uma vez): uma linha por id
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

  const escolher = useCallback((e: Entrada) => {
    // Item aberto entra nos recentes ("Continuar assistindo" da Home)
    const url = e.variantes[0]?.url ?? "";
    if (url) gravarRecente({ url, nome: e.nome, grupo: e.grupo, logo: e.logo });
    setAtual(e);
    setVarianteId(null);
  }, []);

  const fecharParental = useCallback(() => {
    setModal(null);
    requestAnimationFrame(() => {
      const anterior = focoParental.current;
      const botao = anterior?.isConnected ? anterior : document.getElementById("atalho-parental");
      botao?.focus({ preventScroll: true });
    });
  }, []);

  function abrirParental(alvo: AlvoParental | null) {
    focoParental.current = document.activeElement as HTMLElement | null;
    setModal({ alvo });
  }

  function fecharCanalDoBloqueio(item: AlvoParental | null) {
    if (!item || !atual || (item.tipo === "grupo" ? atual.grupo !== item.grupo : chaveCanal(playlistId, atual) !== item.id)) return;
    setAtual(null);
    setVarianteId(null);
  }

  function travarNovamente() {
    fecharCanalDoBloqueio(liberado);
    if (liberado?.tipo === "grupo" && grupo === liberado.grupo) setGrupo("Todos");
    setLiberado(null);
    fecharParental();
  }

  function autorizarParental(item: AlvoParental) {
    if (!modal) return;
    if (modal.alvo) {
      const bloqueados = new Set(lerCanaisBloqueados());
      bloqueados.add(item.id);
      gravarCanaisBloqueados([...bloqueados]);
      fecharCanalDoBloqueio(item);
      aoParentalMudou();
    } else {
      if (liberado?.id !== item.id) fecharCanalDoBloqueio(liberado);
      setLiberado(item);
      setGrupo(item.grupo);
      setSoFavoritos(false);
      setBusca("");
    }
    fecharParental();
  }

  function removerBloqueio(item: AlvoParental) {
    gravarCanaisBloqueados(lerCanaisBloqueados().filter((chave) => chave !== item.id));
    if (liberado?.id === item.id) setLiberado(null);
    aoParentalMudou();
    fecharParental();
  }

  function favoritarCanal(entrada: Entrada) {
    const variante = entrada.variantes.find((v) => urlsFavoritas.has(v.url)) ?? entrada.variantes[0];
    if (variante) alternar({ url: variante.url, nome: entrada.nome, grupo: entrada.grupo, logo: entrada.logo });
  }

  function alternarAgrupar() {
    setAgrupar((a) => !a);
    setAtual(null);
    setVarianteId(null);
  }

  function proximoModo() {
    setModo((m) => (m === "lista" ? "poster" : "lista"));
  }

  const ocultarGuia = useCallback(() => {
    window.clearTimeout(tempoGuiaRef.current);
    if (document.activeElement === guiaRef.current || document.activeElement === sairRef.current) {
      areaRef.current?.focus({ preventScroll: true });
    }
    setGuiaAberto(false);
  }, []);

  const mostrarGuia = useCallback(() => {
    window.clearTimeout(tempoGuiaRef.current);
    setGuiaAberto(true);
    tempoGuiaRef.current = window.setTimeout(ocultarGuia, TEMPO_GUIA_MS);
  }, [ocultarGuia]);

  const abrirTelaCheia = useCallback(async () => {
    // O guia precisa ficar por cima do mesmo vídeo que já está tocando.
    if (EH_TV && tipo === "aovivo") {
      setImersivo(true);
      mostrarGuia();
      return;
    }
    // Na TV, mantém o vídeo no app para receber as teclas do controle.
    if (EH_TV && tipo === "filmes") {
      setImersivo(true);
      return;
    }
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
  }, [mostrarGuia, tipo]);

  const sairTelaCheia = useCallback(async () => {
    ocultarGuia();
    setImersivo(false);
    if (aoVivo && atual && filtrados.some((e) => e.id === atual.id)) {
      requestAnimationFrame(() => window.dispatchEvent(new CustomEvent(EVENTO_IR_PARA, { detail: "canal-" + atual.id })));
    } else {
      telaCheiaRef.current?.focus({ preventScroll: true });
    }
    if (!document.fullscreenElement) return;
    try {
      await document.exitFullscreen();
    } catch {
      // ignora
    }
  }, [aoVivo, atual, filtrados, ocultarGuia]);

  // No PC, Escape pode sair pelo navegador, sem passar pelo botão do app.
  useEffect(() => {
    if (!aoVivo || EH_TV) return;
    function mudouTelaCheia() {
      if (!document.fullscreenElement && atual && filtrados.some((e) => e.id === atual.id)) {
        window.dispatchEvent(new CustomEvent(EVENTO_IR_PARA, { detail: "canal-" + atual.id }));
      }
    }
    document.addEventListener("fullscreenchange", mudouTelaCheia);
    return () => document.removeEventListener("fullscreenchange", mudouTelaCheia);
  }, [aoVivo, atual, filtrados]);

  const voltarDaTelaCheia = useCallback(() => {
    if (guiaAberto) {
      ocultarGuia();
      return true;
    }
    if (!imersivo && !document.fullscreenElement) return false;
    void sairTelaCheia();
    setTeatro(false);
    return true;
  }, [guiaAberto, imersivo, ocultarGuia, sairTelaCheia]);

  useEffect(() => {
    if (!telaCheiaAoVivo) return;
    areaRef.current?.focus({ preventScroll: true });

    function aoCursor(evento: Event) {
      if ((evento as CustomEvent<{ visibility: boolean }>).detail?.visibility) mostrarGuia();
    }

    document.addEventListener("cursorStateChange", aoCursor);
    window.addEventListener("mousemove", mostrarGuia, { passive: true });
    return () => {
      window.clearTimeout(tempoGuiaRef.current);
      document.removeEventListener("cursorStateChange", aoCursor);
      window.removeEventListener("mousemove", mostrarGuia);
    };
  }, [mostrarGuia, telaCheiaAoVivo]);

  useEffect(() => {
    if (!telaCheiaAoVivo || !atual) return;
    const indice = filtrados.findIndex((canal) => canal.id === atual.id);

    function aoControle(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const tecla = TECLAS_CONTROLE[e.keyCode] ?? e.key;
      switch (tecla) {
        case "ArrowUp":
        case "ArrowDown": {
          if (!e.repeat) {
            mostrarGuia();
            if (indice >= 0 && filtrados.length > 1) {
              const passo = tecla === "ArrowUp" ? -1 : 1;
              const destino = (indice + passo + filtrados.length) % filtrados.length;
              escolher(filtrados[destino]);
            }
          }
          break;
        }
        case "ArrowLeft":
        case "ArrowRight": {
          const botao = tecla === "ArrowLeft" ? guiaRef : sairRef;
          mostrarGuia();
          requestAnimationFrame(() => botao.current?.focus({ preventScroll: true }));
          break;
        }
        case "Enter":
          if (!e.repeat) {
            if (document.activeElement === sairRef.current) void sairTelaCheia();
            else if (guiaAberto) ocultarGuia();
            else mostrarGuia();
          }
          break;
        default:
          return;
      }
      e.preventDefault();
      e.stopPropagation();
    }

    window.addEventListener("keydown", aoControle, true);
    return () => window.removeEventListener("keydown", aoControle, true);
  }, [atual, escolher, filtrados, guiaAberto, mostrarGuia, ocultarGuia, sairTelaCheia, telaCheiaAoVivo]);

  // O aviso de seek desaparece sozinho
  useEffect(() => {
    if (!avisoSeek) return;
    const t = setTimeout(() => setAvisoSeek(""), 900);
    return () => clearTimeout(t);
  }, [avisoSeek]);

  // Fora da tela cheia, as setas navegam entre os controles do filme.
  useEffect(() => {
    if (!atual || tipo !== "filmes" || modal) return;
    function aoSeta(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const tecla = TECLAS_CONTROLE[e.keyCode] ?? e.key;
      const esq = tecla === "ArrowLeft";
      const dir = tecla === "ArrowRight";
      if (!esq && !dir) return;
      const alvo = e.target as HTMLElement | null;
      if (alvo?.matches("input:not([data-barra-reproducao]), textarea")) return;
      const v = videoRef.current;
      if (!v || !isFinite(v.duration) || v.duration <= 0) return;
      const fullscreen = document.fullscreenElement;
      if (!imersivo && !fullscreen?.contains(v)) return;
      e.preventDefault();
      e.stopPropagation();
      const ponto = v.currentTime + (dir ? 10 : -10);
      v.currentTime = Math.max(0, Math.min(v.duration - 1, ponto));
      setAvisoSeek(esq ? "⏪ 10s" : "10s ⏩");
    }
    window.addEventListener("keydown", aoSeta, true);
    return () => window.removeEventListener("keydown", aoSeta, true);
  }, [atual, imersivo, modal, tipo]);

  useEffect(() => {
    if (telaCheiaFilmeTv) sairRef.current?.focus({ preventScroll: true });
  }, [telaCheiaFilmeTv]);

  // Botão Voltar (controle, navegador ou Alt+←) com vídeo aberto: chegava
  // como navegação de histórico, invisível para o tratamento de teclas —
  // era o pulo direto ao menu. O bloqueador intercepta, fecha o vídeo e
  // devolve o foco ao canal na lista.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation, historyAction }) =>
      historyAction === "POP" &&
      (atual !== null || modal !== null) &&
      currentLocation.pathname !== nextLocation.pathname
  );

  useEffect(() => {
    if (blocker.state !== "blocked") return;
    blocker.reset(); // fica na seção; o vídeo fechamos nós mesmos
    if (modal) {
      fecharParental();
      return;
    }
    if (voltarDaTelaCheia()) return;
    if (atual) {
      window.dispatchEvent(
        new CustomEvent(EVENTO_IR_PARA, { detail: "canal-" + atual.id })
      );
      setAtual(null);
      setTeatro(false);
      setVarianteId(null);
    }
  }, [atual, blocker, fecharParental, modal, voltarDaTelaCheia]);

  // Pedido vindo da busca global ou da Home: quando a lista desta seção
  // estiver em cena, abre o canal pedido pela URL e leva o foco até ele.
  // Espera a seção ter dados (entradas vazias = ainda carregando).
  useEffect(() => {
    if (aoVivo ? aoVivoCompleto.length === 0 : entradas.length === 0) return;
    const url = consumirPedido();
    const pedido = url ? entradas.find((e) => e.variantes.some((v) => v.url === url)) : null;
    const primeiraVez = aoVivo && !retomadaFeita.current;
    if (!pedido && !primeiraVez) return;
    retomadaFeita.current = true;
    const alvo = pedido ?? entradas.find((e) => chaveCanal(playlistId, e) === memoria.canal);
    const estaNaLista = alvo && filtrados.some((e) => e.id === alvo.id);
    if (alvo) {
      escolher(alvo);
      if (pedido && !estaNaLista && aoVivo) {
        setGrupo(alvo.grupo);
        setSoFavoritos(false);
        setBusca("");
      }
    }
    if (alvo && (pedido || estaNaLista)) {
      requestAnimationFrame(() => window.dispatchEvent(new CustomEvent(EVENTO_IR_PARA, { detail: "canal-" + alvo.id })));
    } else if (document.activeElement === document.body) {
      document.querySelector<HTMLElement>(".coluna-grupos .item.ativo")?.focus({ preventScroll: true });
    }
  }, [aoVivo, aoVivoCompleto, entradas, escolher, filtrados, memoria, playlistId]);

  useEffect(() => {
    if (!aoVivo || !retomadaFeita.current) return;
    const dados = ultimaMemoria.current;
    const grupoVisivel = grupo === "Todos" || visiveis.some((c) => c.grupo === grupo);
    const canalVisivel = atual && visiveis.some((c) => c.id === atual.id);
    const nova = {
      grupo: grupoVisivel ? grupo : dados.grupo,
      favoritos: grupoVisivel ? soFavoritos : dados.favoritos,
      canal: canalVisivel ? chaveCanal(playlistId, atual) : dados.canal,
    };
    if (nova.grupo === dados.grupo && nova.favoritos === dados.favoritos && nova.canal === dados.canal) return;
    ultimaMemoria.current = nova;
    gravarAoVivo(playlistId, nova);
  }, [aoVivo, aoVivoCompleto, atual, grupo, playlistId, soFavoritos, visiveis]);

  useNavegacao(() => {
    if (modal) {
      fecharParental();
      return true;
    }
    if (voltarDaTelaCheia()) return true;
    if (teatro) {
      setTeatro(false);
      return true;
    }
    if (atual) {
      window.dispatchEvent(
        new CustomEvent(EVENTO_IR_PARA, { detail: "canal-" + atual.id })
      );
      setAtual(null);
      setTeatro(false);
      setVarianteId(null);
      return true;
    }
    navigate("/");
    return true;
  });

  if (canais.length === 0 && !aoVivo) {
    return (
      <p className="vazio">
        Nenhum item nesta seção. Verifique os nomes dos grupos da sua lista.
      </p>
    );
  }

  const prog = atual ? programaAgora(programasDa(atual), agora) : null;
  const favoritoAtual = variante ? urlsFavoritas.has(variante.url) : false;
  const opcoesParentais = new Map<string, AlvoParental>();
  if (modal && modal.alvo === null) {
    const grupos = new Set(lerBloqueados());
    const bloqueados = new Set(lerCanaisBloqueados());
    for (const c of aoVivoCompleto) {
      const grupoId = chaveBloqueio("aovivo", c.grupo);
      const canalId = chaveCanal(playlistId, c);
      if (grupos.has(grupoId)) opcoesParentais.set(grupoId, { tipo: "grupo", id: grupoId, nome: c.grupo, grupo: c.grupo });
      if (bloqueados.has(canalId) && !grupos.has(grupoId)) {
        opcoesParentais.set(canalId, { tipo: "canal", id: canalId, nome: c.nome, grupo: c.grupo });
      }
    }
  }

  if (imersivo && !telaCheiaAoVivo && !telaCheiaFilmeTv && atual && variante) {
    return (
      <div className="modo-imersivo">
        <Player ref={videoRef} key={variante.id} url={variante.url} aoVivo={tipo === "aovivo"} />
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
    <main className={"painel-tres" + (catalogoAmplo ? " sem-previa" : "") + (teatro ? " teatro" : "") + (EH_TV ? " painel-tv" : "")}>
      <ColunaGrupos
        grupos={grupos}
        totalTodos={entradas.length}
        totalFavoritos={totalFavoritos}
        soFavoritos={soFavoritos}
        grupoAtual={grupoAtual}
        aoAbrirParental={aoVivo ? () => abrirParental(null) : undefined}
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
        aoAbrirSerie={(idSerie) => navigate("/serie/" + idSerie)}
        aoEscolher={(entrada, cliques) => {
          if (tipo === "filmes" && EH_WEBOS) {
            const anterior = ultimoCliqueFilme.current;
            const instante = performance.now();
            if (atual?.id === entrada.id && (cliques === 2 ||
              (anterior?.id === entrada.id && instante - anterior.instante <= INTERVALO_DUPLO_CLIQUE_MS))) {
              ultimoCliqueFilme.current = null;
              void abrirTelaCheia();
              return;
            }
            ultimoCliqueFilme.current = { id: entrada.id, instante };
          }
          if (aoVivo && atual?.id === entrada.id && (EH_TV || cliques === 2)) void abrirTelaCheia();
          else {
            escolher(entrada);
            if (catalogoAmplo && modo === "poster") {
              window.dispatchEvent(new CustomEvent(EVENTO_IR_PARA, { detail: "canal-" + entrada.id }));
            }
          }
        }}
        tv={EH_TV}
        favoritoSoPonteiro={EH_WEBOS && !aoVivo}
        catalogoAmplo={catalogoAmplo}
        aoFavoritar={favoritarCanal}
        aoCadeado={aoVivo ? (entrada) => {
          const id = chaveCanal(playlistId, entrada);
          if (liberado?.id === id) {
            focoParental.current = document.activeElement as HTMLElement | null;
            travarNovamente();
          } else abrirParental({ tipo: "canal", id, nome: entrada.nome, grupo: entrada.grupo });
        } : undefined}
        estaLiberado={aoVivo ? (entrada) => liberado?.id === chaveCanal(playlistId, entrada) : undefined}
        textoVazio={soFavoritos ? "Nenhum favorito nesta seção." : "Nada encontrado"}
      />

      <section className="painel coluna-player" data-nav-coluna="player">
        {atual && variante ? (
          <>
            <div
              className={"area-video" + (telaCheiaAoVivo || telaCheiaFilmeTv ? " modo-imersivo" : "")}
              data-nav-modal={telaCheiaFilmeTv ? "" : undefined}
              ref={areaRef}
              tabIndex={telaCheiaAoVivo ? -1 : undefined}
            >
              <Player
                ref={videoRef}
                key={variante.id}
                url={variante.url}
                aoVivo={tipo === "aovivo"}
                aoLegendas={setFaixasLegenda}
                legenda={legendaAtiva}
              />
              {avisoSeek && <div className={"aviso-seek" + (EH_WEBOS && telaCheiaFilmeTv ? " acima-da-barra" : "")}>{avisoSeek}</div>}
              {EH_WEBOS && telaCheiaFilmeTv && (
                <BarraReproducao
                  video={videoRef.current}
                  visivel={mostrarSaida}
                  devolverFoco={() => sairRef.current?.focus({ preventScroll: true })}
                />
              )}
              {telaCheiaFilmeTv && (
                <button className="botao imersivo-sair" data-oculto={!mostrarSaida}
                  ref={sairRef} data-nav onClick={sairTelaCheia}>
                  Sair da tela cheia
                </button>
              )}
              {telaCheiaAoVivo && guiaAberto && prog && (
                <section className="imersivo-epg" aria-label="Guia do canal">
                  <div className="imersivo-epg-topo">
                    <strong>{atual.nome}</strong>
                    {filtrados.length > 1 && <span>↑/↓ Trocar canal</span>}
                    <div className="imersivo-controles">
                      <button className="botao" ref={guiaRef} onClick={ocultarGuia}>
                        Ocultar guia
                      </button>
                      <button className="botao" ref={sairRef} onClick={sairTelaCheia}>
                        Sair da tela cheia
                      </button>
                    </div>
                  </div>
                  <BlocoEpg prog={prog} agora={agora} mostrarAviso />
                </section>
              )}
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
                ref={telaCheiaRef}
                data-nav
                onClick={abrirTelaCheia}
                title="Assistir em tela cheia"
              >
                <Icone nome="expandir" />
              </button>
              {!EH_TV && (
                <button
                  className={"botao botao-play" + (teatro ? " ativo" : "")}
                  data-nav
                  onClick={() => setTeatro((t) => !t)}
                  title="Modo teatro"
                >
                  ▭
                </button>
              )}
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
              <button
                className={"botao botao-favorito" + (favoritoAtual ? " ativo" : "")}
                data-nav={EH_WEBOS && !aoVivo ? undefined : ""}
                tabIndex={EH_WEBOS && !aoVivo ? -1 : undefined}
                onMouseDown={(evento) => { if (EH_WEBOS && !aoVivo) evento.preventDefault(); }}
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
            {aoVivo && (
              <BlocoEpg
                prog={prog ?? { atual: null, proximo: null }}
                agora={agora}
                mostrarAviso={Boolean(epg)}
              />
            )}
          </>
        ) : (
          <div className="player-vazio">
            <span className="player-vazio-icone">▶</span>
            <strong>Pronto para assistir</strong>
            <p>Escolha um canal para ver a programação.</p>
          </div>
        )}
      </section>
      {modal && (
        <ParentalRapido
          alvo={modal.alvo}
          bloqueados={[...opcoesParentais.values()]}
          liberado={liberado}
          aoAutorizar={autorizarParental}
          aoRemoverBloqueio={removerBloqueio}
          aoTravar={travarNovamente}
          aoFechar={fecharParental}
          aoConfigurar={() => navigate("/parental")}
        />
      )}
    </main>
  );
}
