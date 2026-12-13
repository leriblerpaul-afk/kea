# Rappels (notifications)

Chaque événement peut avoir un ou plusieurs rappels : à l'heure, 15 min, 1 h, 3 h, 1 jour,
2 jours, 5 jours, 1 semaine avant, ou une durée au choix (jusqu'à 30 jours).
Pour un événement « toute la journée », le rappel arrive à 9 h (« 1 jour avant » = la veille à 9 h).

- Un événement **commun** prévient les deux téléphones, un événement **perso** seulement le sien.
- Les rappels proposés pour un nouvel événement se règlent dans **Réglages › Rappels et notifications**
  (1 h avant au départ), propres à chaque téléphone.

| | Android (APK) avec Firebase | Android (APK) sans Firebase | iPhone (version web) |
|---|---|---|---|
| Qui envoie | le serveur Supabase (Firebase Cloud Messaging) | le téléphone lui-même (alarme Android) | le serveur Supabase (Web Push) |
| App fermée | oui | oui | oui |
| Événement créé par l'autre | à l'heure | seulement une fois synchronisé (ouverture de l'app, ou arrière-plan quand Android le veut) | à l'heure |
| Sans réseau | non (le rappel part quand le réseau revient, jusqu'à 30 min de retard) | oui | non (idem) |
| Précision | ± 1 minute | à la minute si « Alarmes et rappels » est autorisé | ± 1 minute |

## 1. Configuration (une seule fois, sur l'ordinateur, ~10 min)

### a. Mettre à jour Supabase
1. Supabase › **SQL Editor** › **New query**.
2. Collez **tout** le fichier [`supabase/schema.sql`](../supabase/schema.sql) et cliquez **Run**
   (il peut être relancé sans risque : rien n'est effacé).
3. Le message doit finir par **Success**. S'il parle de `pg_cron` ou `pg_net` : **Database › Extensions**,
   activez **pg_cron** et **pg_net**, puis relancez le script.

> Faites cette étape **avant** d'installer la nouvelle version. Sinon, rien n'est perdu (les événements
> se synchronisent normalement), mais les rappels choisis restent sur le téléphone qui les a créés.

### b. Installer le serveur de rappels (pour l'iPhone)
Aucun jeton ni clé à copier : tout reste dans Supabase.
1. Supabase › **Edge Functions** (menu de gauche) › **Deploy a new function** › **Via Editor**.
2. **Function name** : `send-reminders` (exactement).
3. Effacez le code d'exemple, puis collez **tout** le fichier
   [`supabase/functions/send-reminders/index.ts`](../supabase/functions/send-reminders/index.ts)
   (sur GitHub : bouton **Copy raw file** en haut à droite du fichier).
4. Cliquez **Deploy function** et attendez « Successfully deployed ».
5. Onglet **Details** de la fonction › décochez **Enforce JWT verification** (parfois nommé
   « Verify JWT with legacy secret ») › **Save changes**. Indispensable : la tâche qui lance la
   fonction chaque minute n'envoie pas de jeton.

Les clés de signature des notifications sont créées automatiquement à la première activation
sur l'iPhone, et gardées dans Supabase (jamais dans GitHub ni dans l'app).

### c. Rappels Android envoyés par le serveur (Firebase, gratuit, ~10 min)

Sans cette étape, l'APK programme ses rappels lui-même et rate ceux des événements que
l'autre crée pendant que l'app est fermée.

1. Ouvrez https://console.firebase.google.com › **Créer un projet** › nom « Tandem »
   (Google Analytics : inutile, décochez).
2. Dans le projet : **Ajouter une application › Android**. Nom du package : `fr.kea.app`
   (exactement), puis **Enregistrer l'application** › **Télécharger google-services.json**.
   Les étapes suivantes de l'assistant (SDK, etc.) sont inutiles : passez-les.
3. GitHub › dépôt › **Settings › Secrets and variables › Actions › New repository secret** :
   nom `GOOGLE_SERVICES_JSON`, valeur = tout le contenu de `google-services.json`.
4. Firebase › ⚙ **Paramètres du projet › Comptes de service** › **Générer une nouvelle clé
   privée** › un fichier JSON se télécharge. ⚠️ C'est une clé secrète : elle va **seulement**
   dans Supabase, jamais dans GitHub ni dans l'app.
5. Supabase › **Edge Functions › Secrets** (ou Project Settings › Edge Functions) ›
   **Add new secret** : nom `FCM_SERVICE_ACCOUNT`, valeur = tout le contenu de ce fichier.
6. Supabase › Edge Functions › `send-reminders` › **Code** : remplacez tout par la dernière
   version de `supabase/functions/send-reminders/index.ts`, puis **Deploy**.
7. Publiez une nouvelle release (APK). Après installation, ouvrez l'app une fois : elle
   s'inscrit auprès du serveur. **Réglages › Rappels** indique alors « envoyés par le serveur ».

## 2. Activer sur chaque téléphone

**Android** : installez le nouvel APK, puis **Réglages › Rappels et notifications › Activer les rappels**
et acceptez. Si le bouton « Rappels à la minute près » apparaît, touchez-le et autorisez Tandem.
Touchez **Envoyer une notification d'essai** : elle arrive en 5 secondes.

**iPhone** (iOS 16.4 minimum) :
1. Ouvrez Tandem **depuis l'icône de l'écran d'accueil** (pas depuis Safari : Apple n'autorise les
   notifications que pour une app ajoutée à l'écran d'accueil).
2. **Réglages › Rappels et notifications › Activer les rappels** › **Autoriser**.
3. **Envoyer une notification d'essai**, puis fermez l'app : la notification doit arriver en quelques secondes.

## 3. Rappels de médicaments (optionnel, par personne)

Deux prises par jour, dont l'heure suit le créneau de travail **qui commence ce jour-là**
(noms des créneaux types : Matin, Journée, Soir, Nuit) :

| Créneau du jour | 1re prise | 2e prise |
| --- | --- | --- |
| Matin | 5 h 30 | 20 h |
| Journée | 7 h | 21 h |
| Soir | 8 h | 21 h 30 |
| Nuit | 7 h | 20 h |
| Aucun | 7 h | 21 h |

Toucher la notification ouvre Tandem sur **Pris / Pas pris** (sur ordinateur et Android, les
boutons sont aussi dans la notification). Sans réponse, elle revient toutes les 15 min pendant
2 h ; la prise suivante arrive quand même et signale la précédente restée sans réponse.
Une prise en attente s'affiche aussi en bandeau en haut du calendrier.

Mise en place (une fois) :
1. Supabase › **SQL Editor** : collez tout `supabase/schema.sql` (ou seulement la section 11) › **Run**.
2. Supabase › Edge Functions › `send-reminders` › **Code** : remplacez tout par la dernière version de
   `supabase/functions/send-reminders/index.ts` › **Deploy**.
3. Sur le téléphone concerné : **Réglages › Rappels et notifications**, rappels activés, puis
   interrupteur **Rappels de médicaments**.

## Dépannage

- **iPhone : « Ouvre Tandem depuis l'icône »** : l'app est ouverte dans Safari. Supprimez l'onglet,
  ouvrez l'icône de l'écran d'accueil (sinon : Partager › Sur l'écran d'accueil).
- **iPhone : rien n'arrive** : Réglages de l'iPhone › Notifications › Tandem › Autoriser. Le mode
  Concentration peut aussi les masquer. Désactivez puis réactivez les rappels dans Tandem.
- **« Le serveur de rappels n'est pas encore installé »** : l'étape 1.b n'a pas été faite, ou le nom
  de la fonction n'est pas exactement `send-reminders`.
- **L'essai arrive mais pas les rappels** : vérifiez l'étape 1.b.5 (JWT décoché) et l'étape 1.a
  (pg_cron). Dans **Integrations › Cron**, la tâche `tandem-reminders` doit apparaître.
- **Android : rappel en retard de quelques minutes** : touchez « Rappels à la minute près ».
  Certains téléphones (Xiaomi, Huawei…) bloquent aussi les apps en arrière-plan : Paramètres ›
  Batterie › Tandem › Pas de restriction.
- Journal du serveur : Supabase › **Edge Functions › send-reminders › Logs**.
