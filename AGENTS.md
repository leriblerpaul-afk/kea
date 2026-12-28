# Tandem : consignes pour les agents

Tandem : app Expo (SDK 58, TypeScript, Expo Router) pour un couple : calendrier partagé + liste « 10 000 choses à faire ».
Interface entièrement en français.

## Règles du projet

- **100 % gratuit** : pas d'EAS Build ni d'EAS Update, pas de compte Apple Developer. Les builds passent par
  `.github/workflows/release.yml` (APK signé) ; l'iPhone utilise la version web (`deploy-web.yml`, Cloudflare Pages).
- Dossiers `android/` et `ios/` générés par `expo prebuild` (non versionnés). Configurer le natif via `app.json`,
  `app.config.ts` et `plugins/`.
- Installer une dépendance avec `npx expo install <paquet>` (versions compatibles SDK 58).
- Reanimated 4 + React Compiler : modifier les valeurs partagées avec `.set()`, jamais `.value =` dans un composant.
- Couleurs uniquement via `useColors()` (thèmes dans `src/theme/themes.ts`, contrastes testés).
- Connexion Google par le navigateur (OAuth Supabase + lien `kea://`), pas de SDK Google natif.
- Ne jamais changer `android.package` (`fr.kea.app`) ni le schéma `kea` : ce serait une autre app (perte des données
  locales en attente) et l'URL de retour Google cesserait de marcher.
- Catégories communes : une catégorie d'envie et sa jumelle du calendrier partagent le même id (`src/data/categories.ts`).

## Données

- Les écrans lisent la base locale via `useLiveQuery` (`src/data/hooks.ts`) et écrivent avec
  `store.save` / `store.remove` (`src/data/local.ts`) : jamais d'appel direct à Supabase pour les
  données synchronisées. Une nouvelle colonne se déclare dans `src/data/tables.ts` **et** dans
  `supabase/schema.sql`.
- Photos : `queuePhotos` / `deletePhoto` (`src/data/photos.ts`), jamais d'envoi direct au stockage.
- La logique se teste sans téléphone : SQLite de Node (`src/data/__tests__/support/helpers.ts`),
  SQL avec Postgres local (`supabase/tests/`).

- Échéances de Tahiti : l'app Tere (dépôt `tere`) écrit elle-même des lignes dans `events`, reconnues par
  `batch_id = TAHITI_LOT` (`src/lib/tahiti.ts`). Tandem les affiche en lecture seule, ne jamais changer cette valeur.

## Commandes

```bash
npx tsc --noEmit   # typage
npx eslint .       # lint
npx jest           # tests
```

Lancer les trois avant chaque commit.

## Documentation Expo

Les API changent à chaque SDK : vérifier dans `node_modules/<paquet>/build/*.d.ts` ou sur
https://docs.expo.dev/versions/v58.0.0/ plutôt que de se fier à sa mémoire.
