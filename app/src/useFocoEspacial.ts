import { useEffect } from "react";

type Direcao = "cima" | "baixo" | "esq" | "dir";

const SELETOR = "[data-nav]";

const MAPA: Record<string, Direcao> = {
  ArrowUp: "cima",
  ArrowDown: "baixo",
  ArrowLeft: "esq",
  ArrowRight: "dir",
};

const TIPOS_DE_TEXTO = ["text", "search", "url", "tel", "email", "password", "number"];

// Campo de texto: esquerda e direita movem o cursor; cima e baixo saem do campo
function ehCampoDeTexto(el: HTMLElement): boolean {
  if (el.tagName === "TEXTAREA") return true;
  if (el.tagName === "INPUT") {
    return TIPOS_DE_TEXTO.includes(el.getAttribute("type") ?? "text");
  }
  return false;
}

interface Candidato {
  el: HTMLElement;
  r: DOMRect;
}

// Lê a posição de cada elemento focável uma única vez por tecla.
// Ignora desativados e os que estão escondidos.
function candidatos(): Candidato[] {
  const saida: Candidato[] = [];
  const nodos = document.querySelectorAll<HTMLElement>(SELETOR);

  for (let i = 0; i < nodos.length; i++) {
    const el = nodos[i];
    if (el.hasAttribute("disabled")) continue;
    if (el.getClientRects().length === 0) continue;

    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;

    saida.push({ el, r });
  }
  return saida;
}

// Distância entre dois elementos, na direção pedida.
// Vizinho alinhado vence; barra que atravessa o origem no eixo do
// movimento (busca full-width da home) vale como alinhamento perfeito.
function distancia(a: DOMRect, b: DOMRect, dir: Direcao): number {
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);

  if (dir === "dir" && dx <= 1) return Infinity;
  if (dir === "esq" && dx >= -1) return Infinity;
  if (dir === "baixo" && dy <= 1) return Infinity;
  if (dir === "cima" && dy >= -1) return Infinity;

  const horizontal = dir === "dir" || dir === "esq";
  const principal = horizontal ? Math.abs(dx) : Math.abs(dy);
  let secundario = horizontal ? Math.abs(dy) : Math.abs(dx);

  // A busca full-width contém o card horizontalmente: descer do
  // Ao Vivo cai nela, não nos recentes
  const cruza = horizontal
    ? a.top <= b.top && a.bottom >= b.bottom
    : b.left <= a.left && b.right >= a.right;
  if (cruza) secundario = 0;

  const banda = horizontal ? a.height * 0.75 : a.width * 0.75;
  if (secundario <= banda) return principal + secundario;

  return principal + secundario * 8;
}

// Move o foco para o elemento mais próximo na direção. Devolve true se moveu.
function mover(dir: Direcao): boolean {
  const atual = document.activeElement as HTMLElement | null;
  const lista = candidatos();
  if (lista.length === 0) return false;

  const origem = atual ? lista.find((c) => c.el === atual) : undefined;

  // Se o foco não está em nenhum item marcado, começa pelo primeiro
  if (!origem) {
    lista[0].el.focus();
    return true;
  }

  let melhor: Candidato | null = null;
  let menor = Infinity;

  for (const c of lista) {
    if (c === origem) continue;
    const d = distancia(origem.r, c.r, dir);
    if (d < menor) {
      menor = d;
      melhor = c;
    }
  }

  if (melhor) {
    melhor.el.focus({ preventScroll: true });
    melhor.el.scrollIntoView({ block: "nearest", inline: "nearest" });
    return true;
  }
  return false;
}

export function useFocoEspacial() {
  useEffect(() => {
    // Só uma movimentação por quadro de tela. Segurar a seta não acumula movimentos.
    let ocupado = false;

    function aoTeclar(e: KeyboardEvent) {
      const dir = MAPA[e.key];
      if (!dir) return;

      const alvo = e.target as HTMLElement;

      // Dentro de um campo de texto, esquerda e direita são do cursor
      if (ehCampoDeTexto(alvo) && (dir === "esq" || dir === "dir")) return;

      if (ocupado) {
        e.preventDefault();
        return;
      }
      ocupado = true;
      requestAnimationFrame(() => {
        ocupado = false;
      });

      if (mover(dir)) e.preventDefault();
    }

    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, []);
}

// Foca o primeiro elemento focável da tela
export function focarPrimeiro() {
  const lista = candidatos();
  if (lista.length > 0) lista[0].el.focus({ preventScroll: true });
}