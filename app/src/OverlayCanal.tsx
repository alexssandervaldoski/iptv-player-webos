import type { Entrada } from "./types";

interface Props {
  atual: Entrada; // canal que está tocando
  pendente: Entrada; // canal que vai entrar após a contagem
  segundos: number; // segundos restantes até a troca
  total: number; // total de canais na lista filtrada
  indice: number; // posição do canal pendente na lista (-1 se não achado)
  onConfirmar: () => void; // troca agora
  onCancelar: () => void; // mantém o canal atual
}

// Aviso que aparece sobre o vídeo ao trocar de canal com as teclas PageUp/PageDown.
export default function OverlayCanal({
  atual,
  pendente,
  segundos,
  total,
  indice,
  onConfirmar,
  onCancelar,
}: Props) {
  const posicao = indice >= 0 ? `${indice + 1} de ${total}` : "";

  return (
    <div className="overlay-canal" role="dialog" aria-label="Trocar de canal">
      <div className="overlay-conteudo">
        <span className="overlay-rotulo">
          Trocando de {atual.nome} para
        </span>
        <strong className="overlay-destino">{pendente.nome}</strong>
        {posicao && <small className="overlay-posicao">{posicao}</small>}
        <span className="overlay-contagem">Trocando em {Math.max(0, segundos)}s</span>

        <div className="overlay-botoes">
          <button className="botao botao-principal" data-nav onClick={onConfirmar}>
            Trocar agora
          </button>
          <button className="botao" data-nav onClick={onCancelar}>
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}