# Installer et mettre à jour Tandem sur Android

## Première installation

1. Sur le téléphone, ouvrez la page **Releases** du dépôt GitHub (connecté à votre compte GitHub,
   le dépôt étant privé) et touchez la dernière version.
2. Dans **Assets**, touchez `Tandem-x.y.z.apk` pour le télécharger.
3. Ouvrez le fichier téléchargé (notification ou application **Fichiers › Téléchargements**).
4. Android demande d'autoriser l'installation depuis cette source : touchez **Paramètres**,
   activez **Autoriser depuis cette source** pour le navigateur (ou Fichiers), puis revenez.
5. Touchez **Installer**. Si Play Protect affiche un avertissement (app inconnue), touchez
   **Plus de détails › Installer quand même**.

## Mettre à jour

Même démarche avec le nouvel APK : Android propose **Mettre à jour** et conserve les données,
à condition que l'APK soit signé avec le même keystore (c'est le cas tant que les secrets GitHub
ne changent pas).

## En cas de problème

- **« Application non installée »** : l'APK n'a pas la même signature que la version présente
  (keystore changé). Désinstallez Tandem puis réinstallez ; les données du couple sont sur Supabase
  et reviennent après connexion.
- **Le fichier ne s'ouvre pas** : vérifiez que le téléchargement est complet (environ 30 à 60 Mo).
