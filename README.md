# Kea

Application mobile pour deux : un **calendrier partagé** synchronisé en direct et la liste
**« 10 000 choses à faire »** avec ses souvenirs. Android et iPhone, 100 % gratuite.

> État : socle de l'app, builds GitHub Actions, Supabase (schéma, connexion Google, espace couple).
> Prochaines étapes : hors ligne et synchro, calendrier, 10 000 choses à faire, souvenirs.

## Mise en route

1. [Configurer Supabase et la connexion Google](docs/SUPABASE.md)
2. [Configurer les secrets GitHub](docs/SECRETS.md) (keystore Android + clés Supabase)
3. Publier une version (ci-dessous), puis l'installer : [Android](docs/INSTALL-ANDROID.md) · iPhone (guide à venir)

## Pile technique

| Rôle | Outil |
| --- | --- |
| App | React Native + Expo (SDK 58, TypeScript), Expo Router |
| Animations | Reanimated 4, Gesture Handler, expo-haptics |
| Serveur | Supabase gratuit : Auth Google, Postgres + RLS, Realtime, Storage |
| Hors ligne | SQLite local (expo-sqlite) + file d'attente de synchro |
| Builds | GitHub Actions : APK signé (Linux) + IPA non signé (macOS) |

## Organisation du code

```
src/
  app/              écrans (Expo Router) : un fichier = un écran
    (tabs)/         les 4 onglets : calendrier, envies, souvenirs, reglages
  components/       mascotte, icônes, barre d'onglets
    ui/             briques visuelles : Text, Button, Card, Screen, EmptyState
  lib/              Supabase, connexion Google, formatage, erreurs
  providers/        session, profil et espace couple
  theme/            les 5 thèmes et le calcul de contraste
supabase/           schema.sql (tables, RLS, bucket photos) et ses tests
plugins/            plugins Expo (signature de l'APK release)
assets/svg/         mascotte kea en SVG (source des icônes)
scripts/            génération des icônes
docs/               guides d'installation et de configuration
.github/workflows/  vérifications, release, anti-pause Supabase
```

## Développer

```bash
npm ci
npm run typecheck   # typage
npx eslint .        # lint
npm test            # tests
```

L'app utilise des modules natifs : elle ne tourne pas dans Expo Go. Pour essayer sur un téléphone,
on installe l'APK ou l'IPA produits par GitHub Actions (voir plus bas). Avec Android Studio installé,
`npx expo run:android` lance une version de développement sur un téléphone branché en USB.

Pour regénérer les icônes après une retouche de `assets/svg/mascot.svg` :

```bash
npm i --no-save sharp && node scripts/generate-icons.mjs
```

## Publier une version

1. Configurer une fois les secrets GitHub : [docs/SECRETS.md](docs/SECRETS.md).
2. Créer et pousser un tag :
   ```bash
   git tag v1.0.0 && git push origin v1.0.0
   ```
3. Le workflow **Release** construit l'APK et l'IPA (environ 15 et 25 minutes) et les attache
   à une Release GitHub du même nom.
4. Installer : [Android](docs/INSTALL-ANDROID.md) · [iPhone](docs/INSTALL-IPHONE.md) (à venir).

Pour économiser les minutes macOS (le quota gratuit les compte 10 fois), on peut lancer le workflow
à la main depuis l'onglet **Actions › Release › Run workflow** en choisissant `android` seulement.

## Supabase et mise en pause

Le projet Supabase gratuit se met en pause après 7 jours de faible activité. Le workflow
**Supabase anti-pause** appelle la base tous les 3 jours pour l'éviter. Détails dans
[docs/SUPABASE.md](docs/SUPABASE.md#5-mise-en-pause-après-7-jours-dinactivité).

Pour un build local, copiez `.env.example` en `.env.local` et renseignez l'URL et la clé publique.
