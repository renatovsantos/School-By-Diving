/* Configuração do Firebase (área do aluno e painel da escola).
   Valores do Console do Firebase: Configurações do projeto → Seus apps → App da Web.
   Eles são públicos por natureza e podem ficar no site: quem protege os dados são as regras
   do Firestore (arquivo firestore.rules). Veja o passo a passo em CONFIGURAR-LOGIN.md.
   Cole só os valores aqui dentro; o resto do código do console não é necessário. */
export const firebaseConfig = {
  apiKey: "AIzaSyDGi1vOVoBjNCpQ3o2SV-eQ3Odod0njJ1Q",
  authDomain: "school-by-diving.firebaseapp.com",
  projectId: "school-by-diving",
  storageBucket: "school-by-diving.firebasestorage.app",
  messagingSenderId: "117537166700",
  appId: "1:117537166700:web:4c722088b3a0102db94f49"
};
