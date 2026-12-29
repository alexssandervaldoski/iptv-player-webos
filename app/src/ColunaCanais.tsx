import Icone from "./Icone";
import { useState } from "react";
import type { Entrada, Programa } from "./types";
import Logo from "./Logo";
import { qualidade } from "./texto";
import { ROTULO_MODO } from "./painelUtil";
import type { Modo } from "./painelUtil";
import ListaVirtual from "./ListaVirtual";
import { tempoCurto } from "./posicoesFilmes";

// Um item da lista: o canal, o programa no ar e a posição do filme
export interface ItemCanal {
  entrada: Entrada;
  noAr: Programa | null;
  // Segundos já assistidos do filme (0 = sem posição salva)
  posicao?: number;
}

// Altura de cada linha e cartões por linha, por modo.
// Pôsteres: 3 colunas de capas grandes (proporção ~2:3 em 1080p).
// Ainda grande ou pequeno demais? Ajuste aqui.
const ALTURAS: Record<Modo, number> = {
  lista: 98,
  poster: 346,
};

const COLUNAS: Record<Modo, number> = {
  lista: 1,
  poster: 3,
};

interface Props {
  itens: ItemCanal[];
  atualId: number | null;
  busca: string;
  aoDigitarBusca(valor: string): void;
  agrupar: boolean;
  ordenar: boolean;
  modo: Modo;
  // Troca de grupo/favoritos zera a rolagem da lista
  chaveLista: string;
  aoAlternarAgrupar(): void;
  aoAlternarOrdenar(): void;
  aoTrocarModo(): void;
  aoEscolher(entrada: Entrada, cliques: number): void;
  tv?: boolean;
  favoritoSoPonteiro?: boolean;
  catalogoAmplo: boolean;
  aoFavoritar?(entrada: Entrada): void;
  aoCadeado?(entrada: Entrada): void;
  estaLiberado?(entrada: Entrada): boolean;
  // Clique numa série do catálogo: abre a tela de detalhes
  aoAbrirSerie(idSerie: number): void;
  textoVazio: string;
}

export default function ColunaCanais({
  itens,
  atualId,
  busca,
  aoDigitarBusca,
  agrupar,
  ordenar,
  modo,
  chaveLista,
  aoAlternarAgrupar,
  aoAlternarOrdenar,
  aoTrocarModo,
  aoEscolher,
  tv,
  favoritoSoPonteiro,
  catalogoAmplo,
  aoFavoritar,
  aoCadeado,
  estaLiberado,
  aoAbrirSerie,
  textoVazio,
}: Props) {
  // Séries do catálogo abrem a tela delas; o resto vai ao player
  function abrirEntrada(e: Entrada, cliques: number) {
    const u = e.variantes[0]?.url ?? "";
    if (u.startsWith("xtream-series:")) {
      aoAbrirSerie(Number(u.slice("xtream-series:".length)));
    } else {
      aoEscolher(e, cliques);
    }
  }

  function botaoFavorito(e: Entrada) {
    if (!aoFavoritar) return null;
    return (
      <button className="botao acao-canal" data-nav={favoritoSoPonteiro ? undefined : ""} data-acao-canal="favorito"
        tabIndex={favoritoSoPonteiro ? -1 : undefined}
        onMouseDown={(evento) => { if (favoritoSoPonteiro) evento.preventDefault(); }}
        aria-label={"Favorito: " + e.nome} aria-pressed={Boolean(e.favorito)}
        onClick={() => aoFavoritar(e)}>
        <Icone nome="favoritos" />
      </button>
    );
  }

  return (
    <section className="coluna coluna-canais" data-nav-coluna="canais">
      {/* Campo nativo: na TV, o teclado da LG abre automaticamente */}
      <input
        type="text"
        className="busca-input"
        data-nav
        placeholder="Pesquisar nesta lista"
        value={busca}
        onChange={(ev) => aoDigitarBusca(ev.target.value)}
      />

      <div className="opcoes">
        <button className="botao" data-nav aria-pressed={agrupar} onClick={aoAlternarAgrupar}>
          Agrupar versões
        </button>
        <button className="botao" data-nav aria-pressed={ordenar} onClick={aoAlternarOrdenar}>
          Ordem A–Z
        </button>
        <button className="botao" data-nav onClick={aoTrocarModo}>
          {ROTULO_MODO[modo]}
        </button>
      </div>

      {itens.length === 0 ? (
        <ul className="lista">
          <li className="vazio">{textoVazio}</li>
        </ul>
      ) : (
        <ListaVirtual
          itens={itens}
          alturaItem={ALTURAS[modo]}
          colunas={catalogoAmplo && modo === "poster" ? 5 : COLUNAS[modo]}
          resetKey={chaveLista}
          idDe={(it) => "canal-" + it.entrada.id}
          className={"modo-" + modo}
          renderizar={({ entrada: e, noAr, posicao }, i) =>
            modo === "poster" ? (
              <div className="cartao-catalogo" data-indice={i} data-linha-canal>
              <button
                id={"canal-" + e.id}
                className={"poster" + (atualId === e.id ? " ativo" : "")}
                data-canal-principal
                data-nav
                onClick={(evento) => abrirEntrada(e, evento.detail)}
                onKeyDown={(evento) => { if (evento.repeat && (evento.key === "Enter" || evento.keyCode === 13)) evento.preventDefault(); }}
                title={e.nome}
              >
                <span className="poster-arte">
                  <PosterArte src={e.logo} nome={e.nome} />
                </span>
                {e.variantes.length > 1 && (
                  <span className="poster-selo">
                    {e.variantes.map((v) => qualidade(v.nome) || "?").join(" · ")}
                  </span>
                )}
                {!!posicao && (
                  <span className="poster-selo poster-selo-tempo">
                    ▶ {tempoCurto(posicao)}
                  </span>
                )}
                <span className="poster-nome">{e.nome}</span>
              </button>
              {botaoFavorito(e)}
              </div>
            ) : (
              <div className="linha-canal" data-indice={i} data-linha-canal>
              <button
                id={"canal-" + e.id}
                className={"item" + (atualId === e.id ? " ativo" : "")}
                data-canal-principal
                data-nav
                onClick={(evento) => abrirEntrada(e, evento.detail)}
                onKeyDown={(evento) => { if (evento.repeat && (evento.key === "Enter" || evento.keyCode === 13)) evento.preventDefault(); }}
                title={e.nome}
              >
                <Logo src={e.logo} nome={e.nome} tamanho={tv ? 48 : undefined} />

                <span className="nome-item">
                  <span>
                    {e.favorito && <span className="estrela">★ </span>}
                    {e.nome}
                  </span>
                  {posicao ? (
                    <small className="epg-linha">
                      ▶ Continuar em {tempoCurto(posicao)}
                    </small>
                  ) : noAr ? (
                    <small className="epg-linha">▶ {noAr.titulo}</small>
                  ) : null}
                </span>

                {e.variantes.length > 1 && (
                  <span className="selo">
                    {e.variantes.map((v) => qualidade(v.nome) || "?").join(" · ")}
                  </span>
                )}
              </button>
              {botaoFavorito(e)}
              {aoCadeado && (
                <button className="botao acao-canal" data-nav data-acao-canal="parental"
                  aria-label={(estaLiberado?.(e) ? "Bloquear novamente " : "Bloquear canal ") + e.nome}
                  onClick={() => aoCadeado(e)}>
                  <Icone nome={estaLiberado?.(e) ? "liberado" : "parental"} />
                </button>
              )}
              </div>
            )
          }
        />
      )}
    </section>
  );
}

// Arte do pôster: mostra o logo; sem logo (ou com erro de carga),
// mostra as iniciais do nome. O tamanho crítico fica em estilo inline
// (não depende do App.css): o Chromium antigo da TV calcula mal
// porcentagens dentro de flex, e assim a capa nunca colapsa.
function PosterArte({ src, nome }: { src: string; nome: string }) {
  const [errou, setErrou] = useState(false);
  if (!src || errou) {
    return <span className="poster-vazio">{nome.slice(0, 2).toUpperCase()}</span>;
  }
  return (
        <img
      className="poster-img"
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      style={{
        position: "static",
        display: "block",
        flex: "none",
        height: 240,
        width: "auto",
        maxWidth: "100%",
        objectFit: "contain",
      }}
      onError={() => setErrou(true)}
    />
  );
}
