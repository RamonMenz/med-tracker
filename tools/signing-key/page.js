// A página que cria a chave do APK de produção (T-005). Uso: ver docs/primeiro-deploy.md, passo 12.
import { createKey, openKey } from './key.js';

const { forge } = globalThis;
const element = (id) => document.getElementById(id);

async function toBase64(file) {
  return forge.util.binary.base64.encode(new Uint8Array(await file.arrayBuffer()));
}

element('create').addEventListener('click', async () => {
  element('create').disabled = true;
  element('creating').textContent = 'Criando. Pode levar alguns segundos…';
  try {
    const { base64, password } = await createKey(forge);
    element('password').textContent = password;
    element('download').href = URL.createObjectURL(new Blob([forge.util.binary.base64.decode(base64)], { type: 'application/x-pkcs12' }));
    element('created').hidden = false;
    element('creating').textContent = 'Chave criada. Guarde o arquivo e a senha antes de sair desta página.';
  } catch {
    element('create').disabled = false;
    element('creating').textContent = 'Não foi possível criar a chave. Abra a página no Chrome atualizado e tente de novo.';
  }
});

element('check').addEventListener('submit', async (event) => {
  event.preventDefault();
  element('ready').hidden = true;
  const [file] = element('file').files;
  const password = element('typed').value.trim();
  if (!file || !password) {
    element('checked').textContent = 'Escolha o arquivo guardado e cole a senha.';
    return;
  }
  try {
    const base64 = await toBase64(file);
    element('sha1').textContent = openKey(forge, base64, password);
    element('base64').textContent = base64;
    element('checked').textContent = 'A cópia guardada abre com esta senha.';
    element('ready').hidden = false;
  } catch {
    element('checked').textContent = 'Este arquivo não abre com esta senha. Confira os dois.';
  }
});

for (const button of document.querySelectorAll('[data-copy]')) {
  button.addEventListener('click', async () => {
    const source = element(button.dataset.copy);
    try {
      await navigator.clipboard.writeText(source.textContent);
      button.textContent = 'Copiado';
    } catch {
      getSelection().selectAllChildren(source);
      button.textContent = 'Selecionado: copie pelo menu do navegador';
    }
  });
}
