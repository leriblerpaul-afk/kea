// Point d'entrée : la tâche d'arrière-plan doit être déclarée avant tout écran,
// car Android peut réveiller l'app sans ouvrir d'interface.
import '@/lib/backgroundSync';
import 'expo-router/entry';
