// Pedido pendente: "abra este canal/filme na seção dele".
// A busca global escreve; o Painel consome quando a lista da seção
// estiver em cena. Uso um módulo simples em vez de evento: o evento
// disparado antes da montagem do Painel se perderia.
let pedido: number | null = null;

export function pedirAbrir(id: number): void {
  pedido = id;
}

// Devolve o pedido em espera (ou null) e o limpa
export function consumirPedido(): number | null {
  const p = pedido;
  pedido = null;
  return p;
}