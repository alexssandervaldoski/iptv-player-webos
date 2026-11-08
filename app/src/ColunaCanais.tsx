import type { Entrada, Programa } from "./types";
import Logo from "./Logo";
import { qualidade } from "./texto";
import { LIMITE, ROTULO_MODO } from "./painelUtil";
import type { Modo } from "./painelUtil";

// Um item da lista: o canal e o programa que está passando agora
export interface ItemCanal {
  entrada: Entrada;
  noAr: Programa | null;
}

interface Props {
  itens: ItemCanal[];
  total: number; // total após filtros, para o aviso de limite
  atualId: number | null;
  busca: string;
  aoDigitarBusca(valor: string): void;
  agrupar: boolean;
  ordenar: boolean;
  modo: Modo;
  aoAlternarAgrupar(): void;
  aoAlternarOrdenar(): void;
  aoTrocarModo(): void;
  aoEscolher(entrada: Entrada): void;
  textoVazio: string;
}

export default function ColunaCanais({
  itens,
  total,
  atualId,
  busca,
  aoDigitarBusca,
  agrupar,
  ordenar,
  modo,
  aoAlternarAgrupar,
  aoAlternarOrdenar,
  aoTrocarModo,
  aoEscolher,
  textoVazio,
}: Props) {
  return (
    <section className="coluna coluna-canais">
      <input
        className="busca"
        data-nav
        placeholder="Pesquisar"
        value={busca}
        onChange={(e) => aoDigitarBusca(e.target.value)}
      />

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

      <ul className={"lista modo-" + modo}>
        {itens.map(({ entrada: e, noAr }) => (
          <li key={e.id}>
            <button
              id={"canal-" + e.id}
              className={"item" + (atualId === e.id ? " ativo" : "")}
              data-nav
              onClick={() => aoEscolher(e)}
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
          </li>
        ))}
        {itens.length === 0 && <li className="vazio">{textoVazio}</li>}
      </ul>

      {total > LIMITE && (
        <p className="aviso-limite">
          Mostrando {LIMITE} de {total}. Use a pesquisa para refinar.
        </p>
      )}
    </section>
  );
}