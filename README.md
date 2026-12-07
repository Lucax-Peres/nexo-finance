# Oika

> Antes chamado NEXO Finance (e, por pouco tempo, Oikonomos). “Oika” vem do grego *oikos*, a casa, raiz da palavra “economia”. Nomes internos (chaves do navegador, variáveis `NEXO_*`, formato dos backups) continuam iguais para não perder dados.

Aplicativo privado para dois participantes do acerto e um acesso convidado por casa. Next.js, TypeScript, Tailwind/Radix, Recharts e Better Auth; PostgreSQL na hospedagem e SQLite para uso/testes locais. Nenhuma conta bancária ou integração Open Finance conectada.

## Executar

```sh
npm ci
npm run setup
npm run dev
```

Abra http://127.0.0.1:3000. Sem `DATABASE_URL`, o modo local começa vazio e armazena os dados somente no navegador. Os dados locais não são enviados automaticamente à conta online. Faça um backup com senha para transferi-los, depois confira a prévia da restauração no espaço privado.

Com `DATABASE_URL` ou na Vercel, a página exige login. SQLite é recusado na Vercel. O cadastro público está desativado e pessoas sem vínculo com a casa não acessam a API financeira.

## Acessos privados

Execute `npm run setup` antes do provisionamento. Para criar inicialmente um acesso, defina `NEXO_USER_EMAIL` e `NEXO_USER_PASSWORD` (mínimo 12 caracteres) somente no ambiente privado e execute `npm run provision`. Opcionalmente, configure `NEXO_PARTNER_EMAIL` e `NEXO_PARTNER_PASSWORD` para criar os dois participantes do acerto de uma vez. Depois dos dois participantes, é possível adicionar um acesso convidado com `npm run invite`, definindo `NEXO_USER_EMAIL` como o e-mail autorizado; o convite usa a entrega SMTP configurada e envia um link para criar a senha. O convidado pode usar os dados compartilhados e ter lançamentos pessoais próprios, mas não participa do acerto do casal. Cada casa aceita somente um convidado. Nunca coloque senhas em commits ou no histórico do terminal.

Depois do primeiro acesso, a casa é gerenciada pelo app: clique no cartão da casa no menu lateral (ou em **Seu perfil → Nossa casa**). Ali os membros principais renomeiam a casa, convidam pessoas pelo e-mail e removem o acesso do convidado; cada pessoa ajusta o próprio nome, que aparece no acerto do casal. Para convidar, basta informar o e-mail e confirmar. A vaga livre de membro é preenchida antes da vaga de convidado. A conta é criada com uma senha aleatória desconhecida. A pessoa entra com o Google usando a conta desse e-mail ou, quando o envio de e-mail está configurado, recebe um link para criar a senha. Sem login com Google e sem envio de e-mail, a opção fica indisponível. O convidado vê quem está na casa, sem os e-mails dos membros, e não pode adicionar nem remover ninguém. Remover o convidado encerra as sessões dele; a conta e os lançamentos pessoais ficam guardados e voltam se o mesmo e-mail for convidado de novo. Os dois membros do acerto não podem ser removidos pelo app.

O fluxo preferido é `npm run invite`: cria uma senha aleatória desconhecida e envia um link de uso único para o usuário definir sua senha. Configure SMTP_HOST, SMTP_PORT (465 ou 587), SMTP_USER, SMTP_PASS e MAIL_FROM no ambiente privado. A recuperação por e-mail só aparece no login quando a entrega está configurada.

Para o primeiro acesso assistido neste computador, o administrador pode executar o convite com `NEXO_LOCAL_RESET_DELIVERY=1`, sem SMTP. O link fica em `work/first-access.json` com permissão 0600, expira em uma hora e é exibido pela página local `/primeiro-acesso`. A página retorna 404 na Vercel. O arquivo e a configuração local nunca entram na publicação. Esse mecanismo não configura entrega de e-mail nem permite cadastro público.

Ative o autenticador em Configurações, guarde os códigos de recuperação e confirme um TOTP. Códigos de recuperação são de uso único. Sessões usam cookies HttpOnly e o login possui limitação de tentativas.

### Login com Google

Opcional. O botão "Entrar com Google" só aparece quando `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` estão configurados. O Google nunca cria contas: ele só dá acesso a um membro que já existe, quando o Google confirma que o Gmail é o mesmo e-mail cadastrado. No primeiro uso, a conta Google fica vinculada a esse membro. Contas Google desconhecidas e e-mails não verificados pelo Google são recusados.

O código do autenticador do Oika é pedido no login com senha. No login pelo Google, a proteção é a da conta Google, então mantenha a verificação em duas etapas ativa no Google.

Para configurar:

1. No Google Cloud Console, em **APIs e serviços → Tela de consentimento OAuth**, crie a tela como **Externo**. Enquanto ela estiver em modo de teste, cadastre os Gmails das pessoas autorizadas como usuários de teste.
2. Em **Credenciais → Criar credenciais → ID do cliente OAuth**, escolha **Aplicativo da Web**.
3. Em **URIs de redirecionamento autorizados**, informe `https://nexo-finance-peres.vercel.app/api/auth/callback/google`, ou `<BETTER_AUTH_URL>/api/auth/callback/google` em outro endereço.
4. Na Vercel, em **Settings → Environment Variables**, adicione `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` só em **Production** e publique de novo. O segredo do cliente não deve ir para o Git nem para o chat.

## Recursos

- Painel responsivo, receitas/despesas, resultado do período, gráficos, filtros e insights calculados sem IA externa.
- Transações pessoais visíveis apenas ao autor; compartilhadas para ambos. A visibilidade pode ser alterada na lista de Transações, sem excluir o lançamento, e a mudança fica no histórico.
- CSV, Excel/XLSX e OFX com prévia, validação, categorias e deduplicação no navegador e no banco.
- Exportação CSV/Excel com valores numéricos, IDs bancários e metadados de cartão/parcelas.
- Categorias, regras por palavra-chave e edição em lote com opção de aprender uma regra para as próximas importações.
- Exclusão recuperável pelo botão Desfazer; no servidor o registro fica desativado e a chave de duplicação é preservada. Reimportar não desfaz uma exclusão. Lançamentos digitados são sempre salvos, mesmo que sejam iguais a outro ativo ou excluído.
- Transferências e pagamentos de fatura fora das receitas/despesas. Marque o tratamento ao cadastrar ou editar em lote; não há conciliação bancária automática.
- Cartões por apelido, fechamento, vencimento, faturas por ciclo e parcelas com distribuição exata dos centavos. No fechamento, compras do próprio dia ficam no ciclo atual; compras posteriores passam ao seguinte. O vencimento informado é no mês seguinte ao ciclo. Valores consideram apenas os lançamentos visíveis.
- Limites mensais de despesas compartilhadas; avisos no app a partir de 80% do orçamento.
- Contas recorrentes, vencimentos próximos/vencidos e marcação de pagamento. Marcar como paga não cria uma despesa e não movimenta dinheiro.
- Divisão proporcional com rendas de referência explicitamente compartilhadas, sem revelar transações pessoais. Sem rendas informadas, usa 50/50.
- Metas e reservas informadas manualmente.
- Calendário com os lançamentos do mês no dia em que aconteceram, além de pagamentos agendados, contas, faturas e entradas previstas. Uma despesa ou receita lançada com data futura vira um item agendado (da casa ou pessoal, conforme a visibilidade) e só entra no saldo quando é marcada como paga ou recebida, já com a categoria e a conta escolhidas. Itens pessoais ficam nas preferências de quem os criou e não chegam ao outro membro nem ao histórico compartilhado.
- Link de assinatura do calendário (Google Agenda, iPhone) por pessoa: o arquivo iCalendar traz os itens da casa e os pessoais de quem criou o link (vencimentos e entradas previstas com lembrete na véspera, lançamentos do mês sem lembrete). Só o hash do segredo é guardado; gerar outro link ou desativar revoga o anterior.
- Planos de compra: o que o casal quer comprar, com prioridade, quem quer, link, data desejada e reserva com sugestão de quanto guardar por mês ("Guardar"). Ao marcar como comprado, a despesa entra em Transações (à vista ou no cartão em parcelas) e o item vai para os bens da casa, com aviso de garantia no sino e no calendário. A reserva é só uma anotação: não movimenta dinheiro.
- Acerto do casal: um quadro diz quem deve quanto para quem, com o que cada um pagou e acertou, a variação em relação ao mês anterior (até o mesmo dia, enquanto o mês corre) e um resumo para enviar pelo compartilhamento do celular (ou copiar). No espaço local, os nomes dos dois são digitados uma vez e ficam no navegador.
- Pix no acerto: cada membro cadastra a própria chave (CPF, CNPJ, e-mail, celular com +55 ou aleatória, validadas), que os dois veem e o convidado não. "Pagar com Pix" gera o BR Code estático (Pix copia e cola e QR Code) com o valor exato, no padrão do Banco Central; "Já paguei" registra o acerto. O dinheiro só sai pelo app do banco.
- Backup com AES-GCM, senha de pelo menos 12 caracteres e PBKDF2-SHA256. Restauração validada, com prévia e mesclagem sem duplicar transações. Aplica configurações do backup à casa atual; não inclui credenciais de login nem transações pessoais do outro membro. A senha do backup não pode ser recuperada.

## Importação

Até 2 MB e 5.000 movimentos por arquivo. O cabeçalho é procurado nas primeiras 50 linhas; extratos com preâmbulo e descrições multilinha são aceitos. Colunas mínimas: Data, Descrição, Valor; ID e Saldo são opcionais. Há mapeamento manual e exemplos sintéticos em `public/samples/`. XLSX usa a primeira aba, rejeita fórmulas e limita a descompressão ZIP.

A conta e a visibilidade escolhidas na tela prevalecem sobre o arquivo. A chave de duplicação inclui conta/proprietário e ID bancário; sem ID, usa data, valor, descrição e saldo informado. Mantenha o mesmo apelido da conta ao reimportar. Movimentos com ID em um formato e sem ID em outro não são conciliados automaticamente. Sem ID/saldo, movimentos legítimos idênticos precisam de identificadores diferentes.

O resultado mostrado é receitas menos despesas econômicas do período, não o saldo bancário. O saldo informado no extrato não é somado ao resultado.

## Hospedagem

Vercel Hobby e organização Neon Free. Use `DATABASE_URL` com conexão agrupada e TLS verificado; `DATABASE_URL_UNPOOLED` para migrações. Configure BETTER_AUTH_SECRET (aleatório, 32+ caracteres) e BETTER_AUTH_URL com a URL HTTPS definitiva. Execute `npm run setup` no ambiente privado para aplicar as migrações. Credenciais ficam apenas no servidor, nunca em variáveis NEXT_PUBLIC.

Migrações não apagam dados. Gravações financeiras usam transações; alterações da casa são serializadas por bloqueio de linha no PostgreSQL. Leituras, edições, restauração e exclusão sempre restringem casa/proprietário. O código pode ser publicado a partir de arquivos sem repositório remoto; novas versões precisam de nova publicação até configurar integração Git.

Não publique `.env*`, `data/`, `work/` ou `outputs/`; podem conter credenciais ou dados privados. Planos gratuitos possuem limites definidos pelos provedores. Nenhuma contratação de plano pago faz parte da configuração.

## Validação

```sh
node --import tsx --test tests/*.test.ts
npm run typecheck
npm run build
npm run test:api
npm run test:e2e
```

Testes HTTP usam porta 3001 e banco SQLite isolado em `work/e2e.sqlite`. Cobrem dois usuários, deduplicação, edição em lote, restauração, origem, cadastro fechado e 2FA com proteção contra reuso de código. Os testes de domínio incluem importações bancárias sintéticas, exportações, parcelas, alertas, criptografia e provisionamento de um membro com adição posterior do segundo. `pg-mem` verifica o adaptador PostgreSQL; a conexão real também foi testada em transação revertida, sem manter dados sintéticos.

A suíte completa de interface requer Chrome e permissão do ambiente para abri-lo. Fluxos também são verificados no navegador integrado. A auditoria npm atual aponta avisos moderados transitivos de `minimatch` na cadeia do ExcelJS; não há correção compatível oferecida pelo npm. Não usamos extração de arquivos para disco nem glob de entrada do usuário, e limitamos tamanho/descompressão de XLSX.

## Open Finance

Integração futura, mediante provedor autorizado e consentimento de cada titular: tokens cifrados no servidor, assinatura de webhooks, sincronização idempotente, revogação e exclusão. Nenhuma sincronização bancária real está habilitada.

## Ferramentas — evolução funcional

A navegação **Ferramentas** reúne comparação entre meses, fechamento para download, descrições recorrentes observadas em pelo menos três meses, cenário de seis meses, conciliação, acertos do casal, histórico e backups privados. Os cálculos usam apenas os movimentos visíveis ao usuário.

A conciliação sugere valores opostos entre contas diferentes, com a mesma visibilidade e até três dias de diferença. O usuário confirma o par; a operação e sua reversão são atômicas. Pagamentos de fatura e contas recorrentes podem ser associados a lançamentos já importados. O cenário evita contar novamente uma recorrência paga ou vinculada, e usa o maior valor entre a receita registrada e a previsão mensal, sem somá-las.

Padrões de importação guardam cabeçalho, mapeamento e apelido da conta somente nas preferências do próprio membro. Um padrão não é aplicado se o cabeçalho mudar. A prévia mostra confiança e origem das sugestões por regras ou histórico consistente; os números do encerramento informam quantos movimentos foram efetivamente salvos e ignorados pelo servidor.

Nos acertos, informe quem pagou cada despesa compartilhada e registre transferências de acerto já realizadas. O saldo do acerto só é apresentado como definitivo quando todos os pagadores forem atribuídos. Nenhuma função do sistema realiza pagamentos ou transferências de dinheiro.

O histórico registra alterações em lotes separados por visibilidade. O outro membro não recebe o conteúdo de eventos pessoais. A reversão verifica a versão atual e recusa sobrescrever mudanças posteriores ou remover categorias/cartões ainda referenciados. As preferências pessoais de importação e notificações não entram no histórico compartilhado.

### Backups automáticos

Vercel Blob privado guarda cópias AES-256-GCM, autenticadas pelo identificador do membro. O banco guarda apenas metadados dos arquivos. A chave está em `BACKUP_ENCRYPTION_KEY` (32 bytes aleatórios em base64url) e deve ser preservada em ambiente privado; trocá-la sem manter a anterior impede abrir cópias antigas. Nunca a publique ou a envie ao cliente.

`vercel.json` agenda `/api/maintenance` diariamente. Configure `CRON_SECRET` aleatório e `BLOB_STORE_ID` ou `BLOB_READ_WRITE_TOKEN`. O endpoint exige autenticação Bearer, e os trabalhos usam identificadores por dia/membro para evitar repetição. A retenção mantém até 30 cópias por membro, removendo as mais antigas após criar uma nova. Cópias admitem até 5.000 movimentos. O backup com senha para download permanece independente.

A restauração automática tem prévia e substitui os movimentos visíveis e a configuração compartilhada pela cópia escolhida. Preserva lançamentos pessoais do outro membro. Identidade bancária e tombstones são conciliados para permitir restaurar a mesma cópia repetidamente sem sumir ou duplicar lançamentos.

### Envio de e-mail

O primeiro membro pode configurar o Gmail em **Ferramentas → Integrações** usando uma senha de app criada no Google. O servidor fixa o destino SMTP ao Gmail, valida as credenciais e envia um teste apenas para o e-mail cadastrado do solicitante antes de salvar. A credencial é cifrada com propósito distinto dos backups e não é devolvida ao navegador. Há limitação de testes por minuto. Serviços SMTP configurados no ambiente continuam tendo precedência.

Cada membro escolhe separadamente se deseja avisos diários e fechamento mensal. A execução diária só envia mensagens após configurar um remetente e obter essa adesão; o resumo usa os lançamentos visíveis àquele destinatário. Preferências iniciais são desativadas. Sem credenciais, o sistema informa que o envio está pendente, sem simular entrega. O Google precisa permitir senhas de app para aquela conta.

### Celular e privacidade offline

Manifesto, ícones PNG, atalho de despesa e instalação na tela inicial estão disponíveis. O service worker não guarda telas financeiras, respostas de API ou sessões. Sem conexão, mostra uma página pública onde dá para anotar um lançamento; ele fica na fila do aparelho (a mesma das alterações feitas offline com o app aberto) e é enviado quando o app abre conectado.

- Entrar com Face ID ou digital (passkey do Better Auth). O cadastro exige uma sessão; em produção a tabela `passkey` é criada pelo próprio app, como as demais.
- "Neste aparelho" (perfil): modo discreto, que mostra os valores como "R$ •••" (também no olho do topo), e bloqueio após 1, 5 ou 15 minutos sem uso, desbloqueado com Face ID ou digital. O bloqueio é uma tela de privacidade no aparelho; a sessão continua a mesma. Em segundo plano, a tela fica coberta para o seletor de apps não mostrar valores.
- Aviso de nova versão: o app compara o commit em que foi construído com `/api/version` ao voltar para ele e a cada 10 minutos. Ao voltar depois de 30 segundos, recarrega os dados (exceto com edição aberta ou alterações na fila).
- Nova transação: valor primeiro, categoria sugerida pelas regras enquanto a descrição é digitada, atalhos para os lançamentos mais frequentes dos últimos 120 dias, "Lançar de novo hoje" na edição.
- QR code da nota fiscal (NFC-e): a foto é lida no aparelho (jsQR); o servidor consulta só páginas `.gov.br`, seguindo no máximo quatro redirecionamentos para outras `.gov.br`, e lê loja, valor a pagar e data. Notas emitidas offline trazem valor e dia no próprio código.
- Foto do comprovante: reduzida no aparelho (JPEG, até 1600 px) e guardada em `finance_receipt`. Só abre para quem enviou ou para quem vê o lançamento que a usa, então o comprovante de um lançamento pessoal fica pessoal.
- Gestos: deslizar para os lados troca o mês na Visão geral, em Transações, no Calendário e no Acerto; no Calendário do celular, deslizar um item para a direita paga ou recebe e lança.
- Resumo da semana por push aos domingos (opcional, na central de avisos): quanto entrou, saiu e sobrou (ou faltou) nos últimos 7 dias e o que vence nos próximos 7.
- Avisos de vencimento com botão: cada conta que vence hoje ou amanhã chega num aviso próprio (até três; o resto num resumo), montado com o estado de quem recebe, então um item pessoal só chega ao dono. Tocar abre o Calendário naquele dia (é o que acontece no iPhone, que não mostra botões). "Marcar como paga" não grava nada pelo service worker: abre o app numa confirmação daquele item, que é marcado e lançado pela API com a sessão e as verificações de sempre. Assim um toque acidental na tela bloqueada não muda dados, uma sessão vencida pede login e quem não vê o item não o encontra.
- Retrospectiva do mês: nos sete primeiros dias, a Visão geral mostra "Seu novembro" (dispensável), que abre cartões em tela cheia com quanto entrou, saiu e sobrou, o maior gasto, as categorias que mais subiram e caíram, a meta ou o plano de compra mais perto e uma frase de incentivo. Toque ou deslize para seguir, setas no teclado, sem animação quando o sistema pede menos movimento. Compartilha como imagem (ou salva) e como texto. Usa só o que a pessoa já vê; em Relatórios, "Ver retrospectiva" abre a de qualquer mês passado.
- Android: "Compartilhar" um extrato (CSV, OFX ou XLSX) de outro app abre a importação com o arquivo. O service worker o guarda até o app ler e apagar.

### Integração bancária

O usuário ainda não possui conta de provedor Open Finance. A central informa os pré-requisitos e mantém esse recurso desativado. Ativar sincronização real continua dependendo da escolha de provedor, acesso de produção, revisão de custos e consentimento por titular; não foi implementado um conector simulado nem declarado um banco conectado.

### Validação desta evolução

39 testes de domínio, armazenamento, histórico, criptografia, padrões e cálculos passaram; dois fluxos HTTP cobrem privacidade, conciliação, reversão, preferências, 2FA e restauração repetida. A suíte HTTP foi executada com armazenamento Blob privado real e um banco SQLite de teste isolado; os arquivos sintéticos foram limpos. Consultas de histórico e reversão também foram verificadas no PostgreSQL real dentro de uma transação totalmente revertida. A compilação de produção e TypeScript passaram. Nenhum teste apagou dados financeiros online.

Na restauração, categorias, cartões e recorrências adicionais são preservados para manter referências que possam pertencer a lançamentos pessoais do outro membro. A reversão de configuração verifica essas referências no servidor sem revelar o conteúdo dos registros privados.

A última execução local passou os 39 testes de domínio e os dois fluxos HTTP sem armazenamento externo. A repetição local da leitura Blob foi bloqueada pelo certificado Fortinet da rede (`SELF_SIGNED_CERT_IN_CHAIN`); a verificação TLS foi mantida. A rotina em produção verifica leitura e decifragem do backup, e uma nova cópia só é registrada após essa validação.

Verificação final online em 04/11/2026: publicação `dpl_Hj8C4o34W6sfFEDaPNS1xxUUVqXu` READY; página, manifesto, favicon e service worker HTTP 200; APIs financeiras, histórico e backups HTTP 401 sem sessão. Manutenção autenticada HTTP 200, uma cópia existente lida e decifrada com sucesso, zero falhas e zero e-mails enviados.

## Repositório e manutenção

Use Node.js 24. Consulte [organização do código](docs/ARCHITECTURE.md), [contribuição](CONTRIBUTING.md), [segurança](SECURITY.md) e [Git/publicação](docs/DEPLOYMENT.md). A CI verifica testes e build sem credenciais de produção.

O código-fonte deste projeto é público no GitHub, que guarda o histórico do aplicativo; os dados financeiros, bancos locais, extratos, backups e segredos permanecem fora do repositório.

## Apresentação

- **Vídeo da apresentação:** [assistir no Google Drive](https://drive.google.com/file/d/12tLq3G_7nE_Hv2QmXYkRHFzbPU_Q8I94/view?usp=drive_link)
- [Apresentação em PowerPoint](outputs/NEXO-Finance-Apresentacao.pptx)
- [Roteiro de 30 minutos](scripts/ROTEIRO-APRESENTACAO.md)
