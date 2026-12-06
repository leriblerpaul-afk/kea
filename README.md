# Kea

Application mobile pour deux : un **calendrier partagé** synchronisé en direct et la liste
**« 10 000 choses à faire »** avec ses souvenirs. Android et iPhone, 100 % gratuite.

## Ce que fait l'app

- **Connexion Google** et **espace à deux** rejoint avec un code à 6 caractères. Les règles de
  sécurité de la base (RLS) réservent chaque donnée aux deux membres de l'espace.
- **Calendrier partagé** en temps réel : vues jour, semaine, mois et année avec balayage, événements
  journée entière ou horaires, personnels ou partagés, avatar du créateur, catégories aux couleurs
  modifiables, créneaux de travail (Matin, Journée, Soir, Nuit et les vôtres), **saisie en masse**
  (un créneau, plusieurs jours touchés dans le mois), modification et suppression en masse,
  export `.ics`.
- **« 10 000 choses à faire »** : 51 idées de départ dans 9 catégories, recherche, filtres, tri,
  favoris, budget, compteur « 12 aventures vécues sur 58 » et progression par catégorie,
  **Surprends-nous** (tirage au hasard). Cocher une envie demande la date, crée l'événement du
  calendrier et un souvenir (notes + photos), avec confettis.
- **Souvenirs** : frise par mois et galerie, photos compressées (1280 px, environ 300 Ko).
- **Hors ligne** : tout est lisible et modifiable sans réseau ; les modifications et les photos
  partent au retour de la connexion.
- **5 thèmes** au choix de chacun (Kea, Jura, Polynésie, Nuit étoilée, Pastel), contrastes
  vérifiés (WCAG AA), textes agrandissables, lecteurs d'écran, « Réduire les animations » respecté.

## Mise en route

1. [Configurer Supabase et la connexion Google](docs/SUPABASE.md) (environ 20 minutes)
2. [Configurer les secrets GitHub](docs/SECRETS.md) (keystore Android + clés Supabase)
3. Publier la première version : `git tag v1.0.0 && git push origin v1.0.0` (détails plus bas)
4. Installer : [Android](docs/INSTALL-ANDROID.md) · [iPhone en web app](docs/WEB.md) (le plus simple) ou [avec SideStore](docs/INSTALL-IPHONE.md)
5. Le premier se connecte et crée l'espace ; le second se connecte et saisit le code affiché dans
   **Réglages**.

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
  components/       mascotte, icônes, barre d'onglets, confettis
    ui/             briques visuelles : Text, Button, Card, Screen, champs, sélecteurs
    calendar/       grilles mois / semaine / jour / année, balayage
    wishes/         ligne d'envie, progression, Surprends-nous
    photos/         vignettes, grille, visionneuse
  data/             base locale SQLite, synchro, requêtes (calendrier, envies, souvenirs, photos)
  lib/              Supabase, connexion Google, dates, .ics, filtres, compression photo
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
3. Le workflow **Release** construit l'APK et l'IPA (environ 40 minutes pour le premier build Android, 25 pour l'iPhone) et les attache
   à une Release GitHub du même nom.
4. Installer : [Android](docs/INSTALL-ANDROID.md) · [iPhone](docs/INSTALL-IPHONE.md).

Pour économiser les minutes macOS (le quota gratuit les compte 10 fois), on peut lancer le workflow
à la main depuis l'onglet **Actions › Release › Run workflow** en choisissant `android` seulement.

## Comment marche la synchro

L'app lit et écrit toujours dans une base **SQLite locale** ; chaque modification est aussi mise
dans une file d'attente. Le moteur de synchro (`src/data/sync.ts`) envoie la file, puis récupère
ce qui a changé sur le serveur depuis la dernière fois ; le **temps réel** Supabase apporte les
changements de l'autre téléphone en direct. En cas de conflit, la dernière modification gagne, et
une modification locale pas encore envoyée n'est jamais écrasée. Les suppressions sont « douces »
(`deleted_at`) pour se propager aux deux téléphones.

Les photos ont leur propre file (`src/data/photos.ts`) : le fichier part d'abord dans le stockage,
puis sa ligne est synchronisée, pour que l'autre téléphone ne voie jamais une photo absente.

## Supabase et mise en pause

Le projet Supabase gratuit se met en pause après 7 jours de faible activité. Le workflow
**Supabase anti-pause** appelle la base tous les 3 jours pour l'éviter. Détails dans
[docs/SUPABASE.md](docs/SUPABASE.md#5-mise-en-pause-après-7-jours-dinactivité).

Pour un build local, copiez `.env.example` en `.env.local` et renseignez l'URL et la clé publique.
