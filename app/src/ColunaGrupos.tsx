import Icone from "./Icone";
import { pesoFixo } from "./painelUtil";

interface Props {
  grupos: [string, number][];
  totalTodos: number;
  totalFavoritos: number;
  soFavoritos: boolean;
  grupoAtual: string;
  aoVerFavoritos(): void;
  aoVerTodos(): void;
  aoEscolherGrupo(nome: string): void;
  aoAbrirParental?(): void;
}

export default function ColunaGrupos({
  grupos,
  totalTodos,
  totalFavoritos,
  soFavoritos,
  grupoAtual,
  aoVerFavoritos,
  aoVerTodos,
  aoEscolherGrupo,
  aoAbrirParental,
}: Props) {
  return (
    <aside className="coluna coluna-grupos" data-nav-coluna="grupos">
      <ul className="lista">
        <li>
          <button
            className={"item item-favoritos" + (soFavoritos ? " ativo" : "")}
            data-nav
            onFocus={aoVerFavoritos}
            onClick={aoVerFavoritos}
          >
            <span><Icone nome="favoritos" /> Favoritos</span>
            <span>{totalFavoritos}</span>
          </button>
        </li>
        {aoAbrirParental && (
          <li><button id="atalho-parental" className="item" data-nav onClick={aoAbrirParental}><span><Icone nome="parental" /> Parental</span></button></li>
        )}
        <li>
          <button
            className={"item" + (!soFavoritos && grupoAtual === "Todos" ? " ativo" : "")}
            data-nav
            onFocus={aoVerTodos}
            onClick={aoVerTodos}
          >
            <span>Todos</span>
            <span>{totalTodos}</span>
          </button>
        </li>

        {grupos.map(([nome, qtd]) => {
          const fixo = pesoFixo(nome) !== -1;
          return (
            <li key={nome}>
              <button
                className={
                  "item" +
                  (fixo ? " item-fixo" : "") +
                  (!soFavoritos && nome === grupoAtual ? " ativo" : "")
                }
                data-nav
                onFocus={() => aoEscolherGrupo(nome)}
                onClick={() => aoEscolherGrupo(nome)}
              >
                <span>{nome}</span>
                <span>{qtd}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
