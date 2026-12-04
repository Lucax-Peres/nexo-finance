"use client";

import { useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  ChartNoAxesCombined,
  HeartHandshake,
  Landmark,
  LockKeyhole,
  PiggyBank,
  Search,
  ShoppingBag,
  Smartphone,
  Tags,
  Upload,
  Wallet,
} from "lucide-react";
import { normalize } from "@/lib/domain";

const guides = [
  {
    title: "Comece por aqui",
    category: "Começar",
    icon: BookOpen,
    summary:
      "Escolha o mês, registre algumas movimentações e explore os dados da casa.",
    steps: [
      "Ao lado do título, use ‹ › ou a lista do mês para trocar o período. Os meses à frente ficam em “Planejar”.",
      "Toque em Novo lançamento para registrar o que entrou ou saiu.",
      "Use Tudo, Da casa e Só meu para ver tudo, só o que é da casa ou só o que é seu.",
    ],
    action: { page: "transactions", label: "Abrir Transações" },
  },
  {
    title: "Lançar o que entra e o que sai",
    category: "Lançamentos",
    icon: Wallet,
    summary:
      "Mantenha os movimentos atualizados e escolha como cada lançamento será organizado.",
    steps: [
      "Em Novo lançamento, escolha Saiu ou Entrou e informe valor e descrição. A categoria vem sozinha, pelo que você costuma lançar; toque em outra para trocar.",
      "No valor, os dígitos entram pelos centavos, como no app do banco: 4590 vira 45,90. Com vírgula, 4590, vira 4.590,00.",
      "Escolha se o lançamento é “Da casa”, que os dois veem, ou “Só meu”, que só você vê.",
      "Lançou errado? Toque em “Desfazer” no aviso que aparece logo depois de salvar.",
      "Para agilizar, escreva ou fale no topo uma frase como “gastei 32,50 no mercado ontem”: o formulário se preenche enquanto você escreve.",
      "Os gastos que se repetem aparecem em Frequentes, no topo: um toque preenche valor, categoria e visibilidade.",
      "Em uma loja, toque em “Ler QR da nota” e fotografe o QR code da nota fiscal: loja, valor e data são preenchidos. “Foto do comprovante” guarda a imagem junto do lançamento.",
      "Para repetir um gasto antigo, abra o lançamento e toque em “Lançar de novo hoje”.",
    ],
    action: { page: "transactions", label: "Abrir Transações" },
  },
  {
    title: "Usar o Oika no celular",
    category: "Celular",
    icon: Smartphone,
    summary:
      "Face ID, modo discreto, bloqueio, gestos, atalho da Siri e uso sem internet.",
    steps: [
      "Instale o Oika na tela inicial: no iPhone, toque em Compartilhar → Adicionar à Tela de Início, no Safari; no Android, use “Instalar Oika”, no rodapé, ou o menu do navegador.",
      "Ative os avisos de vencimento no sino, no topo. No iPhone, eles funcionam com o Oika instalado na tela inicial.",
      "Cada conta que vence hoje ou amanhã chega num aviso próprio. Tocar nele abre o Calendário no dia; onde o celular mostra botões (Android, computador), “Marcar como paga” abre o Oika pedindo só a confirmação e já lança a despesa.",
      "No perfil, em “Neste aparelho”, cadastre o Face ID ou a digital. Depois, na tela de entrada, toque em “Entrar com Face ID ou digital”.",
      "O olho, no topo, esconde os valores (R$ •••) para abrir o app em público. Ao sair do app, a tela fica coberta para o seletor de apps não mostrar seus valores.",
      "Em “Bloquear o app”, escolha depois de quanto tempo sem uso o Oika pede o Face ID ou a digital de novo.",
      "Deslize para os lados na Visão geral, em Transações e no Calendário para trocar de mês. No Calendário do celular, deslize um item para a direita para pagar ou receber e lançar.",
      "Atalho da Siri (iPhone): no app Atalhos, toque em + → Adicionar Ação → “Abrir URLs” e cole o endereço do Oika terminado em /?nova-despesa=1. Dê o nome “Nova despesa”. Depois é só dizer “E aí Siri, nova despesa”. O atalho abre no Safari, então entre na sua conta uma vez por lá também.",
      "Sem internet, o Oika mostra uma página para anotar o gasto. Ele é enviado quando você abrir o app conectado.",
      "No Android, em um app do banco, use Compartilhar → Oika para mandar o extrato (CSV, OFX ou Excel) direto para a importação.",
      "Quando sair uma versão nova, aparece “Nova versão do Oika disponível”: toque em Atualizar.",
    ],
    action: { page: "transactions", label: "Abrir Transações" },
  },
  {
    title: "Importar um extrato",
    category: "Importar",
    icon: Upload,
    summary:
      "Traga movimentos de um arquivo e revise os dados antes de adicioná-los.",
    steps: [
      "Abra Importar extrato e selecione um arquivo CSV, Excel (.xlsx) ou OFX.",
      "Confira a prévia: você pode revisar categorias e identificar duplicidades.",
      "Confirme a importação para salvar os lançamentos aceitos.",
    ],
    action: { page: "import", label: "Abrir Importar extrato" },
  },
  {
    title: "Exportar seus lançamentos",
    category: "Importar",
    icon: BookOpen,
    summary:
      "Baixe uma cópia em CSV ou Excel do que está visível na lista de lançamentos.",
    steps: [
      "Em Transações, selecione o mês e aplique os filtros desejados.",
      "Escolha CSV ou Excel. A exportação inclui somente os lançamentos exibidos.",
      "O arquivo é gerado no seu dispositivo; modelos de importação ficam na seção Importar extrato.",
    ],
    action: { page: "transactions", label: "Abrir Transações" },
  },
  {
    title: "Organizar categorias e regras",
    category: "Organizar",
    icon: Tags,
    summary:
      "Personalize as categorias e automatize a classificação de novas importações.",
    steps: [
      "Em Categorias e regras, crie categorias que façam sentido para sua rotina.",
      "Crie uma regra com uma palavra-chave da descrição e a categoria desejada.",
      "As regras valem para próximas importações; revise e ajuste os itens na prévia.",
    ],
    action: { page: "categories", label: "Abrir Categorias e regras" },
  },
  {
    title: "Planejar seu orçamento",
    category: "Planejar",
    icon: PiggyBank,
    summary:
      "Distribua sua renda entre necessidades, desejos e metas, com percentuais ajustáveis.",
    steps: [
      "Abra Orçamento pessoal e informe sua renda mensal.",
      "Ajuste a divisão sugerida ou defina os percentuais de cada parte.",
      "Acompanhe os gastos do mês e use o histórico como referência.",
    ],
    action: { page: "budgets", label: "Abrir Orçamento pessoal" },
  },
  {
    title: "Acompanhar contas e calendário",
    category: "Planejar",
    icon: CalendarDays,
    summary:
      "Organize vencimentos, assinaturas, contas fixas e entradas previstas.",
    steps: [
      "Cadastre contas e assinaturas em Contas e assinaturas para acompanhar recorrências.",
      "Consulte o Calendário para ver compromissos e entradas do mês.",
      "Ao marcar uma conta como paga pelo calendário, o Oika registra a despesa correspondente.",
      "Para mudar a data, arraste o item para outro dia (no computador) ou segure o item por um instante (no celular). Também dá pelo menu ⋯ do item. Contas mensais mudam só naquele mês; logo após mover, aparece “Desfazer”.",
      "Os lançamentos do mês aparecem no dia em que foram feitos; uma despesa ou receita com data futura vira um item agendado e entra no saldo quando for marcada como paga ou recebida.",
      "Itens “Só meu” ficam só para você. Para ver tudo na agenda do celular, crie o link em “Ver no Google Agenda ou no iPhone”.",
    ],
    action: { page: "calendar", label: "Abrir Calendário" },
  },
  {
    title: "Previsão do mês e quanto dá para gastar",
    category: "Planejar",
    icon: Wallet,
    summary:
      "Veja quanto deve sobrar no fim do mês e quanto dá para gastar por dia até lá.",
    steps: [
      "A previsão soma o que já entrou e saiu, as entradas e contas do Calendário e o gasto do dia a dia dos últimos meses.",
      "O salário e as contas que se repetem todo mês no histórico entram sozinhos, no dia de costume, mesmo sem estar no Calendário.",
      "Em Premissas da previsão, desligue o que não deve contar. A escolha fica guardada só para você.",
      "“Dá para gastar hoje” mostra quanto cabe por dia até o fim do mês, já contando as contas e o que ainda entra.",
      "No topo da Visão geral ficam o resultado, o quanto dá por dia e as próximas contas: “Pagar” marca a conta como paga e já lança a despesa.",
    ],
    action: { page: "overview", label: "Abrir Visão geral" },
  },
  {
    title: "Planos de compra",
    category: "Planejar",
    icon: ShoppingBag,
    summary:
      "Liste o que vocês querem comprar, guardem aos poucos e acompanhem os bens da casa.",
    steps: [
      "Em Planos de compra, toque em “Novo plano” e informe o preço estimado, a prioridade e a data desejada.",
      "Use “Guardar” para anotar quanto já separaram; o Oika sugere quanto guardar por mês.",
      "Ao comprar, toque em “Comprado”: a despesa entra em Transações (até no cartão parcelado) e o item vai para os bens da casa, com aviso antes do fim da garantia.",
    ],
    action: { page: "purchases", label: "Abrir Planos de compra" },
  },
  {
    title: "Entender os insights e relatórios",
    category: "Analisar",
    icon: ChartNoAxesCombined,
    summary:
      "Veja tendências dos lançamentos e ferramentas para revisar o planejamento.",
    steps: [
      "Insights resume padrões dos lançamentos visíveis no período.",
      "Na Ferramentas, consulte fechamentos, relatórios anuais, previsões e possíveis duplicidades.",
      "Nos primeiros dias do mês, a Visão geral mostra a retrospectiva do mês que passou: quanto entrou, saiu e sobrou, o maior gasto, a categoria que mais mudou e a meta mais perto. Em Relatórios, “Ver retrospectiva” abre a de qualquer mês.",
      "Use as sugestões como apoio: elas não substituem a conferência dos seus dados.",
    ],
    action: { page: "workspace", label: "Abrir Ferramentas" },
  },
  {
    title: "Fazer o acerto do casal",
    category: "Analisar",
    icon: HeartHandshake,
    summary:
      "Entenda como as despesas da casa se dividem entre vocês dois.",
    steps: [
      "Lance as despesas “Da casa” e informe quem pagou.",
      "Em Acerto do casal, o quadro do topo diz quem deve quanto para quem; abaixo ficam a divisão, as chaves Pix e os acertos registrados.",
      "Com a chave Pix de quem recebe cadastrada, “Pagar com Pix” mostra o QR Code e o Pix copia e cola com o valor exato; depois de pagar no banco, toque em “Já paguei”.",
      "Acertos registrados são anotações para controle: o dinheiro só sai pelo app do banco.",
      "Use “Enviar resumo” para mandar o mês do casal na conversa.",
    ],
    action: { page: "couple", label: "Abrir Acerto do casal" },
  },
  {
    title: "Simular investimentos",
    category: "Analisar",
    icon: Landmark,
    summary:
      "Compare cenários educativos de renda fixa e explore indicadores disponíveis.",
    steps: [
      "Informe valor inicial, aportes e prazo no simulador.",
      "Compare os resultados estimados entre alternativas.",
      "As simulações são educativas, não são recomendação de investimento.",
    ],
    action: { page: "invest", label: "Abrir Investimentos" },
  },
  {
    title: "Privacidade e seus dados",
    category: "Privacidade",
    icon: LockKeyhole,
    summary:
      "Saiba onde os dados ficam e a diferença entre “Da casa” e “Só meu”.",
    steps: [
      "No espaço local, os dados ficam neste navegador. Entre na sua conta para usar o espaço privado.",
      "No espaço privado, cada um vê os lançamentos da casa e os seus “Só meu”, nunca os “Só meu” do outro.",
      "Marque cada lançamento como “Da casa” ou “Só meu” e use Tudo, Da casa e Só meu para revisar.",
      "O Oika não conecta bancos automaticamente: importações e lançamentos são iniciados por você.",
    ],
    action: { page: "settings", label: "Abrir Configurações" },
  },
];

const topics = [
  "Todos os temas",
  ...new Set(guides.map((guide) => guide.category)),
];

export default function HelpCenter({
  onNavigate,
}: {
  onNavigate: (page: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState("Todos os temas");
  const filteredGuides = useMemo(() => {
    const search = normalize(query.trim());
    return guides.filter((guide) => {
      if (topic !== "Todos os temas" && guide.category !== topic) return false;
      return (
        !search ||
        normalize(
          [guide.title, guide.category, guide.summary, ...guide.steps].join(
            " ",
          ),
        ).includes(search)
      );
    });
  }, [query, topic]);
  const [openGuide, setOpenGuide] = useState<string | null>(null);

  return (
    <section className="help-center" aria-label="Ajuda e documentação">
      <div className="help-tools">
        <label className="help-search">
          <Search size={17} aria-hidden="true" />
          <input
            aria-label="Buscar na documentação"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Ex.: importar extrato, orçamento..."
          />
        </label>
        <div className="help-topics" role="group" aria-label="Filtrar por tema">
          {topics.map((item) => (
            <button
              key={item}
              type="button"
              className={topic === item ? "active" : ""}
              aria-pressed={topic === item}
              onClick={() => setTopic(item)}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      <p className="help-result-count" role="status" aria-live="polite">
        {filteredGuides.length
          ? `${filteredGuides.length} ${filteredGuides.length === 1 ? "guia encontrado" : "guias encontrados"}`
          : "Nenhum guia encontrado"}
      </p>

      {filteredGuides.length ? (
        <div className="help-guides">
          {filteredGuides.map((guide) => {
            const Icon = guide.icon,
              // A search opens what it finds; otherwise one guide at a time.
              expanded = Boolean(query.trim()) || openGuide === guide.title;
            return (
              <article
                className={expanded ? "help-guide open" : "help-guide"}
                key={guide.title}
              >
                <h3>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => setOpenGuide(expanded ? null : guide.title)}
                  >
                    <span className="help-guide-icon" aria-hidden="true">
                      <Icon size={17} />
                    </span>
                    <span className="help-guide-head">
                      {guide.title}
                      <small>{guide.summary}</small>
                    </span>
                  </button>
                </h3>
                {expanded && (
                  <div className="help-guide-body">
                    <ol>
                      {guide.steps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                    <button
                      type="button"
                      className="help-guide-link"
                      onClick={() => onNavigate(guide.action.page)}
                    >
                      {guide.action.label} <ArrowRight size={14} />
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="help-empty panel">
          <Search size={21} />
          <strong>Não encontramos esse guia.</strong>
          <p>Tente outras palavras ou limpe a busca e o tema selecionado.</p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setTopic("Todos os temas");
            }}
          >
            Limpar busca
          </button>
        </div>
      )}
    </section>
  );
}
