import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import Hls from "hls.js";

interface Props {
  url: string;
  // Pré-carregamento do canal seguinte: mudo, toca escondido
  silencioso?: boolean;
  // Avisa quantas faixas de legenda o stream tem (0 = nenhuma)
  aoLegendas?: (total: number) => void;
  // Escolhe a faixa de legenda (-1 = desligada)
  legenda?: number;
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
};

const MAX_TENTATIVAS = 5;

// Só playlists HLS vão pelo hls.js. Tudo o que não termina em .m3u8
// é stream (TS cru, mp4, mkv…) e vai DIRETO ao <video>: o navegador
// da TV toca nativamente — era assim que os canais ao vivo funcionavam.
const EH_HLS = /\.m3u8($|\?)/i;

const Player = forwardRef<HTMLVideoElement, Props>(function Player(
  { url, silencioso, aoLegendas, legenda },
  refExterno
) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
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
    let tentativas = 0;       // recriações completas da conexão
    let recuperacoesRede = 0; // retomadas sem destruir a sessão
    let recuperacoesMedia = 0;
    let tocouAlgumaVez = false;
    let tentouNativo = false; // fallback nativo: uma única vez
    let timer: ReturnType<typeof setTimeout> | null = null;

    const destruirHls = () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };

    const tocar = () => {
      if (!silencioso) el.play().catch(() => {});
    };

    // O vídeo voltou a tocar: tira o aviso, zera as contagens
    const aoTocando = () => {
      if (morto) return;
      tocouAlgumaVez = true;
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
      if (morto) return;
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
        if (morto) return;
        destruirHls();
        el.removeAttribute("src");
        conectar();
      }, espera);
    };

    // Stream direto no <video> (TS cru, mp4, mkv…) — o caminho nativo
    const conectarNativo = () => {
      destruirHls();
      el.addEventListener("loadedmetadata", aoMetaNativo);
      el.src = url;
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
    // (com hls.js ativo, quem trata os erros é o próprio hls)
    const aoErroVideo = () => {
      if (morto || hlsRef.current) return;
      reconectar("formato não suportado");
    };

    const conectar = () => {
      if (morto) return;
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
      destruirHls();
      el.removeEventListener("loadedmetadata", aoMetaNativo);
      el.removeEventListener("playing", aoTocando);
      el.removeEventListener("error", aoErroVideo);
      el.removeAttribute("src");
    };
  }, [url]);

  // Aplica a faixa de legenda escolhida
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