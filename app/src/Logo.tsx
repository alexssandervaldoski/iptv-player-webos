import { memo, useState } from "react";

interface Props {
  src: string;
  nome: string;
  tamanho?: number;
}

// Endereços de logo que já falharam. Fica fora do componente, então
// a informação sobrevive quando a linha é recriada (troca de grupo ou pesquisa).
const falhas = new Set<string>();
const MAX_FALHAS = 5000;

function registrarFalha(src: string) {
  // Limite simples para não crescer sem fim
  if (falhas.size >= MAX_FALHAS) falhas.clear();
  falhas.add(src);
}

function Logo({ src, nome, tamanho = 40 }: Props) {
  // Usado só para forçar uma nova renderização após a falha
  const [, forcarRender] = useState(0);

  const estilo = { width: tamanho, height: tamanho };
  const inicial = nome.charAt(0).toUpperCase();

  if (!src || falhas.has(src)) {
    return (
      <span className="logo logo-vazio" style={estilo}>
        {inicial}
      </span>
    );
  }

  return (
    <img
      className="logo"
      style={estilo}
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => {
        registrarFalha(src);
        forcarRender((n) => n + 1);
      }}
    />
  );
}

// memo: a linha só é redesenhada quando src, nome ou tamanho mudam
export default memo(Logo);