import type { Canal, Entrada } from "./types";
import { nomeBase, nomeLimpo, pesoQualidade } from "./texto";

// Monta uma entrada a partir de um grupo de versões do mesmo canal.
// A melhor qualidade vira a principal. O peso é calculado uma vez por versão.
function montarEntrada(versoes: Canal[]): Entrada {
  let ordenadas = versoes;

  // Só ordena quando há mais de uma versão
  if (versoes.length > 1) {
    const comPeso = versoes.map((c) => ({ c, p: pesoQualidade(c.nome) }));
    comPeso.sort((a, b) => b.p - a.p);
    ordenadas = comPeso.map((x) => x.c);
  }

  const melhor = ordenadas[0];

  return {
    id: melhor.id,
    nome: nomeLimpo(melhor.nome),
    grupo: melhor.grupo,
    logo: melhor.logo,
    variantes: ordenadas.map((c) => ({
      id: c.id,
      nome: c.nome,
      url: c.url,
    })),
  };
}

// Junta as versões do mesmo canal (mesma seção, mesmo grupo e mesmo nome base)
export function agruparVariantes(canais: Canal[], agrupar: boolean): Entrada[] {
  // Sem agrupamento: cada canal vira uma entrada. Não há mapa intermediário.
  if (!agrupar) {
    const saida: Entrada[] = new Array(canais.length);
    for (let i = 0; i < canais.length; i++) {
      saida[i] = montarEntrada([canais[i]]);
    }
    return saida;
  }

  // Com agrupamento: separa os canais pela chave (seção | grupo | nome base)
  const mapa = new Map<string, Canal[]>();
  for (const c of canais) {
    const chave = c.tipo + "|" + c.grupo + "|" + (nomeBase(c.nome) || String(c.id));
    const lista = mapa.get(chave);
    if (lista) lista.push(c);
    else mapa.set(chave, [c]);
  }

  const saida: Entrada[] = [];
  for (const versoes of mapa.values()) {
    saida.push(montarEntrada(versoes));
  }
  return saida;
}