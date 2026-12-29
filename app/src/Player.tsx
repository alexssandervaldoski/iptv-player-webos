import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import Hls from "hls.js";
import type { LoaderCallbacks, LoaderConfiguration, LoaderContext } from "hls.js";
import type mpegts from "mpegts.js";
import { enderecoPc, USA_SERVIDOR_PC } from "./enderecoPc";

interface Props {
  url: string;
  aoVivo?: boolean;
  // Pré-carregamento do canal seguinte: mudo, toca escondido
  silencioso?: boolean;
  // Avisa quantas faixas de legenda o stream tem (0 = nenhuma)
  aoLegendas?: (total: number) => void;
  // Escolha a faixa de legenda (-1 = desligada)
  legenda?: number;
}

const EH_HLS = /\.m3u8(?:$|[?#])/i;
const EH_TS = /\.ts(?:$|[?#])/i;
const EH_ARQUIVO = /\.(mp4|webm|ogg|mov|mkv|avi|m4v)(?:$|[?#])/i;

// hls.js usa a URL da resposta como base para playlists e segmentos relativos.
// Preserve o endereço final do provedor mesmo quando a requisição passa pelo PC.
class CarregadorHlsPc extends Hls.DefaultConfig.loader {
  load(contexto: LoaderContext, config: LoaderConfiguration, callbacks: LoaderCallbacks<LoaderContext>) {
    super.load(contexto, config, {
      ...callbacks,
      onSuccess(resposta, stats, ctx, rede) {
        const endereco = rede instanceof XMLHttpRequest
          ? rede.getResponseHeader("X-CineBeco-URL-Final")
          : null;
        callbacks.onSuccess(endereco ? { ...resposta, url: endereco } : resposta, stats, ctx, rede);
      },
    });
  }
}

// Configuração afinada para TVs: buffer moderado (memória limitada),
// timeouts generosos (Wi-Fi) e mais retentativas por fragmento.
const CONFIG_HLS = {
  enableWorker: true,
  lowLatencyMode: false,
  backBufferLength: 20,
  maxBufferLength: 24,
  maxMaxBufferLength: 60,
  maxBufferSize: 24 * 1000 * 1000,
  liveSyncDurationCount: 4,
  manifestLoadingTimeOut: 15000,
  manifestLoadingMaxRetry: 3,
  manifestLoadingRetryDelay: 800,
  levelLoadingTimeOut: 15000,
  levelLoadingMaxRetry: 4,
  fragLoadingTimeOut: 30000,
  fragLoadingMaxRetry: 8,
  fragLoadingRetryDelay: 800,
  ...(USA_SERVIDOR_PC && {
    loader: CarregadorHlsPc,
    xhrSetup(xhr: XMLHttpRequest, url: string) {
      xhr.open("GET", enderecoPc(url), true);
    },
  }),
};

const MAX_TENTATIVAS = 5;

const Player = forwardRef<HTMLVideoElement, Props>(function Player(
  { url, aoVivo = false, silencioso, aoLegendas, legenda },
  refExterno
) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const mpegtsRef = useRef<ReturnType<typeof mpegts.createPlayer> | null>(null);
  // "pronto" = tocando ou aguardando (nada aparece na tela)
  const [estado, setEstado] = useState<"pronto" | "reconectando" | "erro">("pronto");
  const [tentativa, setTentativa] = useState(0);
  const [detalhe, setDetalhe] = useState("");

  // O Painel controla o vídeo pelo ref externo
  useImperativeHandle(refExterno, () => videoRef.current as HTMLVideoElement);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    let morto = false;
    let tentativas = 0; // recriações completas da conexão
    let recuperacoesRede = 0; // retomadas sem destruir a sessão
    let recuperacoesMedia = 0;
    let tocouAlgumaVez = false;
    let tentouNativo = false; // fallback nativo: uma única vez
    let timer: ReturnType<typeof setTimeout> | null = null;

    const destruirMotores = () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      if (mpegtsRef.current) {
        mpegtsRef.current.destroy();
        mpegtsRef.current = null;
      }
    };

    const tocar = () => {
      if (!silencioso) el.play().catch(() => {});
    };

    // O vídeo voltou a tocar: tira o aviso, zera as contagens
    const aoTocando = () => {
      if (morto) return;
      tocouAlgumaVez = true;
      if (timer !== null) clearTimeout(timer);
      timer = null;
      setEstado("pronto");
      setDetalhe("");
      recuperacoesRede = 0;
      recuperacoesMedia = 0;
    };

    // Encerra sem mais tentativas, mostrando o motivo
    const finalizar = (motivo: string) => {
      if (morto) return;
      setDetalhe(motivo);
      setEstado("erro");
    };

    // Mão na roda: destrói tudo e refaz a conexão do zero
    const reconectar = (motivo: string) => {
      if (morto || timer !== null) return;
      if (tentativas >= MAX_TENTATIVAS) {
        finalizar(motivo);
        return;
      }
      tentativas += 1;
      setTentativa(tentativas);
      setDetalhe(motivo);
      setEstado("reconectando");
      const espera = Math.min(8000, 500 * tentativas * tentativas);
      timer = setTimeout(() => {
        timer = null;
        if (morto) return;
        el.removeAttribute("src");
        conectar();
      }, espera);
    };

    const conectarNativo = () => {
      destruirMotores();
      el.addEventListener("loadedmetadata", aoMetaNativo);
      el.src = EH_HLS.test(url) ? url : enderecoPc(url);
      el.load();
      if (!silencioso) el.play().catch(() => {});
    };

    // Metadados chegaram no modo nativo: anuncia legendas
    const aoMetaNativo = () => {
      if (morto) return;
      setEstado("pronto");
      const faixas = Array.from(el.textTracks).filter(
        (t) => t.kind === "subtitles" || t.kind === "captions"
      ).length;
      aoLegendas?.(faixas);
    };

    // Erro do elemento de vídeo: só importa no modo nativo
    // (com hls.js/mpegts ativos, quem trata os erros é o motor)
    const aoErroVideo = () => {
      if (morto || hlsRef.current || mpegtsRef.current) return;
      reconectar("formato não suportado");
    };

    const conectar = () => {
      if (morto) return;
      destruirMotores();
      if (Hls.isSupported() && EH_HLS.test(url)) {
        const hls = new Hls(CONFIG_HLS);
        hlsRef.current = hls;

        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (morto) return;
          setEstado("pronto");
          aoLegendas?.(hls.subtitleTracks?.length ?? 0);
          hls.subtitleTrack = legenda ?? -1;
          tocar();
        });
        hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, (_e, d) => {
          if (morto) return;
          aoLegendas?.(d.subtitleTracks?.length ?? 0);
        });
        hls.on(Hls.Events.ERROR, (_e, data) => {
          if (morto || !data.fatal) return;

          // Diagnóstico: cada erro fatal fica no console
          const codigo = (data as unknown as { response?: { code?: number } })
            .response?.code;
          console.warn(
            "[Player] erro fatal:",
            data.type,
            data.details,
            codigo ?? ""
          );

          if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            if (recuperacoesMedia < 2) {
              recuperacoesMedia += 1;
              hls.recoverMediaError();
              tocar();
              return;
            }
            reconectar(String(data.details));
            return;
          }

          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            // Primeiro carregamento: nada tocou ainda. Retentativa em
            // loop aqui é o "preso para sempre" — um único fallback
            // nativo cobre playlists mal anunciadas e streams crus.
            if (!tocouAlgumaVez && !tentouNativo) {
              tentouNativo = true;
              setDetalhe(String(data.details));
              setEstado("reconectando");
              conectarNativo();
              return;
            }
            // Meio do vídeo (queda de rede): retoma sem destruir a sessão
            if (tocouAlgumaVez && recuperacoesRede < 3) {
              recuperacoesRede += 1;
              setDetalhe(String(data.details));
              setEstado("reconectando");
              hls.startLoad();
              return;
            }
            reconectar(String(data.details));
            return;
          }

          reconectar(String(data.details));
        });
        hls.attachMedia(el);
        hls.loadSource(url);
      } else if (
        (import.meta.env.DEV || import.meta.env.MODE === "pc" || import.meta.env.MODE === "firetv") &&
        USA_SERVIDOR_PC &&
        !EH_HLS.test(url) &&
        (EH_TS.test(url) || (aoVivo && !EH_ARQUIVO.test(url))) &&
        el.canPlayType("video/mp2t") === ""
      ) {
        // A TV toca TS no próprio <video>. O PC carrega o motor sob demanda.
        import("mpegts.js").then(({ default: motorTs }) => {
          if (morto) return;
          if (!motorTs.getFeatureList().mseLivePlayback) {
            conectarNativo();
            return;
          }
          const motor = motorTs.createPlayer(
            { type: "mpegts", isLive: aoVivo, url: enderecoPc(url) },
            { enableStashBuffer: aoVivo, liveBufferLatencyChasing: false }
          );
          mpegtsRef.current = motor;
          motor.on(motorTs.Events.ERROR, (_tipo, motivo) => reconectar(String(motivo)));
          motor.attachMediaElement(el);
          motor.load();
          tocar();
        }).catch(() => {
          if (!morto) conectarNativo();
        });
      } else {
        conectarNativo();
      }
    };

    // Ouvintes permanentes do vídeo: registrados UMA vez aqui, para
    // não se multiplicarem quando a conexão é refeita
    el.addEventListener("playing", aoTocando);
    el.addEventListener("error", aoErroVideo);

    conectar();

    return () => {
      morto = true;
      if (timer) clearTimeout(timer);
      destruirMotores();
      el.removeEventListener("loadedmetadata", aoMetaNativo);
      el.removeEventListener("playing", aoTocando);
      el.removeEventListener("error", aoErroVideo);
      el.removeAttribute("src");
    };
  }, [url, aoVivo]);

  // Aplica a faixa de legenda escolhida (CC preservado)
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const leg = legenda ?? -1;
    if (hlsRef.current) {
      hlsRef.current.subtitleTrack = leg;
      return;
    }
    for (let i = 0; i < v.textTracks.length; i++) {
      const t = v.textTracks[i];
      const ehLegenda = t.kind === "subtitles" || t.kind === "captions";
      t.mode = ehLegenda && i === leg ? "showing" : "disabled";
    }
  }, [legenda]);

  return (
    <>
      <video
        ref={videoRef}
        className="video"
        autoPlay={!!silencioso}
        muted={!!silencioso}
        playsInline
      />
      {estado === "reconectando" && (
        <div className="player-status">
          ⟳ Reconectando{tentativa > 0 ? ` (${tentativa}/${MAX_TENTATIVAS})` : ""}
          {detalhe ? " — " + detalhe : ""}…
        </div>
      )}
      {estado === "erro" && (
        <div className="player-status player-status-erro">
          ✕ Não foi possível conectar{detalhe ? " (" + detalhe + ")" : ""}. Volte
          e tente de novo.
        </div>
      )}
    </>
  );
});

export default Player;
