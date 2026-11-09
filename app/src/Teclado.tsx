import { useEffect, useRef, useState } from "react";

// Teclado na tela, navegável pelo controle: cada tecla é um botão comum
// (data-nav), e a navegação espacial já existente cuida das setas.
interface Props {
  titulo: string;
  valor: string;
  aoMudar(valor: string): void;
  onFechar(): void;
  // Mostra os atalhos http:// e https:// (campos de endereço).
  // Se omitido, liga sozinho quando o título contém "URL".
  sugerirUrl?: boolean;
}

const DIGITOS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];
const LETRAS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const SIMBOLOS = [".", "/", ":", "-", "_", "?", "&", "=", "@", "#"];

// Teclas de voltar que o teclado consome ANTES de chegarem às telas
// (fase de captura), para fechar só o teclado e não a tela de trás
function ehVoltar(e: KeyboardEvent): boolean {
  return (
    e.key === "Escape" ||
    e.key === "GoBack" ||
    e.key === "BrowserBack" ||
    e.keyCode === 461 || // LG
    e.keyCode === 10009 // Samsung
  );
}

export default function Teclado({ titulo, valor, aoMudar, onFechar, sugerirUrl }: Props) {
  // Maiúsculas de um toque: digita uma letra e volta a minúsculas
  const [maiusculas, setMaiusculas] = useState(false);
  const primeiraTeclaRef = useRef<HTMLButtonElement>(null);

  // Atalhos de protocolo: o título decide (ex.: "URL da playlist"),
  // mas o chamador pode forçar com a prop
  const comUrl = sugerirUrl ?? /url/i.test(titulo);

  // Foco na primeira tecla ao abrir
  useEffect(() => {
    const t = setTimeout(() => primeiraTeclaRef.current?.focus(), 50);
    return () => clearTimeout(t);
  }, []);

  function acrescentar(caractere: string) {
    const c = maiusculas ? caractere.toUpperCase() : caractere.toLowerCase();
    aoMudar(valor + c);
    if (maiusculas) setMaiusculas(false);
  }

  // Chip http/https: insere o prefixo; se já existe protocolo, troca
  function inserirPrefixo(prefixo: string) {
    const semProtocolo = valor.replace(/^https?:\/\//i, "");
    aoMudar(prefixo + semProtocolo);
  }

  function apagar() {
    aoMudar(valor.slice(0, -1));
  }

  function limpar() {
    aoMudar("");
  }

  // Sem lista de dependências: re-registrado a cada render, os tratadores
  // enxergam sempre o valor atual. A fase de captura (true) roda antes
  // dos tratadores de voltar das telas, que ficam na fase de borbulha.
  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      if (ehVoltar(e)) {
        e.preventDefault();
        e.stopPropagation();
        onFechar();
        return;
      }
      if (e.key === "Backspace") {
        e.preventDefault();
        e.stopPropagation();
        apagar();
        return;
      }
      // Caractere solto (PC): vira texto. Setas e Enter passam retas
      // para a navegação espacial e para a tecla focada.
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        aoMudar(valor + e.key);
      }
    }
    window.addEventListener("keydown", aoTeclar, true);
    return () => window.removeEventListener("keydown", aoTeclar, true);
  });

  function teclasDaLinha(linha: string[]) {
    return linha.map((c) => (
      <button
        key={c}
        ref={c === DIGITOS[0] ? primeiraTeclaRef : undefined}
        className="tecla"
        data-nav
        onClick={() => acrescentar(c)}
      >
        {maiusculas ? c : c.toLowerCase()}
      </button>
    ));
  }

  return (
    <div className="teclado-fundo" role="dialog" aria-label={titulo}>
      <div className="teclado">
        <div className="teclado-topo">
          <span className="teclado-titulo">{titulo}</span>
          <span className="teclado-valor">{valor || "\u00a0"}</span>
        </div>

        {comUrl && (
          <div className="teclado-sugestoes">
            <button
              className="tecla tecla-sugestao"
              data-nav
              onClick={() => inserirPrefixo("https://")}
            >
              https://
            </button>
            <button
              className="tecla tecla-sugestao"
              data-nav
              onClick={() => inserirPrefixo("http://")}
            >
              http://
            </button>
          </div>
        )}

        <div className="teclado-linha teclado-linha-10">{teclasDaLinha(DIGITOS)}</div>
        <div className="teclado-linha teclado-linha-10">
          {teclasDaLinha(LETRAS.slice(0, 10))}
        </div>
        <div className="teclado-linha teclado-linha-10">
          {teclasDaLinha(LETRAS.slice(10, 20))}
        </div>
        <div className="teclado-linha teclado-linha-6">
          {teclasDaLinha(LETRAS.slice(20))}
        </div>
        <div className="teclado-linha teclado-linha-10">{teclasDaLinha(SIMBOLOS)}</div>

        <div className="teclado-linha teclado-linha-4">
          <button
            className={"tecla tecla-especial" + (maiusculas ? " ativa" : "")}
            data-nav
            onClick={() => setMaiusculas((m) => !m)}
          >
            ⇧
          </button>
          <button className="tecla tecla-especial" data-nav onClick={apagar}>
            ⌫
          </button>
          <button className="tecla tecla-especial" data-nav onClick={limpar}>
            ✕
          </button>
          <button className="tecla tecla-pronto" data-nav onClick={onFechar}>
            ✓ Pronto
          </button>
        </div>
      </div>
    </div>
  );
}