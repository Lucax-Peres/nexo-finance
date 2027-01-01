# Bens da casa: total gasto, orçamento e "Adicionar bem" — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mostrar no topo de Planos de compra o total já gasto em bens e o orçamento dos planos, e permitir adicionar um bem direto.

**Architecture:** Cálculos em `lib/purchases.ts` (puros, testados com node:test); a página `components/purchases-page.tsx` só exibe. O bem adicionado é um `Purchase` com `bought.recorded: false`, salvo pela ação `planning` já existente.

**Tech Stack:** Next.js 16, React 19, TypeScript, node:test, Playwright.

**Spec:** docs/superpowers/specs/2027-01-01-bens-e-orcamento-design.md

## Global Constraints
- Textos em português, como no spec: "Já gasto em bens", "Orçamento dos planos", "Adicionar bem", "Adicionar aos bens".
- O bem adicionado nunca cria lançamento em Transações (`recorded: false`).
- 4 quadros no topo; valores não podem ser cortados no celular (teste existente em finance.spec.ts).
- Nada de dados reais do casal em commits/PR (repo público).

## Review Focus
- Bem parcelado adicionado direto: entra em "Falta pagar" e "Parcelas deste mês" como um comprado pelo plano.
- Bem sem nome ou com valor zero: a janela mostra o erro e continua aberta.
- Sem bens e sem planos: quadros mostram R$ 0,00 com texto de vazio, sem "NaN".
- Editar a garantia / remover um bem adicionado direto funciona igual aos outros.
- Guardado maior que o preço não deixa "falta juntar" negativo.

---

### Task 1: cálculos e montagem do bem (lib)

**Files:** Modify `lib/purchases.ts`; Test `tests/compras-calendario.test.ts`

**Interfaces — Produces:**
- `purchasesMonth(...)` ganha `spent: number` (soma de `bought.price` dos bens), `spentCount: number`, `toSave: number` (= `max(0, plannedTotal - saved)`); remove `paid`? Não — mantém `paid` (usado em testes).
- `boughtFrom(input: BuyInput, record: boolean): NonNullable<Purchase["bought"]>` — extraído de `buyPurchase` (mesma regra de parcelas: `parts` = cartão quando lançado no cartão, senão `input.installments`).
- `newGood(name: string, input: Omit<BuyInput, "record" | "owner" | "payment">, id: string, today: string): Purchase` — `price = saved = input.price`, `priority "medium"`, `wantedBy 0`, `createdAt today`, `bought = boughtFrom(..., false)`.

- [ ] Teste `"bem adicionado direto entra nos bens, fora dos gastos, e conta no total"`: `newGood("Geladeira", {date:"2026-06-10", price:350000, installments:10, installmentsPaid:4, firstDue:"2026-07-10"}, "g", "2026-12-15")` → `bought.recorded === false`, `bought.installments === 10`, passa em `planningSchema`; com um plano de 200000 (saved 50000): `purchasesMonth` → `spent 350000`, `spentCount 1`, `remaining 210000`, `toSave 150000`.
- [ ] Rodar `node --import tsx --test tests/compras-calendario.test.ts` → falha.
- [ ] Implementar; `buyPurchase` passa a usar `boughtFrom`.
- [ ] Rodar todos os unit → passam. Commit.

### Task 2: quadros e "Adicionar bem" (UI)

**Files:** Modify `components/purchases-page.tsx`; Test `tests/e2e/finance.spec.ts`

- Quadros: "Já gasto em bens" (`Wallet`? usar `PackageCheck`) valor `month.spent`, detalhe `N itens · R$ X ainda em parcelas` / `N itens · tudo quitado` / `Nenhum bem registrado`; "Orçamento dos planos" (`PiggyBank`) valor `month.plannedTotal`, detalhe `R$ X guardado · falta juntar R$ Y` / `Nada planejado ainda`, com a barra; "Parcelas deste mês" e "Falta pagar" como estão. "Já pago" sai.
- `BuyForm` ganha modo sem `purchase`: mostra campo "O que é" (name, obrigatório), valor sem padrão, sem interruptor de Transações, botão "Adicionar aos bens"; `onBuy(input, name?)`.
- Toolbar: em `tab === "goods"`, botão "Adicionar bem" abre `Sheet` "Adicionar bem" com esse formulário; salva com `savePurchases` e fecha; erro fica na janela.
- [ ] E2E no teste de planos existente: após comprar, "Adicionar bem" "Sofá antigo" 2.000,00 → aparece em `.purchase-good`, "Não conta como gasto"; quadro "Já gasto em bens" contém o total esperado; "Orçamento dos planos" contém o total dos planos restantes.
- [ ] typecheck, build, playwright completo → passam. Commit.
