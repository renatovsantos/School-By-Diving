# Como ligar a área do aluno (Firebase)

A página `area.html` usa o Firebase, do Google, para o login e para guardar alunos e aulas.
O site continua no GitHub Pages. Você faz esta configuração uma vez só, em uns 15 minutos.

## 1. Criar o projeto

1. Acesse <https://console.firebase.google.com> com a conta Google da escola.
2. Clique em **Adicionar projeto**, dê um nome (ex.: `school-by-diving`) e conclua.
   O Google Analytics é opcional; pode desligar.

## 2. Ligar o login por e-mail

1. No menu, abra **Authentication** → **Vamos começar**.
2. Em **Método de login**, escolha **E-mail/senha**, ative a primeira opção e salve.
3. Em **Configurações** → **Domínios autorizados**, clique em **Adicionar domínio** e coloque
   o domínio do site (o mesmo que está no arquivo `CNAME`).
4. Em **Modelos** (Templates), mude o **idioma** para português.
   Esse é o e-mail que o aluno recebe para criar a senha.

## 3. Criar o banco de dados

1. No menu, abra **Firestore Database** → **Criar banco de dados**.
2. Escolha a região `southamerica-east1 (São Paulo)` e o **modo de produção**.
3. Abra a aba **Regras**, apague o que estiver lá, cole todo o conteúdo do arquivo
   `firestore.rules` deste repositório e clique em **Publicar**.

## 4. Ligar o site ao projeto

1. Em **Configurações do projeto** (engrenagem) → **Seus apps**, clique no ícone **Web** (`</>`).
2. Dê um apelido (ex.: `site`) e registre. **Não** marque o Firebase Hosting.
3. Copie os valores de `firebaseConfig` para o arquivo `js/firebase-config.js`.
   Esses valores são públicos por natureza; quem protege os dados são as regras do passo 3.

## 5. Dar a você o acesso de administração

1. Em **Authentication** → **Usuários**, clique em **Adicionar usuário**,
   coloque o seu e-mail e uma senha forte.
2. Copie o **UID do usuário** que aparece na lista.
3. Em **Firestore Database** → **Dados**, clique em **Iniciar coleção**:
   - ID da coleção: `admins`
   - ID do documento: cole o UID
   - Adicione um campo qualquer, por exemplo `nome` = `Escola`, e salve.

Pronto. Abra `seu-dominio/area.html`, entre com o seu e-mail e você verá o painel.

## Como usar

- **Cadastrar aluno:** aba **Alunos**. O aluno recebe um e-mail para criar a senha.
  Se ele não receber, use **Reenviar senha** (e peça para olhar o spam).
- **Agendar aula:** aba **Aulas** → **Agendar aula**. Uma aula pode ter um ou vários alunos.
  Dá para repetir toda semana por 4, 8, 12 ou 24 semanas.
- **Aluno que saiu:** use **Desativar**. Ele deixa de ver as aulas, e o histórico fica guardado.
- **O aluno** entra em `area.html` e vê as próximas aulas, o botão para entrar na chamada
  e o link para as lições do nível dele.

## Limites do plano gratuito

O plano gratuito (Spark) permite 50 mil leituras e 20 mil gravações de dados por dia,
o que sobra para uma escola pequena. Não é preciso cadastrar cartão.
