/** Porta do servidor de e2e; mude com E2E_PORT para rodar em paralelo. */
export const e2ePort: string = process.env.E2E_PORT ?? "3001";
export const origin: string = `http://127.0.0.1:${e2ePort}`;
