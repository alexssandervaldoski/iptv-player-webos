import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ChangeEvent } from "react";
import {
  createHashRouter,
  Navigate,
  Outlet,
  RouterProvider,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import { parseM3U } from "./parseM3U";
import { mensagemDeErro } from "./carregarLista";
import { gravarAtiva, gravarPlaylists, lerAtiva, lerPlaylists } from "./armazenamento";
import { listaComCache, epgComCache } from "./comCache";
import { carregarXtream } from "./xtream";
import type { Canal, Epg, Playlist, Tipo } from "./types";
import Menu from "./Menu";
import Secao from "./Secao";
import Playlists from "./Playlists";
import TelaFavoritos from "./TelaFavoritos";
import TelaSerie from "./TelaSerie";
import TelaParental from "./TelaParental";
import { lerBloqueados, lerCanaisBloqueados, sessaoLiberada, chaveBloqueio, chaveCanal, travarSessao } from "./parental";
import { criarIndice } from "./indice";
import "./App.css";
import Buscar from "./Buscar";

type Situacao = "vazio" | "carregando" | "pronto" | "erro";

// INTERRUPTOR DO GUIA (EPG): false = o app não baixa o guia (guias
// grandes congelam a TV durante o processamento). Com o cache migrado
// para IndexedDB o re-download acabou; depois de validar a TV estável,
// troque para true e o guia volta (cacheado, carrega na hora).
const EPG_LIGADO = true;

// Estado de uma seção (Ao Vivo, Filmes ou Séries)
interface EstadoTipo {
  canais: Canal[];
  situacao: Situacao;
  doCache: boolean;
}
function bucketsIniciais(): Record<Tipo, EstadoTipo> {
  return {
    aovivo: { canais: [], situacao: "vazio", doCache: false },
    filmes: { canais: [], situacao: "vazio", doCache: false },
    series: { canais: [], situacao: "vazio", doCache: false },
  };
}

// ===== Roteador por dados =====
// O "voltar" do navegador e da plataforma chega como navegação de histórico
// (POP), que o tratamento de teclas não enxerga — era o pulo direto para o
// menu. O useBlocker no Painel exige um roteador por dados (createHashRouter).
// Ele é criado UMA VEZ, fora do componente: recriá-lo a cada render
// remontaria todas as telas (o vídeo pararia e o foco se perderia). Os
// dados atuais chegam às telas pelo contexto abaixo.
interface DadosApp {
  canais: Canal[];
  epg: Epg | null;
  indice: ReturnType<typeof criarIndice>;
  playlists: Playlist[];
  ativaId: string | null;
  ativa: Playlist | null;
  erro: string;
  avisoEpg: string;
  algumCarregando: boolean;
  algumDoCache: boolean;
  arquivoRef: { current: HTMLInputElement | null };
  aoEscolherArquivo(e: ChangeEvent<HTMLInputElement>): void;
  aoSalvarPlaylist(p: Playlist): void;
  aoRemoverPlaylist(id: string): void;
  aoConectarPlaylist(id: string): void;
  aoVisivel(tipo: Tipo): void;
  canaisTodos: Canal[];
  bloqueadosCount: number;
  aoParentalMudou(): void;
  liberarEpg(): void;
  pedirEpg(): void;
}
const CtxDados = createContext<DadosApp | null>(null);
function useDados(): DadosApp {
  const d = useContext(CtxDados);
  if (!d) throw new Error("useDados usado fora do provedor");
  return d;
}
// Telas roteadas: elementos estáveis que leem os dados atuais do contexto
function RotaMenu() {
  const d = useDados();
  return (
    <Menu
      indice={d.indice}
      canais={d.canais}
      totalPlaylists={d.playlists.length}
      nomePlaylist={d.ativa?.nome ?? null}
      bloqueadosCount={d.bloqueadosCount}
    />
  );
}

function RotaParental() {
  const d = useDados();
  return (
    <TelaParental
      canaisTodos={d.canaisTodos}
      aoMudar={d.aoParentalMudou}
      aoVisivel={d.aoVisivel}
    />
  );
}

function RotaPlaylists() {
  const d = useDados();
  return (
    <Playlists
      playlists={d.playlists}
      ativaId={d.ativaId}
      onSalvar={d.aoSalvarPlaylist}
      onRemover={d.aoRemoverPlaylist}
      onConectar={d.aoConectarPlaylist}
    />
  );
}
function RotaFavoritos() {
  const d = useDados();
  return <TelaFavoritos canais={d.canais} />;
}
function RotaSerie() {
  const d = useDados();
  return <TelaSerie ativa={d.ativa} canais={d.canais} />;
}
function RotaBuscar() {
  const d = useDados();
  return (
    <Buscar
      canais={d.canais}
      carregando={d.algumCarregando}
      aoVisivel={d.aoVisivel}
    />
  );
}
// Rota das seções: quando a seção abre, avisa o App para carregar os dados
// dela na hora (no modo Xtream, cada seção baixa a sua parte sozinha)
function RotaSecaoRoteada() {
  const d = useDados();
  const { secao } = useParams();
  const tipo = secao as Tipo;
  useEffect(() => {
    if (tipo === "aovivo" || tipo === "filmes" || tipo === "series") {
      d.aoVisivel(tipo);
    }
  }, [tipo, d.aoVisivel]);
  return <Secao canais={d.canais} canaisTodos={d.canaisTodos} epg={d.epg} indice={d.indice} aoParentalMudou={d.aoParentalMudou} playlistId={d.ativaId} />;
}
function RotaNaoEncontrada() {
  return <Navigate to="/" replace />;
}
// Layout raiz: barra superior, avisos e a rota ativa dentro
function Relogio() {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setAgora(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div className="relogio">
      <span>{agora.toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" })}</span>
      <time>{agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</time>
    </div>
  );
}

function LayoutApp() {
  const d = useDados();
  const navegar = useNavigate();
  const location = useLocation();
  const noAovivo = location.pathname === "/aovivo";
  const noParental = location.pathname === "/parental";
  // Guia por rota: no Ao Vivo liga; fora dele, solta da memória (com um
  // provedor grande, são centenas de milhares de programas residentes).
  // As funções são estáveis (useCallback): não causam disparo em cadeia
  useEffect(() => {
    if (noAovivo) d.pedirEpg();
    else d.liberarEpg();
  }, [noAovivo, d.pedirEpg, d.liberarEpg]);

  // A sessão destravada só existe DENTRO da tela Parental: qualquer
  // troca de rota trava de novo. Assim nenhum caminho de saída (voltar
  // do navegador, tecla do controle, navegação de histórico) deixa o
  // bloqueio aberto — era o furo que mostrava itens bloqueados em
  // Todos e Favoritos
  useEffect(() => {
    if (!noParental && sessaoLiberada()) {
      travarSessao();
      d.aoParentalMudou();
    }
  }, [noParental, d.aoParentalMudou]);

  return (
    <div className="app">
      <header className="barra">
        <div className="marca">
          <img src="./icon.png" alt="" className="marca-icone" />
          <h1 className="marca-nome">CineBeco <span>Player</span></h1>
        </div>
        {import.meta.env.DEV && (
        <button className="botao" data-nav onClick={() => navegar("/parental")}>
          Parental
        </button>
        )}
        {import.meta.env.DEV && (
          <button
            className="botao botao-arquivo"
            data-nav
            onClick={() => d.arquivoRef.current?.click()}
          >
            Abrir arquivo
          </button>
        )}
        {d.algumCarregando && <span className="carregando">Carregando…</span>}
        {!d.algumCarregando && d.algumDoCache && (
          <span className="carregando">Carregado do cache</span>
        )}
        {import.meta.env.DEV && (
          <input
            ref={d.arquivoRef}
            type="file"
            accept=".m3u,.m3u8,text/plain"
            onChange={d.aoEscolherArquivo}
            hidden
          />
        )}
        <Relogio />
      </header>
      {d.erro && <p className="erro">{d.erro}</p>}
      {d.avisoEpg && <p className="erro">{d.avisoEpg}</p>}
      <div className="conteudo-rota">
        <Outlet />
      </div>
    </div>
  );
}
const router = createHashRouter([
  {
    path: "/",
    element: <LayoutApp />,
    children: [
      { index: true, element: <RotaMenu /> },
      { path: "playlists", element: <RotaPlaylists /> },
      { path: "favoritos", element: <RotaFavoritos /> },
      { path: "serie/:id", element: <RotaSerie /> },
      { path: "buscar", element: <RotaBuscar /> },
      { path: "parental", element: <RotaParental /> },
      { path: ":secao", element: <RotaSecaoRoteada /> },
      { path: "*", element: <RotaNaoEncontrada /> },
    ],
  },
]);
export default function App() {
  // Playlists salvas no navegador da TV
  const [playlists, setPlaylists] = useState<Playlist[]>(lerPlaylists);
  // Id da playlist em uso. Começa com a última usada ou a primeira da lista.
  const [ativaId, setAtivaId] = useState<string | null>(() => {
    const salva = lerAtiva();
    if (salva) return salva;
    return lerPlaylists()[0]?.id ?? null;
  });
  // Dados por seção: cada uma carrega quando é visitada
  const [dados, setDados] = useState<Record<Tipo, EstadoTipo>>(bucketsIniciais);
  const [epg, setEpg] = useState<Epg | null>(null);
  const [erro, setErro] = useState("");
  const [avisoEpg, setAvisoEpg] = useState("");
  // Mudar este número força o app a baixar de novo (botão Atualizar)
  const [recarga, setRecarga] = useState(0);
  // O guia (EPG) só entra quando há canais ao vivo em cena
  const [querEpg, setQuerEpg] = useState(false);
  // Liga/desliga o guia por rota, com guarda por ref: chamadas repetidas
  // não mudam o estado — é o que elimina o loop de renderização
  const epgLigadoRef = useRef(false);
  const liberarEpg = useCallback(() => {
    if (!epgLigadoRef.current) return;
    epgLigadoRef.current = false;
    setEpg(null);
    setQuerEpg(false);
  }, []);
  const pedirEpg = useCallback(() => {
    if (epgLigadoRef.current) return;
    epgLigadoRef.current = true;
    setQuerEpg(true);
  }, []);
  const arquivoRef = useRef<HTMLInputElement>(null);
  // Conta as escolhas de arquivo. Serve para descartar downloads que começaram antes.
  const versaoArquivoRef = useRef(0);
  const ativa = playlists.find((p) => p.id === ativaId) ?? null;
  const urlLista = ativa?.url ?? "";
  const urlEpg = ativa?.epgUrl ?? "";
  // Espelhos em ref: a carga por seção lê o valor atual sem recriar callbacks
  const ativaRef = useRef<Playlist | null>(null);
  ativaRef.current = ativa;
  const recargaRef = useRef(recarga);
  recargaRef.current = recarga;
  const situacaoRef = useRef<Record<Tipo, Situacao>>({
    aovivo: "vazio",
    filmes: "vazio",
    series: "vazio",
  });
  const recargaFeitaRef = useRef<Record<Tipo, number>>({ aovivo: 0, filmes: 0, series: 0 });
  const canaisTodos = useMemo(
    () => [...dados.aovivo.canais, ...dados.filmes.canais, ...dados.series.canais],
    [dados]
  );
  // Controle parental: este número muda quando grupos são bloqueados/
  // liberados ou a sessão é travada — e o catálogo visível é re-filtrado
  const [versaoParental, setVersaoParental] = useState(0);
  const aoParentalMudou = useCallback(() => setVersaoParental((n) => n + 1), []);
  const canais = useMemo(() => {
    if (sessaoLiberada()) return canaisTodos;
    const bloqueados = new Set(lerBloqueados());
    const canaisBloqueados = new Set(lerCanaisBloqueados());
    if (bloqueados.size === 0 && canaisBloqueados.size === 0) return canaisTodos;
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    void versaoParental;
    return canaisTodos.filter((c) => !bloqueados.has(chaveBloqueio(c.tipo, c.grupo))
      && (c.tipo !== "aovivo" || !canaisBloqueados.has(chaveCanal(ativaId, c))));
  }, [ativaId, canaisTodos, versaoParental]);
  // Quantos grupos estão bloqueados agora (para o rodapé da home)
  const bloqueadosCount = useMemo(() => {   // ← NOVO
    void versaoParental; // re-lê quando o bloqueio muda
    return sessaoLiberada() ? 0 : lerBloqueados().length;
  }, [versaoParental]);                     // ← NOVO
  // Índice de contagens e nomes: recalculado quando os dados mudam
  const indice = useMemo(() => criarIndice(canais), [canais]);
  const algumCarregando = Object.values(dados).some((b) => b.situacao === "carregando");
  const algumDoCache = Object.values(dados).some((b) => b.doCache);
  // Carrega uma seção no modo Xtream: sob demanda, com cache e sem repetir
  const carregarTipo = useCallback((tipo: Tipo) => {
    const ativa = ativaRef.current;
    if (!ativa || ativa.modo !== "xtream") return;
    // Canais ao vivo precisam do guia; os outros, não
        if (tipo === "aovivo") setQuerEpg(true);
    const forcar = recargaFeitaRef.current[tipo] !== recargaRef.current;
    const situacao = situacaoRef.current[tipo];
    if (!forcar && (situacao === "carregando" || situacao === "pronto")) return;
    recargaFeitaRef.current[tipo] = recargaRef.current;
    situacaoRef.current[tipo] = "carregando";
    setDados((d) => {
      const novo = { ...d };
      novo[tipo] = { ...d[tipo], situacao: "carregando" };
      return novo;
    });
    carregarXtream(ativa, tipo, forcar)
      .then(({ canais, doCache }) => {
        situacaoRef.current[tipo] = "pronto";
        setDados((d) => {
          const novo = { ...d };
          novo[tipo] = { canais, situacao: "pronto", doCache };
          return novo;
        });
      })
      .catch((e) => {
        situacaoRef.current[tipo] = "erro";
        setDados((d) => {
          const novo = { ...d };
          novo[tipo] = { canais: [], situacao: "erro", doCache: false };
          return novo;
        });
        setErro(`${ativa.nome}: ${mensagemDeErro(e)}`);
      });
  }, []);
    // App em background (tecla HOME da TV, troca de entrada do controle):
  // trava a sessão destravada — ao voltar, o bloqueio vigora e o PIN é
  // pedido de novo para gerenciar
  useEffect(() => {
    function aoVisibilidade() {
      if (document.hidden && sessaoLiberada()) {
        travarSessao();
        setVersaoParental((n) => n + 1);
      }
    }
    document.addEventListener("visibilitychange", aoVisibilidade);
    return () => document.removeEventListener("visibilitychange", aoVisibilidade);
  }, []);
  // Grava as playlists quando mudam
  useEffect(() => {
    gravarPlaylists(playlists);
  }, [playlists]);
  // Grava qual playlist está ativa
  useEffect(() => {
    gravarAtiva(ativaId);
  }, [ativaId]);
  // Carrega a playlist ativa. Modo URL: a lista inteira de uma vez (com cache).
  // Modo Xtream: prepara Ao Vivo no arranque; as outras entram quando visitadas.
  const prevRecargaRef = useRef(0);
  const recargaListaFeitaRef = useRef(0);
  useEffect(() => {
    const pediuAtualizar = prevRecargaRef.current !== recarga;
    prevRecargaRef.current = recarga;
    // Limpa as seções: cada uma volta a carregar quando for vista
    setDados(bucketsIniciais());
    situacaoRef.current = { aovivo: "vazio", filmes: "vazio", series: "vazio" };
    recargaFeitaRef.current = { aovivo: recarga, filmes: recarga, series: recarga };
    setErro("");
    setQuerEpg(false);
    epgLigadoRef.current = false;
    if (!urlLista) return;
    if (ativaRef.current?.modo === "url") {
      // Modo URL: um único download alimenta as três seções
      const forcar = recarga !== recargaListaFeitaRef.current;
      recargaListaFeitaRef.current = recarga;
      const estado = (
        situacao: Situacao,
        porTipo: Record<Tipo, Canal[]>,
        doCache: boolean
      ): Record<Tipo, EstadoTipo> => ({
        aovivo: { canais: porTipo.aovivo, situacao, doCache },
        filmes: { canais: porTipo.filmes, situacao, doCache },
        series: { canais: porTipo.series, situacao, doCache },
      });
      const nenhum: Record<Tipo, Canal[]> = { aovivo: [], filmes: [], series: [] };
      situacaoRef.current = { aovivo: "carregando", filmes: "carregando", series: "carregando" };
      setDados(estado("carregando", nenhum, false));
      setQuerEpg(true); // o guia entra junto, como sempre foi neste modo
      let cancelado = false;
      const versaoInicial = versaoArquivoRef.current;
      listaComCache(urlLista, forcar)
        .then(({ canais, doCache }) => {
          if (cancelado || versaoInicial !== versaoArquivoRef.current) return;
          const porTipo: Record<Tipo, Canal[]> = { aovivo: [], filmes: [], series: [] };
          for (const c of canais) porTipo[c.tipo].push(c);
          situacaoRef.current = { aovivo: "pronto", filmes: "pronto", series: "pronto" };
          setDados(estado("pronto", porTipo, doCache));
        })
        .catch((e) => {
          if (cancelado || versaoInicial !== versaoArquivoRef.current) return;
          situacaoRef.current = { aovivo: "erro", filmes: "erro", series: "erro" };
          setDados(estado("erro", nenhum, false));
          setErro(mensagemDeErro(e));
        });
      return () => {
        cancelado = true;
      };
    }
    // Modo Xtream: Ao Vivo carrega agora; Filmes e Séries quando visitados.
    // Se o usuário pediu para atualizar, a próxima carga de cada seção
    // força a rede em vez de usar o cache.
    if (pediuAtualizar) {
      recargaFeitaRef.current = {
        aovivo: recarga - 1,
        filmes: recarga - 1,
        series: recarga - 1,
      };
    }
    carregarTipo("aovivo");
  }, [urlLista, recarga, carregarTipo]);
  // Guarda a última recarga já baixada pelo guia
  const recargaEpgFeitaRef = useRef(0);
  // O guia (EPG) entra quando há canais ao vivo em cena: no modo URL junto
  // com a lista; no modo Xtream, só quando a seção Ao Vivo abre.
  // Se a rede falhar, aceita a última cópia guardada.
  // O interruptor EPG_LIGADO desliga o download em modo de segurança.
  useEffect(() => {
    setEpg(null);
    setAvisoEpg("");
    if (!EPG_LIGADO || !urlEpg || !querEpg) return;
    let cancelado = false;
    const forcar = recarga !== recargaEpgFeitaRef.current;
    recargaEpgFeitaRef.current = recarga;
    epgComCache(urlEpg, forcar)
      .then(({ epg }) => {
        if (!cancelado) setEpg(epg);
      })
      .catch((e) => {
        if (!cancelado) setAvisoEpg("Guia (EPG): " + mensagemDeErro(e));
      });
    return () => {
      cancelado = true;
    };
  }, [urlEpg, recarga, querEpg]);
  // ===== Ações de playlist e do arquivo de teste =====
  // Adiciona ou atualiza uma playlist. Se não houver ativa, esta passa a ser.
  function salvarPlaylist(p: Playlist) {
    setPlaylists((lista) =>
      lista.some((x) => x.id === p.id)
        ? lista.map((x) => (x.id === p.id ? p : x))
        : [...lista, p]
    );
    setAtivaId((a) => a ?? p.id);
  }
  // Remove uma playlist. Se era a ativa, escolhe a primeira que sobrar.
  function removerPlaylist(id: string) {
    const restantes = playlists.filter((p) => p.id !== id);
    setPlaylists(restantes);
    if (ativaId === id) setAtivaId(restantes[0]?.id ?? null);
  }
  // Conecta a uma playlist. Se já é a ativa, baixa de novo.
  function conectarPlaylist(id: string) {
    if (id === ativaId) setRecarga((n) => n + 1);
    else setAtivaId(id);
  }
  // Lê um arquivo M3U escolhido pelo usuário (o botão só existe em desenvolvimento)
  async function aoEscolherArquivo(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const arquivo = input.files?.[0];
    // Limpa o campo, para escolher o mesmo arquivo outra vez
    input.value = "";
    if (!arquivo) return;
    const minha = ++versaoArquivoRef.current;
    setErro("");
    setAvisoEpg("");
    setQuerEpg(false);
    epgLigadoRef.current = false;
    situacaoRef.current = { aovivo: "carregando", filmes: "carregando", series: "carregando" };
    setDados({
      aovivo: { canais: [], situacao: "carregando", doCache: false },
      filmes: { canais: [], situacao: "carregando", doCache: false },
      series: { canais: [], situacao: "carregando", doCache: false },
    });
    try {
      const texto = await arquivo.text();
      // Pausa curta para a tela mostrar "Carregando…" antes do processamento
      await new Promise((r) => setTimeout(r, 50));
      const lista = parseM3U(texto);
      if (minha !== versaoArquivoRef.current) return;
      const porTipo: Record<Tipo, Canal[]> = { aovivo: [], filmes: [], series: [] };
      for (const c of lista) porTipo[c.tipo].push(c);
      situacaoRef.current = { aovivo: "pronto", filmes: "pronto", series: "pronto" };
      setDados({
        aovivo: { canais: porTipo.aovivo, situacao: "pronto", doCache: false },
        filmes: { canais: porTipo.filmes, situacao: "pronto", doCache: false },
        series: { canais: porTipo.series, situacao: "pronto", doCache: false },
      });
    } catch (err) {
      if (minha !== versaoArquivoRef.current) return;
      situacaoRef.current = { aovivo: "erro", filmes: "erro", series: "erro" };
      setDados({
        aovivo: { canais: [], situacao: "erro", doCache: false },
        filmes: { canais: [], situacao: "erro", doCache: false },
        series: { canais: [], situacao: "erro", doCache: false },
      });
      setErro("Não foi possível ler o arquivo: " + mensagemDeErro(err));
    }
  }
  // Os dados vivos, entregues às telas pelo contexto
  const dadosApp: DadosApp = {
    canais,
    epg,
    indice,
    playlists,
    ativaId,
    ativa,
    erro,
    avisoEpg,
    algumCarregando,
    algumDoCache,
    arquivoRef,
    aoEscolherArquivo,
    aoSalvarPlaylist: salvarPlaylist,
    aoRemoverPlaylist: removerPlaylist,
    aoConectarPlaylist: conectarPlaylist,
    aoVisivel: carregarTipo,
    canaisTodos,
    bloqueadosCount,
    aoParentalMudou,
    liberarEpg,
    pedirEpg,
  };
  return (
    <CtxDados.Provider value={dadosApp}>
      <RouterProvider router={router} />
    </CtxDados.Provider>
  );
}
