import { useRef, useState } from "react";
import type { Entrada, Programa } from "./types";
import Logo from "./Logo";
import { qualidade } from "./texto";
import { ROTULO_MODO } from "./painelUtil";
import type { Modo } from "./painelUtil";
import ListaVirtual from "./ListaVirtual";
import Teclado from "./Teclado";

// Um item da lista: o canal e o programa que está passando agora
export interface ItemCanal {
  entrada: Entrada;
  noAr: Programa | null;
}

// Altura de cada linha e cartões por linha, por modo.
// Se alguma linha ficar cortada ou apertada, ajuste os números aqui.
const ALTURAS: Record<Modo, number> = {
  lista: 88,
  pequeno: 100,
  medio: 115,
};

const COLUNAS: Record<Modo, number> = {
  lista: 1,
  pequeno: 2,
  medio: 1,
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
  aoEscolher(entrada: Entrada): void;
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
  aoAbrirSerie,
  textoVazio,
}: Props) {
  const [tecladoAberto, setTecladoAberto] = useState(false);
  const buscaRef = useRef<HTMLButtonElement>(null);

  // Fecha o teclado e devolve o foco à própria busca
  function fecharTeclado() {
    setTecladoAberto(false);
    setTimeout(() => buscaRef.current?.focus(), 0);
  }

  return (
    <section className="coluna coluna-canais">
      <button
        ref={buscaRef}
        className="busca busca-botao"
        data-nav
        onClick={() => setTecladoAberto(true)}
        title="Pesquisar"
      >
        {busca ? "🔍 " + busca : "🔍 Pesquisar"}
      </button>

      <div className="opcoes">
        <button className="botao" data-nav onClick={aoAlternarAgrupar}>
          Agrupar versões: {agrupar ? "sim" : "não"}
        </button>
        <button className="botao" data-nav onClick={aoAlternarOrdenar}>
          Ordenar A–Z: {ordenar ? "sim" : "não"}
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
          colunas={COLUNAS[modo]}
          resetKey={chaveLista}
          idDe={(it) => "canal-" + it.entrada.id}
          className={"modo-" + modo}
          renderizar={({ entrada: e, noAr }, i) => (
            <button
              id={"canal-" + e.id}
              data-indice={i}
              className={"item" + (atualId === e.id ? " ativo" : "")}
              data-nav
              onClick={() => {
                const u = e.variantes[0]?.url ?? "";
                if (u.startsWith("xtream-series:")) {
                  aoAbrirSerie(Number(u.slice("xtream-series:".length)));
                } else {
                  aoEscolher(e);
                }
              }}
              title={e.nome}
            >
              <Logo src={e.logo} nome={e.nome} />

              <span className="nome-item">
                <span>
                  {e.favorito && <span className="estrela">★ </span>}
                  {e.nome}
                </span>
                {noAr && <small className="epg-linha">▶ {noAr.titulo}</small>}
              </span>

              {e.variantes.length > 1 && (
                <span className="selo">
                  {e.variantes.map((v) => qualidade(v.nome) || "?").join(" · ")}
                </span>
              )}
            </button>
          )}
        />
      )}

      {tecladoAberto && (
        <Teclado
          titulo="Pesquisar"
          valor={busca}
          aoMudar={aoDigitarBusca}
          onFechar={fecharTeclado}
        />
      )}
    </section>
  );
}