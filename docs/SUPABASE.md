# Configurer Supabase et la connexion Google

Compter environ 20 minutes. Tout est gratuit, aucune carte bancaire n'est demandée.

## 1. Créer le projet Supabase

1. Créez un compte sur [supabase.com](https://supabase.com) (bouton **Start your project**, connexion possible avec GitHub).
2. **New project** : nom `kea`, mot de passe de base de données (notez-le, il ne sert qu'en cas de dépannage),
   région **Europe (Paris ou Frankfurt)**, plan **Free**.
3. Attendez 1 à 2 minutes que le projet soit prêt.

## 2. Créer les tables, la sécurité et le stockage photos

1. Menu de gauche : **SQL Editor › New query**.
2. Copiez tout le contenu de [`supabase/schema.sql`](../supabase/schema.sql), collez-le, puis **Run**.
3. Le message « Success. No rows returned » confirme que tout est créé :
   - les tables (espace couple, profils, événements, catégories, créneaux, envies, souvenirs, photos) ;
   - les règles de sécurité (RLS) : seules les 2 personnes d'un espace voient ses données et ses photos ;
   - le bucket privé `photos` (1 Mo maximum par fichier, JPEG uniquement) ;
   - le temps réel sur toutes les tables ;
   - la liste des 51 envies, les 6 catégories et les 4 créneaux, copiés dans chaque nouvel espace.

Le script peut être relancé sans risque après une mise à jour de l'app.

## 3. Récupérer l'URL et la clé publique

1. Bouton **Connect** en haut de la page du projet : copiez l'**URL du projet** (`https://xxxx.supabase.co`).
2. **Settings › API Keys** : copiez la **Publishable key** (`sb_publishable_…`). Sur un ancien projet, la clé
   `anon` (onglet *Legacy API keys*) fonctionne aussi.
3. Dans GitHub, ajoutez les secrets `SUPABASE_URL` et `SUPABASE_PUBLISHABLE_KEY` (voir [SECRETS.md](SECRETS.md)).

Cette clé est faite pour être dans l'app : elle ne donne accès à rien sans connexion, grâce aux règles RLS.
Ne mettez **jamais** la clé `secret` (ou `service_role`) dans l'app ni dans GitHub.

## 4. Configurer la connexion Google

Kea ouvre la connexion Google dans un navigateur intégré, puis revient dans l'app par le lien `kea://auth/callback`.
Ce mode n'a besoin que d'un seul identifiant Google de type **Application Web**, valable pour Android et iPhone.

> Pourquoi pas d'identifiants « Android » et « iOS » ? Ils sont liés à l'empreinte du keystore Android et à
> l'identifiant de l'app iOS. Or SideStore modifie cet identifiant quand il signe l'IPA avec un compte Apple
> gratuit : la connexion native casserait sur l'iPhone. Le mode navigateur évite le problème.

### 4.1 Google Cloud Console

1. Ouvrez [console.cloud.google.com](https://console.cloud.google.com) avec votre compte Google, puis
   **Sélectionner un projet › Nouveau projet** : nom `Kea`, **Créer**.
2. Menu **API et services › Google Auth Platform** (ou recherchez « Google Auth Platform »), puis **Commencer** :
   - **Informations sur l'application** : nom `Kea`, votre adresse e-mail d'assistance ;
   - **Audience** : **Externe** ;
   - **Coordonnées** : votre e-mail ; acceptez les conditions, **Créer**.
3. **Accès aux données** (Data Access) : **Ajouter ou supprimer des niveaux d'accès**, cochez `openid`,
   `.../auth/userinfo.email` et `.../auth/userinfo.profile`, **Mettre à jour**, **Enregistrer**.
   Ces niveaux sont « non sensibles » : aucune validation par Google n'est nécessaire.
4. **Audience** : deux possibilités.
   - Laissez l'application **en test** et ajoutez vos deux adresses Gmail dans **Utilisateurs test** ; ou
   - cliquez sur **Publier l'application** (passage en production, immédiat pour ces niveaux d'accès).
     L'écran de connexion affichera un avertissement « application non validée » qu'il suffit de passer.
5. **Clients › Créer un client** :
   - Type d'application : **Application Web** ; nom : `Kea Supabase` ;
   - **URI de redirection autorisés › Ajouter un URI** : `https://xxxx.supabase.co/auth/v1/callback`
     (remplacez `xxxx` par l'identifiant de votre projet ; l'adresse exacte s'affiche aussi à l'étape 4.2) ;
   - **Créer**, puis copiez l'**ID client** et le **Code secret du client**.

### 4.2 Supabase

1. **Authentication › Sign In / Providers › Google** : activez **Enable Sign in with Google**, collez l'ID client
   et le code secret, **Save**. La ligne *Callback URL (for OAuth)* doit être identique à l'URI saisie dans Google.
2. **Authentication › URL Configuration** :
   - **Site URL** : `kea://auth/callback` ;
   - **Redirect URLs › Add URL** : `kea://auth/callback`, **Save**.

C'est tout : reconstruisez l'app (nouveau tag) pour qu'elle embarque les clés, connectez-vous avec Google sur le
premier téléphone, créez l'espace, puis saisissez le code à 6 caractères (affiché dans Réglages) sur le second.

## 5. Mise en pause après 7 jours d'inactivité

Supabase met en pause les projets gratuits qui montrent une activité de base de données trop faible sur
7 jours ([documentation](https://supabase.com/docs/guides/platform/free-project-pausing)). Un e-mail prévient
avant la pause. Rien n'est perdu : un projet en pause se relance depuis le tableau de bord (**Resume project**)
pendant un an, avec ses données. Mais tant qu'il est en pause, l'app ne peut plus synchroniser (elle continue de
fonctionner hors ligne avec ses données locales).

**Comment Kea l'évite** : le workflow GitHub Actions **Supabase anti-pause**
([`.github/workflows/keep-alive.yml`](../.github/workflows/keep-alive.yml)) appelle la fonction `keep_alive` de la
base tous les 3 jours. Coût : environ 1 minute sur les 2 000 minutes gratuites mensuelles d'un dépôt privé.

Points à vérifier :

- les secrets `SUPABASE_URL` et `SUPABASE_PUBLISHABLE_KEY` doivent exister dans GitHub ;
- pour tester tout de suite : **Actions › Supabase anti-pause › Run workflow**, l'exécution doit être verte ;
- si vous utilisez Kea tous les jours, l'app suffit déjà à garder le projet actif : le workflow est une sécurité
  pour les vacances ou les périodes calmes.

## Dépannage

| Symptôme | Cause probable |
| --- | --- |
| « redirect_uri_mismatch » chez Google | L'URI de redirection Google ne correspond pas exactement à la *Callback URL* Supabase |
| Retour dans l'app mais toujours sur l'écran de connexion | `kea://auth/callback` absent des *Redirect URLs* Supabase |
| « Accès bloqué : l'application n'a pas terminé la validation » | Application en test sans votre adresse dans *Utilisateurs test* |
| « Supabase n'est pas configuré » dans l'app | Secrets GitHub absents lors du build : ajoutez-les puis refaites un tag |
| « Cet espace a déjà deux membres » | Le code a déjà servi à deux comptes ; chacun doit utiliser son propre compte Google |
