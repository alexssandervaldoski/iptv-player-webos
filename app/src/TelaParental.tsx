import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Canal, Tipo } from "./types";
import { SECOES } from "./secoes";
import { useNavegacao } from "./useNavegacao";
import { useFocoEspacial, focarPrimeiro } from "./useFocoEspacial";
import {
  temPin,
  definirPin,
  conferirPin,
  alterarPin,
  lerBloqueados,
  gravarBloqueados,
  chaveBloqueio,
  desmontarChave,
  sessaoLiberada,
  liberarSessao,
  travarSessao,
} from "./parental";

interface Props {
  canaisTodos: Canal[];
  aoMudar(): void;
  aoVisivel(tipo: Tipo): void;
}

interface LinhaGrupo {
  tipo: Tipo;
  secao: string;
  grupo: string;
  total: number;
}

export default function TelaParental({ canaisTodos, aoMudar, aoVisivel }: Props) {
  const navegar = useNavigate();
  useFocoEspacial();

  const [tela, setTela] = useState<"criar" | "pin" | "gestao">(() => {
    if (!temPin()) return "criar";
    return sessaoLiberada() ? "gestao" : "pin";
  });
  const [alterando, setAlterando] = useState(false);
  // Guia ativa na gestão: uma seção por vez
  const [aba, setAba] = useState<Tipo>("aovivo");

  const [pinAntigo, setPinAntigo] = useState("");
  const [pinNovo, setPinNovo] = useState("");
  const [pinConfirma, setPinConfirma] = useState("");
  const [erro, setErro] = useState("");
  const [bloqueados, setBloqueados] = useState<string[]>(() => lerBloqueados());

  // Sair da tela SEMPRE trava: o bloqueio vigora no resto do app na hora
  function sair() {
    travarSessao();
    aoMudar();
    navegar("/");
  }

  useNavegacao(() => {
    sair();
    return true;
  });

  useEffect(() => {
    const t = setTimeout(focarPrimeiro, 50);
    return () => clearTimeout(t);
  }, [tela, alterando, aba]);

  // Na gestão, garante os três catálogos carregados: é deles que saem
  // os grupos. Chamadas repetidas são inofensivas (o carregador ignora
  // o que já está em curso ou pronto)
  useEffect(() => {
    if (tela !== "gestao") return;
    for (const s of SECOES) aoVisivel(s.id);
  }, [tela, aoVisivel]);

  // Seção da guia já tem catálogo carregado?
  const catalogoDaAbaChegou = useMemo(
    () => canaisTodos.some((c) => c.tipo === aba),
    [canaisTodos, aba]
  );

  // Todos os grupos existentes, com o nome COMPLETO (mesmo com "|" nele)
  const grupos = useMemo(() => {
    const contagens = new Map<string, number>();
    for (const c of canaisTodos) {
      const chave = chaveBloqueio(c.tipo, c.grupo);
      contagens.set(chave, (contagens.get(chave) ?? 0) + 1);
    }
    const linhas: LinhaGrupo[] = [];
    for (const [chave, total] of contagens) {
      const { tipo, grupo } = desmontarChave(chave);
      const s = SECOES.find((x) => x.id === tipo);
      if (!s) continue;
      linhas.push({ tipo, secao: s.rotulo, grupo, total });
    }
    linhas.sort((a, b) =>
      a.grupo.localeCompare(b.grupo, "pt-BR", { sensitivity: "base", numeric: true })
    );
    return linhas;
  }, [canaisTodos]);

  // Grupos apenas da guia ativa (a lista não precisa mais de cabeçalhos)
  const gruposDaAba = useMemo(
    () => grupos.filter((g) => g.tipo === aba),
    [grupos, aba]
  );

  function campoPin(valor: string, aoDigitar: (v: string) => void, dica: string) {
    return (
      <label className="campo">
        <span>{dica}</span>
        <input
          className="entrada"
          type="password"
          inputMode="numeric"
          maxLength={4}
          data-nav
          value={valor}
          onChange={(e) => {
            const soNumeros = e.target.value.replace(/\D/g, "").slice(0, 4);
            aoDigitar(soNumeros);
          }}
        />
      </label>
    );
  }

  function aoCriarPin() {
    if (!/^\d{4}$/.test(pinNovo)) {
      setErro("O PIN precisa ter exatamente 4 números.");
      return;
    }
    if (pinNovo !== pinConfirma) {
      setErro("A confirmação não é igual ao PIN.");
      return;
    }
    definirPin(pinNovo);
    setPinNovo("");
    setPinConfirma("");
    setErro("");
    liberarSessao();
    aoMudar();
    setTela("gestao");
  }

  function aoEntrar() {
    if (!conferirPin(pinAntigo)) {
      setErro("PIN incorreto.");
      return;
    }
    setPinAntigo("");
    setErro("");
    liberarSessao();
    aoMudar();
    setTela("gestao");
  }

  function aoAlterarPin() {
    if (!/^\d{4}$/.test(pinNovo)) {
      setErro("O novo PIN precisa ter exatamente 4 números.");
      return;
    }
    if (pinNovo !== pinConfirma) {
      setErro("A confirmação não é igual ao novo PIN.");
      return;
    }
    if (!alterarPin(pinAntigo, pinNovo)) {
      setErro("O PIN atual está incorreto.");
      return;
    }
    setPinAntigo("");
    setPinNovo("");
    setPinConfirma("");
    setErro("");
    setAlterando(false);
  }

  function alternarGrupo(tipo: Tipo, grupo: string) {
    const chave = chaveBloqueio(tipo, grupo);
    const nova = bloqueados.includes(chave)
      ? bloqueados.filter((k) => k !== chave)
      : [...bloqueados, chave];
    setBloqueados(nova);
    gravarBloqueados(nova);
    aoMudar();
  }

  // ===== Porta fechada: criar ou digitar o PIN =====
  if (tela === "criar" || tela === "pin") {
    return (
      <main className="pagina">
        <header className="topo-pagina">
          <button className="botao" data-nav onClick={sair}>
            ‹ Voltar
          </button>
          <h2>Controle parental</h2>
        </header>
        <div className="form-playlist">
          {tela === "criar" ? (
            <>
              <p>Crie um PIN de 4 números para gerenciar o acesso.</p>
              {campoPin(pinNovo, setPinNovo, "PIN (4 números)")}
              {campoPin(pinConfirma, setPinConfirma, "Confirme o PIN")}
              <div className="acoes">
                <button className="botao botao-principal" data-nav onClick={aoCriarPin}>
                  Criar PIN
                </button>
              </div>
            </>
          ) : (
            <>
              <p>Digite o PIN para liberar a gestão nesta sessão.</p>
              {campoPin(pinAntigo, setPinAntigo, "PIN")}
              <div className="acoes">
                <button className="botao botao-principal" data-nav onClick={aoEntrar}>
                  Entrar
                </button>
              </div>
            </>
          )}
          {erro && <p className="erro">{erro}</p>}
        </div>
      </main>
    );
  }

  // ===== Sessão liberada: gestão com guias por seção =====
  return (
    <main className="pagina">
      <header className="topo-pagina">
        <button className="botao" data-nav onClick={sair}>
          ‹ Voltar
        </button>
        <h2>Controle parental</h2>
      </header>
      <div className="barra-secao">
        <div className="abas">
          {SECOES.map((s) => (
            <button
              key={s.id}
              className={"aba" + (aba === s.id ? " ativa" : "")}
              data-nav
              onClick={() => setAba(s.id)}
            >
              {s.rotulo}
            </button>
          ))}
        </div>
      </div>
      <div className="form-playlist">
        <p>
          Toque num grupo para bloquear ou liberar. Ao sair desta tela o
          bloqueio vigora e o PIN volta a ser pedido para gerenciar de novo.
        </p>
        <div className="acoes">
          {!alterando && (
            <button className="botao" data-nav onClick={() => setAlterando(true)}>
              Alterar PIN
            </button>
          )}
          <button className="botao botao-perigo" data-nav onClick={sair}>
            Travar e sair
          </button>
        </div>
      </div>
      {alterando && (
        <div className="form-playlist">
          <h3 className="home-titulo">Alterar PIN</h3>
          {campoPin(pinAntigo, setPinAntigo, "PIN atual")}
          {campoPin(pinNovo, setPinNovo, "Novo PIN (4 números)")}
          {campoPin(pinConfirma, setPinConfirma, "Confirme o novo PIN")}
          <div className="acoes">
            <button className="botao" data-nav onClick={() => setAlterando(false)}>
              Cancelar
            </button>
            <button className="botao botao-principal" data-nav onClick={aoAlterarPin}>
              Salvar PIN
            </button>
          </div>
        </div>
      )}
      {!catalogoDaAbaChegou ? (
        <p className="vazio">Carregando os grupos desta seção…</p>
      ) : (
        <ul className="lista">
          {gruposDaAba.map((g) => {
            const chave = chaveBloqueio(g.tipo, g.grupo);
            const bloqueado = bloqueados.includes(chave);
            return (
              <li key={chave}>
                <button
                  className={"item" + (bloqueado ? " bloqueado" : "")}
                  data-nav
                  onClick={() => alternarGrupo(g.tipo, g.grupo)}
                >
                  <span className="nome-item">
                    <span>{g.grupo}</span>
                    <span className="epg-linha">{g.total} itens</span>
                  </span>
                  <span className="selo">{bloqueado ? "Bloqueado" : "Desbloqueado"}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
