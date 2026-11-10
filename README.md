# CineBeco Player (webOS)

Player de IPTV para estudo pessoal, feito em React + TypeScript para TVs LG webOS.
Instalado apenas em modo desenvolvedor nas minhas TVs; não é publicado em loja.

## Estrutura

- `app/` : código-fonte da versão atual (React + TypeScript + Vite)
- `samples/` : listas M3U e guias de teste (fora do git, não entram no pacote)

## Comandos

```bash
cd app
npm install
npm run dev      # roda no navegador durante o desenvolvimento
npm run build    # gera a pasta dist/

# Empacotar e instalar na TV (requer o webOS SDK instalado)
ares-package dist
ares-install --device tv com.alex.cinebeco_2.0.0_all.ipk
