/**
 * Serbian (Latin) UI copy, centralised.
 *
 * This is deliberately a plain object rather than next-intl messages for now: it keeps
 * every user-visible string in one place, so adopting next-intl later is mechanical
 * (object -> sr-Cyrl.json, plus the build-time transliteration to sr-Latn).
 *
 * Two layout consequences to respect in the components: Serbian runs 15-25% longer than
 * English, so no fixed-width buttons; and the font stack must cover latin-ext or
 * "đ ć č ž š" fall back to a different face and the whole UI looks broken.
 * Check with: "Džordž Đurđević šeta žutu ćurku".
 */
export const T = {
  appTitle: "Jastuci po želji",
  tagline: "Postavite svoju sliku i vidite jastuk u 3D-u",

  shape: "Oblik i dimenzije",
  shapeHint: "Dizajn ostaje isti kada promenite veličinu",

  upload: "Dodajte sliku",
  uploadCta: "Izaberite sliku",
  uploadDrop: "Prevucite sliku ovde",
  uploadHint: "JPG, PNG ili WebP · do 50 MB",
  uploadReplace: "Zamenite sliku",
  loading: "Obrada slike…",

  errors: {
    format: "Nepodržan format. Koristite JPG, PNG ili WebP.",
    tooLarge: "Slika je prevelika. Najviše 50 MB.",
    tooManyPixels: "Slika ima previše piksela za prikaz.",
    decode: "Nije moguće otvoriti ovu sliku.",
  } as Record<string, string>,

  placement: "Položaj slike",
  placementHint: "Prevucite sliku da je pomerite",

  zoom: "Uvećanje",
  rotation: "Rotacija",
  move: "Pomeranje",
  moveUp: "Gore",
  moveDown: "Dole",
  moveLeft: "Levo",
  moveRight: "Desno",
  nudgeHint: "Strelice pomeraju po 1 mm · Shift 10 mm",

  flipH: "Obrni vodoravno",
  flipV: "Obrni uspravno",
  rotateLeft: "Rotiraj levo 90°",
  rotateRight: "Rotiraj desno 90°",
  center: "Centriraj",
  reset: "Resetuj",
  guides: "Vodilice",

  quality: "Kvalitet štampe",
  dpiGood: "Odlična rezolucija",
  dpiWarn: "Dovoljna rezolucija",
  dpiLow: "Niska rezolucija",
  dpiHint: "Veće uvećanje smanjuje rezoluciju štampe",
  dpiRecommend: "Preporučeno uvećanje do",
  dpiAlreadyLow: "Slika je ispod preporučene rezolucije i bez uvećanja",

  printArea: "Površina štampe",
  bothFaces: "Slika se štampa sa obe strane",

  views: {
    hero: "3/4",
    front: "Prednja",
    back: "Zadnja",
    left: "Leva",
    right: "Desna",
    top: "Odozgo",
    recenter: "Vrati pogled",
  },

  canvasAria: "Trodimenzionalni prikaz jastuka sa vašom slikom",
  editorAria: "Uređivač položaja slike",
  preparing: "Priprema 3D prikaza…",
  noWebgl:
    "Vaš pregledač ne podržava 3D prikaz. Slika i dalje može da se postavi, ali bez trodimenzionalnog prikaza.",

  emptyState: "Dodajte sliku da vidite kako izgleda na jastuku",
} as const;
