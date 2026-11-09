import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import Hls from "hls.js";
import mpegts from "mpegts.js";

interface Props {
  url: string;
}

const ehMpegTs = (url: string) => /\.ts(\?|$)/i.test(url);

// Arquivo de vídeo direto (filme/VOD progressivo: .mp4, .mkv, .avi ...)
const ehArquivoDireto = (url: string) =>
  /\.(mp4|m4v|mkv|avi|mov|webm|flv|ogv)(\?|$)/i.test(url);

// Filme = arquivo direto ou caminho /movie/ da API Xtream. Canais ao vivo
// (mpegts, m3u8, get.php) são transmissão: não ganham posição nem retomada
const ehFilme = (url: string) =>
  ehArquivoDireto(url) || /\/movie\//i.test(url);

// Chave da posição salva deste filme (em segundos)
const chaveDe = (url: string) => "cinebeco:filme:" + url;

// Extensões alternativas para filmes do Xtream quando o arquivo direto
// falha: o painel pode servir o arquivo real sob outra extensão, ou
// transcodar o VOD para HLS
const EXTENSOES_ALTERNATIVAS = ["mp4", "m3u8"];

function extensaoDe(url: string): string {
  const m = /\.([a-z0-9]+)(\?|$)/i.exec(url);
  return m ? m[1].toLowerCase() : "";
}

// Troca a extensão no fim do caminho, preservando a query (?) se houver
function urlComExtensao(url: string, ext: string): string {
  return url.replace(/\.[a-z0-9]+(\?|$)/i, "." + ext + "$1");
}

// Quantas vezes tentar recuperar um stream HLS antes de mostrar o erro
const MAX_TENTATIVAS = 3;
// Quantas esperas (em eventos) a retomada tenta o salto antes de desistir
const TENTATIVAS_RETOMADA = 3;

const Player = forwardRef<HTMLVideoElement, Props>(function Player({ url }, refExterno) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [erro, setErro] = useState("");

  // Tentativa atual: a url base e o índice da extensão alternativa em
  // teste. Mudou o filme, o índice ignora-se sozinho (tentativa.url !== url)
  const [tentativa, setTentativa] = useState({ url, indice: 0 });

  // ===== Extensão alternativa em teste: calculado NO NÍVEL DO COMPONENTE,
  // para valer dentro do efeito E na lista de dependências dele.
  // (Declarado dentro do efeito, o nome não existia fora — era a causa do
  // "Cannot find name 'urlEfetiva'".) =====
  // A extensão alternativa só existe para filmes da API Xtream
  const podeTentarFallback = ehFilme(url) && /\/movie\//i.test(url);
  const extAlt =
    tentativa.url === url && tentativa.indice > 0
      ? EXTENSOES_ALTERNATIVAS[tentativa.indice - 1]
      : "";
  const urlEfetiva = extAlt ? urlComExtensao(url, extAlt) : url;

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

    const filme = ehFilme(url);
    const chave = chaveDe(url);

    // ===== Retomada (só para filmes) =====
    // Posição salva deste filme (0 = do começo ou assistido até o fim)
    let posSalva = 0;
    if (filme) {
      try {
        posSalva = Number(localStorage.getItem(chave) ?? 0);
        if (!Number.isFinite(posSalva) || posSalva < 0) posSalva = 0;
      } catch {
        posSalva = 0;
      }
    }

    let retomou = false;
    let esperasRetomada = TENTATIVAS_RETOMADA;

    function salvarPos(segundos: number) {
      if (!filme) return;
      try {
        localStorage.setItem(chave, String(Math.floor(segundos)));
      } catch {
        // sem storage: a retomada só vale nesta sessão
      }
    }

    // Pula para o ponto salvo. Repete em alguns eventos porque cada
    // navegador prepara o vídeo numa hora diferente; após as tentativas
    // desiste (alguns servidores não aceitam o salto).
    const tentarRetomar = () => {
      if (!filme || retomou) return;
      if (posSalva <= 5) {
        retomou = true; // nada a retomar
        return;
      }
      if (video.currentTime > 2) {
        retomou = true; // já longe do começo: retomou
        return;
      }
      if (!video.duration || posSalva >= video.duration - 15) {
        retomou = true; // muito perto do fim: recomeça do zero
        return;
      }
      if (esperasRetomada === 0) {
        retomou = true; // desiste sem brigar com o servidor
        return;
      }
      esperasRetomada -= 1;
      video.currentTime = posSalva;
    };

    // ===== Salvamento da posição (só para filmes) =====
    let terminou = false;
    let ultimoSave = -10;
    const aoTempo = () => {
      tentarRetomar();
      const s = video.currentTime;
      if (s - ultimoSave >= 5) {
        ultimoSave = s;
        salvarPos(s);
      }
    };
    const aoPausar = () => {
      if (video.currentTime > 1) salvarPos(video.currentTime);
    };
    const aoEncerrar = () => {
      terminou = true;
      salvarPos(0); // assistiu até o fim: da próxima vez recomeça
    };
    const aoMetadata = () => tentarRetomar();
    const aoTocando = () => tentarRetomar();

    setErro("");

    const aoFalhar = () => {
      const codigo = video.error?.code;
      // Formato não suportado (ou 404 de extensão errada) num filme do
      // Xtream: tenta a próxima extensão da fila antes de desistir
      if (codigo === 4 && podeTentarFallback && !cancelado) {
        const proximo =
          tentativa.url === url ? tentativa.indice + 1 : 1;
        if (proximo <= EXTENSOES_ALTERNATIVAS.length) {
          setErro("");
          setTentativa({ url, indice: proximo });
          return;
        }
      }
      const ext = extensaoDe(url);
      const dica =
        ext && ext !== "mp4"
          ? " O formato ." + ext + " pode não ser suportado por este navegador."
          : "";
      setErro(
        "O vídeo não pôde ser carregado (código " + (codigo ?? "?") + ")." + dica
      );
    };

    if (ehMpegTs(urlEfetiva)) {
      if (mpegts.getFeatureList().mseLivePlayback) {
        ts = mpegts.createPlayer(
          { type: "mpegts", isLive: true, url: urlEfetiva },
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
    } else if (ehArquivoDireto(urlEfetiva)) {
      // Filme progressivo: reprodução nativa direta (hls.js não serve aqui)
      video.src = urlEfetiva;
    } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = urlEfetiva;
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

      hls.loadSource(urlEfetiva);
      hls.attachMedia(video);
    } else {
      setErro("Este navegador não suporta HLS.");
    }

    if (filme) {
      video.addEventListener("loadedmetadata", aoMetadata);
      video.addEventListener("playing", aoTocando);
      video.addEventListener("timeupdate", aoTempo);
      video.addEventListener("pause", aoPausar);
      video.addEventListener("ended", aoEncerrar);
    }

    video.play().catch(() => {});

    return () => {
      cancelado = true;
      // Ao sair ou trocar de vídeo, guarda o ponto. O escudo anti-zero
      // impede que uma saída com o vídeo ainda em 0 apague o ponto salvo
      if (filme && !terminou && video.currentTime > 1) salvarPos(video.currentTime);

      video.removeEventListener("error", aoFalhar);
      if (filme) {
        video.removeEventListener("loadedmetadata", aoMetadata);
        video.removeEventListener("playing", aoTocando);
        video.removeEventListener("timeupdate", aoTempo);
        video.removeEventListener("pause", aoPausar);
        video.removeEventListener("ended", aoEncerrar);
      }
      ts?.destroy();
      hls?.destroy();
      video.removeAttribute("src");
      video.load();
    };
  }, [url, urlEfetiva, podeTentarFallback, tentativa]);

  return (
    <>
      <video ref={videoRef} className="video" controls autoPlay playsInline />
      {erro && <p className="erro-player">{erro}</p>}
    </>
  );
});

export default Player;