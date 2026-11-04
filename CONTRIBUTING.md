# Como contribuir

Use Node.js 24 e `npm ci`. Copie `.env.example` para `.env.local`, gere seu próprio segredo e use um banco de desenvolvimento. Nunca execute testes com credenciais de produção.

Crie uma branch com nome descritivo, como `feat/filtro-por-conta` ou `fix/importacao-csv`, faça mudanças pequenas e abra um pull request para `main`.

Antes de enviar:

```sh
npm test
npm run build
npm run test:api
```

Os testes HTTP usam SQLite isolado. A CI não recebe segredos da hospedagem. Alterações no banco devem preservar dados existentes e respeitar o isolamento entre membros.

Não versione `.env*` (exceto o modelo), bancos SQLite, extratos, backups, capturas de tela privadas ou arquivos de `work/` e `outputs/`. Use apenas exemplos sintéticos nos testes.

O projeto é privado e não concede uma licença de distribuição pública.
