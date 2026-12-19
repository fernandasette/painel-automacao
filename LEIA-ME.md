# Painel de Automação de DM do Instagram

Um painel web com login e um motor de respostas automáticas no direct do Instagram:
alguém comenta uma palavra no seu post, recebe na hora uma DM com botão, toca no botão,
a conversa segue (mais mensagens, um link ou um arquivo) e o contato fica salvo.

Este é um modelo genérico: não tem dado de conta nenhuma. Tudo que é seu (token, ids,
senhas) entra como variável de ambiente, nos passos abaixo.

---

## O que tem nesta pasta

| Pasta / arquivo | O que é |
|---|---|
| `index.html`, `css/`, `js/` | O painel (frontend). HTML, CSS e JavaScript puro. |
| `js/config.js` | Onde vai a URL e a chave anônima do Supabase (as duas podem ser públicas). |
| `sql/01_tabelas.sql` | Cria as tabelas. |
| `sql/02_freio.sql` | O freio de envio (OBRIGATÓRIO, ver aviso abaixo). |
| `sql/03_rls.sql` | As regras de acesso (ninguém de fora lê nada). |
| `sql/04_agendamento.sql` | Os robôs agendados (pg_cron). |
| `supabase/functions/` | As funções na nuvem (o cérebro do sistema). |
| `supabase/segredos.exemplo.env` | Modelo dos segredos das funções. |

> **AVISO IMPORTANTE:** sem o `sql/02_freio.sql`, o freio falha fechado e NENHUMA DM por
> comentário sai (tudo vai pra fila e a fila nunca anda). É o passo que não pode faltar.

---

## Passo 0: testar na hora, sem configurar nada

1. Abra um terminal nesta pasta e rode um servidor local:
   - `python -m http.server 5173` (ou `python3 -m http.server 5173`), ou
   - `npx serve -l 5173`
2. Abra `http://localhost:5173` no navegador.
3. Entre com **qualquer e-mail** e **uma senha de 5 dígitos** (ex: `12345`).

Isso é o **modo de teste local**: dá pra navegar no sistema todo (Início, Planner,
Instagram, o editor de automação com a prévia ao vivo), mas nada é gravado. Os passos abaixo
são pra colocar no ar de verdade, com login e dados salvos.

> O modo local liga sozinho em `localhost`, `127.0.0.1` e `file://`. Pra testar o login de
> verdade (Supabase) no seu computador, abra `http://localhost:5173/?supabase=1`.

---

## Passo 1: criar o projeto no Supabase e rodar os SQLs

1. Crie uma conta e um projeto em supabase.com (o plano grátis serve).
2. No projeto, abra **SQL Editor** e rode, NESTA ORDEM, colando o conteúdo de cada arquivo:
   1. `sql/01_tabelas.sql`
   2. `sql/02_freio.sql`
   3. `sql/03_rls.sql`
   (O `04_agendamento.sql` fica pro Passo 5.)

## Passo 2: criar o seu usuário (login do painel)

1. No Supabase: **Authentication > Users > Add user > Create new user**.
2. Coloque seu e-mail e uma senha forte. Marque "Auto Confirm User".
3. Em **Authentication > Sign In / Providers**, DESLIGUE "Allow new users to sign up".
   Assim ninguém cria conta sozinho: o painel não tem tela de cadastro de propósito.

É esse login que vale quando o painel estiver no ar (fora do localhost).

## Passo 3: configurar os segredos das funções

1. Instale a CLI do Supabase (supabase.com/docs/guides/cli) e rode, nesta pasta:
   ```
   supabase login
   supabase link --project-ref SEU_PROJETO
   ```
   (`SEU_PROJETO` é o código que aparece na URL: `https://SEU_PROJETO.supabase.co`.)
2. Copie `supabase/segredos.exemplo.env` para `supabase/segredos.env` e preencha:

| Segredo | O que é |
|---|---|
| `IG_ACCESS_TOKEN` | Token do Instagram (começa com IGAA ou EAA, os dois funcionam). |
| `IG_ACCOUNT_ID` | Id numérico da conta do Instagram. |
| `APP_ID` | Id do app no Meta (precisa pra renovar token EAA). |
| `APP_SECRET` | Chave secreta do app no Meta (confere a assinatura do webhook). |
| `VERIFY_TOKEN` | Uma senha que VOCÊ inventa (o aperto de mão do webhook). |
| `SCHED_SECRET` | Outra senha que VOCÊ inventa (protege os robôs agendados). |
| `GRAPH_API_VERSION` | `v21.0` |
| `SAME_AUTO_DAYS` | `7` (dias sem repetir a mesma automação pra mesma pessoa). |
| `DM_COOLDOWN_MIN` | `10` (minutos de respiro entre DMs pra mesma pessoa). |
| `TEST_IG_ACCOUNTS` | Id(s) numérico(s) da(s) conta(s) de teste, separados por vírgula. |
| `APP_SECRET_ENFORCE` | **Deixe SEM definir** (trava ligada). Só `false` pra destravar um teste. |

3. Envie os segredos:
   ```
   supabase secrets set --env-file supabase/segredos.env
   ```
   `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` já existem sozinhas dentro das funções.
   **Nunca** coloque a service_role no `js/config.js`.

## Passo 4: publicar as funções

```
supabase functions deploy instagram-webhook --no-verify-jwt
supabase functions deploy ig-scheduler --no-verify-jwt
supabase functions deploy ig-token-refresh --no-verify-jwt
supabase functions deploy ig-insights
supabase functions deploy ig-media
supabase functions deploy ig-test-send
```

A `instagram-webhook` PRECISA ser pública (`--no-verify-jwt`), senão o Meta não consegue
chamar. Ela é protegida pela assinatura do `APP_SECRET`. O scheduler e o token-refresh
são protegidos pelo `SCHED_SECRET`. As outras três só respondem pra quem está logado no painel.

## Passo 5: agendar os robôs (pg_cron)

1. Abra `sql/04_agendamento.sql`, troque `SEU_PROJETO` e `SEU_SCHED_SECRET` (a mesma senha do Passo 3).
2. Rode no SQL Editor. Ele agenda:
   - `ig-scheduler` a cada 1 minuto (esvazia a fila, manda passos com atraso, gruda automações armadas);
   - `ig-token-refresh` toda segunda-feira (renova o token);
   - uma faxina diária (o plano grátis tem limite de espaço; se estourar, a automação para).

## Passo 6: o app no Meta for Developers

1. Em developers.facebook.com, crie um app do tipo empresa e adicione o produto **Instagram**.
2. Conecte a sua conta profissional (comercial ou criador) do Instagram.
3. Libere as permissões de ler comentários e ler/enviar mensagens
   (`instagram_business_basic`, `instagram_business_manage_comments`, `instagram_business_manage_messages`).
4. Gere o token e copie o id da conta. Cole nos segredos (Passo 3) e rode de novo o `supabase secrets set`.
   - **App antigo:** aparece "API com login do Instagram" e o token começa com **IGAA**.
   - **App novo (de dez/2026 em diante):** a Meta avisa que a "API com login do Instagram não
     está disponível para apps mais recentes" e só mostra "API do Instagram (login unificado)".
     O "Gerar token" devolve um token que começa com **EAA**. Tudo bem: o sistema aceita os dois.
     Não precisa de análise do app nem virar Provedor de Tecnologia pra usar na própria conta.

## Passo 7: cadastrar o webhook no Meta

1. URL de retorno: `https://SEU_PROJETO.supabase.co/functions/v1/instagram-webhook`
2. Token de verificação: o seu `VERIFY_TOKEN`.
3. ASSINE os três campos: **`comments`**, **`messages`** e **`messaging_postbacks`**.
   O `messaging_postbacks` é o que faz os botões da conversa funcionarem.

Se o botão "Testar" do webhook chega mas nenhum comentário de verdade chega:
- na linha da conta (no painel do Meta), DESLIGUE e LIGUE de novo a "Assinatura do webhook"
  e gere o token de novo;
- no app do Instagram da conta: **Configurações > Mensagens e respostas a stories >
  Ferramentas conectadas > Permitir acesso às mensagens** precisa estar ligado.

## Passo 8: publicar o painel

1. Preencha o `js/config.js` com a `SUPABASE_URL` e a `SUPABASE_ANON_KEY`
   (Supabase > Project Settings > API).
2. Suba a pasta num host estático. Exemplo com GitHub Pages: crie um repositório, envie
   `index.html`, `css/` e `js/`, e ligue o Pages em Settings > Pages.
   (Não precisa subir as pastas `sql/` e `supabase/`; e NUNCA suba o `segredos.env`.)

## Passo 9: testar de verdade

Com uma SEGUNDA conta do Instagram (a própria conta é ignorada de propósito), comente a
palavra-chave num post. Coloque o id dessa conta em `TEST_IG_ACCOUNTS` pra ela ignorar as
regras anti-repetição e você poder testar à vontade.

O botão **Mandar teste** do editor manda a Mensagem 1 pra conta de teste, mas só funciona se
ela mandou algo no seu direct nas últimas 24h.

## Passo 10: confira a trava da assinatura

`APP_SECRET_ENFORCE` precisa estar SEM definir. Se você desligou pra testar, apague agora:
```
supabase secrets unset APP_SECRET_ENFORCE
```
Enquanto estiver desligada, o painel mostra um aviso vermelho. Sem a trava, qualquer pessoa
que descobrir a URL do webhook consegue fazer o sistema mandar DM em nome da conta.

## Passo 11: se algo não funcionar

Clique no cartão da automação: abre o histórico, com o motivo de cada erro em português.
Os mais comuns:

| Sintoma | Causa provável |
|---|---|
| "token vencido ou inválido" | Gere um token novo no Meta e atualize `IG_ACCESS_TOKEN`. |
| A DM chega mas o botão não faz nada | Falta assinar `messaging_postbacks` no webhook. |
| Nada acontece quando você comenta | Está testando com a própria conta (é ignorada). Use outra. |
| Nada chega no webhook (log com 401) | `APP_SECRET` errado. |
| Tudo fica "na fila" e não sai | Falta o `sql/02_freio.sql`, ou o `04_agendamento.sql` não foi rodado. |
| "fora da janela de 24h" | Arquivo e mensagens seguintes só vão depois que a pessoa toca ou escreve. |

Pra ver os logs das funções: Supabase > Edge Functions > (função) > Logs.

---

## Como funciona (resumo)

1. Alguém comenta. O Instagram avisa o webhook, que responde 200 na hora e processa em segundo plano.
2. O webhook ignora repetidos (tabela `ig_events_seen`) e comentários da própria conta.
3. Acha a automação: palavra (sem acento, palavra inteira) + post. Se nenhuma, tenta as "armadas".
4. Passa pelo freio e manda a DM PRIMEIRO. Só depois responde no comentário ("te chamei no direct").
   Se a DM foi recusada, não responde (a pessoa iria no direct e não acharia nada).
5. A pessoa toca no botão: chega um postback `STEP:idDaAutomacao:passo` e o sistema manda o próximo passo.

## Regras e limites (pra não tomar bloqueio)

- **Opt-in sempre:** o sistema só responde quem comentou, respondeu o story ou escreveu no direct.
  Nada de disparo em massa, spam ou lista comprada.
- **Sem repetição:** a mesma automação não vai de novo pra mesma pessoa em 7 dias, e há 10 minutos
  de respiro entre DMs pra mesma pessoa (contas de teste ignoram). Quem já pegou o link e comenta
  de novo recebe só o recado curto ("Se comentar de novo").
- **Link sempre em botão,** nunca solto no texto. O sistema converte sozinho se alguém colar.
- **No direct e em resposta de story,** só responde quem PEDE a palavra. Conversa fica pra você.
  Se você responder alguém à mão, o sistema não atropela essa conversa por 12h.
- **Freio de envio:** no máximo 6 por minuto, 60 por hora e 180 por dia (bem abaixo do limite do
  Instagram, que gira em torno de 200 a 300 respostas privadas por dia). O excesso espera na fila.
  3 bloqueios seguidos pausam tudo por 6 horas. Pra mudar os tetos, edite `cap_minute`,
  `cap_hour` e `cap_day` na tabela `ig_send_budget`.
- **Janela de 24h:** o comentário dá direito a UMA resposta privada e não abre a janela. Quem abre é
  a pessoa (tocando no botão ou escrevendo). Por isso arquivo e link vão melhor depois do toque.
- **Token:** vence em cerca de 60 dias. A renovação automática cuida, e o painel avisa 10 dias antes.
- **Limites do Instagram:** título de botão 20 caracteres; no máximo 3 botões por mensagem;
  resposta a comentário só vale por cerca de 7 dias; o banco devolve no máximo 1000 linhas por
  consulta (o painel usa contagens, não listas inteiras).

## Política de Privacidade

A página pública fica em `privacidade/index.html` e é publicada em
`https://fernandasette.github.io/painel-automacao/privacidade/`.
A seção de exclusão de dados tem a âncora `#exclusao-de-dados`.

Para atualizar: edite o texto do arquivo, troque a data de "Última atualização" no topo e
publique de novo (commit e push). Se passar a usar um fornecedor novo (ex: inteligência
artificial ou envio de e-mail), inclua ele na seção 4 ANTES de começar a usar.
A promessa de apagar contatos após 12 meses sem interação é cumprida pela faxina diária
do `sql/04_agendamento.sql`.

## Repersonalizar o visual

Toda a cor de destaque mora em `css/app.css`, na variável `--destaque` (logo no topo).
Troque o valor e o painel inteiro acompanha.

---

## Portfólio (aba "Portfólio" do painel)

O painel tem uma aba pra montar o portfólio de UGC/influência, com prévia ao vivo.
O link que vai pras marcas é a pasta `portfolio/` do site (ex: `https://SEU_USUARIO.github.io/painel-automacao/portfolio/`).

1. Rode **uma vez** o `sql/05_portfolio.sql` no SQL Editor do Supabase (cria a tabela e o espaço de fotos/vídeos).
2. Na aba Portfólio, edite e clique em **Salvar**.
3. Ligue **Publicado** pra que as marcas consigam abrir o link. Desligado, só você (logada) vê.
4. **PDF** abre a página pronta pra "Salvar como PDF".

Vídeos: até 50 MB cada (exporte em 1080p). Também dá pra colar link de Reels, TikTok ou YouTube.

---

## Planner (aba "Planner" do painel)

- **Hoje** (`#/planner`): o dia de hoje em destaque, o próximo compromisso (com setas pra ver o
  anterior e o seguinte e a lista do dia), o alcance dos últimos 7 ou 30 dias com as publicações
  que mais alcançaram, a meta de posts da semana e as prévias de "O que gravar" e "Produção".
- **Calendário** (`#/planner/calendario`): a sua Google Agenda. Criar, editar e apagar por aqui
  muda no app Google Agenda do celular também (e vice-versa).

No modo de teste local, tudo funciona com compromissos e números de exemplo.

### Google Agenda: ligar uma vez (uns 15 minutos)

**1. Tabela no Supabase.** No SQL Editor, rode `sql/07_google_agenda.sql`.

**2. Projeto no Google Cloud.** Entre em console.cloud.google.com com a conta Google da agenda
e crie um projeto (ex.: "Painel"). É grátis.

**3. Ative a API.** Menu > APIs e serviços > Biblioteca > procure **Google Calendar API** > Ativar.

**4. Tela de permissão.** Menu > APIs e serviços > **Tela de permissão OAuth** (ou "Google Auth
Platform"):
   - Tipo de usuário: **Externo**. Nome do app: "Painel". E-mails: o seu.
   - Em **Público**, clique em **Publicar app** (status "Em produção").
     **Não pule isso:** em modo "Teste" o Google derruba a conexão a cada 7 dias.
   - Na hora de conectar vai aparecer "O Google não verificou este app". É normal (o app é só
     seu): clique em **Avançado > Acessar Painel (não seguro)**.

**5. Credencial.** Menu > APIs e serviços > **Credenciais** > Criar credenciais > **ID do cliente
OAuth** > Tipo: **Aplicativo da Web**. Em **URIs de redirecionamento autorizados**, adicione:
```
https://SEU_PROJETO.supabase.co/functions/v1/google-agenda
```
Crie e copie o **ID do cliente** e a **Chave secreta do cliente**.

**6. Segredos.** No Supabase: Edge Functions > **Secrets**, adicione:

| Segredo | Valor |
|---|---|
| `GOOGLE_CLIENT_ID` | o ID do cliente (termina em `.apps.googleusercontent.com`) |
| `GOOGLE_CLIENT_SECRET` | a chave secreta do cliente |

(Ou coloque os dois no `supabase/segredos.env` e rode `supabase secrets set --env-file supabase/segredos.env`.)

**7. Publique as funções** (a `google-agenda` já está marcada como pública no `config.toml`,
porque o Google devolve você pra ela depois de autorizar; as ações em si exigem o login do painel):
```
supabase functions deploy google-agenda ig-insights
```

**8. Conecte.** No painel: **Planner > Calendário > Conectar**. Escolha a sua conta, autorize, e
você volta pro painel com a agenda aparecendo.

Pra desligar: o link **Desconectar** no rodapé do Calendário (seus compromissos continuam no Google).
