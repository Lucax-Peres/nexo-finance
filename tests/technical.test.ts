import { test } from "node:test";
import assert from "node:assert/strict";
import { safeContext } from "../lib/observability";
import { ApiError } from "../lib/api-client";

test("observabilidade redige credenciais e limita conteúdo sensível", () => {
  assert.deepEqual(
    safeContext({
      password: "senha-secreta",
      authorization: "Bearer secreto",
      route: "/api/finance",
      attempts: 3,
    }),
    {
      password: "[redacted]",
      authorization: "[redacted]",
      route: "/api/finance",
      attempts: 3,
    },
  );
});

test("erro da API preserva status e mensagem segura", () => {
  const error = new ApiError("Sessão inválida.", 401);
  assert.equal(error.message, "Sessão inválida.");
  assert.equal(error.status, 401);
});
