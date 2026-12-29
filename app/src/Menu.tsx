import { useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { SECOES } from "./secoes";
import { useNavegacao } from "./useNavegacao";
import { useFocoEspacial, focarPrimeiro } from "./useFocoEspacial";
import { useFavoritos } from "./favoritos";
import { contarFavoritos } from "./indice";
import { lerRecentes, tipoDaUrl } from "./recentes";
import { pedirAbrir } from "./pedidoAbrir";
import Logo from "./Logo";
import type { Canal } from "./types";
import type { Indice } from "./indice";

interface Props {
  indice: Indice;
  canais: Canal[];
  totalPlaylists: number;
  nomePlaylist: string | null;
  bloqueadosCount: number;
}

export default function Menu({
  indice,
  canais,
  totalPlaylists,
  nomePlaylist,
  bloqueadosCount,
}: Props) {
  const navigate = useNavigate();
  const { favoritos } = useFavoritos();
  useFocoEspacial();

  // Na tela inicial, o Voltar não faz nada
  useNavegacao(() => false);

  useEffect(() => {
    const t = setTimeout(focarPrimeiro, 50);
    return () => clearTimeout(t);
  }, []);

  const favoritosAqui = useMemo(
    () => contarFavoritos(favoritos, indice),
    [favoritos, indice]
  );

  // Catálogo por URL: filtra o que ainda existe na playlist atual
  const urlsCatalogo = useMemo(
    () => new Set(canais.map((c) => c.url)),
    [canais]
  );

  // O catálogo de séries está em cena? (a seção só carrega quando visitada)
  const temCatalogoSeries = useMemo(
    () => canais.some((c) => c.tipo === "series"),
    [canais]
  );

  // Recentes: canais e filmes só se ainda existirem na lista visível;
  // séries idem quando o catálogo delas está carregado (grupo bloqueado
  // some da fila), e ficam quando a seção ainda não foi aberta
  const recentes = useMemo(
    () =>
      lerRecentes().filter((r) => {
        if (r.url.startsWith("xtream-series:")) {
          return !temCatalogoSeries || urlsCatalogo.has(r.url);
        }
        return urlsCatalogo.has(r.url);
      }),
    [urlsCatalogo, temCatalogoSeries]
  );

  // Abre um item da linha de recentes
  function abrirItem(url: string) {
    if (url.startsWith("xtream-series:")) {
      navigate("/serie/" + Number(url.slice("xtream-series:".length)), { state: { continuarRecente: true } });
      return;
    }
    pedirAbrir(url);
    navigate("/" + tipoDaUrl(url));
  }

  return (
    <main className="menu">
      {/* Grade de navegação: Ao Vivo alto à esquerda, demais em 2 linhas.
          Ícones só em símbolos geométricos: a fonte da TV não tem emoji */}
      <section className="home-grade">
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
          <span className="icone">≡</span>
          <strong>Playlists</strong>
          <span>{totalPlaylists} salvas</span>
        </button>

        <button
          className="card-menu card-parental"
          data-nav
          onClick={() => navigate("/parental")}
        >
          <span className="icone">◉</span>
          <strong>Parental</strong>
          <span>bloqueio por grupo</span>
        </button>
      </section>

      {/* Busca em destaque, largura total (sem ícone: lupa é emoji) */}
      <button
        className="card-menu card-busca"
        data-nav
        onClick={() => navigate("/buscar")}
      >
        <strong>Buscar</strong>
        <span>&ensp; canais, filmes e séries de uma vez</span>
      </button>

      {recentes.length > 0 && (
        <section className="home-linha">
          <h3 className="home-titulo">Continuar assistindo</h3>
          <div className="home-fila">
            {recentes.map((r) => (
              <button
                key={"r" + r.url}
                className="home-card"
                data-nav
                onClick={() => abrirItem(r.url)}
                title={r.nome}
              >
                <Logo src={r.logo || ""} nome={r.nome} tamanho={110} />
                <span className="home-card-nome">{r.nome}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Barra de informações, como no app de referência */}
      <footer className="home-rodape">
        <span>Playlist: {nomePlaylist ?? "nenhuma conectada"}</span>
        <span>{canais.length} itens carregados</span>
        {bloqueadosCount > 0 && (
          <span>Parental: {bloqueadosCount} grupos bloqueados</span>
        )}
        <span>Versão 2.2.6</span>
      </footer>
    </main>
  );
}
