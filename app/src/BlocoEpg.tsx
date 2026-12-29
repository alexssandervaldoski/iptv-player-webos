import type { Programa } from "./types";
import { hora } from "./painelUtil";

interface Props {
  prog: { atual: Programa | null; proximo: Programa | null };
  agora: number;
  mostrarAviso: boolean;
}

export default function BlocoEpg({ prog, agora, mostrarAviso }: Props) {
  if (prog.atual || prog.proximo) {
    return (
      <div className="epg-bloco">
        {prog.atual && (
          <>
            <strong><span className="epg-agora">Agora</span>{prog.atual.titulo}</strong>
            <small>
              {hora(prog.atual.inicio)} – {hora(prog.atual.fim)}
            </small>
            <div className="progresso">
              <div
                style={{
                  width:
                    Math.min(
                      100,
                      Math.max(
                        0,
                        ((agora - prog.atual.inicio) /
                          (prog.atual.fim - prog.atual.inicio)) *
                          100
                      )
                    ) + "%",
                }}
              />
            </div>
            {prog.atual.descricao && (
              <p className="epg-desc">{prog.atual.descricao}</p>
            )}
          </>
        )}
        {prog.proximo && (
          <p>
            <b>A seguir · {hora(prog.proximo.inicio)}</b> {prog.proximo.titulo}
          </p>
        )}
      </div>
    );
  }

  if (mostrarAviso) {
    return <p className="aviso-limite">Sem programação no guia para este canal.</p>;
  }

  return null;
}