# Redesign visual do Oika: plano de execução

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar ao Oika identidade visual própria (paleta "papel e tinta", tipografia serifada + sem serifa, ícones finos, gráficos editoriais, animações cuidadosas) sem mudar regras de negócio.

**Architecture:** Primeiro uma base sequencial: fotos de tela de referência, paleta semântica em `lib/palette.ts` que gera `app/theme.css`, migração das 1.220 cores `--c-xxxxxx` para cerca de 30 tokens com função, tipografia e linguagem de superfícies. Depois, quatro agentes em paralelo, cada um num worktree saído da base (ícones, gráficos, animações, layout), com CSS novo em arquivos próprios em `app/styles/` para evitar conflitos. Por fim, integração, revisão com fotos de tela e PR.

**Tech Stack:** Next.js 16 (webpack), React 19, CSS puro + Tailwind 4, Recharts 3, `next/font/google`, Playwright, `node --test` com tsx.

**Spec:** `docs/superpowers/specs/2026-12-19-redesign-visual-design.md`

## Global Constraints

- Next.js 16 tem mudanças incompatíveis: ler o guia relevante em `node_modules/next/dist/docs/` antes de mexer em API do Next (fontes, layout).
- Nenhuma mudança em regras de negócio, dados, API ou fluxos.
- Os dois temas continuam: escuro (padrão) e claro, com `data-theme` e `prefers-color-scheme`.
- Recharts continua sendo a biblioteca de gráficos.
- Fontes via `next/font`, servidas pelo próprio app.
- Texto com contraste WCAG AA (4,5:1; 3:1 para texto grande e elementos gráficos).
- Toda animação respeita `prefers-reduced-motion: reduce`.
- Proibido: neon, degradê roxo/ciano, halo/glow, glassmorphism, emoji como ícone, raio de borda acima de 14px em cartões.
- Nenhuma cor literal em CSS fora de `app/theme.css` gerado; em TSX, cores só via `lib/palette.ts`.
- Rodar `npm run build` antes do Playwright: o e2e usa o último build.
- Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Textos de interface em português do Brasil.

## Review Focus

1. **Modo discreto com números animados:** com "R$ •••" ligado, a contagem animada não pode mostrar valores intermediários. Teste no Task 7.
2. **Mês vazio:** sem lançamentos, a cascata e o calendário de calor mostram estado vazio, sem `NaN` nem erro. Testes no Task 6.
3. **Mês negativo:** com despesas maiores que receitas, a cascata termina abaixo de zero com a cor de despesa. Teste no Task 6.
4. **Celular com 390px de largura:** nenhuma tela ganha rolagem horizontal e o gesto de trocar de mês continua funcionando. Teste no Task 8.
5. **Tema claro:** texto apagado, receita e despesa legíveis também sobre os fundos suaves (`*-soft`). Teste no Task 2.

---

## Fase A: base (sequencial, um agente, branch `feat/redesign`)

### Task 1: Fotos de tela de referência

**Files:**
- Create: `scripts/screens.ts`
- Modify: `package.json` (script `screens`)

**Interfaces:**
- Produces: `npm run screens -- <rótulo>` grava PNGs em `work/screens/<rótulo>/<página>-<tema>-<desktop|mobile>.png`. Todas as tarefas seguintes usam isso para comparar antes e depois.

- [ ] **Step 1:** Escrever `scripts/screens.ts` com Playwright (`chromium`, `channel: "chrome"`). Ele sobe `npm run start -- --port 3002` sem `DATABASE_URL` (modo local), grava `demoState()` de `lib/domain.ts` em `localStorage["nexo-local-v1"]` antes de carregar a página, e percorre as páginas `overview, transactions, calendar, reports, planning, budgets, invest, purchases, categories, workspace`. Para cada página: tema `dark` e `light` (via `localStorage` do tema; ver `lib/theme-boot.ts`), viewport 1440×900 e 390×844. A navegação entre páginas segue o que o app faz (clicar no item do menu pelo rótulo de `nav` em `components/finance-app.tsx:211`).
- [ ] **Step 2:** Rodar `npm run build && npm run screens -- antes`. Esperado: 40 PNGs em `work/screens/antes/`, nenhuma tela vazia ou com erro. Abrir três delas para conferir que os dados de demonstração aparecem.
- [ ] **Step 3:** Commit: `chore: fotos de tela de referência para o redesign`.

### Task 2: Paleta semântica e tema gerado

**Files:**
- Create: `lib/palette.ts`
- Modify: `scripts/theme.ts` (reescrito), `tests/theme.test.ts` (reescrito), `lib/chart-colors.ts`
- Generated: `app/theme.css`

**Interfaces:**
- Produces:
  - `export type Role = "bg" | "surface" | "surface-2" | "sunken" | "border" | "border-strong" | "text" | "text-2" | "text-3" | "accent" | "accent-strong" | "accent-soft" | "on-accent" | "income" | "income-soft" | "expense" | "expense-soft" | "warning" | "warning-soft" | "info" | "info-soft" | "focus" | "shadow" | "chart-1" | "chart-2" | "chart-3" | "chart-4" | "chart-5" | "chart-6" | "chart-7" | "chart-8"`
  - `export const palette: Record<"dark" | "light", Record<Role, string>>` (hex `#rrggbb`)
  - CSS: cada papel vira `--<role>: r g b;` em `:root` (escuro) e no tema claro, usado como `rgb(var(--surface))` ou `rgb(var(--accent) / 0.12)`. `--shadow-k` continua (1 no escuro, 0.35 no claro).
  - `chartColors(theme)` mantém a forma atual de retorno (`income, incomeFill, expense, expenseFill, grid, tick, tooltip`) e ganha `series: string[]` (chart-1..8), tudo lido de `palette`.

Valores iniciais (o agente pode ajustar a luminosidade só para passar nos testes de contraste, mantendo o tom):

| Papel | Escuro | Claro |
| --- | --- | --- |
| bg | #141311 | #F6F2EA |
| surface | #1C1A17 | #FCFAF6 |
| surface-2 | #24211D | #FFFFFF |
| sunken | #100F0D | #EFE9DE |
| border | #2F2B26 | #E4DCCD |
| border-strong | #463F37 | #CFC4B1 |
| text | #EEE8DD | #1C1A17 |
| text-2 | #BDB3A4 | #57514A |
| text-3 | #8C8376 | #736B5F |
| accent (verde-garrafa) | #8FC1A4 | #1F5B45 |
| accent-strong | #B3D6C1 | #16432F |
| accent-soft | #213229 | #DCE8E0 |
| on-accent | #10140F | #F6F2EA |
| income | = accent | = accent |
| income-soft | = accent-soft | = accent-soft |
| expense (terracota) | #E39A7F | #A4492F |
| expense-soft | #3A2420 | #F3DDD3 |
| warning (ocre) | #D9B26A | #8A5F14 |
| warning-soft | #3A3020 | #F3E6C8 |
| info (ardósia) | #9DB4C6 | #3F5A6E |
| info-soft | #1F2A33 | #DDE6EC |
| focus | #B3D6C1 | #1F5B45 |
| shadow | #000000 | #000000 |
| chart-1..8 | verde-garrafa, terracota, ocre, ardósia, ameixa, sálvia, argila rosada, areia (tons claros no escuro, profundos no claro) | idem |

- [ ] **Step 1: Escrever os testes que falham** em `tests/theme.test.ts`:
  - `paleta: todo papel tem valor nos dois temas` (todas as chaves de `Role` em `palette.dark` e `palette.light`, formato `#rrggbb`).
  - `paleta: contraste de texto (WCAG)`: para `bg`, `surface` e `surface-2` de cada tema: `text ≥ 12`, `text-2 ≥ 7`, `text-3 ≥ 4.5`, `accent ≥ 4.5`, `expense ≥ 4.5`, `warning ≥ 4.5`, `info ≥ 4.5`; `on-accent` sobre `accent ≥ 4.5`.
  - `paleta: texto sobre fundos suaves` (Review Focus 5): `income` sobre `income-soft`, `expense` sobre `expense-soft`, `warning` sobre `warning-soft`, `info` sobre `info-soft`, `text` sobre todos os `*-soft`: todos `≥ 4.5`, nos dois temas.
  - `paleta: séries de gráfico se distinguem do fundo`: cada `chart-n` com contraste `≥ 3` sobre `surface`.
  - `tema: theme.css está em dia com a paleta` (o arquivo contém `--<role>: r g b;` para cada papel nos dois blocos).
  Usar `contrast` e `parseHex` de `lib/oklch.ts`.
- [ ] **Step 2:** Rodar `node --import tsx --test tests/theme.test.ts`. Esperado: FAIL (`lib/palette.ts` não existe).
- [ ] **Step 3:** Criar `lib/palette.ts`. Reescrever `scripts/theme.ts` para gerar `app/theme.css` a partir de `palette`, com os mesmos três blocos de hoje (`:root`, `:root[data-theme="light"]` e a media query `prefers-color-scheme: light`). **Nesta tarefa o gerador mantém também os tokens `--c-xxxxxx` antigos**, para nada quebrar antes do Task 3. Atualizar `lib/chart-colors.ts` para ler de `palette`.
- [ ] **Step 4:** Rodar `npx tsx scripts/theme.ts && node --import tsx --test tests/theme.test.ts`. Esperado: PASS. Os testes antigos de tema que dependem dos tokens hex são substituídos aqui.
- [ ] **Step 5:** Commit: `feat(tema): paleta semântica papel e tinta`.

### Task 3: Migrar as 1.220 cores para os papéis

**Files:**
- Create: `scripts/migrate-tokens.ts` (uso único; fica no repo como registro)
- Modify: `app/globals.css`, `app/light.css`, `scripts/theme.ts`, `tests/theme.test.ts`, os `.tsx` com cor literal (cerca de 67 ocorrências: `grep -rn 'fill="#\|stroke="#\|#[0-9a-fA-F]\{6\}' components app --include=*.tsx`)
- Generated: `app/theme.css`

**Interfaces:**
- Consumes: `palette`, `Role` (Task 2).
- Produces: `globals.css` só usa `rgb(var(--<role>))` / `rgb(var(--<role>) / a)`; `theme.css` só tem papéis; TSX importa cores de `lib/palette.ts` (ou usa `var(--<role>)` em `style`).

- [ ] **Step 1: Escrever os testes que falham** em `tests/theme.test.ts`:
  - `tema: nenhum token antigo --c-xxxxxx` em `app/**/*.css`.
  - `tema: só papéis conhecidos` (todo `var(--x)` de cor em `app/**/*.css` é um `Role`, ou uma variável não-cor já existente como `--font-*`, `--shadow-k`, `--brand-*`).
  - `tema: nenhuma cor literal no CSS` (a regra atual, estendida a `app/**/*.css` exceto `theme.css`).
  - `tema: nenhuma cor literal nos componentes` (nenhum `#rrggbb`/`rgb(` em `components/**/*.tsx` e `app/**/*.tsx`, exceto `lib/palette.ts`).
- [ ] **Step 2:** Rodar os testes. Esperado: FAIL com a lista de tokens antigos.
- [ ] **Step 3:** Escrever `scripts/migrate-tokens.ts`. Ele classifica cada `--c-xxxxxx` em OKLCH (`rgbToOklch` de `lib/oklch.ts`), considerando também a propriedade onde aparece (`background`, `color`, `border-*`, `box-shadow`, `fill`/`stroke`), e grava `work/token-map.json` com `hex → role` e um relatório por papel. Regra de classificação:
  - Croma `< 0.06` (neutros azulados atuais): pela luminosidade, `L < 0.17 → bg`/`sunken`, `< 0.25 → surface`, `< 0.33 → surface-2`, `< 0.45 → border`/`border-strong`, `< 0.62 → text-3`, `< 0.78 → text-2`, resto `text`. `#ffffff` com alfa vira `text` com o mesmo alfa; `#000000` vira `shadow`.
  - Cromáticos, pelo matiz: 140–215° (turquesa, menta) → família `accent`/`income`; 340–30° (rosa, vermelho) → `expense`; 30–100° (laranja, amarelo) → `warning`; 215–320° (azul, lilás) → `info`. Dentro da família, `L < 0.35` vira `*-soft`, `L > 0.85` vira `accent-strong` (só na família accent), resto o papel base.
  - Cores usadas em degradês decorativos (`radial-gradient`/`linear-gradient` só de enfeite) são removidas em vez de mapeadas: o degradê vira o fundo sólido do papel equivalente.
- [ ] **Step 4:** Rodar o script, ler o relatório e corrigir à mão no mapa os casos estranhos (por exemplo um lilás que era a cor de despesa no gráfico vira `expense`). Aplicar o mapa em `globals.css`. Dobrar `light.css` em tokens: o que ele fazia com cor fixa passa a sair da paleta clara; o arquivo fica só com ajustes que não são cor, ou é apagado.
- [ ] **Step 5:** Trocar as cores literais dos `.tsx` por `palette`/`var(--role)`. Tirar do gerador o suporte aos tokens `--c-` e rodar `npx tsx scripts/theme.ts`.
- [ ] **Step 6:** Rodar `node --import tsx --test tests/*.test.ts && npm run typecheck && npm run build && npm run screens -- paleta`. Esperado: tudo passa; as fotos mostram a paleta nova nas 10 páginas, nos dois temas, sem texto ilegível nem elemento sumido. Comparar com `work/screens/antes/`.
- [ ] **Step 7:** Commit: `refactor(tema): 1.220 cores viram 31 papéis`.

### Task 4: Tipografia e linguagem de superfícies

**Files:**
- Modify: `app/layout.tsx`, `app/globals.css`, `components/brand.tsx`, `app/icon.svg`, `app/apple-icon.png` (se a marca mudar de cor), `app/manifest.ts` e `viewport.themeColor` (novo `bg`)
- Create: `app/styles/base.css` (escalas de tipo, raio, sombra, espaço)
- Test: `tests/theme.test.ts`

**Interfaces:**
- Produces: variáveis `--font-serif` (Newsreader) e `--font-sans` (IBM Plex Sans; pesos 400, 500, 600); classe utilitária `.num` (`font-family: var(--font-serif); font-variant-numeric: lining-nums tabular-nums`); escalas `--radius-sm: 6px`, `--radius: 10px`, `--radius-lg: 14px`; `--shadow-1`, `--shadow-2` (sombras curtas e quentes, sem cor); `--ease-out: cubic-bezier(0.2, 0.7, 0.2, 1)`; `--dur-1: 120ms`, `--dur-2: 220ms`, `--dur-3: 420ms`. As tarefas da Fase B usam essas variáveis.

- [ ] **Step 1: Escrever os testes que falham:** `superfícies: nenhum raio acima de 14px em cartões` (nenhum `border-radius` > 14px em `app/**/*.css`, exceto `999px`/`50%` para pílulas e círculos); `superfícies: sem halo` (nenhum `box-shadow` com cor cromática e nenhum `filter: drop-shadow`/`blur(` decorativo; `backdrop-filter` só no menu de celular, se já existir).
- [ ] **Step 2:** Rodar. Esperado: FAIL listando os raios e brilhos atuais.
- [ ] **Step 3:** Ler `node_modules/next/dist/docs/` sobre fontes. Trocar Inter por Newsreader e IBM Plex Sans em `app/layout.tsx`. Aplicar `.num` nos valores grandes (cartões de resumo, saldo, totais de fatura, retrospectiva). Títulos de página (`h1`/`h2` das telas) na serifada. Reduzir raios e trocar sombras e brilhos pelas variáveis novas. Atualizar a cor da marca e `themeColor`.
- [ ] **Step 4:** Rodar `node --import tsx --test tests/*.test.ts && npm run typecheck && npm run build && npm run test:e2e && npm run screens -- base`. Esperado: tudo passa; as fotos mostram as fontes novas e nenhum brilho.
- [ ] **Step 5:** Commit: `feat(visual): tipografia serifada e superfícies sem brilho`. Esta é a base: os quatro agentes da Fase B saem deste commit.

---

## Fase B: quatro agentes em paralelo

Cada agente trabalha num worktree próprio criado a partir do commit final do Task 4 (`superpowers:using-git-worktrees`), num branch `feat/redesign-<parte>`. CSS novo vai no arquivo da sua parte em `app/styles/`, importado em `app/layout.tsx` depois de `globals.css`. Em `components/finance-app.tsx` (4.933 linhas), cada agente mexe só nos trechos da sua parte. Cada agente termina rodando testes, typecheck, build, e2e e `npm run screens -- <parte>`.

### Task 5: Ícones (`feat/redesign-icones`)

**Files:**
- Create: `components/icons.tsx`, `components/icons/category.tsx`
- Modify: `components/category-icons.ts`, os 27 arquivos que importam `lucide-react`, `package.json`
- Test: `tests/icons.test.ts`

**Interfaces:**
- Produces: `components/icons.tsx` exporta, com **os mesmos nomes usados hoje** (os 102 de `lucide-react`, por exemplo `Bell`, `CalendarDays`, `Trash2`), componentes que aceitam `{ size?: number; className?: string; strokeWidth?: number; "aria-hidden"?: boolean; "aria-label"?: string }`, e o tipo `Icon` no lugar de `LucideIcon`. Por trás, `@phosphor-icons/react` com `weight="light"` como padrão. `components/icons/category.tsx` exporta 8 ícones desenhados para o Oika (`home, food, transport, shopping, health, leisure, sporadic, income`), SVG 24×24, traço 1.5, pontas arredondadas, mesma linguagem do Phosphor light, `currentColor`.

- [ ] **Step 1:** Vetar a dependência com `supermatt:dependency-vetting` (`@phosphor-icons/react`: licença MIT, manutenção, tamanho com import por ícone). Se for reprovada, usar outro conjunto de traço fino com licença livre e registrar o motivo no commit.
- [ ] **Step 2: Escrever os testes que falham** em `tests/icons.test.ts`: `ícones: nenhum import de lucide-react` em `components/`, `app/`, `lib/`; `ícones: categorias têm ícone próprio` (as 8 chaves de `categoryIcons` apontam para `components/icons/category.tsx`); `ícones: lucide-react saiu do package.json`.
- [ ] **Step 3:** Rodar. Esperado: FAIL.
- [ ] **Step 4:** Instalar, criar `components/icons.tsx` e os ícones de categoria, trocar os imports (`from "lucide-react"` → `from "@/components/icons"`), remover `lucide-react`.
- [ ] **Step 5:** Rodar testes, typecheck, build, e2e e `npm run screens -- icones`. Esperado: PASS; nas fotos, nenhum ícone faltando ou desalinhado.
- [ ] **Step 6:** Commit: `feat(visual): ícones de traço fino e ícones de categoria próprios`.

### Task 6: Gráficos (`feat/redesign-graficos`)

**Files:**
- Create: `lib/chart-data.ts`, `components/charts/chart-tooltip.tsx`, `components/charts/cashflow-waterfall.tsx`, `components/charts/spending-heatmap.tsx`, `app/styles/charts.css`
- Modify: `components/finance-app.tsx` (gráfico de área da Visão geral, perto da linha 2867), `components/invest-page.tsx` (perto da linha 506), `components/reports.tsx`, `components/spending-ring.tsx`
- Test: `tests/chart-data.test.ts`

**Interfaces:**
- Consumes: `chartColors(theme)` com `series` (Task 2), `brl`/`brlCompact` de `lib/money.ts`, `--font-serif` (Task 4).
- Produces:
  - `waterfallSteps(income: number, expensesByCategory: { id: string; label: string; cents: number }[], maxBars?: number): { label: string; start: number; end: number; kind: "income" | "expense" | "total" }[]` (centavos; categorias além de `maxBars`, padrão 6, somadas em "Outros"; último passo `total` de 0 até o resultado).
  - `heatmapDays(month: string /* "YYYY-MM" */, expenses: { date: string; cents: number }[]): { date: string; cents: number; level: 0 | 1 | 2 | 3 | 4 }[]` (um item por dia do mês; níveis por quantis dos dias com gasto; dia sem gasto = nível 0).
  - `<ChartTooltip>` usado por todos os gráficos Recharts; `<CashflowWaterfall steps={...} />`; `<SpendingHeatmap days={...} onPickDay={(date) => void} />`.

- [ ] **Step 1: Escrever os testes que falham** em `tests/chart-data.test.ts`:
  - `cascata: receita, despesas e total` (`waterfallSteps(500000, [{id:"food",label:"Alimentação",cents:120000},{id:"home",label:"Casa",cents:200000}])` → 4 passos; o último é `{kind:"total", start:0, end:180000}`).
  - `cascata: mês negativo` (Review Focus 3): receita 100000, despesas 150000 → total `end: -50000`.
  - `cascata: agrupa em Outros` (8 categorias, `maxBars` 6 → 6 barras de despesa, a última chamada "Outros" com a soma).
  - `cascata: mês vazio` (Review Focus 2): `waterfallSteps(0, [])` → `[]`.
  - `calor: um dia por dia do mês` (`heatmapDays("2026-02", [])` → 28 itens, todos nível 0).
  - `calor: níveis por quantis` (gastos crescentes em 4 dias → níveis 1, 2, 3, 4; dia sem gasto → 0); nenhum `NaN`.
- [ ] **Step 2:** Rodar `node --import tsx --test tests/chart-data.test.ts`. Esperado: FAIL.
- [ ] **Step 3:** Implementar `lib/chart-data.ts`.
- [ ] **Step 4:** Rodar. Esperado: PASS.
- [ ] **Step 5:** Estilo editorial nos gráficos existentes: linha de 1.5px, área com degradê vertical de no máximo 18% de opacidade para 0, grade só horizontal e tracejada em `border`, sem eixo Y quando o rótulo direto bastar, rótulo do último ponto direto na série (sem legenda), `<ChartTooltip>` com data por extenso e valores em `.num`. Colocar `<CashflowWaterfall>` na Visão geral (logo abaixo do resumo do mês) e `<SpendingHeatmap>` em Relatórios; tocar num dia do calor abre o Calendário naquele dia (mesmo caminho já usado pelas notificações: `setCalendarDay`). Mês vazio mostra o `components/empty-state.tsx` no lugar do gráfico.
- [ ] **Step 6:** Rodar testes, typecheck, build, e2e e `npm run screens -- graficos`. Esperado: PASS; gráficos legíveis nos dois temas e em 390px.
- [ ] **Step 7:** Commit: `feat(graficos): estilo editorial, cascata do mês e calendário de calor`.

### Task 7: Animações e interações (`feat/redesign-animacoes`)

**Files:**
- Create: `lib/motion.ts`, `components/animated-number.tsx`, `app/styles/motion.css`
- Modify: `components/overview-hero.tsx`, `components/summary-line.tsx`, `components/finance-app.tsx` (troca de mês, retorno ao salvar), `components/sheet.tsx`
- Test: `tests/motion.test.ts`

**Interfaces:**
- Consumes: `--ease-out`, `--dur-1..3` (Task 4); `brl`, `setMoneyHidden` e o estado de modo discreto de `lib/money.ts`.
- Produces:
  - `countUpFrames(from: number, to: number, durationMs: number, fps?: number): number[]` (centavos inteiros, ease-out, último quadro exatamente `to`).
  - `prefersReducedMotion(): boolean`.
  - `<AnimatedNumber cents={number} format={(c: number) => string} />`: anima entre valores; com movimento reduzido ou modo discreto, mostra o valor final direto.

- [ ] **Step 1: Escrever os testes que falham** em `tests/motion.test.ts`:
  - `contagem: termina no valor exato` (`countUpFrames(0, 123456, 600).at(-1) === 123456`; todos inteiros; crescente).
  - `contagem: valor negativo` (`countUpFrames(1000, -5000, 600)` decrescente até `-5000`).
  - `contagem: sem mudança` (`countUpFrames(500, 500, 600)` → `[500]`).
  - `discreto: nenhum quadro mostra valor` (Review Focus 1): com `setMoneyHidden(true)`, renderizar `<AnimatedNumber>` com `react-dom/server` ao mudar de valor só produz "R$ •••". Se a renderização no servidor não cobrir a animação, testar a função que escolhe o quadro: `framesToShow(hidden: true, ...)` → `[valor final formatado]`.
- [ ] **Step 2:** Rodar. Esperado: FAIL.
- [ ] **Step 3:** Implementar `lib/motion.ts` e `<AnimatedNumber>` (`requestAnimationFrame`, sem biblioteca nova).
- [ ] **Step 4:** Rodar. Esperado: PASS.
- [ ] **Step 5:** Aplicar: números do resumo e do saldo contam ao trocar de mês; o conteúdo do mês desliza 12px e esmaece na direção da troca (anterior para a direita, seguinte para a esquerda, combinando com o gesto de deslizar); folhas (`sheet.tsx`) sobem com `--dur-2`; ao salvar um lançamento, a linha nova aparece com um realce de `accent-soft` que some em `--dur-3`; botões com estado de pressionado (`scale(0.98)`) e foco visível com `focus`. Em `motion.css`, um bloco `@media (prefers-reduced-motion: reduce)` zera transições e animações.
- [ ] **Step 6:** Adicionar um teste e2e em `tests/e2e/layout.spec.ts`: `movimento reduzido: números aparecem sem animação` (`page.emulateMedia({ reducedMotion: "reduce" })`, trocar de mês, o valor final está presente no primeiro quadro). Rodar testes, typecheck, build, e2e e `npm run screens -- animacoes`. Esperado: PASS.
- [ ] **Step 7:** Commit: `feat(movimento): números que contam, troca de mês e retorno ao salvar`.

### Task 8: Layout das telas (`feat/redesign-layout`)

**Files:**
- Create: `app/styles/layout.css`
- Modify: `components/finance-app.tsx` (menu lateral, barra do topo, Visão geral, Transações), `components/calendar-tools.tsx`, `components/overview-hero.tsx`, `components/month-timeline.tsx`, `components/daily-allowance.tsx`, `app/globals.css` (só para remover regras que `layout.css` substitui)
- Test: `tests/e2e/layout.spec.ts`

**Interfaces:**
- Consumes: papéis (Task 2), `--font-serif`, `.num`, escalas (Task 4).
- Produces: nada que outras tarefas usem.

- [ ] **Step 1: Escrever os testes e2e que falham** em `tests/e2e/layout.spec.ts`:
  - `390px: nenhuma página rola na horizontal` (Review Focus 4): para cada página do menu, `document.documentElement.scrollWidth <= 390`.
  - `390px: deslizar troca o mês na Visão geral` (gesto de toque da esquerda para a direita muda o rótulo do mês para o anterior).
  Se esses testes já passarem antes da mudança, eles ficam como proteção e o passo seguinte segue normalmente.
- [ ] **Step 2:** Rodar `npm run build && npx playwright test tests/e2e/layout.spec.ts`.
- [ ] **Step 3:** Redesenhar, nesta ordem de prioridade:
  1. **Menu lateral e barra do topo:** fundo `surface`, separação por linha fina, grupos com rótulo pequeno em versalete, item ativo com barra de 2px em `accent` (sem pílula com brilho).
  2. **Visão geral:** o resultado do mês como manchete em `.num` grande (serifada), receita e despesa ao lado em tamanho menor, depois a cascata (Task 6 entra aqui), depois a lista "para onde vai o dinheiro". Grade de 12 colunas no desktop e uma coluna no celular, com respiro generoso (múltiplos de 8px).
  3. **Transações:** linhas mais compactas, valor alinhado à direita em `.num`, data agrupando as linhas por dia com cabeçalho discreto, categoria como ícone + texto `text-2`.
  4. **Calendário:** grade com linhas finas, dia de hoje marcado por um círculo em `accent`, valores do dia em `.num` pequeno.
- [ ] **Step 4:** Rodar testes, typecheck, build, e2e e `npm run screens -- layout`. Esperado: PASS; comparar com `work/screens/base/`.
- [ ] **Step 5:** Commit: `feat(layout): menu, Visão geral, Transações e Calendário redesenhados`.

---

## Fase C: integração e revisão

### Task 9: Juntar, revisar e abrir o PR

**Files:**
- Modify: o que os conflitos exigirem; `README.md` (uma linha em Recursos sobre o visual, se couber)

- [ ] **Step 1:** Em `feat/redesign`, fazer o merge dos quatro branches nesta ordem: ícones, gráficos, animações, layout. Resolver os conflitos em `components/finance-app.tsx` mantendo as mudanças das duas partes (`superpowers:resolving-merge-conflicts` se ajudar).
- [ ] **Step 2:** Rodar `node --import tsx --test tests/*.test.ts && npm run typecheck && npm run build && npm run test:api && npm run test:e2e && npm run screens -- depois`. Esperado: tudo passa.
- [ ] **Step 3:** Revisão visual por um agente novo, sem contexto desta conversa: recebe `work/screens/antes/` e `work/screens/depois/` e o spec, e aponta tudo o que ainda parece "feito por IA", ilegível, desalinhado ou inconsistente entre telas e temas. Corrigir o que ele apontar e tirar as fotos de novo.
- [ ] **Step 4:** Revisão de código do branch inteiro (`superpowers:requesting-code-review`).
- [ ] **Step 5:** Push de `feat/redesign` e PR para `main` com fotos antes/depois de três telas no corpo. Não fazer merge: quem integra é o dono do repositório.
