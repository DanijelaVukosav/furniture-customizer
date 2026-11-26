/**
 * Serbian (Latin) UI copy, centralised.
 *
 * Sentence case throughout. Labels are the nouns a customer would use, not system
 * vocabulary, and nothing is strung together with middle dots. Serbian runs 15-25% longer
 * than English, so no component may assume a fixed width.
 * Diacritic check string: "Džordž Đurđević šeta žutu ćurku".
 */
export const T = {
  appTitle: "Jastuci po želji",

  nav: {
    design: "Napravite svoj",
    shapes: "Oblici",
    sizes: "Veličine i cene",
  },

  // ---- studio band ----
  heroLine: "Vaša slika, odštampana na jastuku",
  priceFrom: (rsd: string) => `Od ${rsd}`,
  delivery: "Pouzećem, isporuka 3–5 dana",

  shape: "Oblik",
  size: "Veličina",
  shapeHint: "Dizajn ostaje isti kada promenite veličinu",
  shapes: {
    square: "Kvadratni",
    rectangular: "Pravougaoni",
    lumbar: "Lumbalni",
    round: "Okrugli",
  } as Record<string, string>,

  uploadCta: "Stavite svoju sliku",
  uploadReplace: "Druga slika",
  uploadReplaceWarn: "Nova slika poništava trenutni raspored",
  uploadHint: "JPG, PNG ili WebP, do 50 MB",
  loading: "Obrađujemo sliku",

  errors: {
    format: "Ovaj format ne možemo da odštampamo. Izaberite JPG, PNG ili WebP.",
    tooLarge: "Slika je veća od 50 MB. Izaberite manju ili je smanjite.",
    tooManyPixels: "Slika ima previše piksela da bismo je prikazali.",
    decode: "Ovu sliku ne možemo da otvorimo. Pokušajte sa drugom.",
  } as Record<string, string>,

  dragHint: "Prevucite sliku da je pomerite",
  zoom: "Uvećanje",
  rotate90: "Okrenite za 90°",
  reset: "Vratite na početak",

  advanced: "Precizno podešavanje",
  rotation: "Rotacija",
  flipH: "Obrnite levo-desno",
  nudgeHint: "Strelicama pomerate po 1 mm, uz Shift po 10 mm",

  sharpGood: "Oštra štampa",
  sharpWarn: "Štampa je zadovoljavajuća",
  sharpLow: "Slika je premala za ovu veličinu",
  sharpLimit: "granica oštrine",

  bothFaces: "Štampa se sa obe strane",
  faces: { front: "Lice", back: "Poleđina" },
  zoomIn: "Približite prikaz",
  zoomOut: "Udaljite prikaz",
  recenter: "Vratite pogled",

  order: "Naručite",
  needImage: "Dodajte sliku da nastavite",
  orderSoon:
    "Poručivanje se uključuje u sledećem koraku. Dizajn je sačuvan u ovoj sesiji.",

  // ---- shelf band ----
  shelfTitle: "Koji oblik pristaje vašoj slici",
  shelfLead:
    "Svaki oblik drugačije kadrira istu sliku, jer ima svoju površinu štampe.",
  shelfEmpty: "Dodajte sliku i videćete je u sva tri oblika",
  pickThis: "Izaberite",
  picked: "Izabrano",
  printArea: "Površina štampe",

  // ---- misc ----
  canvasAria: "Trodimenzionalni prikaz jastuka sa vašom slikom",
  editorAria: "Uređivač položaja slike",
  preparing: "Pripremamo prikaz",
  noWebgl:
    "Ovaj pregledač ne može da prikaže 3D. Sliku i dalje možete da rasporedite, samo bez prostornog prikaza.",
} as const;
