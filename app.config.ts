import type { ConfigContext } from 'expo/config';

// Nome, pacote e o que não muda entre ambientes ficam no app.json. Aqui entra só o que depende do ambiente.
// Estes valores são públicos: vão dentro do app. Quem protege os dados são as Security Rules.
const REQUIRED = {
  apiKey: 'EXPO_PUBLIC_FIREBASE_API_KEY',
  authDomain: 'EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN',
  projectId: 'EXPO_PUBLIC_FIREBASE_PROJECT_ID',
  appId: 'EXPO_PUBLIC_FIREBASE_APP_ID',
  googleWebClientId: 'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID',
} as const;

/** O APK de homologação é outro app para o Android: cabe no mesmo celular que o de produção, sem se confundir com ele (DEC-85). */
function asTestApp(config: ConfigContext['config']): ConfigContext['config'] {
  return {
    ...config,
    name: `Teste ${config.name}`,
    scheme: `${config.scheme}-teste`,
    android: { ...config.android, package: `${config.android?.package}.teste` },
  };
}

function readEnv(name: string): string {
  return process.env[name]?.trim() ?? '';
}

export default function appConfig({ config }: ConfigContext): ConfigContext['config'] {
  const missing = Object.values(REQUIRED).filter((name) => readEnv(name) === '');
  if (missing.length > 0) {
    throw new Error(
      `Variáveis de ambiente ausentes: ${missing.join(', ')}. Copie .env.example para .env.local e preencha.`,
    );
  }

  return {
    ...(process.env.APP_VARIANT === 'teste' ? asTestApp(config) : config),
    extra: {
      ...config.extra,
      firebase: {
        apiKey: readEnv(REQUIRED.apiKey),
        authDomain: readEnv(REQUIRED.authDomain),
        projectId: readEnv(REQUIRED.projectId),
        appId: readEnv(REQUIRED.appId),
      },
      googleWebClientId: readEnv(REQUIRED.googleWebClientId),
    },
  };
}
