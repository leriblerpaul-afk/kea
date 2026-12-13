#!/usr/bin/env bash
# Vérifie les résultats attendus du scénario rls-test.sql.
set -euo pipefail
f="$1"
expect() { # expect <libellé> <valeur>
  local got
  got=$(awk -v col="$1" '$0 ~ "^ *"col" *$" {getline; getline; gsub(/ /,""); print; exit}' "$f")
  if [ "$got" != "$2" ]; then echo "ÉCHEC $1 : attendu $2, obtenu '$got'"; exit 1; fi
  echo "ok $1 = $2"
}
expect code_valide t
expect categories_evt 10
expect categories_envies 9
expect envies 51
expect creneaux 4
expect envies_vues_par_bob 51
expect profils_vus_par_bob 2
expect envies_vues_par_eve 0
expect evenements_vus_par_eve 0
expect photos_vues_par_eve 0
expect profils_vus_par_eve 1
expect intrusions 0
expect rappels 60,1440
expect abonnements_alice 1
expect abonnements_vus_par_eve 0
expect rappels_invalides 0
expect cles_protegees t
expect droits_serveur t
expect tables_temps_reel 9
expect keep_alive_ok t
expect prises_vues_par_eve 0
expect prises_alice 1
expect prises_vues_par_bob 1
expect reponse_alice skipped
expect reglages_alice 1
expect effacees_par_bob 0
expect prises_alice_apres 1
expect droits_medicaments t
grep -q "Cet espace a déjà deux membres" "$f" || { echo "ÉCHEC : Ève a pu rejoindre l'espace"; exit 1; }
echo "Toutes les vérifications SQL sont passées."
