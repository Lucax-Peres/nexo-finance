# Publicação e Git

## Histórico de desenvolvimento

O repositório privado guarda o código e seu histórico. O banco de dados e os arquivos privados de backup continuam nos serviços configurados; não são enviados ao GitHub.

Para alterações futuras:

```sh
git switch -c feat/nome-da-melhoria
# edite e valide o projeto
git add app components lib tests docs README.md
git diff --cached --stat
git commit -m "feat: descreve a melhoria"
git push -u origin HEAD
```

Abra um pull request para `main`. A CI executa testes de domínio, build e testes HTTP usando somente dados sintéticos.

## Vercel existente

O projeto já publicado deve ser conectado ao repositório em **Settings → Git → Connect Git Repository**. Selecione o repositório privado correto e `main` como branch de produção. Não crie outro projeto nem banco para essa conexão.

Confirme no projeto existente as variáveis privadas descritas em `.env.example`; mantenha os valores atuais. Nunca faça upload dos arquivos `.env` no GitHub. Após conectar o Git, commits em `main` poderão iniciar publicações automáticas conforme a configuração da Vercel.

Migrações são aplicadas com `npm run setup` em ambiente privado, com o banco correto. Não execute provisionamento sobre outra casa nem configure credenciais de produção na CI de testes.

## Limitações

Autenticar o GitHub e enviar código não conecta automaticamente o projeto Vercel. A entrega de e-mail exige configuração privada; Open Finance exige provedor autorizado e consentimento. Backups dependem da preservação da chave de criptografia.
