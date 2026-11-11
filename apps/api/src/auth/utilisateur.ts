/** Champs d'un utilisateur exposés au client : jamais l'empreinte du mot de passe. */
export const champsPublics = {
  id: true,
  nom: true,
  telephone: true,
  role: true,
  nomEntreprise: true,
} as const;
