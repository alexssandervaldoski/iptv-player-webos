import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Canal, Entrada, Tipo } from "./types";
import Logo from "./Logo";
import Teclado from "./Teclado";
import { useNavegacao } from "./useNavegacao";
import { useFocoEspacial, focarPrimeiro } from "./useFocoEspacial";
import { semAcento } from "./painelUtil";
import { agruparVariantes } from "./agrupar";
import { SECOES } from "./secoes";
import { pedirAbrir } from "./pedidoAbrir";

interface Props {
  canais: Canal[];
  carregando: boolean;
  aoVisivel(tipo: Tipo): void;
}

// Um bloco de resultados: os achados de uma seção
interface Bloco {
  tipo: Tipo;
  rotulo: string;
  icone: string;
  itens: Entrada[];
  total: number;
}

// Máximo de resultados exibidos por seção
const MAX_POR_BLOCO = 40;

export default function Buscar({ canais, carregando, aoVisivel }: Props) {
  const navigate = useNavigate();
  useFocoEspacial();
  const [termo, setTermo] = useState("");
  const [tecladoAberto, setTecladoAberto] = useState(false);
  const buscaRef = useRef<HTMLButtonElement>(null);

  // A busca cobre as três seções: pede a carga de todas. O App ignora
  // pedidos repetidos, e o cache torna as seguintes instantâneas.
  useEffect(() => {
    aoVisivel("aovivo");
    aoVisivel("filmes");
    aoVisivel("series");
  }, [aoVisivel]);

  useEffect(() => {
    const t = setTimeout(focarPrimeiro, 50);
    return () => clearTimeout(t);
  }, []);

  // Voltar volta ao menu
  useNavegacao(() => {
    navigate("/");
    return true;
  });

  function fecharTeclado() {
    setTecladoAberto(false);
    setTimeout(() => buscaRef.current?.focus(), 0);
  }

  // Filtra ignorando acentos e separa os achados por seção, agrupando
  // as variantes do mesmo canal (HD/FHD) como no Painel
  const blocos = useMemo<Bloco[]>(() => {
    const t = semAcento(termo);
    if (!t) return [];
    const achados = canais.filter((c) => semAcento(c.nome).includes(t));
    const porTipo: Record<Tipo, Canal[]> = { aovivo: [], filmes: [], series: [] };
    for (const c of achados) porTipo[c.tipo].push(c);

    const saida: Bloco[] = [];
    for (const s of SECOES) {
      const doTipo = porTipo[s.id];
      if (!doTipo || doTipo.length === 0) continue;
      saida.push({
        tipo: s.id,
        rotulo: s.rotulo,
        icone: s.icone,
        itens: agruparVariantes(doTipo, true).slice(0, MAX_POR_BLOCO),
        total: doTipo.length,
      });
    }
    return saida;
  }, [canais, termo]);

  // Abre o resultado: séries vão para a tela delas; canais e filmes
  // abrem no player da própria seção (pedido lido pelo Painel)
  function abrir(e: Entrada, tipo: Tipo) {
    const u = e.variantes[0]?.url ?? "";
    if (u.startsWith("xtream-series:")) {
      navigate("/serie/" + Number(u.slice("xtream-series:".length)));
      return;
    }
    pedirAbrir(e.variantes[0]?.url ?? "");
    navigate("/" + tipo);
  }

  return (
    <div className="pagina">
      <div className="topo-pagina">
        <button className="botao" data-nav onClick={() => navigate("/")}>
          ← Menu
        </button>
        <h2>Buscar</h2>
      </div>

      <main className="buscar-corpo">
        <button
          ref={buscaRef}
          className="busca busca-botao"
          data-nav
          onClick={() => setTecladoAberto(true)}
          title="Pesquisar"
        >
          {termo ? "🔍 " + termo : "🔍 Canais, filmes e séries"}
        </button>

        {carregando && <p className="carregando">Carregando catálogo…</p>}

        {termo && !carregando && blocos.length === 0 && (
          <p className="vazio">Nada encontrado para “{termo}”.</p>
        )}

        <div className="buscar-blocos">
          {blocos.map((b) => (
            <section key={b.tipo} className="buscar-bloco">
              <h3 className="buscar-bloco-titulo">
                {b.icone} {b.rotulo}
                <span className="buscar-contagem">
                  {b.total > b.itens.length
                    ? " — mostrando " + b.itens.length + " de " + b.total
                    : " (" + b.itens.length + ")"}
                </span>
              </h3>
              <ul className="lista">
                {b.itens.map((e) => (
                  <li key={e.id}>
                    <button
                      className="item"
                      data-nav
                      onClick={() => abrir(e, b.tipo)}
                      title={e.nome}
                    >
                      <Logo src={e.logo} nome={e.nome} />
                      <span className="nome-item">
                        <span>{e.nome}</span>
                        <small className="epg-linha">{e.grupo}</small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </main>

      {tecladoAberto && (
        <Teclado
          titulo="Buscar em tudo"
          valor={termo}
          aoMudar={setTermo}
          onFechar={fecharTeclado}
        />
      )}
    </div>
  );
}