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
      "Use o seletor de período no topo para escolher o mês que quer acompanhar.",
      "Abra Transações e escolha Nova transação para registrar uma receita ou despesa.",
      "Use os filtros de visibilidade para alternar entre todos os dados visíveis, compartilhados e pessoais.",
    ],
    action: { page: "transactions", label: "Abrir Transações" },
  },
  {
    title: "Registrar receitas e despesas",
    category: "Lançamentos",
    icon: Wallet,
    summary:
      "Mantenha os movimentos atualizados e escolha como cada lançamento será organizado.",
    steps: [
      "Em Nova transação, informe descrição, valor, data, conta e categoria.",
      "Escolha se o lançamento é pessoal ou compartilhado.",
      "Para agilizar, use a captura rápida com frases como “gastei 32,50 no mercado”.",
      "Os gastos que se repetem aparecem em Frequentes, no topo: um toque preenche valor, categoria e visibilidade.",
      "Em uma loja, toque em “Ler QR da nota” e fotografe o QR code da nota fiscal: loja, valor e data são preenchidos. “Foto do comprovante” guarda a imagem junto do lançamento.",
      "Para repetir um gasto antigo, abra o lançamento e toque em “Lançar de novo hoje”.",
    ],
    action: { page: "transactions", label: "Abrir Transações" },
  },
  {
    title: "Usar o NEXO no celular",
    category: "Celular",
    icon: Smartphone,
    summary:
      "Face ID, modo discreto, bloqueio, gestos, atalho da Siri e uso sem internet.",
    steps: [
      "Instale o NEXO na tela inicial: no iPhone, toque em Compartilhar → Adicionar à Tela de Início, no Safari; no Android, use “Instalar NEXO”, no rodapé, ou o menu do navegador.",
      "Ative os avisos de vencimento no sino, no topo. No iPhone, eles funcionam com o NEXO instalado na tela inicial.",
      "No perfil, em “Neste aparelho”, cadastre o Face ID ou a digital. Depois, na tela de entrada, toque em “Entrar com Face ID ou digital”.",
      "O olho, no topo, esconde os valores (R$ •••) para abrir o app em público. Ao sair do app, a tela fica coberta para o seletor de apps não mostrar seus valores.",
      "Em “Bloquear o app”, escolha depois de quanto tempo sem uso o NEXO pede o Face ID ou a digital de novo.",
      "Deslize para os lados na Visão geral, em Transações e no Calendário para trocar de mês. No Calendário do celular, deslize um item para a direita para pagar ou receber e lançar.",
      "Atalho da Siri (iPhone): no app Atalhos, toque em + → Adicionar Ação → “Abrir URLs” e cole o endereço do NEXO terminado em /?nova-despesa=1. Dê o nome “Nova despesa”. Depois é só dizer “E aí Siri, nova despesa”. O atalho abre no Safari, então entre na sua conta uma vez por lá também.",
      "Sem internet, o NEXO mostra uma página para anotar o gasto. Ele é enviado quando você abrir o app conectado.",
      "No Android, em um app do banco, use Compartilhar → NEXO para mandar o extrato (CSV, OFX ou Excel) direto para a importação.",
      "Quando sair uma versão nova, aparece “Nova versão do NEXO disponível”: toque em Atualizar.",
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
      "Baixe uma cópia em CSV ou Excel do que está visível na lista de transações.",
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
      "Ao marcar uma conta como paga pelo calendário, o NEXO registra a despesa correspondente.",
      "Os lançamentos do mês aparecem no dia em que foram feitos; uma despesa ou receita com data futura vira um item agendado e entra no saldo quando for marcada como paga ou recebida.",
      "Itens pessoais ficam só para você. Para ver tudo na agenda do celular, crie o link em “Ver no Google Agenda ou no iPhone”.",
    ],
    action: { page: "calendar", label: "Abrir Calendário" },
  },
  {
    title: "Planejar compras do casal",
    category: "Planejar",
    icon: ShoppingBag,
    summary:
      "Liste o que vocês querem comprar, guardem aos poucos e acompanhem os bens da casa.",
    steps: [
      "Em Compras do casal, adicione o item com preço estimado, prioridade e data desejada.",
      "Use “Guardar” para anotar quanto já separaram; o NEXO sugere quanto guardar por mês.",
      "Ao comprar, marque como comprado: a despesa entra em Transações (até no cartão parcelado) e o item vai para os bens da casa, com aviso antes do fim da garantia.",
    ],
    action: { page: "purchases", label: "Abrir Compras do casal" },
  },
  {
    title: "Entender os insights e relatórios",
    category: "Analisar",
    icon: ChartNoAxesCombined,
    summary:
      "Veja tendências dos lançamentos e ferramentas para revisar o planejamento.",
    steps: [
      "Insights resume padrões dos lançamentos visíveis no período.",
      "Na Central NEXO, consulte fechamentos, relatórios anuais, previsões e possíveis duplicidades.",
      "Use as sugestões como apoio: elas não substituem a conferência dos seus dados.",
    ],
    action: { page: "workspace", label: "Abrir Central NEXO" },
  },
  {
    title: "Fazer o acerto do casal",
    category: "Analisar",
    icon: HeartHandshake,
    summary:
      "Entenda como as despesas compartilhadas se dividem entre os membros da casa.",
    steps: [
      "Registre despesas compartilhadas e informe quem pagou.",
      "Em Acerto do casal, confira a divisão e o saldo entre vocês.",
      "Acertos registrados são anotações para controle: não movimentam dinheiro.",
      "O fechamento do mês resume quem pagou, o acerto, os maiores gastos, a meta e a próxima compra; use “Copiar resumo” para enviar na conversa.",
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
      "Saiba onde os dados ficam e como diferenciar lançamentos pessoais e compartilhados.",
    steps: [
      "No espaço local, os dados ficam neste navegador. Entre na sua conta para usar o espaço privado.",
      "No espaço privado, cada membro vê seus lançamentos pessoais e os compartilhados, não os pessoais do outro membro.",
      "Marque cada lançamento como pessoal ou compartilhado e use o filtro de visibilidade para revisar.",
      "O NEXO não conecta bancos automaticamente: importações e lançamentos são iniciados por você.",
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

  return (
    <section className="help-center" aria-label="Ajuda e documentação">
      <div className="help-welcome">
        <span className="help-welcome-icon" aria-hidden="true">
          <BookOpen size={24} />
        </span>
        <div>
          <span className="eyebrow">GUIA PRÁTICO</span>
          <h2>Bem-vindo ao NEXO Finance</h2>
          <p>
            Guias rápidos para registrar, organizar e acompanhar as finanças da
            casa. Escolha um tema ou pesquise sua dúvida.
          </p>
        </div>
      </div>

      <section className="help-start panel" aria-labelledby="help-start-title">
        <div className="help-start-heading">
          <div>
            <span className="eyebrow">PRIMEIROS PASSOS</span>
            <h2 id="help-start-title">Comece em três etapas</h2>
          </div>
          <button
            type="button"
            className="help-start-action"
            onClick={() => onNavigate("transactions")}
          >
            Ir para Transações <ArrowRight size={15} />
          </button>
        </div>
        <ol className="help-start-steps">
          <li>
            <span>1</span>
            <div>
              <strong>Escolha o período</strong>
              <p>Selecione o mês que quer acompanhar no topo da tela.</p>
            </div>
          </li>
          <li>
            <span>2</span>
            <div>
              <strong>Registre ou importe</strong>
              <p>Crie um lançamento ou traga um extrato para revisar.</p>
            </div>
          </li>
          <li>
            <span>3</span>
            <div>
              <strong>Explore seus números</strong>
              <p>
                Use filtros, orçamento, calendário e insights para se organizar.
              </p>
            </div>
          </li>
        </ol>
      </section>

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
            const Icon = guide.icon;
            return (
              <article className="help-guide panel" key={guide.title}>
                <div className="help-guide-top">
                  <span className="help-guide-icon" aria-hidden="true">
                    <Icon size={18} />
                  </span>
                  <span className="help-guide-topic">{guide.category}</span>
                </div>
                <h3>{guide.title}</h3>
                <p className="help-guide-summary">{guide.summary}</p>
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
