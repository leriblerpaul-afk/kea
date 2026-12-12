import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Complète app.json avec les valeurs fournies au moment du build (GitHub Actions) :
 * - KEA_VERSION : version affichée (ex. 1.2.0, tirée du tag v1.2.0)
 * - KEA_BUILD_NUMBER : numéro de build croissant (versionCode Android / buildNumber iOS)
 * - google-services.json (écrit par le build depuis le secret GOOGLE_SERVICES_JSON) :
 *   active Firebase pour les rappels Android envoyés par le serveur. Absent = rappels locaux.
 */
// Lecture du disque au moment du build (Node), sans dépendre des types de Node dans le projet.
declare const require: (m: 'fs') => { existsSync(path: string): boolean };
const { existsSync } = require('fs');

export default ({ config }: ConfigContext): ExpoConfig => {
  const version = process.env.KEA_VERSION || config.version || '1.0.0';
  const build = process.env.KEA_BUILD_NUMBER || '1';
  return {
    ...config,
    name: config.name ?? 'Kea',
    slug: config.slug ?? 'kea',
    version,
    android: {
      ...config.android,
      versionCode: Number(build),
      ...(existsSync('./google-services.json') ? { googleServicesFile: './google-services.json' } : {}),
    },
    ios: { ...config.ios, buildNumber: build },
    plugins: [...(config.plugins ?? []), './plugins/withReleaseSigning'],
  };
};
