import type { Canal, Epg, Programa } from "./types";
import { nomeBase } from "./texto";

// Janela de tempo guardada na memória: 2 horas atrás até 24 horas à frente
const JANELA_ANTES_MS = 2 * 3600000;
const JANELA_DEPOIS_MS = 24 * 3600000;

// Datas do XMLTV: "20261106180000 -0300"
const REGEX_DATA = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})\s*([+-]\d{4})?/;

// Entidades XML mais comuns e as referências numéricas (&#233; ou &#xE9;)
const ENTIDADES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};
const REGEX_ENTIDADE = /&(#x[0-9a-fA-F]+|#[0-9]+|amp|lt|gt|quot|apos);/g;

// Caracteres que podem vir logo depois do nome de uma tag (<title ...>, <title/>)
const FIM_DO_NOME_DA_TAG = " \t\r\n/>";

// Converte a data do XMLTV para milissegundos
function parseData(texto: string): number {
  const m = REGEX_DATA.exec(texto);
  if (!m) return NaN;
  const [, ano, mes, dia, hora, min, seg, desvio] = m;
  const fuso = desvio ? `${desvio.slice(0, 3)}:${desvio.slice(3)}` : "Z";
  return Date.parse(`${ano}-${mes}-${dia}T${hora}:${min}:${seg}${fuso}`);
}

// Troca as entidades (&amp; etc.) pelo caractere real
function decodificar(s: string): string {
  if (s.indexOf("&") < 0) return s;
  return s.replace(REGEX_ENTIDADE, (inteiro, nome: string) => {
    if (nome[0] === "#") {
      const cod = nome[1] === "x" ? parseInt(nome.slice(2), 16) : parseInt(nome.slice(1), 10);
      return cod > 0 && cod <= 0x10ffff ? String.fromCodePoint(cod) : inteiro;
    }
    return ENTIDADES[nome] ?? inteiro;
  });
}

// Acha a posição de uma tag <nome ...>, sem confundir <title com <titles
function acharAbertura(xml: string, nome: string, desde: number): number {
  const marca = "<" + nome;
  let i = xml.indexOf(marca, desde);
  while (i >= 0) {
    const proximo = xml.charAt(i + marca.length);
    // proximo === "" acontece no fim do texto; "" não deve contar como separador
    if (proximo !== "" && FIM_DO_NOME_DA_TAG.includes(proximo)) return i;
    i = xml.indexOf(marca, i + 1);
  }
  return -1;
}

// Lê o valor de um atributo, como start="..." ou channel="..."
function lerAtributo(cabecalho: string, nome: string): string {
  const marca = " " + nome + '="';
  const i = cabecalho.indexOf(marca);
  if (i < 0) return "";
  const inicio = i + marca.length;
  const fim = cabecalho.indexOf('"', inicio);
  return fim < 0 ? "" : decodificar(cabecalho.slice(inicio, fim));
}

// Texto de dentro de uma tag, tratando CDATA
function textoDoConteudo(conteudo: string): string {
  const t = conteudo.trim();
  if (t.startsWith("<![CDATA[")) {
    const fim = t.endsWith("]]>") ? t.length - 3 : t.length;
    return t.slice(9, fim).trim();
  }
  return decodificar(t);
}

// Todos os textos de uma tag dentro de um bloco (ex.: todos os <display-name>)
function lerElementos(bloco: string, nome: string): string[] {
  const saida: string[] = [];
  if (bloco === "") return saida;

  const fechamento = "</" + nome + ">";
  let pos = 0;

  for (;;) {
    const i = acharAbertura(bloco, nome, pos);
    if (i < 0) break;
    const fimAbertura = bloco.indexOf(">", i);
    if (fimAbertura < 0) break;

    // Tag que fecha sozinha, como <title/>: não tem texto
    if (bloco.charAt(fimAbertura - 1) === "/") {
      pos = fimAbertura + 1;
      continue;
    }

    const f = bloco.indexOf(fechamento, fimAbertura);
    if (f < 0) break;
    saida.push(textoDoConteudo(bloco.slice(fimAbertura + 1, f)));
    pos = f + fechamento.length;
  }
  return saida;
}

// Lê os canais do guia: nome de exibição -> id do canal no guia
function lerCanais(xml: string): Map<string, string> {
  const idPorNome = new Map<string, string>();
  let pos = 0;

  for (;;) {
    const i = acharAbertura(xml, "channel", pos);
    if (i < 0) break;
    const fimAbertura = xml.indexOf(">", i);
    if (fimAbertura < 0) break;

    const cabecalho = xml.slice(i, fimAbertura + 1);
    let bloco = "";

    if (xml.charAt(fimAbertura - 1) === "/") {
      pos = fimAbertura + 1;
    } else {
      const f = xml.indexOf("</channel>", fimAbertura);
      if (f < 0) break;
      bloco = xml.slice(fimAbertura + 1, f);
      pos = f + "</channel>".length;
    }

    const id = lerAtributo(cabecalho, "id");
    if (!id) continue;

    for (const nome of lerElementos(bloco, "display-name")) {
      const chave = nomeBase(nome);
      if (chave && !idPorNome.has(chave)) idPorNome.set(chave, id);
    }
  }
  return idPorNome;
}

export function parseEpg(xml: string): Epg {
  // Verificação simples: o arquivo precisa ter alguma tag do XMLTV
  if (!/<(tv|channel|programme)[\s>/]/.test(xml)) {
    throw new Error("O guia (EPG) não é um XML válido.");
  }

  const idPorNome = lerCanais(xml);

  const agora = Date.now();
  const de = agora - JANELA_ANTES_MS;
  const ate = agora + JANELA_DEPOIS_MS;
  const porId = new Map<string, Programa[]>();

  let pos = 0;
  for (;;) {
    const i = acharAbertura(xml, "programme", pos);
    if (i < 0) break;
    const fimAbertura = xml.indexOf(">", i);
    if (fimAbertura < 0) break;

    const cabecalho = xml.slice(i, fimAbertura + 1);
    let bloco = "";

    if (xml.charAt(fimAbertura - 1) === "/") {
      pos = fimAbertura + 1;
    } else {
      const f = xml.indexOf("</programme>", fimAbertura);
      if (f < 0) break;
      bloco = xml.slice(fimAbertura + 1, f);
      pos = f + "</programme>".length;
    }

    // Lê só os atributos e descarta fora da janela, antes de ler título e descrição
    const canal = lerAtributo(cabecalho, "channel");
    const inicio = parseData(lerAtributo(cabecalho, "start"));
    const fim = parseData(lerAtributo(cabecalho, "stop"));
    if (!canal || Number.isNaN(inicio) || Number.isNaN(fim)) continue;
    if (fim < de || inicio > ate) continue;

    const titulo = lerElementos(bloco, "title")[0] || "Sem título";
    const descricao = lerElementos(bloco, "desc")[0] || "";

    const programa: Programa = { inicio, fim, titulo, descricao };
    const lista = porId.get(canal);
    if (lista) lista.push(programa);
    else porId.set(canal, [programa]);
  }

  for (const lista of porId.values()) {
    lista.sort((a, b) => a.inicio - b.inicio);
  }
  return { porId, idPorNome };
}

// Acha o id do canal no guia: primeiro pelo tvg-id, depois pelo nome
export function epgIdDe(variantes: Canal[], epg: Epg): string | null {
  for (const v of variantes) {
    if (v.epgId && epg.porId.has(v.epgId)) return v.epgId;
  }
  for (const v of variantes) {
    const id = epg.idPorNome.get(nomeBase(v.nome));
    if (id && epg.porId.has(id)) return id;
  }
  return null;
}

// Programa no ar agora e o próximo. A lista é ordenada por início,
// então a busca é binária: não precisa percorrer os programas já terminados.
export function programaAgora(
  lista: Programa[],
  agora: number
): { atual: Programa | null; proximo: Programa | null } {
  // Primeiro programa que ainda não terminou
  let lo = 0;
  let hi = lista.length;
  while (lo < hi) {
    const meio = (lo + hi) >> 1;
    if (lista[meio].fim <= agora) lo = meio + 1;
    else hi = meio;
  }

  const p = lista[lo];
  if (!p) return { atual: null, proximo: null };

  if (p.inicio <= agora) {
    return { atual: p, proximo: lista[lo + 1] ?? null };
  }
  return { atual: null, proximo: p };
}