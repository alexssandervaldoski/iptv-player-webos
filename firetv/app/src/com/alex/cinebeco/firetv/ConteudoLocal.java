package com.alex.cinebeco.firetv;

import android.content.res.AssetManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import java.io.ByteArrayInputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

final class ConteudoLocal {
    private final AssetManager assets;

    ConteudoLocal(AssetManager assets) {
        this.assets = assets;
    }

    WebResourceResponse atender(WebResourceRequest request) {
        String caminho = request.getUrl().getPath();
        if ("/proxy-stream".equals(caminho)) return encaminhar(request);
        if (caminho == null || !caminho.matches("/(?:[a-zA-Z0-9_-]+/)*[a-zA-Z0-9_.-]*")) {
            return erro(404, "Not Found");
        }
        String arquivo = "/".equals(caminho) ? "index.html" : caminho.substring(1);
        try {
            String tipo = "application/octet-stream";
            if (arquivo.endsWith(".html")) tipo = "text/html";
            else if (arquivo.endsWith(".js")) tipo = "text/javascript";
            else if (arquivo.endsWith(".css")) tipo = "text/css";
            else if (arquivo.endsWith(".svg")) tipo = "image/svg+xml";
            else if (arquivo.endsWith(".png")) tipo = "image/png";
            return new WebResourceResponse(tipo, "UTF-8", assets.open("web/" + arquivo));
        } catch (IOException ex) {
            return erro(404, "Not Found");
        }
    }

    private WebResourceResponse encaminhar(WebResourceRequest request) {
        if (request.isForMainFrame()) return erro(403, "Forbidden");
        String metodo = request.getMethod();
        if (!"GET".equals(metodo) && !"HEAD".equals(metodo)) return erro(405, "Method Not Allowed");

        HttpURLConnection conexao = null;
        try {
            String destino = request.getUrl().getQueryParameter("u");
            URL url = destino != null ? new URL(destino) : null;
            String range = cabecalho(request.getRequestHeaders(), "Range");
            for (int i = 0; i <= 5; i++) {
                if (url == null || url.getUserInfo() != null ||
                    !("http".equals(url.getProtocol()) || "https".equals(url.getProtocol()))) {
                    return erro(400, "Bad Request");
                }
                conexao = (HttpURLConnection) url.openConnection();
                conexao.setInstanceFollowRedirects(false);
                conexao.setRequestMethod(metodo);
                conexao.setConnectTimeout(15000);
                conexao.setReadTimeout(30000);
                conexao.setRequestProperty("User-Agent", "CineBeco Player");
                conexao.setRequestProperty("Accept-Encoding", "identity");
                if (range != null) conexao.setRequestProperty("Range", range);
                int status = conexao.getResponseCode();
                if (status >= 300 && status < 400) {
                    String local = conexao.getHeaderField("Location");
                    conexao.disconnect();
                    conexao = null;
                    if (local == null) break;
                    url = new URL(url, local);
                    continue;
                }
                WebResourceResponse resposta = entregar(conexao, status, metodo);
                conexao = null; // o stream passa a ser dono da conexão
                return resposta;
            }
        } catch (IOException | IllegalArgumentException ex) {
            return erro(502, "Bad Gateway");
        } finally {
            if (conexao != null) conexao.disconnect();
        }
        return erro(502, "Bad Gateway");
    }

    private static WebResourceResponse entregar(HttpURLConnection conexao, int status, String metodo)
        throws IOException {
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        headers.put("Content-Security-Policy", "sandbox; default-src 'none'");
        headers.put("X-Content-Type-Options", "nosniff");
        headers.put("X-CineBeco-URL-Final", conexao.getURL().toExternalForm());
        String tipo = conexao.getContentType();
        if (tipo == null) tipo = "application/octet-stream";
        headers.put("Content-Type", tipo);
        for (String nome : new String[]{"Content-Length", "Content-Range", "Accept-Ranges", "Content-Encoding"}) {
            String valor = conexao.getHeaderField(nome);
            if (valor != null) headers.put(nome, valor);
        }
        InputStream dados = null;
        if (!"HEAD".equals(metodo)) {
            dados = status >= 400 ? conexao.getErrorStream() : conexao.getInputStream();
        }
        if (dados == null) dados = new ByteArrayInputStream(new byte[0]);
        InputStream stream = new FilterInputStream(dados) {
            @Override public void close() throws IOException {
                try { super.close(); }
                finally { conexao.disconnect(); }
            }
        };
        String motivo = status >= 400 ? "Upstream Error" : "OK";
        return new WebResourceResponse(tipo.split(";", 2)[0].trim(), null, status, motivo, headers, stream);
    }

    private static String cabecalho(Map<String, String> headers, String nome) {
        for (Map.Entry<String, String> header : headers.entrySet()) {
            if (nome.equalsIgnoreCase(header.getKey())) return header.getValue();
        }
        return null;
    }

    private static WebResourceResponse erro(int status, String motivo) {
        return new WebResourceResponse("text/plain", "UTF-8", status, motivo, Collections.emptyMap(),
            new ByteArrayInputStream(motivo.getBytes(StandardCharsets.UTF_8)));
    }
}
