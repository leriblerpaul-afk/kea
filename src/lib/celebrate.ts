/** Déclenche les confettis depuis n'importe quel écran (écouté par ConfettiHost). */
type Listener = () => void;
const listeners = new Set<Listener>();

export function celebrate() {
  for (const l of listeners) l();
}

export function onCelebrate(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}
