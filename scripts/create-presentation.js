import pptxgen from "pptxgenjs";

const pptx = new pptxgen();
pptx.layout = "LAYOUT_WIDE";
pptx.author = "Equipe NEXO Finance";
pptx.subject = "Apresentação acadêmica do projeto NEXO Finance";
pptx.title = "NEXO Finance";
pptx.company = "NEXO Finance";
pptx.lang = "pt-BR";
pptx.theme = {
  headFontFace: "Cambria",
  bodyFontFace: "Calibri",
  lang: "pt-BR",
};
pptx.defineSlideMaster({
  title: "NEXO Light",
  background: { color: "F4F7FB" },
  objects: [
    { text: { text: "NEXO FINANCE", options: { x: 0.55, y: 0.28, w: 2.2, h: 0.25, fontFace: "Calibri", fontSize: 10, bold: true, color: "22A9B5", margin: 0 } } },
  ],
  slideNumber: { x: 12.45, y: 7.05, w: 0.35, h: 0.2, fontFace: "Calibri", fontSize: 9, color: "64748B", align: "right", margin: 0 },
});
pptx.defineSlideMaster({
  title: "NEXO Dark",
  background: { color: "071A2E" },
  objects: [
    { text: { text: "NEXO FINANCE", options: { x: 0.55, y: 0.28, w: 2.2, h: 0.25, fontFace: "Calibri", fontSize: 10, bold: true, color: "4DDBD1", margin: 0 } } },
  ],
  slideNumber: { x: 12.45, y: 7.05, w: 0.35, h: 0.2, fontFace: "Calibri", fontSize: 9, color: "A7BED1", align: "right", margin: 0 },
});

const C = {
  navy: "071A2E",
  blue: "123D63",
  teal: "22A9B5",
  mint: "4DDBD1",
  white: "FFFFFF",
  paper: "F4F7FB",
  ink: "172033",
  gray: "64748B",
  line: "CBD5E1",
  green: "16856B",
  red: "C84A55",
  amber: "D99A32",
};

function title(slide, text, subtitle) {
  slide.addShape(pptx.ShapeType.ellipse, { x: 0.55, y: 0.68, w: 0.36, h: 0.36, fill: { color: "DFF7F4" }, line: { color: C.mint, width: 1 } });
  slide.addText("N", { x: 0.55, y: 0.77, w: 0.36, h: 0.16, fontFace: "Cambria", fontSize: 11, bold: true, align: "center", color: C.teal, margin: 0 });
  slide.addText(text, { x: 1.05, y: 0.62, w: 11.6, h: 0.55, fontFace: "Cambria", fontSize: 30, bold: true, color: C.ink, margin: 0 });
  if (subtitle) slide.addText(subtitle, { x: 0.55, y: 1.18, w: 11.8, h: 0.34, fontFace: "Calibri", fontSize: 12.5, color: C.gray, margin: 0 });
}

function darkTitle(slide, text, subtitle) {
  slide.addText(text, { x: 0.65, y: 0.72, w: 12, h: 0.7, fontFace: "Cambria", fontSize: 34, bold: true, color: C.white, margin: 0 });
  if (subtitle) slide.addText(subtitle, { x: 0.65, y: 1.42, w: 11.8, h: 0.4, fontFace: "Calibri", fontSize: 14, color: "BDD0E1", margin: 0 });
}

function card(slide, x, y, w, h, heading, body, accent = C.teal) {
  slide.addShape(pptx.ShapeType.roundRect, { x, y, w, h, rectRadius: 0.08, fill: { color: C.white }, line: { color: "E2E8F0", width: 1 }, shadow: { type: "outer", color: "90A4B8", opacity: 0.12, blur: 2, angle: 45, distance: 1 } });
  slide.addShape(pptx.ShapeType.ellipse, { x: x + 0.28, y: y + 0.28, w: 0.14, h: 0.14, fill: { color: accent }, line: { color: accent } });
  slide.addText(heading, { x: x + 0.55, y: y + 0.22, w: w - 0.78, h: 0.35, fontFace: "Calibri", fontSize: 16, bold: true, color: C.ink, margin: 0 });
  slide.addText(body, { x: x + 0.28, y: y + 0.72, w: w - 0.56, h: h - 0.9, fontFace: "Calibri", fontSize: 12.5, color: C.gray, margin: 0.02, breakLine: false, valign: "top" });
}

function addNotes(slide, text) {
  slide.addNotes(text);
}

// 1 - Capa
{
  const s = pptx.addSlide("NEXO Dark");
  s.background = { color: C.navy };
  s.addText("NEXO", { x: 0.75, y: 0.82, w: 3.4, h: 0.75, fontFace: "Cambria", fontSize: 48, bold: true, color: C.mint, margin: 0 });
  s.addText("FINANCE", { x: 0.75, y: 1.52, w: 3.6, h: 0.42, fontFace: "Calibri", fontSize: 20, bold: true, charSpacing: 4, color: C.white, margin: 0 });
  s.addShape(pptx.ShapeType.line, { x: 0.75, y: 2.22, w: 4.15, h: 0, line: { color: C.teal, width: 3 } });
  s.addText("Clareza financeira para construir juntos", { x: 0.75, y: 2.48, w: 5.7, h: 1.15, fontFace: "Cambria", fontSize: 30, bold: true, color: C.white, margin: 0 });
  s.addText("Aplicação privada para gestão financeira individual e compartilhada de até dois membros", { x: 0.75, y: 4.18, w: 5.5, h: 0.85, fontFace: "Calibri", fontSize: 16, color: "BDD0E1", margin: 0 });
  s.addShape(pptx.ShapeType.roundRect, { x: 7.15, y: 1.15, w: 5.15, h: 4.95, rectRadius: 0.12, fill: { color: "102B45" }, line: { color: "31536F", width: 1 } });
  s.addText("R$", { x: 8.05, y: 1.78, w: 1.25, h: 1.15, fontFace: "Cambria", fontSize: 54, bold: true, color: C.mint, margin: 0 });
  s.addText("Receitas  -  Despesas  =  Decisão", { x: 7.75, y: 3.25, w: 4.05, h: 0.55, fontFace: "Calibri", fontSize: 18, bold: true, color: C.white, align: "center", margin: 0 });
  s.addText("Visão  •  Privacidade  •  Controle", { x: 7.65, y: 4.35, w: 4.25, h: 0.35, fontFace: "Calibri", fontSize: 13, color: "A7BED1", align: "center", margin: 0 });
  s.addText("Equipe • Projeto acadêmico • 2026", { x: 0.75, y: 6.62, w: 4.8, h: 0.25, fontFace: "Calibri", fontSize: 11, color: "A7BED1", margin: 0 });
  addNotes(s, "Introdução: apresentar o nome do produto, o público e a proposta central. Todos os membros da equipe devem aparecer no vídeo.");
}

// 2 - Roteiro
{
  const s = pptx.addSlide("NEXO Light");
  title(s, "Como vamos apresentar", "30 minutos · seis blocos");
  const blocks = [
    ["01", "Contexto", "Dor, visão e objetivos"], ["02", "Escopo", "Requisitos e atores"],
    ["03", "Engenharia", "Arquitetura e dados"], ["04", "Demo", "Fluxo de maior valor"],
    ["05", "Qualidade", "Método, testes e CI"], ["06", "Resultados", "Métricas e próximos passos"],
  ];
  blocks.forEach((b, i) => {
    const x = 0.7 + (i % 3) * 4.12;
    const y = 1.75 + Math.floor(i / 3) * 2.15;
    s.addShape(pptx.ShapeType.roundRect, { x, y, w: 3.7, h: 1.7, rectRadius: 0.08, fill: { color: i === 3 ? "DFF7F4" : C.white }, line: { color: i === 3 ? C.mint : "DEE5ED", width: 1 } });
    s.addText(b[0], { x: x + 0.25, y: y + 0.22, w: 0.55, h: 0.35, fontFace: "Cambria", fontSize: 18, bold: true, color: C.teal, margin: 0 });
    s.addText(b[1], { x: x + 0.85, y: y + 0.18, w: 2.55, h: 0.38, fontFace: "Calibri", fontSize: 17, bold: true, color: C.ink, margin: 0 });
    s.addText(b[2], { x: x + 0.25, y: y + 0.75, w: 3.15, h: 0.45, fontFace: "Calibri", fontSize: 12.5, color: C.gray, margin: 0 });
  });
  addNotes(s, "Apresente a sequência da apresentação em cerca de 30 segundos.");
}

// 3 - Visão e problema
{
  const s = pptx.addSlide("NEXO Light");
  title(s, "O problema real", "Uma casa também precisa conversar sobre dinheiro");
  s.addText("ANTES", { x: 0.75, y: 1.65, w: 1.1, h: 0.3, fontFace: "Calibri", fontSize: 11, bold: true, charSpacing: 2, color: C.red, margin: 0 });
  card(s, 0.75, 2.05, 3.65, 3.45, "Informação fragmentada", "Planilhas, aplicativos pessoais e extratos não contam uma mesma história.", C.red);
  card(s, 4.55, 2.05, 3.65, 3.45, "Privacidade limitada", "Despesas individuais precisam existir sem virar conteúdo da vida do casal.", C.amber);
  card(s, 8.35, 2.05, 3.65, 3.45, "Acerto pouco transparente", "Quem pagou, como dividir e quanto falta acertar são difíceis de rastrear.", C.blue);
  s.addText("Dor central", { x: 0.75, y: 5.78, w: 1.45, h: 0.3, fontFace: "Calibri", fontSize: 13, bold: true, color: C.teal, margin: 0 });
  s.addText("Falta um lugar simples, privado e confiável para organizar o presente financeiro sem expor transações pessoais.", { x: 2.15, y: 5.72, w: 9.7, h: 0.5, fontFace: "Calibri", fontSize: 15, bold: true, color: C.ink, margin: 0 });
  addNotes(s, "Explique a dor a partir da rotina de uma casa. O problema não é só registrar gastos: é preservar privacidade e permitir decisões conjuntas.");
}

// 4 - Visão, solução e objetivos
{
  const s = pptx.addSlide("NEXO Light");
  title(s, "Visão do produto", "Da entrada do extrato à decisão do casal");
  s.addShape(pptx.ShapeType.roundRect, { x: 0.7, y: 1.7, w: 3.35, h: 4.55, rectRadius: 0.1, fill: { color: C.navy }, line: { color: C.navy } });
  s.addText("VISÃO", { x: 1.05, y: 2.12, w: 1.2, h: 0.28, fontFace: "Calibri", fontSize: 11, bold: true, charSpacing: 2, color: C.mint, margin: 0 });
  s.addText("Um painel claro para decidir juntos, sem perder a autonomia individual.", { x: 1.05, y: 2.65, w: 2.65, h: 1.55, fontFace: "Cambria", fontSize: 23, bold: true, color: C.white, margin: 0 });
  s.addText("Até 2 membros\nDados privados\nSem Open Finance real", { x: 1.05, y: 4.78, w: 2.5, h: 1.05, fontFace: "Calibri", fontSize: 13.5, color: "BDD0E1", breakLine: true, margin: 0 });
  card(s, 4.45, 1.7, 3.75, 2.1, "Objetivo 1", "Unificar receitas, despesas, cartões e recorrências em uma única visão.", C.teal);
  card(s, 8.45, 1.7, 3.75, 2.1, "Objetivo 2", "Proteger lançamentos pessoais e compartilhar apenas o que o membro autorizar.", C.green);
  card(s, 4.45, 4.12, 3.75, 2.1, "Objetivo 3", "Reduzir esforço com importação, deduplicação e classificação.", C.amber);
  card(s, 8.45, 4.12, 3.75, 2.1, "Objetivo 4", "Apoiar acertos, metas, previsões e backups confiáveis.", C.blue);
  addNotes(s, "A solução central é um aplicativo privado. Destaque que não há integração bancária real conectada nesta entrega.");
}

// 5 - Requisitos
{
  const s = pptx.addSlide("NEXO Light");
  title(s, "Requisitos críticos", "O que precisa funcionar para entregar valor");
  s.addShape(pptx.ShapeType.roundRect, { x: 0.7, y: 1.72, w: 5.75, h: 4.95, rectRadius: 0.1, fill: { color: C.white }, line: { color: "E2E8F0" } });
  s.addText("FUNCIONAIS", { x: 1.05, y: 2.05, w: 2, h: 0.28, fontFace: "Calibri", fontSize: 11, bold: true, charSpacing: 2, color: C.teal, margin: 0 });
  [
    "Autenticar até dois membros",
    "Cadastrar, importar e deduplicar transações",
    "Alternar visibilidade pessoal/compartilhada",
    "Organizar cartões, parcelas e recorrências",
    "Gerar acerto do casal e previsões",
  ].forEach((t, i) => s.addText(t, { x: 1.05, y: 2.58 + i * 0.66, w: 4.85, h: 0.42, fontFace: "Calibri", fontSize: 14.5, color: C.ink, margin: 0, bullet: { type: "circle" } }));
  s.addShape(pptx.ShapeType.roundRect, { x: 6.75, y: 1.72, w: 5.75, h: 4.95, rectRadius: 0.1, fill: { color: C.navy }, line: { color: C.navy } });
  s.addText("NÃO FUNCIONAIS", { x: 7.1, y: 2.05, w: 2.4, h: 0.28, fontFace: "Calibri", fontSize: 11, bold: true, charSpacing: 2, color: C.mint, margin: 0 });
  [
    ["Privacidade", "escopo por casa e proprietário"],
    ["Segurança", "sessões, 2FA e criptografia"],
    ["Usabilidade", "interface responsiva"],
    ["Confiabilidade", "transações e backups"],
    ["Qualidade", "testes automatizados"],
  ].forEach((r, i) => {
    s.addText(r[0], { x: 7.1, y: 2.58 + i * 0.66, w: 1.45, h: 0.38, fontFace: "Calibri", fontSize: 13.5, bold: true, color: C.white, margin: 0 });
    s.addText(r[1], { x: 8.65, y: 2.58 + i * 0.66, w: 3.35, h: 0.38, fontFace: "Calibri", fontSize: 13.5, color: "BDD0E1", margin: 0 });
  });
  addNotes(s, "Priorize requisitos essenciais. Explique que privacidade não é um detalhe, mas uma regra estrutural da arquitetura.");
}

// 6 - Perfis e casos de uso
{
  const s = pptx.addSlide("NEXO Light");
  title(s, "Quem usa o NEXO?", "Um casal, dois perfis e contextos diferentes");
  s.addShape(pptx.ShapeType.ellipse, { x: 0.85, y: 1.95, w: 2.15, h: 2.15, fill: { color: "DFF7F4" }, line: { color: C.mint, width: 2 } });
  s.addText("M1", { x: 1.4, y: 2.55, w: 1.05, h: 0.55, fontFace: "Cambria", fontSize: 34, bold: true, color: C.teal, align: "center", margin: 0 });
  s.addShape(pptx.ShapeType.ellipse, { x: 10.0, y: 1.95, w: 2.15, h: 2.15, fill: { color: "E7EEF8" }, line: { color: C.blue, width: 2 } });
  s.addText("M2", { x: 10.55, y: 2.55, w: 1.05, h: 0.55, fontFace: "Cambria", fontSize: 34, bold: true, color: C.blue, align: "center", margin: 0 });
  card(s, 3.18, 2.12, 3.25, 1.8, "Membro administrador", "Importa dados, configura segurança e define compartilhamentos.", C.teal);
  card(s, 6.57, 2.12, 3.25, 1.8, "Segundo membro", "Consulta o que é compartilhado e registra suas próprias informações.", C.blue);
  s.addText("Casos de maior valor", { x: 0.85, y: 4.6, w: 2.4, h: 0.4, fontFace: "Calibri", fontSize: 16, bold: true, color: C.ink, margin: 0 });
  ["Adicionar lançamento", "Importar extrato", "Ver painel", "Definir visibilidade", "Calcular acerto", "Criar backup"].forEach((t, i) => {
    const x = 0.85 + (i % 3) * 4.05;
    const y = 5.05 + Math.floor(i / 3) * 0.72;
    s.addShape(pptx.ShapeType.roundRect, { x, y, w: 3.55, h: 0.48, rectRadius: 0.05, fill: { color: i < 3 ? "EAF9F7" : C.white }, line: { color: i < 3 ? C.mint : "E2E8F0" } });
    s.addText(t, { x: x + 0.16, y: y + 0.12, w: 3.2, h: 0.22, fontFace: "Calibri", fontSize: 12.5, bold: i < 3, color: C.ink, align: "center", margin: 0 });
  });
  addNotes(s, "Membros são pessoas reais da casa, não perfis administrativos convencionais. Os casos de uso agrupam entradas, consulta e decisão.");
}

// 7 - MoSCoW
{
  const s = pptx.addSlide("NEXO Light");
  title(s, "Priorização MoSCoW", "A entrega concentra-se no núcleo financeiro confiável");
  const cols = [
    ["MUST", "Autenticação\nCadastro e edição\nImportação/deduplicação\nPrivacidade\nTransações", C.teal],
    ["SHOULD", "Cartões e parcelas\nRecorrências\nAcerto do casal\nBackups\nRelatórios", C.blue],
    ["COULD", "Notificações por e-mail\nPWA/offline\nAtalho de despesa\nCenário de seis meses", C.amber],
    ["WON'T NOW", "Open Finance real\nPagamento automático\nIntegração bancária real", C.gray],
  ];
  cols.forEach((c, i) => {
    const x = 0.65 + i * 3.12;
    s.addShape(pptx.ShapeType.roundRect, { x, y: 1.72, w: 2.82, h: 4.55, rectRadius: 0.08, fill: { color: C.white }, line: { color: "DEE5ED" } });
    s.addShape(pptx.ShapeType.ellipse, { x: x + 0.2, y: 1.98, w: 0.18, h: 0.18, fill: { color: c[2] }, line: { color: c[2] } });
    s.addText(c[0], { x: x + 0.48, y: 1.92, w: 2.1, h: 0.38, fontFace: "Calibri", fontSize: 14, bold: true, color: c[2], margin: 0 });
    s.addText(c[2] === C.gray ? "Fora da entrega atual" : "Maior impacto esperado", { x: x + 0.22, y: 2.42, w: 2.38, h: 0.28, fontFace: "Calibri", fontSize: 11, italic: true, color: C.gray, margin: 0 });
    s.addText(c[1], { x: x + 0.22, y: 3.05, w: 2.38, h: 2.55, fontFace: "Calibri", fontSize: 13, breakLine: true, color: C.ink, margin: 0.04, valign: "top" });
  });
  addNotes(s, "Justifique: MUST protege o objetivo central; SHOULD amplia a utilidade; Could traz evolução; Won't now evita prometer integração não disponível.");
}

// 8 - Diagrama caso de uso
{
  const s = pptx.addSlide("NEXO Light");
  title(s, "Diagrama de caso de uso", "Atores externos e serviços centrais");
  s.addShape(pptx.ShapeType.roundRect, { x: 3.05, y: 1.58, w: 7.2, h: 5.1, rectRadius: 0.08, fill: { color: "FAFCFF" }, line: { color: C.blue, width: 1.5 } });
  s.addText("Sistema NEXO", { x: 5.95, y: 1.78, w: 2.4, h: 0.35, fontFace: "Calibri", fontSize: 15, bold: true, align: "center", color: C.blue, margin: 0 });
  s.addShape(pptx.ShapeType.ellipse, { x: 0.75, y: 2.55, w: 1.25, h: 1.25, fill: { color: "DFF7F4" }, line: { color: C.teal, width: 2 } });
  s.addText("Membro", { x: 0.67, y: 3.9, w: 1.42, h: 0.3, fontFace: "Calibri", fontSize: 13, bold: true, align: "center", color: C.ink, margin: 0 });
  s.addShape(pptx.ShapeType.ellipse, { x: 11.35, y: 2.55, w: 1.25, h: 1.25, fill: { color: "E7EEF8" }, line: { color: C.blue, width: 2 } });
  s.addText("Parceiro", { x: 11.27, y: 3.9, w: 1.42, h: 0.3, fontFace: "Calibri", fontSize: 13, bold: true, align: "center", color: C.ink, margin: 0 });
  const cases = [
    [3.6, 2.35, "Autenticar"],
    [7.15, 2.35, "Gerenciar transações"],
    [3.6, 3.62, "Importar extrato"],
    [7.15, 3.62, "Alterar visibilidade"],
    [3.6, 4.89, "Gerenciar cartões"],
    [7.15, 4.89, "Calcular acerto"],
    [5.38, 5.75, "Criar/ restaurar backup"],
  ];
  cases.forEach(([x,y,t]) => s.addShape(pptx.ShapeType.ellipse, { x, y, w: 2.25, h: 0.62, fill: { color: C.white }, line: { color: C.teal, width: 1 } }), 0);
  cases.forEach(([x,y,t]) => s.addText(t, { x, y: y + 0.15, w: 2.25, h: 0.24, fontFace: "Calibri", fontSize: 11.5, align: "center", color: C.ink, margin: 0 }));
  [[2.0,3.1,3.6,2.66],[12.6,3.1,9.4,2.66]].forEach(a => s.addShape(pptx.ShapeType.line, { x:a[0], y:a[1], w:a[2]-a[0], h:a[3]-a[1], line:{color:C.line,width:1,dash:"dash"} }));
  addNotes(s, "Mostre os casos principais e suas relações. O parceiro usa os casos compartilhados, sem acesso às transações pessoais.");
}

// 9 - BPD fluxo principal
{
  const s = pptx.addSlide("NEXO Light");
  title(s, "BPD — caminho feliz", "De um lançamento à decisão financeira");
  const steps = [
    ["1", "Acessar", "Login / 2FA"], ["2", "Adicionar", "Manual ou extrato"], ["3", "Validar", "Categoria e visibilidade"],
    ["4", "Persistir", "Banco / tombstone"], ["5", "Visualizar", "Painel e alertas"], ["6", "Decidir", "Orçamento e acerto"],
  ];
  steps.forEach((st, i) => {
    const x = 0.62 + i * 2.08;
    s.addShape(pptx.ShapeType.ellipse, { x, y: 2.05, w: 0.58, h: 0.58, fill: { color: i === 5 ? C.mint : C.teal }, line: { color: i === 5 ? C.green : C.teal } });
    s.addText(st[0], { x, y: 2.19, w: 0.58, h: 0.24, fontFace: "Calibri", fontSize: 15, bold: true, align: "center", color: C.white, margin: 0 });
    s.addText(st[1], { x: x - 0.33, y: 2.82, w: 1.25, h: 0.32, fontFace: "Calibri", fontSize: 13, bold: true, align: "center", color: C.ink, margin: 0 });
    s.addText(st[2], { x: x - 0.55, y: 3.25, w: 1.68, h: 0.65, fontFace: "Calibri", fontSize: 11.5, align: "center", color: C.gray, margin: 0 });
    if (i < 5) s.addShape(pptx.ShapeType.chevron, { x: x + 0.75, y: 2.18, w: 0.48, h: 0.28, fill: { color: "BFD8DF" }, line: { color: "BFD8DF" } });
  });
  s.addShape(pptx.ShapeType.roundRect, { x: 1.15, y: 4.55, w: 11.0, h: 1.55, rectRadius: 0.08, fill: { color: "EAF9F7" }, line: { color: C.mint } });
  s.addText("Controle transversal", { x: 1.45, y: 4.86, w: 2.1, h: 0.35, fontFace: "Calibri", fontSize: 14, bold: true, color: C.teal, margin: 0 });
  s.addText("Autorização · escopo da casa · privacidade · auditoria · transação do banco", { x: 3.55, y: 4.86, w: 8.15, h: 0.55, fontFace: "Calibri", fontSize: 13.5, color: C.ink, margin: 0 });
  addNotes(s, "Apresente o caminho feliz da funcionalidade principal. Os controles são executados em todos os pontos, não apenas no login.");
}

// 10 - BPD importação
{
  const s = pptx.addSlide("NEXO Light");
  title(s, "BPD — importação bancária", "Prévia, validação e deduplicação antes da gravação");
  const flow = [
    ["Arquivo", "CSV / XLSX / OFX"], ["Prévia", "Cabeçalho e 5.000 linhas"], ["Validação", "Linha completa ou rejeição"],
    ["Identidade", "Conta + ID / descrição"], ["Gravação", "Somente movimentos novos"], ["Resultado", "Salvos e ignorados"],
  ];
  flow.forEach((st, i) => {
    const x = 0.72 + i * 2.05;
    s.addShape(pptx.ShapeType.roundRect, { x, y: 2.05, w: 1.75, h: 2.05, rectRadius: 0.08, fill: { color: i === 3 ? "FFF5DC" : C.white }, line: { color: i === 3 ? C.amber : "CFE0E8", width: 1.2 } });
    s.addText(String(i + 1).padStart(2, "0"), { x: x + 0.16, y: 2.25, w: 0.5, h: 0.3, fontFace: "Calibri", fontSize: 11, bold: true, color: C.teal, margin: 0 });
    s.addText(st[0], { x: x + 0.16, y: 2.75, w: 1.42, h: 0.35, fontFace: "Calibri", fontSize: 15, bold: true, color: C.ink, margin: 0 });
    s.addText(st[1], { x: x + 0.16, y: 3.28, w: 1.42, h: 0.55, fontFace: "Calibri", fontSize: 11.5, color: C.gray, margin: 0 });
    if (i < 5) s.addShape(pptx.ShapeType.chevron, { x: x + 1.78, y: 2.82, w: 0.24, h: 0.25, fill: { color: "A8C7CD" }, line: { color: "A8C7CD" } });
  });
  s.addText("Decisões críticas", { x: 0.72, y: 4.75, w: 2.1, h: 0.35, fontFace: "Calibri", fontSize: 15, bold: true, color: C.ink, margin: 0 });
  ["Arquivo ≤ 2 MB", "Máximo 5.000 movimentos", "Rejeitar fórmulas XLSX", "Preservar tombstones"].forEach((t, i) => {
    s.addShape(pptx.ShapeType.roundRect, { x: 0.72 + i * 3.02, y: 5.25, w: 2.72, h: 0.62, rectRadius: 0.05, fill: { color: "EDF4F7" }, line: { color: "D6E2E8" } });
    s.addText(t, { x: 0.88 + i * 3.02, y: 5.43, w: 2.4, h: 0.26, fontFace: "Calibri", fontSize: 12.5, align: "center", color: C.ink, margin: 0 });
  });
  addNotes(s, "Use este slide para explicar por que a importação é segura: prévia, rejeição completa e deduplicação persistente.");
}

// 11 - Arquitetura
{
  const s = pptx.addSlide("NEXO Light");
  title(s, "Arquitetura do sistema", "Aplicação em camadas com dados privados no servidor");
  s.addShape(pptx.ShapeType.roundRect, { x: 0.75, y: 1.72, w: 2.45, h: 4.85, rectRadius: 0.08, fill: { color: C.white }, line: { color: "DDE6EF" } });
  s.addText("CLIENTE", { x: 1.08, y: 2.05, w: 1.4, h: 0.3, fontFace: "Calibri", fontSize: 11, bold: true, charSpacing: 2, color: C.teal, margin: 0 });
  s.addText("Browser / PWA", { x: 1.08, y: 2.55, w: 1.75, h: 0.36, fontFace: "Calibri", fontSize: 16, bold: true, color: C.ink, margin: 0 });
  s.addText("React\nRecharts\nRadix UI", { x: 1.08, y: 3.25, w: 1.75, h: 1.45, fontFace: "Calibri", fontSize: 13.5, breakLine: true, color: C.gray, margin: 0 });
  s.addText("Offline público", { x: 1.08, y: 5.55, w: 1.75, h: 0.28, fontFace: "Calibri", fontSize: 12, bold: true, color: C.green, margin: 0 });
  s.addShape(pptx.ShapeType.roundRect, { x: 3.75, y: 1.72, w: 4.2, h: 4.85, rectRadius: 0.08, fill: { color: C.navy }, line: { color: C.navy } });
  s.addText("SERVIDOR", { x: 4.08, y: 2.05, w: 1.4, h: 0.3, fontFace: "Calibri", fontSize: 11, bold: true, charSpacing: 2, color: C.mint, margin: 0 });
  s.addText("Next.js 16 / APIs", { x: 4.08, y: 2.55, w: 3.05, h: 0.36, fontFace: "Calibri", fontSize: 16, bold: true, color: C.white, margin: 0 });
  s.addText("Autenticação\nDomínio financeiro\nValidação Zod\nAutorização por casa", { x: 4.08, y: 3.25, w: 3.35, h: 2.15, fontFace: "Calibri", fontSize: 13.5, breakLine: true, color: "BDD0E1", margin: 0 });
  s.addText("Better Auth", { x: 4.08, y: 5.55, w: 1.75, h: 0.28, fontFace: "Calibri", fontSize: 12, bold: true, color: C.mint, margin: 0 });
  s.addShape(pptx.ShapeType.roundRect, { x: 8.5, y: 1.72, w: 3.95, h: 4.85, rectRadius: 0.08, fill: { color: C.white }, line: { color: "DDE6EF" } });
  s.addText("PERSISTÊNCIA", { x: 8.83, y: 2.05, w: 1.75, h: 0.3, fontFace: "Calibri", fontSize: 11, bold: true, charSpacing: 2, color: C.teal, margin: 0 });
  s.addText("PostgreSQL / Neon", { x: 8.83, y: 2.55, w: 2.9, h: 0.36, fontFace: "Calibri", fontSize: 16, bold: true, color: C.ink, margin: 0 });
  s.addText("SQLite local/testes\nVercel Blob\nCópias AES-GCM", { x: 8.83, y: 3.25, w: 2.9, h: 1.7, fontFace: "Calibri", fontSize: 13.5, breakLine: true, color: C.gray, margin: 0 });
  s.addText("Segurança de borda", { x: 8.83, y: 5.55, w: 2.45, h: 0.28, fontFace: "Calibri", fontSize: 12, bold: true, color: C.green, margin: 0 });
  [[3.2,4.15,0.55,0],[7.95,4.15,0.55,0]].forEach(a => s.addShape(pptx.ShapeType.chevron, { x:a[0], y:a[1], w:a[2], h:0.28, fill:{color:C.mint}, line:{color:C.mint} }));
  addNotes(s, "Explique o fluxo cliente-servidor e a separação. Dados financeiros ficam no servidor; o PWA guarda apenas uma página offline pública.");
}

// 12 - Stack
{
  const s = pptx.addSlide("NEXO Light");
  title(s, "Stack tecnológico", "Escolhas orientadas por escopo, tipo e hospedagem");
  const tech = [
    ["Next.js 16", "SSR, rotas e APIs", C.navy],
    ["React 19", "Interface reativa", C.blue],
    ["TypeScript 7", "Contratos e segurança", C.teal],
    ["PostgreSQL / SQLite", "Produção / testes", C.green],
    ["Better Auth", "Sessão, Google e 2FA", C.amber],
    ["Tailwind / Radix", "UI responsiva", C.gray],
  ];
  tech.forEach((t, i) => {
    const x = 0.72 + (i % 3) * 4.12;
    const y = 1.75 + Math.floor(i / 3) * 2.15;
    s.addShape(pptx.ShapeType.roundRect, { x, y, w: 3.72, h: 1.68, rectRadius: 0.08, fill: { color: C.white }, line: { color: "DEE5ED" } });
    s.addShape(pptx.ShapeType.ellipse, { x: x + 0.26, y: y + 0.28, w: 0.42, h: 0.42, fill: { color: t[2] }, line: { color: t[2] } });
    s.addText(t[0], { x: x + 0.82, y: y + 0.28, w: 2.62, h: 0.35, fontFace: "Calibri", fontSize: 15.5, bold: true, color: C.ink, margin: 0 });
    s.addText(t[1], { x: x + 0.82, y: y + 0.82, w: 2.62, h: 0.48, fontFace: "Calibri", fontSize: 12.5, color: C.gray, margin: 0 });
  });
  s.addText("Justificativa: um único framework full-stack reduz integração, enquanto PostgreSQL garante relações e transações; SQLite facilita ambientes locais isolados.", { x: 0.72, y: 6.22, w: 11.85, h: 0.55, fontFace: "Calibri", fontSize: 13.5, color: C.ink, margin: 0 });
  addNotes(s, "Não leia todas as tecnologias. Agrupe em linguagem, banco, autenticação e interface, explicando por que fazem sentido juntas.");
}

// 13 - Dados
{
  const s = pptx.addSlide("NEXO Light");
  title(s, "Modelo de dados simplificado", "Isolamento por casa, usuário e visibilidade");
  const boxes = [
    [0.75, 2.15, 2.15, 1.25, "HOUSE", "membros\nconfiguração"],
    [3.45, 2.15, 2.15, 1.25, "MEMBER", "usuário\npreferências"],
    [6.15, 2.15, 2.15, 1.25, "TRANSACTION", "valor, data\nvisibilidade"],
    [8.85, 2.15, 2.15, 1.25, "CATEGORY", "nome\nregra"],
    [11.55, 2.15, 0.95, 1.25, "CARD", "apelido\nciclo"],
  ];
  boxes.forEach(b => {
    s.addShape(pptx.ShapeType.roundRect, { x:b[0], y:b[1], w:b[2], h:b[3], rectRadius:0.07, fill:{color:C.white}, line:{color:C.teal,width:1.2} });
    s.addText(b[4], { x:b[0]+0.12, y:b[1]+0.16, w:b[2]-0.24, h:0.28, fontFace:"Calibri", fontSize:10.5, bold:true, align:"center", color:C.teal, margin:0 });
    s.addText(b[5], { x:b[0]+0.12, y:b[1]+0.62, w:b[2]-0.24, h:0.42, fontFace:"Calibri", fontSize:11.5, align:"center", color:C.ink, margin:0 });
  });
  s.addShape(pptx.ShapeType.chevron, { x:2.92, y:2.65, w:0.48, h:0.28, fill:{color:C.line}, line:{color:C.line} });
  s.addShape(pptx.ShapeType.chevron, { x:5.62, y:2.65, w:0.48, h:0.28, fill:{color:C.line}, line:{color:C.line} });
  s.addShape(pptx.ShapeType.chevron, { x:8.32, y:2.65, w:0.48, h:0.28, fill:{color:C.line}, line:{color:C.line} });
  s.addShape(pptx.ShapeType.chevron, { x:11.02, y:2.65, w:0.48, h:0.28, fill:{color:C.line}, line:{color:C.line} });
  s.addText("Relatórios derivam de dados visíveis ao membro", { x: 2.1, y: 4.02, w: 4.0, h: 0.45, fontFace:"Calibri", fontSize:15, bold:true, align:"center", color:C.ink, margin:0 });
  s.addText("PERSONAL / SHARED", { x: 6.55, y: 4.02, w: 2.8, h:0.38, fontFace:"Calibri", fontSize:14,bold:true,align:"center",color:C.teal,margin:0 });
  s.addShape(pptx.ShapeType.line,{x:3.65,y:4.7,w:5.7,h:0,line:{color:C.line,width:1,dash:"dash"}});
  card(s,0.75,5.05,3.72,1.35,"Privacidade","Leitura própria ou compartilhada.",C.green);
  card(s,4.72,5.05,3.72,1.35,"Integridade","Transações, tombstones e reversão.",C.blue);
  card(s,8.69,5.05,3.72,1.35,"Recuperação","Backup AES-GCM e metadados.",C.amber);
  addNotes(s, "Apresente uma visão simplificada. O isolamento por visibilidade é aplicado em todas as APIs financeiras.");
}

// 14 - Demo
{
  const s = pptx.addSlide("NEXO Dark");
  s.addImage({ path:"outputs/nexo-home.png", x:0.55,y:1.62,w:8.15,h:4.98 });
  s.addShape(pptx.ShapeType.roundRect,{x:9.05,y:1.62,w:3.45,h:4.98,rectRadius:0.08,fill:{color:"102B45"},line:{color:"31536F"}});
  s.addText("DEMO AO VIVO", { x:9.45,y:2.05,w:2.65,h:0.32,fontFace:"Calibri",fontSize:11,bold:true,charSpacing:2,color:C.mint,align:"center",margin:0 });
  s.addText("Fluxo principal", { x:9.45,y:2.62,w:2.65,h:0.45,fontFace:"Cambria",fontSize:22,bold:true,color:C.white,align:"center",margin:0 });
  s.addText("1. Abrir o painel\n\n2. Adicionar lançamento\n\n3. Escolher visibilidade\n\n4. Conferir impacto\n\n5. Importar ou revisar", { x:9.45,y:3.35,w:2.65,h:2.35,fontFace:"Calibri",fontSize:13.5,color:"BDD0E1",breakLine:true,margin:0 });
  s.addText("Demonstração prática", { x:0.55,y:0.78,w:8.15,h:0.58,fontFace:"Cambria",fontSize:30,bold:true,color:C.white,margin:0 });
  s.addText("Mostrar o sistema funcionando, não o código-fonte", { x:9.05,y:6.78,w:3.45,h:0.32,fontFace:"Calibri",fontSize:11.5,color:"A7BED1",align:"center",margin:0 });
  addNotes(s, "Este é o momento da demonstração prática. Caminho sugerido: abrir o painel vazio, cadastrar uma despesa compartilhada e mostrar como ela aparece no resultado.");
}

// 15 - Processo
{
  const s = pptx.addSlide("NEXO Light");
  title(s, "Processo de desenvolvimento", "Iterações curtas, integração contínua e review");
  const timeline = [
    ["1", "Inicialização", "Estrutura e autenticação"],
    ["2", "Domínio", "Importação e cálculos"],
    ["3", "Produto", "UI, cartões e casal"],
    ["4", "Central", "Histórico, backups e e-mail"],
    ["5", "Endurecimento", "Segurança e publicação"],
  ];
  timeline.forEach((t,i)=>{
    const x=0.62+i*2.48;
    s.addShape(pptx.ShapeType.ellipse,{x,y:2.15,w:0.58,h:0.58,fill:{color:i===4?C.mint:C.teal},line:{color:i===4?C.green:C.teal}});
    s.addText(t[0],{x,y:2.29,w:0.58,h:0.24,fontFace:"Calibri",fontSize:15,bold:true,align:"center",color:C.white,margin:0});
    s.addText(t[1],{x:x-0.32,y:2.9,w:1.23,h:0.38,fontFace:"Calibri",fontSize:13,bold:true,align:"center",color:C.ink,margin:0});
    s.addText(t[2],{x:x-0.55,y:3.4,w:1.68,h:0.72,fontFace:"Calibri",fontSize:11.5,align:"center",color:C.gray,margin:0});
    if(i<4)s.addShape(pptx.ShapeType.line,{x:x+0.58,y:2.44,w:1.9,h:0,line:{color:"A8C7CD",width:2,beginArrowType:"none",endArrowType:"triangle"}});
  });
  s.addShape(pptx.ShapeType.roundRect,{x:0.72,y:4.72,w:11.85,h:1.55,rectRadius:0.08,fill:{color:C.navy},line:{color:C.navy}});
  s.addText("Prática da equipe", { x:1.05,y:5.03,w:2.1,h:0.34,fontFace:"Calibri",fontSize:15,bold:true,color:C.mint,margin:0 });
  s.addText("Commits pequenos · branches por recurso · pull requests · revisão por checklist · CI em Node 24", { x:3.15,y:5.03,w:8.85,h:0.58,fontFace:"Calibri",fontSize:13.5,color:C.white,margin:0 });
  addNotes(s, "A equipe trabalhou em etapas incrementais. Commits e PRs preservam revisão e rastreabilidade.");
}

// 16 - Qualidade
{
  const s = pptx.addSlide("NEXO Light");
  title(s, "Testes e qualidade", "Evidências reproduzíveis antes da publicação");
  s.addShape(pptx.ShapeType.roundRect,{x:0.72,y:1.75,w:3.55,h:4.75,rectRadius:0.08,fill:{color:C.navy},line:{color:C.navy}});
  s.addText("112", { x:1.05,y:2.28,w:2.9,h:0.75,fontFace:"Cambria",fontSize:48,bold:true,color:C.mint,align:"center",margin:0 });
  s.addText("testes de domínio passaram", { x:1.05,y:3.1,w:2.9,h:0.42,fontFace:"Calibri",fontSize:14,bold:true,color:C.white,align:"center",margin:0 });
  s.addText("Importação · exportação\nParcelas · backups\nPrivacidade · PostgreSQL", { x:1.05,y:4.15,w:2.9,h:1.55,fontFace:"Calibri",fontSize:13.5,color:"BDD0E1",align:"center",breakLine:true,margin:0 });
  card(s,4.58,1.75,3.72,2.15,"Build e TypeScript","Typecheck e build de produção passaram nesta validação.",C.teal);
  card(s,8.55,1.75,3.72,2.15,"CI","npm test + build + test:api em Node 24, sem segredos de produção.",C.blue);
  card(s,4.58,4.25,3.72,2.15,"HTTP / E2E","Fluxos com SQLite isolado, 2FA, privacidade e restauração.",C.green);
  card(s,8.55,4.25,3.72,2.15,"Produção","Build, página e APIs verificadas; dados privados nunca usados nos testes.",C.amber);
  addNotes(s, "Os 112 testes são o resultado local registrado. Explique que build, typecheck e CI são também mecanismos de qualidade.");
}

// 17 - Métricas
{
  const s = pptx.addSlide("NEXO Light");
  title(s, "Resultados e métricas", "Uma base privada, testada e publicada");
  const stats = [
    ["33", "commits"], ["30.370", "linhas rastreadas"], ["112", "testes"],
    ["22 / 11", "commits por autor"], ["2", "membros previstos"], ["2026", "última atualização"],
  ];
  stats.forEach((st,i)=>{
    const x=0.72+(i%3)*4.12;
    const y=1.75+Math.floor(i/3)*2.15;
    s.addShape(pptx.ShapeType.roundRect,{x,y,w:3.72,h:1.68,rectRadius:0.08,fill:{color:i===2?"DFF7F4":C.white},line:{color:i===2?C.mint:"DEE5ED"}});
    s.addText(st[0],{x:x+0.25,y:y+0.28,w:3.22,h:0.55,fontFace:"Cambria",fontSize:30,bold:true,align:"center",color:i===2?C.teal:C.ink,margin:0});
    s.addText(st[1],{x:x+0.25,y:y+1.03,w:3.22,h:0.28,fontFace:"Calibri",fontSize:12.5,align:"center",color:C.gray,margin:0});
  });
  s.addText("Observação", { x:0.72,y:6.23,w:1.2,h:0.28,fontFace:"Calibri",fontSize:12,bold:true,color:C.teal,margin:0 });
  s.addText("Horas por fase não estavam registradas no repositório; o vídeo pode apresentar o tempo efetivo da equipe.", { x:1.95,y:6.18,w:10.55,h:0.38,fontFace:"Calibri",fontSize:12.5,color:C.gray,margin:0 });
  addNotes(s, "Não invente métricas de horas. Use os dados observáveis do repositório e indique explicitamente o que precisa ser completado pela equipe.");
}

// 18 - Equipe
{
  const s = pptx.addSlide("NEXO Light");
  title(s, "Equipe e divisão da apresentação", "Cada integrante apresenta uma parte com rosto visível");
  s.addShape(pptx.ShapeType.roundRect, { x: 0.85, y: 1.78, w: 5.55, h: 4.55, rectRadius: 0.12, fill: { color: C.navy }, line: { color: C.navy } });
  s.addShape(pptx.ShapeType.ellipse, { x: 1.35, y: 2.32, w: 1.25, h: 1.25, fill: { color: C.mint }, line: { color: C.mint } });
  s.addText("LP", { x: 1.35, y: 2.68, w: 1.25, h: 0.38, fontFace: "Cambria", fontSize: 28, bold: true, align: "center", color: C.navy, margin: 0 });
  s.addText("Lucax-Peres", { x: 2.95, y: 2.48, w: 2.75, h: 0.38, fontFace: "Calibri", fontSize: 19, bold: true, color: C.white, margin: 0 });
  s.addText("Contexto · arquitetura · demo\nCommits: 11", { x: 2.95, y: 3.05, w: 2.75, h: 0.85, fontFace: "Calibri", fontSize: 13.5, color: "BDD0E1", margin: 0 });
  s.addText("Responsabilidade sugerida", { x: 1.35, y: 4.45, w: 2.4, h: 0.32, fontFace: "Calibri", fontSize: 12, bold: true, color: C.mint, margin: 0 });
  s.addText("Visão do produto, engenharia e demonstração", { x: 1.35, y: 4.92, w: 4.15, h: 0.55, fontFace: "Calibri", fontSize: 14.5, color: C.white, margin: 0 });

  s.addShape(pptx.ShapeType.roundRect, { x: 6.75, y: 1.78, w: 5.55, h: 4.55, rectRadius: 0.12, fill: { color: C.white }, line: { color: "DDE6EF" } });
  s.addShape(pptx.ShapeType.ellipse, { x: 7.25, y: 2.32, w: 1.25, h: 1.25, fill: { color: "E7EEF8" }, line: { color: C.blue, width: 1 } });
  s.addText("P", { x: 7.25, y: 2.68, w: 1.25, h: 0.38, fontFace: "Cambria", fontSize: 28, bold: true, align: "center", color: C.blue, margin: 0 });
  s.addText("Peres", { x: 8.85, y: 2.48, w: 2.75, h: 0.38, fontFace: "Calibri", fontSize: 19, bold: true, color: C.ink, margin: 0 });
  s.addText("Requisitos · qualidade · resultados\nCommits: 22", { x: 8.85, y: 3.05, w: 2.75, h: 0.85, fontFace: "Calibri", fontSize: 13.5, color: C.gray, margin: 0 });
  s.addText("Responsabilidade sugerida", { x: 7.25, y: 4.45, w: 2.4, h: 0.32, fontFace: "Calibri", fontSize: 12, bold: true, color: C.teal, margin: 0 });
  s.addText("Escopo, testes, métricas e próximos passos", { x: 7.25, y: 4.92, w: 4.15, h: 0.55, fontFace: "Calibri", fontSize: 14.5, color: C.ink, margin: 0 });
  addNotes(s, "Distribua a fala entre os integrantes. Todos devem aparecer no vídeo com o rosto visível. Os nomes acima refletem os autores encontrados no histórico Git.");
}

// 19 - Conclusão
{
  const s = pptx.addSlide("NEXO Dark");
  darkTitle(s, "Conclusão e próximos passos", "Entregamos o núcleo; evoluímos com segurança");
  card(s,0.72,2.05,3.75,2.45,"Entregue","Painel, importação, privacidade, cartões, acerto, backups e autenticação.",C.teal);
  card(s,4.65,2.05,3.75,2.45,"Aprendizado","Transações financeiras exigem mais validação e reversibilidade do que uma CRUD comum.",C.amber);
  card(s,8.58,2.05,3.75,2.45,"Próximos passos","Open Finance autorizado, push real, métricas de uso e conciliação ampliada.",C.blue);
  s.addText("O valor não está em conectar mais contas. Está em tornar decisões domésticas mais claras e privadas.", { x:1.15,y:5.35,w:11.0,h:0.72,fontFace:"Cambria",fontSize:24,bold:true,align:"center",color:C.white,margin:0 });
  s.addText("Obrigado", { x:5.55,y:6.25,w:2.2,h:0.45,fontFace:"Calibri",fontSize:18,bold:true,align:"center",color:C.mint,margin:0 });
  addNotes(s, "Feche o projeto com entregas reais, lições e limites. Não apresente Open Finance como já implementado.");
}

await pptx.writeFile({ fileName: "outputs/NEXO-Finance-Apresentacao.pptx" });

