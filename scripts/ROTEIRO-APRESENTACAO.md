# Roteiro da apresentação — NEXO Finance

## 30 minutos

| Tempo | Slides | Fala |
|---|---|---|
| 0:00–2:30 | 1–2 | Apresentação da equipe, contexto e roteiro. |
| 2:30–6:00 | 3–4 | Dor, visão do produto, solução e objetivos. |
| 6:00–10:00 | 5–7 | Requisitos, perfis, casos de valor e MoSCoW. |
| 10:00–13:00 | 8–10 | Caso de uso e BPDs do fluxo principal e da importação. |
| 13:00–18:00 | 11–13 | Arquitetura, stack e modelo de dados. |
| 18:00–21:30 | 14 | Demonstração prática ao vivo. |
| 21:30–25:30 | 15–16 | Processo, metodologias, testes e CI/CD. |
| 25:30–27:30 | 17–18 | Métricas, resultados e divisão da equipe. |
| 27:30–29:30 | 19 | Conclusão, lições e próximos passos. |
| 29:30–30:00 | 19 | Encerramento e perguntas. |

## Orientações

- Todos os integrantes precisam aparecer no vídeo e receber uma parte da fala.
- A demonstração deve usar dados sintéticos. Não exponha extratos ou credenciais reais.
- O vídeo final deve ser enviado ou publicado e o link deve ser inserido no README.
- O código-fonte não precisa aparecer na apresentação; use diagramas e a interface.

## Falas sugeridas

### Visão e problema
“A gestão financeira de uma casa não é apenas uma planilha de despesas. Ela precisa separar o que é pessoal do que é compartilhado, sem perder a visão conjunta.”

### Arquitetura
“O navegador envia ações às APIs do Next.js. Essas APIs verificam sessão e associação à casa, aplicam regras de domínio e acessam PostgreSQL ou SQLite. Backups cifrados são mantidos separadamente.”

### Demo
“Neste caminho feliz, cadastramos um lançamento, escolhemos a visibilidade e acompanhamos o resultado no painel. Em seguida, mostramos uma importação ou o calendário, sem recorrer ao código.”

### Conclusão
“A entrega mais importante não foi apenas registrar transações. Foi garantir privacidade, deduplicação, reversibilidade e uma base testada para crescimento.”
