// Même extension (.tsx) que alert.web.tsx : sinon Metro préfère alert.ts sur le web.
// Fenêtres de confirmation. Téléphone : celles du système (Alert de React Native).
// Web (iPhone) : voir alert.web.tsx, car Alert.alert ne fait rien dans un navigateur.
export { Alert } from 'react-native';

/** Hôte des fenêtres (utile seulement sur le web). */
export function AlertHost(): null {
  return null;
}
