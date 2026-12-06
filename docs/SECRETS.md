# Secrets GitHub à configurer

Dans le dépôt : **Settings › Secrets and variables › Actions › New repository secret**.

| Secret | Contenu | Utilisé par |
| --- | --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Le keystore Android encodé en base64 (voir ci-dessous) | Release (Android) |
| `ANDROID_KEYSTORE_PASSWORD` | Mot de passe du keystore | Release (Android) |
| `ANDROID_KEY_ALIAS` | `kea` (l'alias choisi dans la commande ci-dessous) | Release (Android) |
| `ANDROID_KEY_PASSWORD` | Le même mot de passe que le keystore | Release (Android) |
| `SUPABASE_URL` | URL du projet, `https://IDENTIFIANT.supabase.co` (voir [SUPABASE.md §3.1](SUPABASE.md#31-lurl-du-projet)) | Release, anti-pause |
| `CLOUDFLARE_ACCOUNT_ID` | Identifiant du compte Cloudflare (version web, voir [WEB.md](WEB.md)) | Web app |
| `CLOUDFLARE_API_TOKEN` | Jeton Cloudflare avec la permission *Cloudflare Pages › Edit* ([WEB.md](WEB.md)) | Web app |
| `SUPABASE_PUBLISHABLE_KEY` | Clé publique du projet (`sb_publishable_…`, ou l'ancienne clé `anon`), dans Supabase › Project Settings › API Keys | Release, anti-pause |

Les deux secrets Supabase s'obtiennent en suivant [SUPABASE.md](SUPABASE.md). Tant qu'ils sont absents, l'app se construit
mais ne peut pas se connecter.

## Créer le keystore Android (une seule fois)

Le keystore est un petit fichier qui sert de **signature** à l'app Android. Il permet d'installer
une nouvelle version par-dessus l'ancienne. Il se crée une seule fois, en 10 minutes.

> **Important** : gardez le fichier et son mot de passe en lieu sûr (gestionnaire de mots de passe,
> Google Drive…). Si vous les perdez, les prochaines versions ne pourront plus s'installer
> par-dessus : il faudra désinstaller Tandem avant (les données du couple sont sur Supabase et
> reviennent après connexion).

### Étape 1 : installer Java (Temurin)

Temurin est la version gratuite de Java. **Ce n'est pas une application avec une icône** : rien
n'apparaît dans le menu Démarrer ni dans le Launchpad, c'est normal. On s'en sert depuis une
fenêtre de commandes, avec l'outil `keytool` qu'il contient.

**Windows**

1. Sur <https://adoptium.net/>, téléchargez **Temurin 21 (LTS)** pour Windows, format **.msi**.
2. Lancez le `.msi`. À l'écran **Custom Setup**, vérifiez ces deux lignes :
   - **Add to PATH** : doit être installé (c'est le cas par défaut) ;
   - **Set JAVA_HOME variable** : cliquez sur la croix rouge et choisissez
     **Will be installed on local hard drive**.
3. Terminez l'installation (Next, Install, Finish).

Si Temurin est déjà installé sans ces options, ce n'est pas grave : l'étape 2 donne une commande
de secours.

**macOS**

1. Sur <https://adoptium.net/>, téléchargez **Temurin 21 (LTS)** pour macOS, format **.pkg**
   (choisissez **aarch64** pour un Mac M1/M2/M3/M4, **x64** pour un Mac Intel).
2. Ouvrez le `.pkg` et suivez l'installation. Rien d'autre à régler.

### Étape 2 : vérifier que Java répond

**Windows** : menu Démarrer › tapez `PowerShell` › ouvrez **Windows PowerShell**
(une fenêtre bleue ou noire). **macOS** : Launchpad › **Terminal**.

Tapez puis appuyez sur Entrée :

```
keytool -help
```

- Une liste de commandes s'affiche : parfait, passez à l'étape 3.
- **Windows**, message « keytool n'est pas reconnu » : fermez PowerShell et rouvrez-le (il ne voit
  les nouveaux programmes qu'au démarrage). Si ça ne suffit pas, utilisez la commande de secours
  de l'étape 3.

### Étape 3 : créer le keystore

Placez-vous dans votre dossier **Documents**, puis lancez la création.

**Windows (PowerShell)**, copiez-collez ces deux lignes :

```powershell
cd ([Environment]::GetFolderPath('MyDocuments'))
keytool -genkeypair -v -storetype PKCS12 -keystore kea-release.jks -alias kea -keyalg RSA -keysize 2048 -validity 10000
```

Commande de secours si `keytool` n'est pas reconnu (elle va le chercher dans le dossier
d'installation de Temurin) :

```powershell
cd ([Environment]::GetFolderPath('MyDocuments'))
$kt = (Get-ChildItem "C:\Program Files\Eclipse Adoptium\*\bin\keytool.exe" | Select-Object -First 1).FullName
& $kt -genkeypair -v -storetype PKCS12 -keystore kea-release.jks -alias kea -keyalg RSA -keysize 2048 -validity 10000
```

**macOS (Terminal)** :

```bash
cd ~/Documents
keytool -genkeypair -v -storetype PKCS12 -keystore kea-release.jks -alias kea -keyalg RSA -keysize 2048 -validity 10000
```

`keytool` pose alors des questions (en français si votre ordinateur est en français) :

1. **Mot de passe du fichier de clés** : choisissez un mot de passe d'au moins 6 caractères,
   sans espace. **Rien ne s'affiche pendant la frappe**, c'est normal. Appuyez sur Entrée, puis
   retapez-le pour confirmer. Notez-le tout de suite.
2. **Nom et prénom, unité, organisation, ville, région, code pays** : mettez ce que vous voulez
   (par exemple votre prénom, puis Entrée pour laisser les autres vides, et `FR` pour le pays).
3. **« Est-ce CN=…, correct ? »** : tapez `oui` (ou `yes` si les questions sont en anglais),
   puis Entrée. Répondre autre chose fait recommencer les questions.

C'est fini quand le message se termine par « Stockage de … kea-release.jks » (ou « Storing »).
Le fichier `kea-release.jks` est dans **Documents**.

Avec ce format (PKCS12), le mot de passe de la clé est **le même** que celui du keystore :
`keytool` ne le demande pas séparément.

### Étape 4 : convertir le keystore en texte (base64)

GitHub ne stocke que du texte : on convertit le fichier en une longue ligne de caractères,
copiée directement dans le presse-papiers. Dans la même fenêtre (toujours dans **Documents**) :

**Windows (PowerShell)** :

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\kea-release.jks")) | Set-Clipboard
```

**macOS (Terminal)** :

```bash
base64 -i kea-release.jks | tr -d '\n' | pbcopy
```

Rien ne s'affiche : le texte (plusieurs milliers de caractères) est dans le presse-papiers.
Passez directement à l'étape 5 sans rien copier d'autre entre-temps.

### Étape 5 : ajouter les secrets sur GitHub

1. Ouvrez le dépôt **kea** sur <https://github.com> (depuis un ordinateur).
2. Cliquez sur l'onglet **Settings** (roue dentée, en haut à droite de la page du dépôt).
3. Dans le menu de gauche : **Secrets and variables** › **Actions**.
4. Cliquez sur le bouton vert **New repository secret**.
5. Remplissez **Name** et **Secret**, puis cliquez sur **Add secret**. Recommencez pour chaque
   ligne du tableau :

| Name (à recopier exactement) | Secret (valeur à coller) |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Collez le presse-papiers de l'étape 4 (Ctrl+V ou Cmd+V) |
| `ANDROID_KEYSTORE_PASSWORD` | Le mot de passe choisi à l'étape 3 |
| `ANDROID_KEY_ALIAS` | `kea` |
| `ANDROID_KEY_PASSWORD` | Le **même** mot de passe qu'à l'étape 3 |

Commencez par `ANDROID_KEYSTORE_BASE64`, tant que le texte est encore dans le presse-papiers.
Les deux secrets Supabase (`SUPABASE_URL` et `SUPABASE_PUBLISHABLE_KEY`) s'ajoutent de la même
façon, avec les valeurs obtenues dans [SUPABASE.md](SUPABASE.md).

Une fois enregistré, un secret n'est plus lisible (seul son nom reste affiché). En cas d'erreur,
cliquez sur le crayon à côté du nom pour le remplacer.

### Étape 6 : vérifier

Onglet **Actions** du dépôt › **Release** (à gauche) › bouton **Run workflow** › choisissez
`android` › **Run workflow**. Au bout d'environ 15 minutes, une coche verte indique que la
signature fonctionne. En cas de croix rouge, ouvrez la tâche : un message en français indique le
secret manquant ; « Keystore was tampered with, or password was incorrect » signifie que le mot
de passe ne correspond pas au keystore.

### Étape 7 : mettre le keystore à l'abri

Copiez `kea-release.jks` et son mot de passe dans un endroit sûr (gestionnaire de mots de passe,
Google Drive, clé USB). Ne le mettez **jamais** dans le dépôt Git.
