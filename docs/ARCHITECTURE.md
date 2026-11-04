# Organização do NEXO Finance

| Pasta | Responsabilidade |
| --- | --- |
| `app/` | Rotas Next.js, APIs, metadados e estilos globais |
| `components/` | Interface financeira, acesso, planejamento e Central NEXO |
| `components/ui/` | Componentes básicos reutilizáveis |
| `lib/` | Domínio financeiro, importação, exportação, persistência, autenticação e backups |
| `scripts/` | Migrações e criação controlada de acessos |
| `tests/` | Testes unitários, integração e HTTP/interface |
| `public/` | Ícones, service worker e exemplos sintéticos |
| `.github/` | Integração contínua e modelo de pull request |
| `docs/` | Documentação técnica e publicação |

## Fluxo de dados

A interface chama as APIs autenticadas. O servidor verifica sessão e associação à casa, aplica o escopo pessoal/compartilhado e usa transações para gravar no PostgreSQL. SQLite é usado em desenvolvimento e testes; a Vercel exige PostgreSQL. O modo local sem `DATABASE_URL` mantém os dados da interface no navegador.

O banco contém usuários, membros, transações, configuração, preferências, auditoria e metadados de backup. Cópias automáticas cifradas ficam em armazenamento Blob privado. O service worker guarda apenas a página pública offline.

As importações CSV/XLSX/OFX possuem prévia e deduplicação. Regras e insights são calculados pela aplicação. Nenhuma conta bancária ou integração Open Finance está conectada.
