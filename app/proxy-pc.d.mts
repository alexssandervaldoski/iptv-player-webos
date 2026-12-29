import type { IncomingMessage, ServerResponse } from "node:http";

export const ROTA_PROXY: "/proxy-stream";
export function atenderProxy(requisicao: IncomingMessage, resposta: ServerResponse): Promise<void>;
