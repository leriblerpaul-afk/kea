# Configurer Supabase et la connexion Google

Compter environ 20 minutes. Tout est gratuit, aucune carte bancaire n'est demandée.

> L'interface de Supabase et de Google change souvent de libellés. Si un bouton n'est pas
> exactement à l'endroit décrit, cherchez le mot en **gras** dans la page : le fond reste le même.
> Gardez un bloc-notes ouvert pour y coller au fur et à mesure les 4 valeurs à récupérer :
> l'**identifiant du projet**, la **clé publique**, l'**ID client Google** et le **code secret Google**.

## 1. Créer le projet Supabase

1. Allez sur <https://supabase.com> et cliquez sur **Start your project**. Connectez-vous avec
   **Continue with GitHub** (le plus simple) ou créez un compte avec votre e-mail.
2. Si Supabase vous demande de créer une **organisation** : nom `Tandem` (ou votre prénom), type
   **Personal**, plan **Free (0 $/month)**, **Create organization**.
3. Cliquez sur **New project** et remplissez :
   - **Project name** : `kea` ;
   - **Database Password** : cliquez sur **Generate a password**, puis copiez-le dans votre
     bloc-notes (il ne sert qu'en cas de dépannage, l'app n'en a pas besoin) ;
   - **Region** : **West EU (Paris)** ou **Central EU (Frankfurt)** ;
   - laissez le reste par défaut, puis **Create new project**.
4. Attendez 1 à 2 minutes : la page affiche « Setting up project », puis le tableau de bord du projet.

## 2. Créer les tables, la sécurité et le stockage photos

1. Sur GitHub, ouvrez le fichier [`supabase/schema.sql`](../supabase/schema.sql) du dépôt, puis
   cliquez sur l'icône **Copy raw file** (deux carrés superposés, en haut à droite du fichier) :
   tout le script est copié.
2. Dans Supabase, menu de gauche : **SQL Editor** (icône `>_`). Cliquez sur **+** ou
   **New SQL snippet** pour ouvrir une page vide.
3. Collez le script (Ctrl+V ou Cmd+V), puis cliquez sur **Run** en bas à droite (ou Ctrl+Entrée).
4. Si Supabase affiche un avertissement sur une opération « destructive », confirmez avec
   **Run this query** : le script ne supprime aucune donnée, il remplace seulement des règles.
5. En bas, le message **Success. No rows returned** confirme que tout est créé :
   - les tables (espace couple, profils, événements, catégories, créneaux, envies, souvenirs, photos) ;
   - les règles de sécurité (RLS) : seules les 2 personnes d'un espace voient ses données et ses photos ;
   - le bucket privé `photos` (1 Mo maximum par fichier, JPEG uniquement) ;
   - le temps réel sur toutes les tables ;
   - la liste des 51 envies, les 6 catégories et les 4 créneaux, copiés dans chaque nouvel espace.
6. Pour vérifier : menu de gauche **Table Editor**, les tables `couples`, `events`, `wishes`… sont
   listées.

Le script peut être relancé sans risque après une mise à jour de l'app.

## 3. Récupérer l'URL du projet et la clé publique

### 3.1 L'URL du projet

L'URL a toujours la forme `https://IDENTIFIANT.supabase.co`, où `IDENTIFIANT` est l'identifiant
du projet (une vingtaine de lettres minuscules, par exemple `abcdefghijklmnopqrst`).
Le plus simple pour le trouver :

- **Dans la barre d'adresse du navigateur**, sur n'importe quelle page du projet :
  `https://supabase.com/dashboard/project/abcdefghijklmnopqrst/...` : l'identifiant est le
  morceau juste après `/project/`.
- Ou bien : roue dentée **Project Settings** (en bas du menu de gauche) › **General** › champ
  **Project ID** (bouton **Copy** à côté).

Écrivez l'URL complète dans votre bloc-notes, sans `/` à la fin, par exemple :
`https://abcdefghijklmnopqrst.supabase.co`

> Autre endroit : le bouton **Connect** en haut de page. Choisissez l'onglet des frameworks
> mobiles (**Mobile Frameworks**), puis **Expo React Native** : l'URL apparaît dans le bloc de code,
> sur la ligne `EXPO_PUBLIC_SUPABASE_URL=`.

### 3.2 La clé publique

1. Roue dentée **Project Settings** › **API Keys**.
2. Dans la section **Publishable key**, cliquez sur l'icône de copie à côté de la clé qui commence
   par `sb_publishable_`. Collez-la dans votre bloc-notes.
3. Si la page n'affiche que des clés « Legacy » : onglet **Legacy API Keys**, copiez la clé
   **anon / public** (longue, commence par `eyJ`). Elle fonctionne aussi.

Cette clé est faite pour être dans l'app : elle ne donne accès à rien sans connexion, grâce aux
règles RLS. Ne copiez **jamais** la clé **secret** (`sb_secret_…`) ni **service_role** : elles
ouvrent toute la base et n'ont rien à faire dans l'app ni dans GitHub.

### 3.3 Les mettre dans GitHub

Dépôt **kea** sur GitHub › **Settings** › **Secrets and variables** › **Actions** ›
**New repository secret**, deux fois (parcours détaillé dans [SECRETS.md](SECRETS.md#étape-5--ajouter-les-secrets-sur-github)) :

| Name | Secret |
| --- | --- |
| `SUPABASE_URL` | `https://IDENTIFIANT.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | la clé `sb_publishable_…` (ou `eyJ…`) |

## 4. Configurer la connexion Google

Tandem ouvre la connexion Google dans un navigateur intégré, puis revient dans l'app par le lien
`kea://auth/callback`. Ce mode n'a besoin que d'un seul identifiant Google de type
**Application Web**, valable pour Android et iPhone.

> Pourquoi pas d'identifiants « Android » et « iOS » ? Ils sont liés à l'empreinte du keystore
> Android et à l'identifiant de l'app iOS. Or SideStore modifie cet identifiant quand il signe
> l'IPA avec un compte Apple gratuit : la connexion native casserait sur l'iPhone. Le mode
> navigateur évite le problème.

### 4.1 Copier l'adresse de retour Supabase

1. Dans Supabase, menu de gauche : **Authentication** (icône de personnes) › **Sign In / Providers**
   (ou **Providers**).
2. Cliquez sur **Google** dans la liste. Un panneau s'ouvre à droite.
3. Tout en bas du panneau, copiez la **Callback URL (for OAuth)** :
   `https://IDENTIFIANT.supabase.co/auth/v1/callback`. Collez-la dans votre bloc-notes.
4. Laissez cet onglet ouvert : on y reviendra à l'étape 4.3.

### 4.2 Créer l'identifiant dans Google Cloud

Dans un **nouvel onglet** :

1. Ouvrez <https://console.cloud.google.com> avec votre compte Google. À la première visite,
   choisissez le pays, acceptez les conditions, **Accepter et continuer**. Aucune carte bancaire
   n'est nécessaire pour ce qui suit.
2. **Créer le projet** : en haut à gauche, cliquez sur le sélecteur de projet (à côté du logo
   « Google Cloud ») › **Nouveau projet** › nom `Tandem` › **Créer**. Attendez la notification, puis
   vérifiez que **Tandem** est bien sélectionné en haut à gauche.
3. **Écran de consentement** : dans la barre de recherche du haut, tapez `Google Auth Platform`
   et ouvrez-le. Cliquez sur **Commencer** (Get started) :
   - **Informations sur l'application** : nom `Tandem`, adresse e-mail d'assistance = la vôtre, **Suivant** ;
   - **Audience** : **Externe**, **Suivant** ;
   - **Coordonnées** : votre e-mail, **Suivant** ;
   - **Terminer** : cochez l'acceptation du règlement, **Continuer**, puis **Créer**.
4. **Ajouter les testeurs** : menu de gauche **Audience** › section **Utilisateurs test** ›
   **Add users** › saisissez vos deux adresses Gmail (la vôtre et celle de votre compagne),
   **Enregistrer**. Seules ces adresses pourront se connecter, ce qui suffit pour Tandem.
5. **Créer le client** : menu de gauche **Clients** › **Créer un client** :
   - **Type d'application** : **Application Web** ;
   - **Nom** : `Tandem Supabase` ;
   - ignorez « Origines JavaScript autorisées » ;
   - **URI de redirection autorisés** › **Ajouter un URI** › collez la *Callback URL* de
     l'étape 4.1 (`https://IDENTIFIANT.supabase.co/auth/v1/callback`), sans espace ni `/` final ;
   - **Créer**.
6. Une fenêtre affiche l'**ID client** (finit par `.apps.googleusercontent.com`) et le
   **Code secret du client** (commence par `GOCSPX-`). Copiez les deux dans votre bloc-notes.
   Si la fenêtre est fermée : **Clients** › `Tandem Supabase` › les deux valeurs sont à droite.

Les accès demandés (nom, e-mail, photo de profil) sont les accès de base de Google : pas besoin
de toucher à **Accès aux données**, ni de faire valider l'application par Google.

### 4.3 Activer Google dans Supabase

Revenez à l'onglet Supabase de l'étape 4.1 (panneau **Google** ouvert) :

1. Activez **Enable Sign in with Google**.
2. **Client IDs** : collez l'**ID client** Google.
3. **Client Secret (for OAuth)** : collez le **code secret** Google.
4. Laissez les autres options par défaut, puis **Save**. Google apparaît comme **Enabled**.

### 4.4 Autoriser le retour vers l'app

1. Toujours dans **Authentication**, ouvrez **URL Configuration** (dans le menu de gauche de la
   section Authentication).
2. **Site URL** : remplacez `http://localhost:3000` par `kea://auth/callback`, **Save changes**.
3. **Redirect URLs** › **Add URL** › `kea://auth/callback` › **Save URLs**.

### 4.5 Et ensuite

1. Vérifiez que les 6 secrets GitHub existent (4 Android + 2 Supabase, voir [SECRETS.md](SECRETS.md)).
2. Lancez une version : `git tag v1.0.0 && git push origin v1.0.0` (ou **Actions › Release ›
   Run workflow**). L'app embarque l'URL et la clé au moment du build : si vous ajoutez les
   secrets après un build, il faut en refaire un.
3. Installez l'app, connectez-vous avec Google sur le premier téléphone et créez l'espace.
4. Sur le second téléphone, connectez-vous et saisissez le code à 6 caractères affiché dans
   **Réglages** du premier.

## 5. Mise en pause après 7 jours d'inactivité

Supabase met en pause les projets gratuits qui montrent une activité de base de données trop faible sur
7 jours ([documentation](https://supabase.com/docs/guides/platform/free-project-pausing)). Un e-mail prévient
avant la pause. Rien n'est perdu : un projet en pause se relance depuis le tableau de bord (**Resume project**)
pendant un an, avec ses données. Mais tant qu'il est en pause, l'app ne peut plus synchroniser (elle continue de
fonctionner hors ligne avec ses données locales).

**Comment Tandem l'évite** : le workflow GitHub Actions **Supabase anti-pause**
([`.github/workflows/keep-alive.yml`](../.github/workflows/keep-alive.yml)) appelle la fonction `keep_alive` de la
base tous les 3 jours. Coût : environ 1 minute sur les 2 000 minutes gratuites mensuelles d'un dépôt privé.

Points à vérifier :

- les secrets `SUPABASE_URL` et `SUPABASE_PUBLISHABLE_KEY` doivent exister dans GitHub ;
- pour tester tout de suite : **Actions › Supabase anti-pause › Run workflow**, l'exécution doit être verte ;
- si vous utilisez Tandem tous les jours, l'app suffit déjà à garder le projet actif : le workflow est une sécurité
  pour les vacances ou les périodes calmes.

## Dépannage

| Symptôme | Cause probable |
| --- | --- |
| « redirect_uri_mismatch » chez Google | L'URI de redirection Google ne correspond pas exactement à la *Callback URL* Supabase |
| Retour dans l'app mais toujours sur l'écran de connexion | `kea://auth/callback` absent des *Redirect URLs* Supabase |
| « Accès bloqué : l'application n'a pas terminé la validation » | Adresse Gmail absente des *Utilisateurs test* (Google Auth Platform › Audience) |
| « Unsupported provider: provider is not enabled » | Google pas activé ou pas enregistré dans Supabase (étape 4.3) |
| La page Google affiche une erreur 400 « invalid_client » | ID client ou code secret mal collé dans Supabase (espace en trop) |
| « Supabase n'est pas configuré » dans l'app | Secrets GitHub absents lors du build : ajoutez-les puis refaites un tag |
| « Cet espace a déjà deux membres » | Le code a déjà servi à deux comptes ; chacun doit utiliser son propre compte Google |
