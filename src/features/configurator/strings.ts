/**
 * Serbian (Latin) UI copy, centralised.
 *
 * Plain object rather than next-intl messages for now: it keeps every user-visible string
 * in one place, so adopting next-intl later is mechanical (object -> sr-Cyrl.json, plus
 * the build-time transliteration to sr-Latn).
 *
 * Written in sentence case throughout. Labels are nouns the customer would use, not
 * system vocabulary, and nothing is strung together with middle dots -- each line does one
 * job. Serbian runs 15-25% longer than English, so no component may assume a fixed width.
 * Diacritic check string: "Džordž Đurđević šeta žutu ćurku".
 */
export const T = {
  appTitle: "Jastuci po želji",
  tagline: "Vaša slika, odštampana na tkanini",

  shape: "Oblik i veličina",
  shapeHint: "Dizajn ostaje isti kada promenite veličinu",

  upload: "Vaša slika",
  uploadCta: "Izaberite sliku",
  uploadReplace: "Izaberite drugu sliku",
  uploadHint: "JPG, PNG ili WebP, do 50 MB",
  uploadDrop: "Prevucite sliku ovde ili je izaberite",
  uploadDropActive: "Pustite sliku",
  loading: "Obrađujemo sliku",

  errors: {
    format: "Ovaj format ne možemo da odštampamo. Izaberite JPG, PNG ili WebP.",
    tooLarge: "Slika je veća od 50 MB. Izaberite manju ili je smanjite.",
    tooManyPixels: "Slika ima previše piksela da bismo je prikazali.",
    decode: "Ovu sliku ne možemo da otvorimo. Pokušajte sa drugom.",
  } as Record<string, string>,

  placement: "Raspored",
  placementHint: "Prevucite sliku da je pomerite",
  emptyEditor: "Ovde ćete rasporediti sliku",

  zoom: "Uvećanje",
  rotation: "Rotacija",
  move: "Pomeranje",
  moveUp: "Pomeri gore",
  moveDown: "Pomeri dole",
  moveLeft: "Pomeri levo",
  moveRight: "Pomeri desno",
  nudgeHint: "Strelicama po 1 mm, uz Shift po 10 mm",

  flipH: "Obrni levo-desno",
  flipV: "Obrni gore-dole",
  rotateLeft: "Rotiraj za 90° ulevo",
  rotateRight: "Rotiraj za 90° udesno",
  center: "Centriraj",
  reset: "Vrati na početak",
  guides: "Prikaži ose",

  quality: "Kvalitet štampe",
  dpiGood: "Oštra štampa",
  dpiWarn: "Štampa je zadovoljavajuća",
  dpiLow: "Slika je premala za ovu veličinu",
  dpiRecommend: (pct: number) => `Oštro do ${pct}% uvećanja`,
  dpiAlreadyLow: "Već na početnom uvećanju ispod je preporučenog",

  summary: "Vaš jastuk",
  price: "Cena",
  order: "Naručite",
  orderHint: "Pouzećem, isporuka 3–5 dana",
  orderSoon:
    "Poručivanje se uključuje u sledećem koraku. Dizajn je sačuvan u ovoj sesiji.",
  needImage: "Dodajte sliku da nastavite",

  printArea: "Površina štampe",
  bothFaces: "Štampa se sa obe strane",
  outsideCut: "Zatamnjeno ostaje van jastuka",
  position: "Pomeraj",

  zoomIn: "Približi prikaz",
  zoomOut: "Udalji prikaz",
  turnHint: "Prevucite da okrenete jastuk",

  views: {
    hero: "Ugao",
    front: "Napred",
    back: "Nazad",
    left: "Levo",
    right: "Desno",
    top: "Odozgo",
    recenter: "Vrati pogled",
  },

  canvasAria: "Trodimenzionalni prikaz jastuka sa vašom slikom",
  editorAria: "Uređivač položaja slike",
  preparing: "Pripremamo prikaz",
  noWebgl:
    "Ovaj pregledač ne može da prikaže 3D. Sliku i dalje možete da rasporedite, samo bez prostornog prikaza.",

  emptyState: "Dodajte sliku da vidite jastuk",
} as const;
