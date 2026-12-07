// Point d'entrée.
// 1. expo-router d'abord : il charge les polyfills d'Expo (URL complète, etc.). Sans eux,
//    le client Supabase plante au chargement sur Android (URL de React Native incomplète).
import 'expo-router/entry';
import 'expo';
// 2. Puis la tâche d'arrière-plan : elle doit être déclarée au chargement du bundle,
//    car Android peut réveiller l'app sans ouvrir d'interface.
import '@/lib/backgroundSync';
