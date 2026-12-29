import { useEffect, useState } from "react";
import { tempoCurto } from "./posicoesFilmes";

interface Props {
  video: HTMLVideoElement | null;
  visivel: boolean;
  devolverFoco(): void;
}

export default function BarraReproducao({ video, visivel, devolverFoco }: Props) {
  const [tempo, setTempo] = useState({ atual: 0, duracao: 0 });

  useEffect(() => {
    if (!video) return;

    function atualizar() {
      if (!video) return;
      const duracao = Number.isFinite(video.duration) ? video.duration : 0;
      setTempo({ atual: Math.min(video.currentTime, duracao), duracao });
    }

    const eventos = ["loadedmetadata", "durationchange", "timeupdate", "seeked", "emptied"];
    eventos.forEach((evento) => video.addEventListener(evento, atualizar));
    atualizar();
    return () => eventos.forEach((evento) => video.removeEventListener(evento, atualizar));
  }, [video]);

  if (!video || tempo.duracao <= 0) return null;

  const atual = tempoCurto(tempo.atual);
  const total = tempoCurto(tempo.duracao);
  const percentual = (tempo.atual / tempo.duracao) * 100;

  return (
    <div className="barra-reproducao" data-oculta={!visivel}>
      <span>{atual}</span>
      <input
        type="range"
        min={0}
        max={tempo.duracao}
        step="any"
        value={tempo.atual}
        data-barra-reproducao
        tabIndex={-1}
        aria-label="Posição no filme"
        aria-valuetext={atual + " de " + total}
        style={{ backgroundImage: `linear-gradient(to right, var(--azul) ${percentual}%, #465d79 ${percentual}%)` }}
        onChange={(evento) => {
          const ponto = evento.currentTarget.valueAsNumber;
          video.currentTime = ponto;
          setTempo({ atual: ponto, duracao: tempo.duracao });
        }}
        onMouseUp={devolverFoco}
      />
      <span>{total}</span>
    </div>
  );
}
