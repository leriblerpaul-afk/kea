# Tandem en web app (iPhone)

La version web est la même app que sur Android, ouverte dans Safari et ajoutée à l'écran
d'accueil. Elle partage les mêmes données (Supabase) et se met à jour toute seule.

**Différences avec l'app native** : pas de vibrations (Safari ne le permet pas), animations
un peu moins fluides. Tout le reste est identique, hors ligne compris.

**Données** : tout ce qui est synchronisé est sur Supabase ; l'iPhone n'en garde qu'une copie.
Seules les modifications faites hors ligne et pas encore envoyées n'existent que sur le
téléphone, le temps que le réseau revienne. Une app ajoutée à l'écran d'accueil n'est pas
effacée automatiquement par iOS (contrairement à un simple onglet Safari).

## 1. Configuration (Paul, une seule fois, environ 10 minutes)

### 1.1 Créer un compte Cloudflare (gratuit)

1. Allez sur <https://dash.cloudflare.com/sign-up>, créez un compte avec votre e-mail et
   confirmez l'adresse. Aucun moyen de paiement n'est demandé pour Cloudflare Pages.
2. Une fois connecté, regardez la barre d'adresse : `https://dash.cloudflare.com/` suivi d'une
   suite de 32 caractères (chiffres et lettres a à f). C'est votre **Account ID** : copiez-le
   dans un bloc-notes.

### 1.2 Créer une clé d'accès (API token)

1. En haut à droite, icône de profil › **Profile** (ou **My Profile**) › **API Tokens**.
2. **Create Token** › en bas, **Custom token** › **Get started**.
3. **Token name** : `Tandem GitHub`.
4. **Permissions** : choisissez **Account** › **Cloudflare Pages** › **Edit**.
5. **Continue to summary** › **Create Token**.
6. Copiez le jeton affiché (il ne sera plus montré ensuite).

### 1.3 Ajouter les deux secrets dans GitHub

Dépôt **kea** › **Settings** › **Secrets and variables** › **Actions** › **New repository secret** :

| Name | Secret |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | l'Account ID de l'étape 1.1 |
| `CLOUDFLARE_API_TOKEN` | le jeton de l'étape 1.2 |

### 1.4 Publier la version web

Onglet **Actions** › **Web app** (à gauche) › **Run workflow** › **Run workflow**.
Environ 5 minutes plus tard, l'app est en ligne à l'adresse **https://kea-app-2uc.pages.dev**
(l'adresse exacte s'affiche à la fin de l'étape « Publier » du journal ; si `kea-app` était déjà
pris, Cloudflare ajoute un suffixe).

Ensuite, chaque modification fusionnée dans `main` republie l'app automatiquement.

### 1.5 Autoriser la connexion Google depuis ce site

Dans Supabase › **Authentication** › **URL Configuration** › **Redirect URLs** › **Add URL** :
`https://kea-app-2uc.pages.dev/**` (avec l'adresse exacte de l'étape 1.4), puis **Save URLs**.

Rien à changer dans Google Cloud.

## 2. Installation sur l'iPhone (2 minutes)

1. Ouvrez **Safari** (pas Chrome) et allez sur **https://kea-app-2uc.pages.dev**.
2. Touchez le bouton **Partager** (carré avec une flèche vers le haut), puis
   **Sur l'écran d'accueil** (faites défiler si besoin) › **Ajouter**.
3. Fermez Safari et ouvrez **Tandem** depuis la nouvelle icône de l'écran d'accueil.
4. Touchez **Continuer avec Google**, choisissez votre compte, puis saisissez le code à
   6 caractères affiché dans **Réglages** de Tandem sur l'autre téléphone.

Important : connectez-vous **depuis l'icône**, pas dans Safari. L'app de l'écran d'accueil a
son propre espace de stockage, séparé de Safari.

## Mises à jour

Rien à faire : à chaque ouverture, Tandem vérifie s'il existe une nouvelle version et la charge.
Si une nouveauté n'apparaît pas, fermez l'app (balayez-la vers le haut) et rouvrez-la.

## Dépannage

| Symptôme | Solution |
| --- | --- |
| Après Google, retour sur l'écran de connexion | Adresse du site absente des *Redirect URLs* Supabase (étape 1.5) |
| Le workflow « Web app » échoue sur « Vérifier les secrets » | Le message indique le secret manquant (étapes 1.3 et SECRETS.md) |
| « Authentication error » à l'étape « Publier » | Jeton Cloudflare sans la permission *Cloudflare Pages › Edit*, ou Account ID erroné |
| Pas de proposition « Sur l'écran d'accueil » | Ouvrir le site dans Safari, pas dans une autre app ou un autre navigateur |
