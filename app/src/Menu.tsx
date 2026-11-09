import { useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { SECOES } from "./secoes";
import { useNavegacao } from "./useNavegacao";
import { useFocoEspacial, focarPrimeiro } from "./useFocoEspacial";
import { useFavoritos } from "./favoritos";
import { contarFavoritos } from "./indice";
import type { Indice } from "./indice";

interface Props {
  indice: Indice;
  totalPlaylists: number;
}

export default function Menu({ indice, totalPlaylists }: Props) {
  const navigate = useNavigate();
  const { favoritos } = useFavoritos();
  useFocoEspacial();

  // Na tela inicial, o Voltar não faz nada
  useNavegacao(() => false);

  useEffect(() => {
    const t = setTimeout(focarPrimeiro, 50);
    return () => clearTimeout(t);
  }, []);

  // Só recalcula quando os favoritos mudam (o índice já vem pronto do App)
  const favoritosAqui = useMemo(
    () => contarFavoritos(favoritos, indice),
    [favoritos, indice]
  );

  return (
    <main className="menu">
      <button className="card-menu card-busca" data-nav onClick={() => navigate("/buscar")}>
        <span className="icone">🔍</span>
        <strong>Buscar</strong>
        <span>canais, filmes e séries</span>
      </button>
      {SECOES.map((s) => (
        <button
          key={s.id}
          className={"card-menu card-" + s.id}
          data-nav
          onClick={() => navigate("/" + s.id)}
        >
          <span className="icone">{s.icone}</span>
          <strong>{s.rotulo}</strong>
          <span>{indice.porTipo.get(s.id) ?? 0} itens</span>
        </button>
      ))}

      <button
        className="card-menu card-favoritos"
        data-nav
        onClick={() => navigate("/favoritos")}
      >
        <span className="icone">★</span>
        <strong>Favoritos</strong>
        <span>{favoritosAqui} salvos</span>
      </button>

      <button
        className="card-menu card-playlists"
        data-nav
        onClick={() => navigate("/playlists")}
      >
        <span className="icone">📋</span>
        <strong>Playlists</strong>
        <span>{totalPlaylists} salvas</span>
      </button>
    </main>
  );
}