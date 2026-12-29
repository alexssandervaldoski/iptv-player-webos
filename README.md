# CineBeco Player 3.0.0

Player de IPTV para LG webOS, Amazon Fire TV com Fire OS 7 e PC. Funciona com playlists M3U e catálogos Xtream. A programação do Ao Vivo vem de um guia XMLTV fornecido pela playlist ou pelo provedor.

## Novidades da versão 3.0.0

- Interface para TV com foco mais visível, textos maiores, linhas de canais e categorias mais altas e guia de programação (EPG) ampliado, inclusive em tela cheia.
- Início com atalhos para Ao Vivo, Filmes, Séries, Favoritos, Playlists, Controle parental e Busca. Nas séries, o próximo episódio começa automaticamente, inclusive na troca de temporada, e mantém a tela cheia. A reprodução para no último episódio.
- Filmes salvam o progresso no aparelho ou navegador, por endereço do vídeo, a cada 5 segundos e ao pausar. O app tenta retomar a mesma versão do filme no ponto salvo. Um filme concluído volta ao início na próxima reprodução.
- Favoritos, playlists, PIN e progresso ficam no armazenamento local de cada aparelho ou navegador.

### Controles na LG webOS

| Tela | Controle |
| --- | --- |
| Ao Vivo em tela cheia | **↑ / ↓** trocam de canal. Mova o Magic Remote para mostrar o EPG. O guia some após 5 segundos. |
| Filmes no catálogo | Um clique abre a prévia. Dois cliques rápidos no título ou dois toques rápidos em **OK** abrem o filme em tela cheia. |
| Filmes em tela cheia | **← / →** voltam ou avançam 10 segundos. Mova o Magic Remote para mostrar a barra. Clique no ponto desejado para ir direto até ele. A barra some após 5 segundos sem interação. |
| Favoritos de Filmes e Séries | Use o ponteiro do Magic Remote para clicar no ícone de favoritar. A navegação por setas pula esse ícone. |

### Controles no Fire TV

Use as setas para mover o foco e **OK** para ativar os botões ou abrir o teclado do Fire TV em um campo de texto. Em Filmes e Séries, as setas **← / →** retrocedem ou avançam 10 segundos em tela cheia. Fora da tela cheia, elas movem o foco entre os controles.

## Configurar uma playlist

Abra **Playlists → Adicionar playlist**. Use **URL completa** para uma lista M3U ou **Host + usuário + senha** para um catálogo Xtream. Salve e use **Conectar** para ativar a playlist. Use listas e guias aos quais você tem acesso. Mantenha endereços privados, credenciais e arquivos de teste fora do Git.

## Executar e gerar os pacotes

Os comandos abaixo partem da raiz do repositório. Para compilar, instale o Node.js 22.12 ou superior e as dependências do projeto.

```powershell
npm.cmd --prefix app ci
```

### PC no Windows

```powershell
npm.cmd --prefix app run build:pc
.\app\iniciar-cinebeco.bat
```

Abra [http://localhost:4173](http://localhost:4173) e mantenha a janela do servidor aberta enquanto usa o app. Use o mesmo endereço nas próximas sessões para acessar os dados salvos nesse navegador. Para distribuir uma cópia compilada, mantenha `dist-pc/`, `iniciar-cinebeco.bat`, `servidor.mjs` e `proxy-pc.mjs` juntos. O PC que executar o pacote precisa ter o Node.js instalado.

### LG webOS

Instale a CLI do webOS e habilite o Developer Mode na TV. Para a primeira conexão, adicione a TV com `ares-setup-device`, ative **Key Server** na TV e execute `ares-novacom --device tv --getkey`. Use o nome que você cadastrou no lugar de `tv`. [Guia da LG para o Developer Mode](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app)

```powershell
npm.cmd --prefix app run build
New-Item -ItemType Directory -Force dist/webos | Out-Null
ares-package app/dist -o dist/webos
ares-install --device tv dist/webos/com.alex.cinebeco_3.0.0_all.ipk
ares-launch --device tv com.alex.cinebeco
```

O IPK usa o manifesto de `app/public/appinfo.json`, copiado para `app/dist/appinfo.json` durante o build.

### Amazon Fire TV com Fire OS 7

Para gerar o APK no Windows, instale um JDK 17, o Android SDK com a plataforma API 34 e as Android SDK Build Tools 34. Ajuste os caminhos do exemplo conforme sua instalação. Para reinstalar por cima de uma versão de teste existente, use a mesma chave de assinatura local.

```powershell
.\firetv\gerar-apk.ps1 -Jdk "C:\Java\jdk-17" `
  -BuildTools "C:\Android\Sdk\build-tools\34.0.0" `
  -AndroidJar "C:\Android\Sdk\platforms\android-34\android.jar" `
  -Saida "dist/firetv" -ChaveTeste "dist/firetv/cinebeco-teste.jks"
```

Instale o ADB (Android SDK Platform Tools), ative a **Depuração ADB** no Fire TV e autorize a conexão quando o aparelho pedir. Troque o IP do exemplo pelo endereço do seu Fire TV. `adb -s` seleciona o aparelho, e `install -r` atualiza o app preservando seus dados quando o APK tem a mesma assinatura. [Guia de conexão da Amazon](https://developer.amazon.com/docs/fire-tv/connecting-adb-to-device) · [Guia de instalação da Amazon](https://developer.amazon.com/docs/fire-tv/installing-and-running-your-app)

```powershell
$fireTv = "192.168.1.50:5555"
adb connect $fireTv
adb devices
adb -s $fireTv install -r dist/firetv/CineBeco-FireOS7.apk
adb -s $fireTv shell am start -n com.alex.cinebeco.firetv/.MainActivity
```

## Desenvolvimento

- `app/` contém a interface compartilhada em React, TypeScript e Vite.
- `firetv/` contém a camada Android que abre o app no Fire TV e o script de empacotamento do APK.
- `npm.cmd --prefix app run dev` inicia o servidor de desenvolvimento.
- `npm.cmd --prefix app run lint` verifica o código.
