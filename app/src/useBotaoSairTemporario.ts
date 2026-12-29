import { useEffect, useState } from "react";

const TEMPO_VISIVEL_MS = 5000;

export function useBotaoSairTemporario(ativo: boolean) {
  const [visivel, setVisivel] = useState(true);

  useEffect(() => {
    if (!ativo) return;

    let oculto = false;
    let timer: number;

    function mostrar() {
      oculto = false;
      setVisivel(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        oculto = true;
        setVisivel(false);
      }, TEMPO_VISIVEL_MS);
    }

    function aoTeclar(evento: KeyboardEvent) {
      const confirmou = evento.key === "Enter" || evento.keyCode === 13;
      if (confirmou && (oculto || evento.repeat)) {
        evento.preventDefault();
        evento.stopPropagation();
      }
      mostrar();
    }

    function aoCursor(evento: Event) {
      if ((evento as CustomEvent<{ visibility: boolean }>).detail?.visibility) mostrar();
    }

    mostrar();
    window.addEventListener("keydown", aoTeclar, true);
    window.addEventListener("pointermove", mostrar);
    window.addEventListener("mousemove", mostrar);
    document.addEventListener("cursorStateChange", aoCursor);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", aoTeclar, true);
      window.removeEventListener("pointermove", mostrar);
      window.removeEventListener("mousemove", mostrar);
      document.removeEventListener("cursorStateChange", aoCursor);
    };
  }, [ativo]);

  return visivel;
}
