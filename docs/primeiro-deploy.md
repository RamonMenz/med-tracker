# Homologação e produção, só pelo navegador

| | Homologação (nas specs, "teste") | Produção |
|---|---|---|
| Para quê | Conferir cada mudança, com dados de mentira | Uso de verdade |
| Branch | `staging` | `main` |
| Projeto Firebase | `med-tracker-teste` | `med-tracker-producao` |
| Web na Vercel | Prévia (Preview), fechada pelo seu login | Production, aberta a quem tiver o endereço |
| Variáveis na Vercel | As cinco, marcadas só em **Preview** | As mesmas cinco, com outros valores, só em **Production** |
| APK | GitHub, com a chave pública de teste | GitHub, com uma chave só sua (passo 12) |
| No celular | "Teste med-tracker", pacote `com.ramonmenz.medtracker.teste` | "med-tracker", pacote `com.ramonmenz.medtracker` |
| O que publica | Merge de um PR na `staging` | Merge do PR `staging` → `main` |

Nada passa de um projeto Firebase para o outro: nem contas, nem remédios, nem regras.

**Faça a Parte 1 agora e a Parte 2 só depois que a homologação estiver aprovada** (DEC-84). Montar produção antes não adianta nada: as regras mudariam até lá, e o app ainda mostra a política de privacidade como rascunho.

Dá para fazer num tablet ou celular. No Chrome, ligue **⋮ → Versão para computador**. Os nomes dos menus vêm da documentação e podem variar um pouco: ninguém abriu estes painéis num tablet antes de escrever isto.

**Nunca cole os valores num chat ou no repositório.** Copie de um painel e cole direto no outro.

# Parte 1: homologação

## 1. Firebase

### 1.1 Projeto (T-003)

1. Abra [console.firebase.google.com](https://console.firebase.google.com) e entre com a sua conta Google.
2. **Criar um projeto** → nome `med-tracker-teste` → dispense o Google Analytics → **Criar**.
3. Não ative faturamento. O plano é o **Spark**, sem custo.

### 1.2 Login do Google

1. Menu **Authentication** → **Vamos começar**.
2. Aba **Sign-in method** (Método de login) → **Google** → **Ativar** → escolha o e-mail de suporte → **Salvar**.

### 1.3 Banco

1. Menu **Firestore** (ou Firestore Database) → **Criar banco de dados**.
2. Edição **Standard**, ID **(default)**.
3. Local: **southamerica-east1 (São Paulo)**. **Confira duas vezes: não dá para mudar depois.**
4. **Modo de produção** → **Criar**.

### 1.4 Regras (T-205)

1. Em outra aba, abra [`firestore.rules`](https://github.com/RamonMenz/med-tracker/blob/staging/firestore.rules) e toque no botão de copiar o arquivo inteiro ("Copy raw file").
2. No Firestore, aba **Regras**: apague **tudo** o que está no editor e cole.
3. Confira que a primeira linha é `rules_version = '2';` e que a última é `}`. Toque em **Publicar**.

### 1.5 Índice (T-205)

No Firestore, aba **Índices** → **Composto** → **Criar índice**:

| Campo da tela | Valor |
|---|---|
| ID da coleção | `doses` |
| Primeiro campo | `medicationId`, **Crescente** |
| Segundo campo | `day`, **Decrescente** |
| Escopo da consulta | **Coleção** (não "Grupo de coleções") |

Espere o estado mudar para **Ativado**. Leva alguns minutos; pode seguir enquanto isso.

### 1.6 App da Web: de onde saem os valores

1. **⚙ → Configurações do projeto → Geral → Seus apps → `</>`**.
2. Apelido `med-tracker-web`, **sem** Firebase Hosting → **Registrar app**.
3. A tela mostra o `firebaseConfig`. Deixe esta aba aberta: quatro dos cinco valores saem daqui, sem as aspas.
4. O quinto fica em **Authentication → Sign-in method → Google → Configuração do SDK da Web → ID do cliente da Web**. Termina em `.apps.googleusercontent.com`. **Não** é a "chave secreta", que não é usada.

| Nome da variável | Valor |
|---|---|
| `EXPO_PUBLIC_FIREBASE_API_KEY` | `apiKey` |
| `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN` | `authDomain` |
| `EXPO_PUBLIC_FIREBASE_PROJECT_ID` | `projectId` |
| `EXPO_PUBLIC_FIREBASE_APP_ID` | `appId` |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | ID do cliente da Web |

### 1.7 App Android: para o login funcionar no celular

1. **⚙ → Configurações do projeto → Geral → Adicionar app → Android**.
2. Nome do pacote: `com.ramonmenz.medtracker.teste`, com o **`.teste`** no fim
3. Certificado SHA-1: `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`
4. **Registrar app**. Pule o download do `google-services.json` e os passos seguintes: o app não os usa.

## 2. Vercel (T-004)

1. Abra [vercel.com](https://vercel.com) e entre com o **GitHub**, no plano **Hobby**.
2. **Add New → Project**. Ao autorizar o GitHub, escolha **Only select repositories** → `med-tracker`.
3. **Import** no `med-tracker`. Não mude nada e não preencha variáveis ainda → **Deploy**. Isso publica a `main`, que só tem o README: uma página 404, ou uma falha, é o esperado.
4. No projeto, **Settings → Environment Variables**: cadastre as cinco variáveis da tabela acima, marcando **só Preview**. As de produção serão de outro projeto Firebase.
5. **Settings → Deployment Protection**: deixe a **Vercel Authentication** ligada. O endereço de teste só abre para quem está na sua conta da Vercel.

## 3. GitHub

1. No repositório, **Settings → Secrets and variables → Actions → New repository secret**.
2. Cadastre os **mesmos cinco** nomes e valores.

## 4. Publicar

Na primeira vez, os dois são disparados à mão, porque o código já está na `staging`:

- **Web:** na Vercel, **Deployments → ⋯ (no alto) → Create Deployment** → digite `staging` → confirme.
- **APK:** no GitHub, **Actions → APK para o celular →** a rodada mais recente da `staging` → **Re-run jobs → Re-run all jobs**. Leva de 15 a 20 minutos.

Daqui em diante, cada merge na `staging` atualiza os dois. Se só mudaram textos `.md` ou testes, o APK não é refeito.

## 5. Liberar o endereço no Firebase

1. **Vercel → Deployments →** o da `staging` → em **Domains**, copie o endereço que tem `git-staging`. Ele não muda a cada publicação.
2. **Firebase → Authentication → Settings → Authorized domains → Add domain:** cole **sem** `https://` e sem barra no fim.

## 6. Conferir a Web

1. Abra o endereço `git-staging`, no mesmo navegador em que você entrou na Vercel.
2. Entre com o Google, autorize, cadastre **dois** remédios e registre uma dose de cada. Com um só, o Histórico não mostra o filtro (DEC-67).
3. Em **Histórico**, toque em **Todos os remédios**, no alto, e escolha um deles. A lista precisa abrir só com ele, sem dizer que pode estar incompleta.

## 7. Conferir o banco (T-704)

1. Abra o mesmo endereço, com `/conferencia/index.html` no fim.
2. Confira que o nome é o do projeto de **teste**, toque em **Entrar com o Google e conferir** e deixe a aba à vista até o fim. Leva alguns minutos.
3. Faça **três vezes**, copiando o resultado **a cada vez**: o seguinte apaga o anterior da tela. Eles não têm conta, e-mail nem nome do projeto.

## 8. Instalar no celular (T-302)

1. No celular, entre no GitHub pelo **navegador**: **Actions → APK para o celular →** a rodada mais recente da branch `staging` → **Artifacts → med-tracker-teste.apk**.
2. Abra o arquivo e permita a instalação por aquele navegador, se o Android pedir.
3. Entre com o Google, com a mesma conta da Web. O remédio cadastrado lá precisa aparecer.
4. Toque em **Ligar lembretes** e, em **Ajustes**, em **Permitir alarmes**.

## O que me devolver

- A região do banco e se a regra e o índice estão ativos.
- Se a Web entrou e se o filtro abriu.
- Os três resultados da conferência.
- Se o login funcionou no celular.

Se algo parar, mande **o texto da tela ou um print sem os valores**.

# Parte 2: produção

## Antes de começar

- [ ] A Parte 1 passou inteira: Web, celular e as três conferências (T-302 e T-704).
- [ ] Responsável e contato decididos (T-805). O App Check fica fora (DEC-86). O nome e o contato **ficam públicos** na política de privacidade.

## 9. Firebase de produção (T-003)

Repita os passos 1.1 a 1.6, com estas diferenças:

| Passo | Em produção |
|---|---|
| 1.1 Projeto | Nome `med-tracker-producao` |
| 1.3 Banco | A mesma região. **Também não muda depois** |
| 1.4 Regras | Copie da `staging` outra vez, **no dia do release**, e publique antes do passo 13 |
| 1.5 Índice | Igual |
| 1.6 App da Web | Outros valores. Não reaproveite nenhum do projeto de teste |
| 1.7 App Android | **Pule por enquanto.** O SHA-1 de teste não serve aqui: o de produção vem da sua chave (passo 12) |

## 10. Vercel de produção (T-004)

O projeto da Vercel é o mesmo. Em **Settings → Environments → Production**, confira que a branch é a `main`.

1. **Settings → Environment Variables:** cadastre as cinco variáveis **de novo**, com os valores de produção, marcando **só Production**. Cada nome aparece duas vezes na lista.
2. Confira `EXPO_PUBLIC_FIREBASE_PROJECT_ID`: em Preview, o projeto de teste; em Production, o de produção. **Trocados, os dados de verdade iriam para o banco de teste.**
3. **Settings → Domains:** copie o endereço de produção, que termina em `.vercel.app` e **não** tem `git-staging`.
4. No Firebase **de produção**, **Authentication → Settings → Authorized domains → Add domain:** cole sem `https://` e sem barra no fim. Não inclua ali o endereço da homologação.

Os cinco segredos que já estão no GitHub não mudam: são do APK de teste. Os de produção têm outros nomes (passo 12).

## 11. Proteger as branches (T-002)

No GitHub, **Settings → Rules → Rulesets → New branch ruleset:**

1. Estado **Active**; alvos `main` e `staging`.
2. Exija PR, com **0 aprovações**: o GitHub não deixa aprovar o próprio PR.
3. Exija as verificações "App (lint, tipos e testes)", "Regras do banco (emulador do Firestore)" e "Web de ponta a ponta (Chromium e emulador)". Não exija as do Android, que não rodam em todo PR.

## 12. Chave do APK (T-005)

O Android só aceita a atualização de um app se ela vier assinada com a mesma chave. **Se você perder a chave,** terá de desinstalar o app para instalar uma versão nova. Os remédios e o histórico continuam no banco. **Se outra pessoa a tiver,** poderá fazer um app falso que entra no lugar do seu.

### 12.1 Criar e guardar

1. No endereço da **homologação** (o que tem `git-staging`), abra `/chave/index.html`.
2. **Criar a chave → Baixar o arquivo → Copiar a senha.**
3. Guarde o arquivo num lugar e a senha em **outro**: o Google Drive e um gerenciador de senhas, por exemplo. O GitHub não mostra o que foi guardado nele, então esta é a única cópia.
4. Na parte 2 da página, escolha o arquivo **de onde você o guardou**, cole a senha guardada e toque em **Conferir**. Só então aparecem os valores dos passos seguintes.

**Não mande a ninguém, nem num chat, o arquivo, a senha ou um print da página.** Só o SHA-1 é público.

### 12.2 Guardar no GitHub

1. No repositório, **Settings → Environments → New environment** → nome `producao`, sem acento → **Configure environment**.
2. Em **Deployment branches and tags**, troque para **Selected branches and tags → Add deployment branch or tag rule** → `main` → **Add rule**. Assim, nenhuma outra branch chega à chave.
3. Na mesma tela, em **Environment secrets**, crie `APK_KEY_BASE64` e `APK_KEY_PASSWORD`, com os valores da página.
4. Em **Settings → Secrets and variables → Actions → New repository secret**, cadastre os cinco valores do Firebase de **produção**, com `_PRODUCAO` no fim do nome:
   - `EXPO_PUBLIC_FIREBASE_API_KEY_PRODUCAO`
   - `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN_PRODUCAO`
   - `EXPO_PUBLIC_FIREBASE_PROJECT_ID_PRODUCAO`
   - `EXPO_PUBLIC_FIREBASE_APP_ID_PRODUCAO`
   - `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID_PRODUCAO`

### 12.3 Cadastrar no Firebase

No Firebase **de produção**, faça o passo 1.7 com o pacote `com.ramonmenz.medtracker`, **sem** `.teste`, e com o SHA-1 que a página mostra.

## 13. Release (T-806)

1. Confira que as regras de hoje da `staging` estão publicadas no Firebase de produção, e que o índice está **Ativado**.
2. Abra [`main` ← `staging`](https://github.com/RamonMenz/med-tracker/compare/main...staging) e crie o PR.
3. Com as verificações verdes, use **Create a merge commit**. Com "Squash", as duas branches deixariam de ter o mesmo histórico, e o próximo release poderia dar conflito.
4. Em **Vercel → Deployments**, espere o da `main` ficar pronto, marcado como **Production**.

Confira no endereço de produção:

- Abre numa aba anônima, sem pedir o login da Vercel.
- O login funciona, e o remédio de mentira da homologação **não** aparece.
- A política de privacidade não diz "Rascunho".
- Dois remédios, uma dose de cada e o filtro do Histórico funcionam.
- `/conferencia/index.html` e `/chave/index.html` dão **404**: essas páginas só existem na homologação.

## 14. Instalar o APK de produção

1. No celular, **Actions → APK de produção →** a rodada mais recente **→ Artifacts → med-tracker.apk**. O `nao-instale` é uma etapa interna e some em um dia.
2. Confira que o SHA-1 do resumo da rodada é o mesmo que você cadastrou no Firebase (12.3).
3. Instale, entre com o Google, ligue os lembretes e permita os alarmes.

Como o repositório é público, qualquer pessoa com conta no GitHub pode baixar este APK. Isso não dá acesso aos seus dados: cada conta só lê os próprios.

Os dois apps cabem no mesmo celular, cada um com os próprios dados e lembretes (DEC-85). Para não receber avisos de mentira no dia a dia, desligue os lembretes do "Teste med-tracker" quando não estiver testando.

# Depois do primeiro deploy

1. Cada mudança entra por PR na `staging`, e você a confere na homologação.
2. **Se `firestore.rules` ou `firestore.indexes.json` mudou,** publique no projeto de teste antes desse merge, e no de produção antes do release. O app que já está no ar precisa continuar funcionando com as regras novas.
3. Aprovada, vai para produção pelo PR `staging` → `main` (passo 13). Não publique em produção por outro caminho.

**Se a Web de produção quebrar:** na Vercel, **Deployments →** a versão anterior da `main` → **⋯ → Instant Rollback**. Depois disso, versões novas não entram no ar sozinhas, até você promover uma. As regras do banco não voltam junto.

## Se der errado

| O que aparece | O que fazer |
|---|---|
| Vercel: "Variáveis de ambiente ausentes" | Falta alguma, ou não está marcada no ambiente certo: **Preview** na homologação, **Production** na produção. Corrija e, em **Deployments → ⋯ → Redeploy** |
| Web: o login abre e fecha, ou diz que não foi possível entrar | O endereço falta nos **Authorized domains** do projeto daquele ambiente (passo 5 ou 10) |
| Conferência: `permission-denied` | As regras não foram publicadas (1.4) |
| Conferência: `failed-precondition` | O índice falta ou ainda está sendo criado (1.5) |
| Actions: verde em segundos, sem APK | Os segredos não existiam. Cadastre-os e, na rodada, **Re-run all jobs** |
| Actions: "Faltam os segredos" | O erro diz quais. Cadastre e rode de novo |
| Celular: o login falha | Confira o pacote e o SHA-1 (1.7) e o ID do cliente **da Web** (1.6). A mudança no Firebase pode levar alguns minutos |
| Celular: "App não instalado" | Há uma versão assinada com outra chave. Desinstale-a antes |
