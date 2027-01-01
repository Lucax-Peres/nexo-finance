# Bens da casa: total gasto, orçamento e "Adicionar bem"

## Por quê
O casal quer ver, no topo de Planos de compra, quanto já gastou em tudo o que
comprou para a casa e quanto ainda vai gastar com os planos da fila. E quer
registrar bens comprados antes do app (ou fora dos planos), que hoje só entram
passando por um plano.

## O que muda
Os 4 quadros do topo passam a ser:

1. **Já gasto em bens** — soma do valor pago de todos os bens da casa (com o
   que ainda está em parcelas). Detalhe: "N itens · R$ X ainda em parcelas"
   (ou "Tudo quitado" / "Nenhum bem registrado").
2. **Orçamento dos planos** — soma dos planos ainda não comprados. Detalhe:
   "R$ X guardado · falta juntar R$ Y", com a barra de progresso.
   Substitui "Guardado para os planos".
3. **Parcelas deste mês** — como está.
4. **Falta pagar** — como está.

"Já pago" sai (era só das parcelas e repetia as "Parcelas deste mês").

**Adicionar bem**: na sub-aba "Bens da casa", um botão no lugar de "Novo
plano" abre uma janela com: o que é, valor pago, data da compra, parcelas
(1ª parcela e já pagas, quando parcelado), loja e garantia — os mesmos campos
de "Marcar como comprado", sem o interruptor de lançar em Transações. O bem
entra direto nos bens da casa e não conta como gasto (não mexe no saldo, no
Calendário nem no "Deve sobrar").

## Abordagens
- **Reorganizar os 4 quadros (escolhida)**: cabe no celular sem apertar.
- Acrescentar 2 quadros (6 no total): aperta no celular e repete números.
- Painel separado acima dos quadros: mais espaço, mas afasta os números do
  resto do controle.

## Fora do escopo
Depreciação ("quanto vale hoje"), categorias e "quem pagou" dos bens.

## Decisões do construtor
- O bem adicionado é um item de plano já comprado (`bought.recorded: false`),
  salvo pela ação `planning` existente — sem mudança no servidor.
- O objeto `bought` passa a ser montado por uma função única, usada por
  "Marcar como comprado" e por "Adicionar bem".
