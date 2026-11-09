import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import Hls from "hls.js";
import mpegts from "mpegts.js";

interface Props {
  url: string;
}

const ehMpegTs = (url: string) => /\.ts(\?|$)/i.test(url);

// Quantas vezes tentar recuperar um stream HLS antes de mostrar o erro
const MAX_TENTATIVAS = 3;

const Player = forwardRef<HTMLVideoElement, Props>(function Player({ url }, refExterno) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [erro, setErro] = useState("");

  // Expõe o <video> real para quem usa o ref (tela cheia)
  useImperativeHandle(refExterno, () => videoRef.current as HTMLVideoElement, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    // "cancelado" vira true quando o canal troca ou o componente sai da tela.
    // Assim, respostas de um stream antigo são ignoradas.
    let cancelado = false;
    let hls: Hls | null = null;
    let ts: mpegts.Player | null = null;
    let tentativas = 0;

    setErro("");

    const aoFalhar = () =>
      setErro("O vídeo não pôde ser carregado (código " + (video.error?.code ?? "?") + ").");
    video.addEventListener("error", aoFalhar);

    if (ehMpegTs(url)) {
      if (mpegts.getFeatureList().mseLivePlayback) {
        ts = mpegts.createPlayer(
          { type: "mpegts", isLive: true, url },
          {
            enableWorker: false,
            enableStashBuffer: true,
            stashInitialSize: 256 * 1024,
            liveBufferLatencyChasing: false,
            // Descarta o começo do buffer já assistido, para não crescer sem limite
            autoCleanupSourceBuffer: true,
            autoCleanupMaxBackwardDuration: 30,
            autoCleanupMinBackwardDuration: 15,
          }
        );
        ts.on(mpegts.Events.ERROR, (tipo: string, detalhe: string) => {
          if (!cancelado) setErro(`Falha no stream: ${tipo} / ${detalhe}`);
        });
        ts.attachMediaElement(video);
        ts.load();
      } else {
        setErro("Este navegador não suporta MPEG-TS.");
      }
    } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = url;
    } else if (Hls.isSupported()) {
      hls = new Hls({
        enableWorker: false,
        lowLatencyMode: false,
        // Buffers pequenos: economizam memória da TV
        maxBufferLength: 20,
        maxMaxBufferLength: 40,
        maxBufferSize: 30 * 1000 * 1000,
        backBufferLength: 10,
      });

      hls.on(Hls.Events.ERROR, (_evento, dados) => {
        if (cancelado || !dados.fatal || !hls) return;

        // Oscilação de rede ou de decodificação: tenta de novo antes de desistir
        const recuperavel =
          dados.type === Hls.ErrorTypes.NETWORK_ERROR ||
          dados.type === Hls.ErrorTypes.MEDIA_ERROR;

        if (recuperavel && tentativas < MAX_TENTATIVAS) {
          tentativas += 1;
          if (dados.type === Hls.ErrorTypes.NETWORK_ERROR) hls.startLoad();
          else hls.recoverMediaError();
          return;
        }

        setErro(`Falha no stream: ${dados.type} / ${dados.details}`);
      });

      hls.loadSource(url);
      hls.attachMedia(video);
    } else {
      setErro("Este navegador não suporta HLS.");
    }

    video.play().catch(() => {});

    return () => {
      cancelado = true;
      video.removeEventListener("error", aoFalhar);
      ts?.destroy();
      hls?.destroy();
      video.removeAttribute("src");
      video.load();
    };
  }, [url]);

  // Séries ainda não abrem por episódios: o detalhe chega na Fase 2
  if (url.startsWith("xtream-series:")) {
    return (
      <p className="vazio">
        Temporadas e episódios chegam na Fase 2. Por enquanto, só o catálogo.
      </p>
    );
  }

  return (
    <>
      <video ref={videoRef} className="video" controls autoPlay playsInline />
      {erro && <p className="erro-player">{erro}</p>}
    </>
  );
});

export default Player;