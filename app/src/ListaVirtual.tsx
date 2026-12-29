import { Fragment, useEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";

// Evento para pedir à lista que role até um canal e o foque
// (usado pelo botão "voltar ao player" do Painel)
export const EVENTO_IR_PARA = "cinebeco:ir-para-canal";

// Linhas extras renderizadas além do que cabe na tela. Na grade
// (pôsteres) é menor: cada capa é uma imagem grande e a memória
// da TV é pouca
const BUFFER_LISTA = 4;
const BUFFER_GRADE = 2;

// Estimativa de linhas por tela ANTES da primeira medição: calculada
// pela altura do item, não fixa — senão a grade montava linhas demais
// no instante de entrada (era o estouro na TV)
function estimarPorTela(alturaItem: number): number {
  const alturaTela = (typeof window !== "undefined" && window.innerHeight) || 1080;
  return Math.max(2, Math.ceil(alturaTela / alturaItem) + 1);
}

// Quantas esperas (em frames) o foco tenta achar o item vizinho
const TENTATIVAS_FOCO = 30;

interface Props<T> {
  itens: T[];
  // Altura de cada linha da grade, em px
  alturaItem: number;
  // Cartões por linha (padrão 1: lista simples)
  colunas?: number;
  // Mudança deste valor zera a rolagem (troca de grupo, favoritos...)
  resetKey: string;
  idDe(item: T): string;
  renderizar(item: T, indice: number): ReactNode;
  className?: string;
}

export default function ListaVirtual<T>({
  itens,
  alturaItem,
  colunas = 1,
  resetKey,
  idDe,
  renderizar,
  className,
}: Props<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [inicio, setInicio] = useState(0); // primeira linha visível
  const [porTela, setPorTela] = useState(() => estimarPorTela(alturaItem));
  const rafRolagem = useRef(0);

  // Espelhos em ref: os tratadores leem sempre o valor atual
  const itensRef = useRef(itens);
  itensRef.current = itens;
  const alturaRef = useRef(alturaItem);
  alturaRef.current = alturaItem;
  const colunasRef = useRef(colunas);
  colunasRef.current = colunas;

  // Zera a rolagem quando a lista troca de contexto
  useEffect(() => {
    const c = containerRef.current;
    if (c) c.scrollTop = 0;
    setInicio(0);
  }, [resetKey]);

  // Quantas linhas cabem, medido de verdade quando o tamanho muda.
  // ResizeObserver onde existe (PC, webOS 6+); nos Chromiums antigos
  // da TV, medição na montagem + no resize da janela. Sem essa
  // reserva, o valor inicial valia para sempre na TV e a grade
  // montava ~66 capas de uma vez (estouro de memória)
  useEffect(() => {
    const c = containerRef.current;
    if (!c) return;
    if (typeof ResizeObserver !== "undefined") {
      const observador = new ResizeObserver(() => {
        setPorTela(Math.max(1, Math.ceil(c.clientHeight / alturaRef.current)));
      });
      observador.observe(c);
      return () => observador.disconnect();
    }
    function medir() {
      const el = containerRef.current;
      if (!el) return;
      setPorTela(Math.max(1, Math.ceil(el.clientHeight / alturaRef.current)));
    }
    medir();
    const t1 = setTimeout(medir, 200);
    const t2 = setTimeout(medir, 900);
    window.addEventListener("resize", medir);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener("resize", medir);
    };
  }, []);

  function aplicarRolagem() {
    const c = containerRef.current;
    if (!c) return;
    setPorTela(Math.max(1, Math.ceil(c.clientHeight / alturaRef.current)));
    setInicio(Math.floor(c.scrollTop / alturaRef.current));
  }

  function aoRolar() {
    cancelAnimationFrame(rafRolagem.current);
    rafRolagem.current = requestAnimationFrame(aplicarRolagem);
  }

  useEffect(() => () => cancelAnimationFrame(rafRolagem.current), []);

  // Foca o item i. Ele pode ainda não estar no DOM (a rolagem acabou de
  // acontecer), então tenta de novo por alguns frames. O preventScroll
  // evita que o navegador role por conta própria.
  function focar(i: number, tentativas = TENTATIVAS_FOCO, acao?: string) {
    requestAnimationFrame(() => {
      const item = itensRef.current[i];
      if (!item) return;
      const el = document.getElementById(idDe(item));
      if (el) {
        const botao = acao ? el.parentElement?.querySelector<HTMLElement>(`[data-acao-canal="${acao}"]`) : null;
        (botao ?? el).focus({ preventScroll: true });
      } else if (tentativas > 0) {
        focar(i, tentativas - 1, acao);
      }
    });
  }

  // Cima/baixo pulam de linha em linha mantendo a coluna; esquerda/direita
  // ficam com a navegação espacial, que acha os vizinhos da mesma linha
  function aoTeclar(e: KeyboardEvent) {
    const descer = e.key === "ArrowDown" || e.keyCode === 40;
    const subir = e.key === "ArrowUp" || e.keyCode === 38;
    if (!descer && !subir) return;

    const alvo = (e.target as HTMLElement).closest("[data-indice]");
    if (!(alvo instanceof HTMLElement)) return; // foco não está num item
    if (!containerRef.current?.contains(alvo)) return;

    const i = Number(alvo.dataset.indice);
    const salto = colunasRef.current;
    let vizinho = descer ? i + salto : i - salto;
    if (vizinho < 0) return; // Da primeira linha, ↑ pode alcançar as opções e a busca.
    e.preventDefault();
    e.stopPropagation();
    // A última linha pode ser mais curta: vai para o último item
    if (vizinho >= itensRef.current.length) {
      vizinho = itensRef.current.length - 1;
      if (vizinho === i) return;
    }

    const c = containerRef.current;
    if (!c) return;

    const linha = Math.floor(vizinho / colunasRef.current);
    const topo = linha * alturaRef.current;
    const fim = topo + alturaRef.current;
    if (topo < c.scrollTop) c.scrollTop = topo;
    else if (fim > c.scrollTop + c.clientHeight) c.scrollTop = fim - c.clientHeight;
    focar(vizinho, TENTATIVAS_FOCO, (e.target as HTMLElement).dataset.acaoCanal);
  }

  // Botão "voltar ao player" do Painel pede o canal que está tocando
  useEffect(() => {
    function ir(e: Event) {
      const id = (e as CustomEvent<string>).detail;
      const i = itensRef.current.findIndex((it) => idDe(it) === id);
      if (i < 0) return;
      // Abrir ou fechar a prévia pode mudar a quantidade de pôsteres por linha.
      requestAnimationFrame(() => {
        const c = containerRef.current;
        if (!c) return;
        const linha = Math.floor(i / colunasRef.current);
        c.scrollTop = Math.max(0, linha * alturaRef.current - c.clientHeight / 2);
        setInicio(Math.floor(c.scrollTop / alturaRef.current));
        focar(i);
      });
    }
    window.addEventListener(EVENTO_IR_PARA, ir);
    return () => window.removeEventListener(EVENTO_IR_PARA, ir);
  }, [idDe]);

  const bufferLinhas = colunas > 1 ? BUFFER_GRADE : BUFFER_LISTA;
  const totalLinhas = Math.max(1, Math.ceil(itens.length / colunas));
  const linhaAtual = Math.min(inicio, totalLinhas - 1);
  const primeiro = Math.max(0, linhaAtual - bufferLinhas);
  const ultimo = Math.min(totalLinhas, linhaAtual + porTela + bufferLinhas);

  const linhas: { indice: number; fatia: T[] }[] = [];
  for (let l = primeiro; l < ultimo; l++) {
    linhas.push({ indice: l, fatia: itens.slice(l * colunas, (l + 1) * colunas) });
  }

  return (
    <div
      ref={containerRef}
      className={"lista lista-virtual" + (className ? " " + className : "")}
      onScroll={aoRolar}
      onKeyDown={aoTeclar}
    >
      <div style={{ height: primeiro * alturaItem }} aria-hidden="true" />
      {linhas.map(({ indice: l, fatia }) => (
        <div
          className="lvi-linha"
          key={"linha-" + l}
          style={{
            height: alturaItem,
            gridTemplateColumns: `repeat(${colunas}, minmax(0, 1fr))`,
          }}
        >
          {fatia.map((item, j) => (
            <Fragment key={idDe(item)}>{renderizar(item, l * colunas + j)}</Fragment>
          ))}
        </div>
      ))}
      <div style={{ height: (totalLinhas - ultimo) * alturaItem }} aria-hidden="true" />
    </div>
  );
}
