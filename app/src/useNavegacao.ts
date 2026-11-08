import { useEffect, useRef } from "react";

// Teclas de "voltar" que o próprio controle envia. Sempre tratadas como voltar.
const TECLAS_VOLTAR = new Set(["GoBack", "BrowserBack"]);
const CODIGO_VOLTAR_LG = 461;
const CODIGO_VOLTAR_SAMSUNG = 10009;

// Teclas de edição de texto. Só são "voltar" fora de campos de texto.
const TECLAS_DE_EDICAO = new Set(["Backspace", "Escape"]);

// Tipos de campo que recebem texto
const TIPOS_DE_TEXTO = ["text", "search", "url", "tel", "email", "password", "number"];

function estaDigitando(el: HTMLElement): boolean {
  if (el.tagName === "TEXTAREA" || el.isContentEditable) return true;
  if (el.tagName === "INPUT") {
    const tipo = el.getAttribute("type") ?? "text";
    return TIPOS_DE_TEXTO.includes(tipo);
  }
  return false;
}

// Botão Voltar físico do controle da TV
function ehVoltarDoControle(e: KeyboardEvent): boolean {
  return (
    TECLAS_VOLTAR.has(e.key) ||
    e.keyCode === CODIGO_VOLTAR_LG ||
    e.keyCode === CODIGO_VOLTAR_SAMSUNG
  );
}

// aoVoltar devolve true quando tratou o "voltar" (o app não sai da tela)
export function useNavegacao(aoVoltar: () => boolean) {
  const voltarRef = useRef(aoVoltar);

  // Sempre usa a versão mais recente da função da tela
  useEffect(() => {
    voltarRef.current = aoVoltar;
  });

  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      const botaoDoControle = ehVoltarDoControle(e);
      const teclaDeEdicao = TECLAS_DE_EDICAO.has(e.key);
      if (!botaoDoControle && !teclaDeEdicao) return;

      // Backspace e Escape apagam letras quando há um campo de texto focado.
      // O botão Voltar do controle sempre funciona.
      if (teclaDeEdicao && estaDigitando(e.target as HTMLElement)) return;

      if (voltarRef.current()) {
        e.preventDefault();
        e.stopPropagation();
      }
    }

    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, []);
}