# Redesign visual do Oika

Aprovado em 19/12/2026.

## Intenção

O Oika funciona, mas parece "feito por IA": fundo azul-marinho com turquesa,
verde-menta, rosa e lilás, fonte Inter, ícones Lucide, brilhos e cartões com
halo. O objetivo é que ele pareça um produto de verdade, com identidade
própria, para o casal usar no dia a dia e para a avaliação do projeto.

## Objetivos

- Paleta sofisticada e menos genérica, nos temas claro e escuro.
- Ícones mais refinados e consistentes.
- Layout mais bonito nas telas principais.
- Gráficos mais elaborados.
- Animações e interações melhores.

## Fora do escopo

- Mudar regras de negócio, dados, API ou fluxos.
- Trocar o framework de UI ou reescrever componentes do zero.

## O que tornaria o trabalho um fracasso

- Continuar com cara de IA: neon, degradê roxo/ciano, halo, glassmorphism,
  emojis como ícones, cantos arredondados demais.
- Perder contraste ou acessibilidade (WCAG AA para texto).
- Animação que atrapalha ou ignora `prefers-reduced-motion`.
- Quebrar testes, o build ou o tema claro.

## Restrições

- Next.js 16 (ler `node_modules/next/dist/docs/` antes de mexer em APIs).
- Hoje existem 1.220 cores nomeadas pelo próprio código hex
  (`--c-xxxxxx` em `app/theme.css`, gerado por `scripts/theme.ts`) e 16,6 mil
  linhas em `app/globals.css`. A paleta só pode mudar de verdade depois de
  reduzir isso a cerca de 25 tokens semânticos.
- Os dois temas, claro e escuro, continuam existindo.
- Recharts continua sendo a biblioteca de gráficos.
- Fontes servidas pelo próprio app (`next/font`), sem chamada ao Google em
  tempo de execução.

## Abordagens consideradas

1. **Base primeiro, depois agentes em paralelo (escolhida).** Um agente cria
   os tokens semânticos, a paleta e a tipografia. Depois, quatro agentes
   trabalham em paralelo, cada um no seu branch: ícones, gráficos, animações e
   layout. Evita que cada agente invente cores.
2. **Agentes em paralelo desde o início.** Mais rápido no começo, mas cada um
   mexeria nas mesmas cores do mesmo CSS, com conflitos e paletas divergentes.
3. **Trocar só os valores das 1.220 cores atuais.** Barato, mas mantém o caos
   de cores e não permite uma paleta coerente.

## Direção visual

- **Paleta "papel e tinta":** fundo quente, creme no claro e grafite quente no
  escuro, sem azul-marinho. Um único destaque profundo (verde-garrafa ou
  terracota, decidido na fase de base). Receita e despesa em tons terrosos e
  dessaturados, nunca verde e vermelho neon.
- **Tipografia:** uma serifada elegante para valores grandes e títulos, e uma
  sem serifa neutra para o resto, com números tabulares.
- **Ícones:** um conjunto único de traço fino e consistente no lugar do
  Lucide. Os ícones de categoria são desenhados para o Oika.
- **Gráficos editoriais:** linhas finas, grade discreta, rótulos direto nas
  séries em vez de legenda e tooltip próprio. Dois gráficos novos: o fluxo do
  mês em cascata e um calendário de calor dos gastos.
- **Animações:** números que contam até o valor, gráficos que se desenham ao
  entrar, transição entre meses e retorno visual ao salvar. Tudo desligado com
  `prefers-reduced-motion`.

## Como o trabalho é feito

1. Base (sequencial): tokens semânticos, paleta, tipografia.
2. Em paralelo, cada um em seu branch: ícones, gráficos, animações e layout.
3. Revisão com capturas de tela de cada tela, nos temas claro e escuro.

## Deixado para quem constrói

- A cor de destaque exata e as fontes exatas, dentro da direção acima.
- O conjunto de ícones, desde que seja de traço fino, consistente e com
  licença livre.
- Quais telas recebem mais atenção no layout, priorizando a Visão geral,
  Transações e Calendário.

## Trabalho anterior preservado

Mudanças de UX não salvas de uma sessão anterior foram guardadas em commits
nos branches `feat/ux-transacoes`, `feat/ux-navegacao` e `feat/ux-visual`. Elas
não fazem parte deste redesign.
