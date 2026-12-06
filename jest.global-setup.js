// Les tests de dates supposent l'heure de Paris, comme les téléphones du couple.
module.exports = async () => {
  process.env.TZ = 'Europe/Paris';
};
