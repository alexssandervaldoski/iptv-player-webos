import Icone from "./Icone";
import { useMemo } from "react";
import { Navigate, NavLink, useNavigate, useParams } from "react-router-dom";
import type { Canal, Epg } from "./types";
import { SECOES } from "./secoes";
import Painel from "./Painel";
import { useFavoritos } from "./favoritos";
import { contarFavoritos } from "./indice";
import type { Indice } from "./indice";

interface Props {
  canais: Canal[];
  canaisTodos: Canal[];
  playlistId: string | null;
  aoParentalMudou(): void;
  epg: Epg | null;
  indice: Indice;
}

export default function Secao({ canais, canaisTodos, epg, indice, aoParentalMudou, playlistId }: Props) {
  const { secao } = useParams();
  const navigate = useNavigate();
  const { favoritos } = useFavoritos();
  const atual = SECOES.find((s) => s.id === secao);

  // Canais da seção atual. Só muda quando a lista ou a seção mudam.
  const doTipo = useMemo(
    () => (atual ? canais.filter((c) => c.tipo === atual.id) : []),
    [canais, atual]
  );
  const aoVivoCompleto = useMemo(
    () => secao === "aovivo" ? canaisTodos.filter((c) => c.tipo === "aovivo") : [],
    [canaisTodos, secao]
  );

  // Contagem de favoritos usando o índice pronto (sem varrer a lista de novo)
  const favoritosAqui = useMemo(
    () => contarFavoritos(favoritos, indice),
    [favoritos, indice]
  );

  if (!atual) return <Navigate to="/" replace />;

  return (
    <div className="pagina">
      <nav className="barra-secao">
        <button className="botao" data-nav onClick={() => navigate("/")}>
          ← Menu
        </button>

        <div className="abas">
          {SECOES.map((s) => (
            <NavLink
              key={s.id}
              to={"/" + s.id}
              data-nav
              className={({ isActive }) => "aba" + (isActive ? " ativa" : "")}
            >
              <Icone nome={s.id} /> {s.rotulo}
            </NavLink>
          ))}

          <NavLink
            to="/favoritos"
            data-nav
            className={({ isActive }) => "aba" + (isActive ? " ativa" : "")}
          >
            <Icone nome="favoritos" /> Favoritos{favoritosAqui > 0 ? ` (${favoritosAqui})` : ""}
          </NavLink>

          <NavLink
            to="/buscar"
            data-nav
            className={({ isActive }) => "aba" + (isActive ? " ativa" : "")}
          >
            <Icone nome="buscar" /> Buscar
          </NavLink>
        </div>

        <span className="contagem">{doTipo.length} itens</span>
      </nav>

      {/* key: reinicia o Painel ao trocar de seção */}
      <Painel key={JSON.stringify([atual.id, playlistId])} canais={doTipo} epg={epg} tipo={atual.id} aoVivoCompleto={aoVivoCompleto} aoParentalMudou={aoParentalMudou} playlistId={playlistId} />
    </div>
  );
}
