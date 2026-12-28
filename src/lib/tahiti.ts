import type { CalendarEvent } from '@/data/tables';

/**
 * Échéances du voyage à Tahiti, écrites dans le calendrier par l'app Tere (même Supabase, même espace à deux).
 * Elles partagent ce lot : même valeur que `TAHITI_LOT` dans Tere (src/domain/tandem.ts).
 * Tere les tient à jour, Tandem les affiche et les rappelle comme n'importe quel événement.
 */
export const TAHITI_LOT = '7e4e7a41-7171-4a5e-9c0e-7a4171000001';
export const TERE_URL = 'https://tere-app.pages.dev/preparatifs';
/** Rose hibiscus : aucune catégorie de départ ne l'utilise. */
export const TAHITI = { bg: '#B4235A', fg: '#FFFFFF', fleur: '#FFB3CF', coeur: '#FFD45C' } as const;

export const isTahiti = (e: Pick<CalendarEvent, 'batch_id'>) => e.batch_id === TAHITI_LOT;
