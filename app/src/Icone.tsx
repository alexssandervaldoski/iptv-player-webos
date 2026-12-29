const desenhos = {
  aovivo: <><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4m8.4 0a6 6 0 0 0 0-8.4M5 5a10 10 0 0 0 0 14m14 0a10 10 0 0 0 0-14"/></>,
  filmes: <><path d="M3 10h18v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 10 2 5l18-3 1 5ZM7 4l3 4m4-5 3 4"/></>,
  series: <><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M9 22h6m-5-13 5 3-5 3Z"/></>,
  favoritos: <path d="M12 21 3.7 13A5.9 5.9 0 0 1 12 4.7 5.9 5.9 0 0 1 20.3 13Z"/>,
  playlists: <path d="M3 5h18M3 12h10M3 19h8m5-9 6 5-6 5Z"/>,
  parental: <><rect x="4" y="10" width="16" height="11" rx="3"/><path d="M7 10V7a5 5 0 0 1 10 0v3m-5 5v2"/></>,
  liberado: <><rect x="4" y="10" width="16" height="11" rx="3"/><path d="M7 10V7a5 5 0 0 1 10 0m-5 8v2"/></>,
  buscar: <><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></>,
  expandir: <path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>,
};

export default function Icone({ nome }: { nome: keyof typeof desenhos }) {
  return (
    <svg className="icone" viewBox="0 0 24 24" aria-hidden="true" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {desenhos[nome]}
    </svg>
  );
}
