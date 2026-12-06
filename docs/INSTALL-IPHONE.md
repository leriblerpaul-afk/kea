# Installer et mettre à jour Kea sur iPhone (SideStore, gratuit)

Sans compte Apple Developer payant, on installe Kea avec **SideStore** et un **identifiant Apple
gratuit**. SideStore signe l'app sur l'iPhone lui-même et la renouvelle tous les 7 jours, sans
ordinateur. L'ordinateur ne sert qu'une fois, pour installer SideStore.

> Guide écrit d'après la documentation officielle de SideStore (décembre 2026) :
> <https://docs.sidestore.io/docs/installation/prerequisites>. Les outils évoluent : en cas de
> différence, suivez la documentation officielle.

## Ce qu'il faut savoir avant

- **Gratuit, mais avec des limites Apple** : avec un identifiant Apple gratuit, 3 apps installées
  ainsi au maximum (SideStore compte pour une, Kea pour une autre) et 10 identifiants d'app par
  semaine. Kea n'a pas d'extension, elle n'en consomme qu'un.
- **Renouvellement tous les 7 jours** : SideStore le fait tout seul en arrière-plan, à condition
  que l'iPhone soit en Wi-Fi avec l'app **LocalDevVPN** connectée. Si le délai expire, Kea ne s'ouvre
  plus jusqu'au prochain renouvellement, mais **aucune donnée n'est perdue** : tout est sur Supabase
  et dans la base locale de l'app.
- **Identifiant Apple** : celui de l'iPhone convient. Certains préfèrent créer un identifiant
  dédié ; les deux marchent.
- iOS 15 ou plus récent, un code de déverrouillage actif, du Wi-Fi.

## 1. Préparer l'iPhone

1. Installez **LocalDevVPN** depuis l'App Store :
   <https://apps.apple.com/app/localdevvpn/id6755608044>
2. Ouvrez-la, touchez **Connect**, puis **Autoriser** pour la configuration VPN (code demandé).
   Ce « VPN » reste sur le téléphone : il permet à SideStore de parler à l'iPhone lui-même.

## 2. Installer SideStore depuis un ordinateur (une seule fois)

1. Sur l'ordinateur (Windows, Mac ou Linux), installez **iloader** : <https://iloader.app>
   - **Windows** : installez d'abord **iTunes** depuis le site d'Apple (pas la version Microsoft
     Store si elle pose problème), puis le fichier `iloader-windows-x64.msi`.
   - **Mac** : le fichier `.dmg`.
   - **Linux** : installez `usbmuxd`, puis le `.deb`, le `.rpm` ou l'AppImage.
2. Branchez l'iPhone en USB. Sur l'iPhone, touchez **Se fier à cet ordinateur** et tapez le code.
3. Dans iloader, connectez-vous avec l'identifiant Apple (attention aux majuscules), puis validez
   le code à 6 chiffres reçu sur l'iPhone. L'alerte évoque un « MacBook Pro » : c'est normal,
   iloader se présente ainsi à Apple.
4. Choisissez l'iPhone dans la liste, puis **Install SideStore (Stable)**. Attendez
   « SideStore Installed! ». iloader dépose aussi le fichier d'appairage dont SideStore a besoin.

## 3. Autoriser SideStore sur l'iPhone

1. **Réglages › Général › VPN et gestion de l'appareil** : sous **App de développeur**, touchez
   l'identifiant Apple, puis **Faire confiance**.
2. **Réglages › Confidentialité et sécurité › Mode développeur** (tout en bas) : activez-le.
   L'iPhone redémarre ; au réveil, confirmez **Activer** et tapez le code.
3. Ouvrez **LocalDevVPN** et touchez **Connect**.
4. Ouvrez **SideStore**, autorisez le réseau local et les notifications.
5. Connectez-vous avec **le même identifiant Apple** que dans iloader.
6. Onglet **My Apps** : touchez le compteur **7 DAYS** à côté de SideStore pour terminer la
   configuration. S'il propose de révoquer ou de créer un certificat, acceptez.

## 4. Installer Kea

1. **Récupérer le fichier `Kea-x.y.z.ipa`** de la dernière Release GitHub. Le dépôt étant privé,
   le plus simple :
   - soit ouvrir la page **Releases** dans Safari sur l'iPhone en étant connecté à GitHub, puis
     toucher le fichier `.ipa` (il arrive dans **Fichiers › Téléchargements**) ;
   - soit, depuis le téléphone Android ou l'ordinateur, déposer l'IPA dans **Google Drive**, puis
     sur l'iPhone : app Drive › **⋯ › Ouvrir dans › Enregistrer dans Fichiers**.
2. Vérifiez que **LocalDevVPN** est connecté.
3. Dans **SideStore › My Apps**, touchez **+** en haut, puis choisissez le fichier `.ipa`.
4. Attendez la fin de l'installation : l'icône du kea apparaît sur l'écran d'accueil.
5. Ouvrez Kea, touchez **Continuer avec Google**, puis rejoignez l'espace avec le code à
   6 caractères affiché dans **Réglages** sur l'autre téléphone.

## 5. Mettre à jour Kea

Même démarche avec le nouvel `.ipa` : **SideStore › My Apps › +**. SideStore remplace l'app en
gardant ses données (même identifiant d'app). Pas besoin de l'ordinateur.

## 6. Le renouvellement automatique tous les 7 jours

- Laissez **Actualisation en arrière-plan** activée pour SideStore
  (**Réglages › Général › Actualisation en arrière-plan**).
- Gardez **LocalDevVPN** installée ; SideStore la sollicite au moment du renouvellement.
- Pour plus de fiabilité, si SideStore propose une action dans l'app **Raccourcis**, une automatisation peut lancer chaque jour
  « Refresh All Apps » de SideStore (Raccourcis › Automatisation › Heure de la journée).
- En cas de doute, ouvrez SideStore › **My Apps** et touchez **Refresh All** (VPN connecté).
  Faites-le avant un voyage sans Wi-Fi.

## En cas de problème

| Symptôme | Solution |
| --- | --- |
| Kea ne s'ouvre plus | Le délai de 7 jours est passé : LocalDevVPN › Connect, puis SideStore › **Refresh All**. |
| Erreur de fichier d'appairage (« pairing file ») | Il peut expirer après une mise à jour d'iOS ou une réinitialisation. Rebranchez l'iPhone à l'ordinateur et régénérez-le avec iloader, puis importez-le dans SideStore (guide : <https://docs.sidestore.io/docs/advanced/pairing-file>). |
| Erreur de connexion à l'appareil | LocalDevVPN n'est pas connecté, ou l'iPhone est en 4G/5G : passez en Wi-Fi et reconnectez le VPN. |
| « Maximum number of apps » | 3 apps au plus avec un identifiant gratuit : supprimez-en une dans SideStore. |
| Limite d'identifiants d'app atteinte | Attendez quelques jours (fenêtre glissante de 7 jours) ; évitez de supprimer puis réinstaller Kea. |
| La connexion Google ne revient pas dans l'app | Vérifiez l'URL de redirection `kea://auth/callback` dans Supabase (voir [SUPABASE.md](SUPABASE.md)). |

Pour l'aide sur iloader : serveur Discord **idevice** ; pour SideStore : <https://docs.sidestore.io>.
