import { randomUUID } from 'expo-crypto';

/** Identifiant unique créé sur le téléphone (permet de créer hors ligne). */
export function newId(): string {
  return randomUUID();
}
