import { useEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import { conferirPin, temPin } from "./parental";

interface Props {
  alvo: string | null;
  bloqueados: string[];
  liberado: string | null;
  aoAutorizar(grupo: string): void;
  aoTravar(): void;
  aoFechar(): void;
  aoConfigurar(): void;
}

export default function ParentalRapido({ alvo, bloqueados, liberado, aoAutorizar, aoTravar, aoFechar, aoConfigurar }: Props) {
  const [pin, setPin] = useState("");
  const [erro, setErro] = useState("");
  const [autorizado, setAutorizado] = useState(false);
  const dialogo = useRef<HTMLDivElement>(null);
  const configurado = temPin();

  useEffect(() => {
    const primeiro = dialogo.current?.querySelector<HTMLElement>("[data-foco-inicial]");
    primeiro?.focus({ preventScroll: true });
  }, [autorizado]);

  function confirmar(evento: FormEvent) {
    evento.preventDefault();
    if (!conferirPin(pin)) {
      setErro("PIN incorreto.");
      return;
    }
    if (alvo !== null) aoAutorizar(alvo);
    else setAutorizado(true);
  }

  function aoTeclar(evento: KeyboardEvent) {
    if (evento.key === "Escape") {
      evento.preventDefault();
      evento.stopPropagation();
      aoFechar();
    }
    if (evento.key !== "Tab") return;
    const botoes = Array.from(dialogo.current?.querySelectorAll<HTMLElement>("[data-nav]") ?? []);
    const origem = botoes.findIndex((botao) => botao === document.activeElement);
    if (!botoes.length) return;
    evento.preventDefault();
    botoes[(origem + (evento.shiftKey ? -1 : 1) + botoes.length) % botoes.length].focus();
  }

  return (
    <div className="parental-fundo">
      <div className="parental-rapido" ref={dialogo} data-nav-modal role="dialog" aria-modal="true"
        aria-labelledby="titulo-parental-rapido" onKeyDown={aoTeclar}>
        <h2 id="titulo-parental-rapido">Controle parental</h2>
        {alvo !== null && <p>Bloquear o grupo <strong>{alvo}</strong>?</p>}
        {!configurado ? (
          <button className="botao" data-nav data-foco-inicial onClick={aoConfigurar}>Configurar PIN</button>
        ) : autorizado ? (
          <div className="parental-grupos">
            {bloqueados.length ? <p>Escolha um grupo para liberar nesta seção.</p> : <p>Nenhum grupo bloqueado em Ao Vivo.</p>}
            {bloqueados.map((grupo, i) => (
              <button key={grupo} className="item" data-nav data-foco-inicial={i === 0 ? "" : undefined}
                onClick={() => grupo === liberado ? aoTravar() : aoAutorizar(grupo)}>
                {grupo}<span>{grupo === liberado ? "Bloquear novamente" : "Liberar"}</span>
              </button>
            ))}
          </div>
        ) : (
          <form className="parental-pin" onSubmit={confirmar}>
            <label className="campo">
              <span>PIN do controle parental</span>
              <input className="entrada" type="password" inputMode="numeric" maxLength={4}
                data-nav data-foco-inicial value={pin} onChange={(evento) => setPin(evento.target.value.replace(/\D/g, ""))} />
            </label>
            {erro && <p role="alert">{erro}</p>}
            <button className="botao botao-principal" data-nav type="submit">{alvo === null ? "Ver grupos bloqueados" : "Bloquear grupo"}</button>
          </form>
        )}
        {!autorizado && liberado !== null && alvo === null && (
          <button className="botao" data-nav onClick={aoTravar}>Bloquear novamente {liberado}</button>
        )}
        <button className="botao" data-nav data-foco-inicial={autorizado && !bloqueados.length ? "" : undefined} onClick={aoFechar}>Fechar</button>
      </div>
    </div>
  );
}
