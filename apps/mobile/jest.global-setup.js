/*
 * RG-06 : fuseau du téléphone figé (UTC+1, sans heure d'été) pour des dates locales
 * déterministes. Fixé avant le lancement des workers Jest, qui en héritent : le modifier dans un
 * fichier de `setupFiles` arrive trop tard sous Windows.
 */
module.exports = () => {
  process.env.TZ = 'Africa/Lagos';
};
