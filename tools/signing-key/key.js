// Cria e abre a chave que assina o APK de produção. Roda no navegador (page.js) e no Node (nos testes).
// O `forge` vem de fora porque o arquivo dele para o navegador não é um módulo.

/** Sem os caracteres que se confundem: 0 e O, 1, l e I. */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
const PASSWORD_LENGTH = 32;
const VALID_YEARS = 50;
/** Vai dentro de cada APK, à vista de todos: não leva o nome de ninguém. */
const OWNER = [{ name: 'commonName', value: 'med-tracker' }];

function makePassword() {
  let password = '';
  while (password.length < PASSWORD_LENGTH) {
    const [byte] = crypto.getRandomValues(new Uint8Array(1));
    // Os bytes do fim ficam de fora: com eles, as primeiras letras sairiam mais vezes.
    if (byte < 256 - (256 % LETTERS.length)) password += LETTERS[byte % LETTERS.length];
  }
  return password;
}

function makeCertificate(forge, privateKey) {
  const certificate = forge.pki.createCertificate();
  const serial = crypto.getRandomValues(new Uint8Array(16));
  serial[0] = (serial[0] & 0x7f) | 0x40;
  certificate.serialNumber = forge.util.binary.hex.encode(serial);
  certificate.publicKey = forge.pki.setRsaPublicKey(privateKey.n, privateKey.e);
  certificate.validity.notBefore = new Date();
  certificate.validity.notAfter = new Date();
  certificate.validity.notAfter.setFullYear(certificate.validity.notBefore.getFullYear() + VALID_YEARS);
  certificate.setSubject(OWNER);
  certificate.setIssuer(OWNER);
  certificate.sign(privateKey, forge.md.sha256.create());
  return certificate;
}

/** O arquivo `.p12`, em base64, e a senha que o abre. */
export async function createKey(forge) {
  const pair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 4096, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  const der = forge.util.binary.raw.encode(new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey)));
  const privateKey = forge.pki.privateKeyFromAsn1(forge.asn1.fromDer(der));
  const password = makePassword();
  const file = forge.pkcs12.toPkcs12Asn1(privateKey, makeCertificate(forge, privateKey), password, {
    algorithm: 'aes256',
    friendlyName: 'med-tracker',
  });
  return { base64: forge.util.encode64(forge.asn1.toDer(file).getBytes()), password };
}

/** O SHA-1 do certificado, como o Firebase o pede. Lança um erro se a senha ou o arquivo não servirem. */
export function openKey(forge, base64, password) {
  const file = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(forge.util.decode64(base64)), password);
  const bags = (type) => file.getBags({ bagType: type })[type] ?? [];
  const certificate = bags(forge.pki.oids.certBag)[0]?.cert;
  const key = bags(forge.pki.oids.pkcs8ShroudedKeyBag)[0]?.key;
  if (!certificate || !key || key.n.compareTo(certificate.publicKey.n) !== 0) throw new Error('O arquivo não traz uma chave e o certificado dela');
  const digest = forge.md.sha1.create().update(forge.asn1.toDer(forge.pki.certificateToAsn1(certificate)).getBytes()).digest().toHex();
  return digest.toUpperCase().match(/../g).join(':');
}
