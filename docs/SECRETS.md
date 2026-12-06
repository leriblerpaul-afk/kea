# Secrets GitHub à configurer

Dans le dépôt : **Settings › Secrets and variables › Actions › New repository secret**.

| Secret | Contenu | Utilisé par |
| --- | --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Le keystore Android encodé en base64 (voir ci-dessous) | Release (Android) |
| `ANDROID_KEYSTORE_PASSWORD` | Mot de passe du keystore | Release (Android) |
| `ANDROID_KEY_ALIAS` | Alias de la clé, par exemple `kea` | Release (Android) |
| `ANDROID_KEY_PASSWORD` | Mot de passe de la clé (souvent le même que celui du keystore) | Release (Android) |
| `SUPABASE_URL` | URL du projet Supabase, ex. `https://abcd1234.supabase.co` | Release, anti-pause |
| `SUPABASE_PUBLISHABLE_KEY` | Clé publique du projet (`sb_publishable_…`, ou l'ancienne clé `anon`), dans Supabase › Settings › API Keys | Release, anti-pause |

Les deux secrets Supabase s'obtiennent en suivant [SUPABASE.md](SUPABASE.md). Tant qu'ils sont absents, l'app se construit
mais ne peut pas se connecter.

## Créer le keystore Android (une seule fois)

Le keystore est la « signature » de l'app. **Gardez-en une copie en lieu sûr** : sans lui, une
nouvelle version ne pourra plus s'installer par-dessus l'ancienne (il faudrait désinstaller et
perdre les données locales).

Il faut Java (fourni avec Android Studio, ou [Temurin](https://adoptium.net/) gratuit). Puis :

```bash
keytool -genkeypair -v -storetype PKCS12 -keystore kea-release.jks \
  -alias kea -keyalg RSA -keysize 2048 -validity 10000
```

Répondez aux questions (nom, ville… peu importe) et choisissez un mot de passe.

Encodez-le en base64 pour le secret `ANDROID_KEYSTORE_BASE64` :

- macOS : `base64 -i kea-release.jks | pbcopy` (copié dans le presse-papiers)
- Linux : `base64 -w0 kea-release.jks`
- Windows (PowerShell) : `[Convert]::ToBase64String([IO.File]::ReadAllBytes("kea-release.jks")) | Set-Clipboard`

Collez le résultat dans le secret. `ANDROID_KEY_ALIAS` vaut `kea` avec la commande ci-dessus.
