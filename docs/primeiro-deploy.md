# Primeiro deploy, só pelo navegador

Leva o app ao **ambiente de teste**: a Web na Vercel e o APK no celular, falando com um projeto Firebase de teste. Produção vem depois (T-806).

Dá para fazer num tablet ou celular. No Chrome, ligue **⋮ → Versão para computador**. Os nomes dos menus vêm da documentação e podem variar um pouco: ninguém abriu estes painéis num tablet antes de escrever isto.

**Nunca cole os valores num chat ou no repositório.** Copie de um painel e cole direto no outro.

**A ordem importa:** o merge do PR que trouxe este arquivo é o passo 4. É ele que dispara a Web e o APK.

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
2. Nome do pacote: `com.ramonmenz.medtracker`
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

## 4. Mesclar

Mescle o PR. Começam sozinhos:

- **Vercel → Deployments:** a `staging`, em alguns minutos.
- **GitHub → Actions → APK para o celular:** cerca de 20 minutos.

Daqui em diante, cada merge na `staging` atualiza os dois.

## 5. Liberar o endereço no Firebase

1. **Vercel → Deployments →** o da `staging` → em **Domains**, copie o endereço que tem `git-staging`. Ele não muda a cada publicação.
2. **Firebase → Authentication → Settings → Authorized domains → Add domain:** cole **sem** `https://` e sem barra no fim.

## 6. Conferir a Web

1. Abra o endereço `git-staging`, no mesmo navegador em que você entrou na Vercel.
2. Entre com o Google, autorize, cadastre um remédio e registre uma dose.
3. Em **Histórico**, filtre por esse remédio. A lista precisa abrir sem dizer que pode estar incompleta.

## 7. Conferir o banco (T-704)

1. Abra o mesmo endereço, com `/conferencia/index.html` no fim.
2. Confira que o nome é o do projeto de **teste**, toque em **Entrar com o Google e conferir** e deixe a aba à vista até o fim. Leva alguns minutos.
3. Faça **três vezes** e copie os resultados. Eles não têm conta, e-mail nem nome do projeto.

## 8. Instalar no celular (T-302)

1. No celular, entre no GitHub pelo **navegador**: **Actions → APK para o celular →** a rodada mais recente → **Artifacts → med-tracker-teste.apk**.
2. Abra o arquivo e permita a instalação por aquele navegador, se o Android pedir.
3. Entre com o Google, com a mesma conta da Web. O remédio cadastrado lá precisa aparecer.
4. Toque em **Ligar lembretes** e, em **Ajustes**, em **Permitir alarmes**.

## O que me devolver

- A região do banco e se a regra e o índice estão ativos.
- Se a Web entrou e se o filtro abriu.
- Os três resultados da conferência.
- Se o login funcionou no celular.

Se algo parar, mande **o texto da tela ou um print sem os valores**.

## Se der errado

| O que aparece | O que fazer |
|---|---|
| Vercel: "Variáveis de ambiente ausentes" | Falta alguma, ou não está marcada em **Preview**. Corrija e, em **Deployments → ⋯ → Redeploy** |
| Web: o login abre e fecha, ou diz que não foi possível entrar | O endereço falta nos **Authorized domains** (passo 5) |
| Conferência: `permission-denied` | As regras não foram publicadas (1.4) |
| Conferência: `failed-precondition` | O índice falta ou ainda está sendo criado (1.5) |
| Actions: verde em segundos, sem APK | Os segredos não existiam. Cadastre-os e, na rodada, **Re-run all jobs** |
| Actions: "Faltam os segredos" | O erro diz quais. Cadastre e rode de novo |
| Celular: o login falha | Confira o pacote e o SHA-1 (1.7) e o ID do cliente **da Web** (1.6). A mudança no Firebase pode levar alguns minutos |
| Celular: "App não instalado" | Há uma versão assinada com outra chave. Desinstale-a antes |

## Antes de produção

- Projeto Firebase de produção e as cinco variáveis em **Production**, na Vercel.
- **Chave de assinatura só sua.** A do APK de teste é a padrão do Expo, que é pública (DEC-82). Com a troca, é preciso desinstalar o app de teste.
- Responsável, contato e App Check (T-805), e a lista da T-806.
