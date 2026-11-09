// Pedido pendente: "abra este canal/filme na seção dele".
// A busca global e a Home escrevem; o Painel consome quando a lista da
// seção estiver em cena. Uso um módulo simples em vez de evento: o evento
// disparado antes da montagem do Painel se perderia.

// O pedido aponta para a URL do canal, não para o id da entrada: o id
// depende do agrupamento de variantes, a URL é identidade estável.
let pedido: string | null = null;

export function pedirAbrir(url: string): void {
  pedido = url;
}

// Devolve o pedido em espera (ou null) e o limpa
export function consumirPedido(): string | null {
  const p = pedido;
  pedido = null;
  return p;
}