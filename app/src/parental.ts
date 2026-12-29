import type { Tipo } from "./types";
import { nomeBase } from "./texto";

const CHAVE_PIN = "cinebeco:parental:pin";
// v2: a v1 truncava nomes de grupo que contêm "|" (ex.: "Filmes | Acao")
const CHAVE_GRUPOS = "cinebeco:parental:grupos:v2";
const CHAVE_CANAIS = "cinebeco:parental:canais:v1";

// A chave acompanha as versões HD/FHD do mesmo canal sem guardar a URL.
export function chaveCanal(playlist: string | null, canal: { grupo: string; nome: string }): string {
  return JSON.stringify([playlist, canal.grupo, nomeBase(canal.nome) || canal.nome]);
}

export function lerCanaisBloqueados(): string[] {
  try {
    const dados: unknown = JSON.parse(localStorage.getItem(CHAVE_CANAIS) ?? "[]");
    return Array.isArray(dados) ? dados.filter((chave): chave is string => typeof chave === "string") : [];
  } catch {
    return [];
  }
}

export function gravarCanaisBloqueados(chaves: string[]): void {
  try {
    localStorage.setItem(CHAVE_CANAIS, JSON.stringify(chaves));
  } catch {
    // O catálogo continua disponível se o armazenamento falhar.
  }
}

// Separador interno: caractere de controle, que nunca aparece em
// nome de grupo real
const SEP = "\u0001";

export function chaveBloqueio(tipo: Tipo, grupo: string): string {
  return tipo + SEP + grupo;
}

// Desmonta preservando o nome completo (mesmo com "|" dentro)
export function desmontarChave(chave: string): { tipo: Tipo; grupo: string } {
  const i = chave.indexOf(SEP);
  if (i < 0) return { tipo: "" as Tipo, grupo: chave };
  return { tipo: chave.slice(0, i) as Tipo, grupo: chave.slice(i + 1) };
}

// Hash djb2: suficiente para um PIN de 4 números em app local
export function hashPin(pin: string): string {
  let h = 5381;
  for (let i = 0; i < pin.length; i++) {
    h = ((h << 5) + h + pin.charCodeAt(i)) | 0;
  }
  return String(h >>> 0);
}

export function temPin(): boolean {
  try {
    return Boolean(localStorage.getItem(CHAVE_PIN));
  } catch {
    return false;
  }
}

export function definirPin(pin: string): void {
  try {
    localStorage.setItem(CHAVE_PIN, hashPin(pin));
  } catch {
    // sem storage: o PIN só vale nesta sessão
  }
}

export function conferirPin(pin: string): boolean {
  try {
    const salvo = localStorage.getItem(CHAVE_PIN);
    return Boolean(salvo) && salvo === hashPin(pin);
  } catch {
    return false;
  }
}

export function alterarPin(antigo: string, novo: string): boolean {
  if (!conferirPin(antigo)) return false;
  definirPin(novo);
  return true;
}

export function lerBloqueados(): string[] {
  try {
    const cru = localStorage.getItem(CHAVE_GRUPOS);
    if (!cru) return [];
    const lista = JSON.parse(cru);
    return Array.isArray(lista) ? (lista as string[]) : [];
  } catch {
    return [];
  }
}

export function gravarBloqueados(chaves: string[]): void {
  try {
    localStorage.setItem(CHAVE_GRUPOS, JSON.stringify(chaves));
  } catch {
    // sem storage: o bloqueio só vale nesta sessão
  }
}

// Grupo bloqueado? (a sessão destravada abre todos)
export function ehBloqueado(tipo: Tipo, grupo: string, bloqueados: string[]): boolean {
  if (sessaoLiberada()) return false;
  return bloqueados.includes(chaveBloqueio(tipo, grupo));
}

// ===== Sessão destravada (só na memória do app) =====
let liberada = false;

export function liberarSessao(): void {
  liberada = true;
}

export function travarSessao(): void {
  liberada = false;
}

export function sessaoLiberada(): boolean {
  return liberada;
}
