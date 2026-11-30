export const altarOutcomeClips = [
  { id: "rien", title: "Rien ne se passe" },
  { id: "foil", title: "La carte devient foil" },
  { id: "transformation", title: "Transformation en une autre carte" },
  { id: "duplication", title: "Duplication" },
  { id: "destruction", title: "Désagrégation d’une standard" },
  { id: "destruction-foil", title: "Désagrégation d’une foil" },
  { id: "synthese", title: "Synthèse d’une foil" },
  { id: "retour-synthese", title: "La dalle se reforme après la synthèse" },
  { id: "ternissement", title: "Perte de la finition foil" },
];

export const altarAnimationGroups = [
  {
    title: "Offrande",
    clips: [
      { id: "apparition", title: "Apparition de la carte" },
      { id: "changement-carte", title: "Remplacement de la carte" },
      { id: "changement-variante", title: "Passage de standard à foil" },
      { id: "retrait", title: "Retrait de l’offrande" },
    ],
  },
  {
    title: "Orbe de Vaal",
    clips: [
      { id: "approche", title: "Prise et approche de l’orbe" },
      { id: "annulation", title: "Relâchement hors de la carte" },
      { id: "absorption", title: "Absorption au dépôt" },
    ],
  },
  {
    title: "Issues de corruption",
    prefix: "vaal-",
    clips: altarOutcomeClips,
  },
];

export const vaalSealComparisons = [
  { id: "gravures", title: "Gravures au repos" },
  { id: "changement-variante", title: "Poser une carte foil" },
  { id: "foil", title: "Une carte devient foil" },
  { id: "approche", title: "Approcher une orbe de Vaal" },
  { id: "annulation", title: "Éloigner l’orbe" },
];
