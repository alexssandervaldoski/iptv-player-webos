import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { ModoPlaylist, Playlist } from "./types";
import { useNavegacao } from "./useNavegacao";
import { useFocoEspacial, focarPrimeiro } from "./useFocoEspacial";
import {
  montarUrlXtream,
  montarEpgXtream,
  recalcular,
  hostValido,
} from "./playlist";

interface Props {
  playlists: Playlist[];
  ativaId: string | null;
  onSalvar: (p: Playlist) => void;
  onRemover: (id: string) => void;
  onConectar: (id: string) => void;
}

// Gera um id único para a nova playlist
function novoId(): string {
  return "pl_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// Playlist em branco, usada ao criar uma nova
function vazia(): Playlist {
  return {
    id: novoId(),
    nome: "",
    modo: "xtream",
    host: "",
    usuario: "",
    senha: "",
    url: "",
    epgUrl: "",
  };
}

// Campos de texto do formulário, com rótulo e exemplo de cada
const CAMPOS = ["nome", "host", "usuario", "senha", "url"] as const;
type Campo = (typeof CAMPOS)[number];
const ROTULO_CAMPO: Record<Campo, string> = {
  nome: "Nome",
  host: "Host",
  usuario: "Usuário",
  senha: "Senha",
  url: "Endereço da lista",
};
const EXEMPLO_CAMPO: Record<Campo, string> = {
  nome: "Minha lista",
  host: "http://servidor.com:8080",
  usuario: "seu_usuario",
  senha: "sua_senha",
  url: "http://servidor.com/lista.m3u",
};

export default function Playlists({
  playlists,
  ativaId,
  onSalvar,
  onRemover,
  onConectar,
}: Props) {
  const navigate = useNavigate();
  // Playlist em edição. Null quando a tela mostra a lista.
  const [editando, setEditando] = useState<Playlist | null>(null);
  const [erro, setErro] = useState("");
  // Id da playlist cuja remoção aguarda confirmação
  const [paraRemover, setParaRemover] = useState<string | null>(null);
  const primeiroCampoRef = useRef<HTMLInputElement>(null);
  const emEdicao = editando !== null;

  useFocoEspacial();

  // Ao abrir o formulário, o foco vai ao primeiro campo. Na TV, um
  // input nativo focado abre o teclado da LG automaticamente.
  useEffect(() => {
    const t = setTimeout(() => {
      if (emEdicao) primeiroCampoRef.current?.focus();
      else focarPrimeiro();
    }, 50);
    return () => clearTimeout(t);
  }, [emEdicao]);

  // Voltar: fecha o formulário se estiver aberto; senão volta ao menu
  useNavegacao(() => {
    if (editando) {
      setEditando(null);
      setErro("");
      return true;
    }
    navigate("/");
    return true;
  });

  function abrirNova() {
    setErro("");
    setParaRemover(null);
    setEditando(vazia());
  }

  function abrirEdicao(p: Playlist) {
    setErro("");
    setParaRemover(null);
    setEditando({ ...p });
  }

  function fecharFormulario() {
    setEditando(null);
    setErro("");
  }

  function alterar(campo: keyof Playlist, valor: string) {
    if (!editando) return;
    setEditando({ ...editando, [campo]: valor } as Playlist);
  }

  function trocarModo(modo: ModoPlaylist) {
    if (!editando) return;
    setEditando({ ...editando, modo });
  }

  // Valida os campos e salva. Mostra a mensagem do primeiro problema.
  function salvar() {
    if (!editando) return;
    const nome = editando.nome.trim() || "Playlist";
    const pronta = recalcular({ ...editando, nome });
    if (pronta.modo === "xtream") {
      if (!pronta.usuario.trim() || !pronta.senha.trim() || !pronta.host.trim()) {
        setErro("Preencha o host, o usuário e a senha.");
        return;
      }
      if (!hostValido(pronta.host)) {
        setErro("O host precisa começar com http:// ou https://");
        return;
      }
    } else {
      if (!pronta.url.trim()) {
        setErro("Cole o endereço completo da lista.");
        return;
      }
      if (!/^https?:\/\//i.test(pronta.url.trim())) {
        setErro("O endereço da lista precisa começar com http:// ou https://");
        return;
      }
    }
    onSalvar(pronta);
    setEditando(null);
    setErro("");
  }

  // Primeiro clique pede confirmação; o segundo remove
  function pedirRemocao(id: string) {
    if (paraRemover === id) {
      setParaRemover(null);
      onRemover(id);
    } else {
      setParaRemover(id);
    }
  }

  // Prévia do endereço que será gerado (modo Xtream)
  const previa =
    editando?.modo === "xtream"
      ? montarUrlXtream(editando.host, editando.usuario, editando.senha)
      : editando?.url ?? "";
  const previaEpg =
    editando?.modo === "xtream"
      ? montarEpgXtream(editando.host, editando.usuario, editando.senha)
      : "";

  // Prévia mascarada: cobre a senha onde ela aparece no endereço gerado
  function esconderSenha(texto: string): string {
    if (!editando?.senha) return texto;
    return texto.split(editando.senha).join("••••••");
  }

    // Campo de texto nativo: o teclado da LG abre sozinho ao focar
  function campoTexto(
    campo: Campo,
    valor: string,
    primeira?: boolean,
    tipo: "text" | "password" = "text"
  ) {
    return (
      <label className="campo">
        <span>{ROTULO_CAMPO[campo]}</span>
        <input
          id={"campo-" + campo}
          ref={primeira ? primeiroCampoRef : undefined}
          type={tipo}
          className="entrada"
          data-nav
          placeholder={EXEMPLO_CAMPO[campo]}
          value={valor}
          onChange={(ev) => alterar(campo, ev.target.value)}
        />
      </label>
    );
  }

  if (editando) {
    const existe = playlists.some((p) => p.id === editando.id);
    return (
      <div className="pagina">
        <div className="topo-pagina">
          <button className="botao" data-nav onClick={fecharFormulario}>
            ← Voltar
          </button>
          <h2>{existe ? "Editar playlist" : "Nova playlist"}</h2>
        </div>
        <main className="form-playlist">
          {campoTexto("nome", editando.nome, true)}
          <div className="modos">
            <button
              className={"botao" + (editando.modo === "xtream" ? " ativo" : "")}
              data-nav
              onClick={() => trocarModo("xtream")}
            >
              Host + usuário + senha
            </button>
            <button
              className={"botao" + (editando.modo === "url" ? " ativo" : "")}
              data-nav
              onClick={() => trocarModo("url")}
            >
              URL completa
            </button>
          </div>
          {editando.modo === "xtream" ? (
            <>
              {campoTexto("host", editando.host)}
              {campoTexto("usuario", editando.usuario)}
              {campoTexto("senha", editando.senha, undefined, "password")}
              {previa && (
                <div className="previa">
                  <span className="previa-rotulo">Endereço gerado</span>
                  <code className="previa-url">{esconderSenha(previa)}</code>
                  {previaEpg && (
                    <>
                      <span className="previa-rotulo">Guia de programação</span>
                      <code className="previa-url">{esconderSenha(previaEpg)}</code>
                    </>
                  )}
                </div>
              )}
            </>
          ) : (
            campoTexto("url", editando.url)
          )}
          {erro && <p className="erro">{erro}</p>}
          <div className="acoes">
            <button className="botao botao-principal" data-nav onClick={salvar}>
              Salvar
            </button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="pagina">
      <div className="topo-pagina">
        <button className="botao" data-nav onClick={() => navigate("/")}>
          ← Menu
        </button>
        <h2>Playlists</h2>
        <span className="contagem">{playlists.length} {playlists.length === 1 ? "salva" : "salvas"}</span>
      </div>
      <main className="lista-playlists">
        {playlists.map((p) => (
          <div
            key={p.id}
            className={"card-playlist" + (p.id === ativaId ? " ativa" : "")}
          >
            <div className="card-playlist-info">
              <strong>{p.nome}</strong>
              <small>{p.modo === "xtream" ? p.host : p.url}</small>
              {p.id === ativaId && <span className="selo-ativa">Conectada</span>}
            </div>
            <div className="card-playlist-acoes">
              <button className="botao" data-nav onClick={() => onConectar(p.id)}>
                Conectar
              </button>
              <button className="botao" data-nav onClick={() => abrirEdicao(p)}>
                Editar
              </button>
              <button
                className="botao botao-perigo"
                data-nav
                onClick={() => pedirRemocao(p.id)}
              >
                {paraRemover === p.id ? "Confirmar?" : "Remover"}
              </button>
            </div>
          </div>
        ))}
        {playlists.length === 0 && (
          <p className="vazio">Nenhuma playlist salva ainda.</p>
        )}
        <button className="botao botao-principal" data-nav onClick={abrirNova}>
          + Adicionar playlist
        </button>
      </main>
    </div>
  );
}