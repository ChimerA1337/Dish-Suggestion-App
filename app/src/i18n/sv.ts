import { PantryCategory, ThemePreference, TransportMode, Difficulty } from '../models/types';

// The Swedish table defines the shape: en.ts must provide every key or the build fails.
// Keys for choices and units are the Swedish values that are stored; only their text is here.

const items = (count: number, one: string, other: string) => `${count} ${count === 1 ? one : other}`;

// Merged shopping amounts can turn a recipe's singular into a plural.
const swedishPlurals: Record<string, string> = { knippe: 'knippen', påse: 'påsar', burk: 'burkar' };

const joinOr = (parts: string[]) =>
  parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} eller ${parts[parts.length - 1]}`;

const transportPhrases: Record<TransportMode, string> = {
  gang: 'till fots',
  cykel: 'med cykel',
  kollektivtrafik: 'med kollektivtrafik',
  bil: 'med bil',
};

const transportPhrase = (modes: TransportMode[]) => joinOr(modes.map((m) => transportPhrases[m]));

export const sv = {
  locale: 'sv-SE',

  tabs: { Idag: 'Idag', Skafferi: 'Skafferi', Butiker: 'Butiker', Recept: 'Recept', Profil: 'Profil' },
  addItemTitle: 'Lägg till vara',
  recipeTitle: 'Recept',

  shoppingListTitle: 'Inköpslista',
  listEmpty: 'Inköpslistan är tom — öppna ett receptförslag.',
  typeItem: 'Lägg till vara …',
  add: 'Lägg till',
  clearChecked: 'Rensa avprickade',
  removeItem: (name: string) => `Ta bort ${name}`,
  removed: (name: string) => `Tog bort ${name}`,
  undo: 'Ångra',
  openList: (count: number) => `Öppna inköpslistan, ${items(count, 'vara', 'varor')} kvar`,
  showList: 'Visa listan',
  ok: 'OK',
  browseRecipes: 'Till recepten',
  /** A recipe word ("knippe") after an amount. */
  counted: (word: string, amount: number) => (amount > 1 ? (swedishPlurals[word] ?? word) : word),
  shoppingList: 'Inköpslistan',
  missingAdded: 'Saknade varor har lagts till i inköpslistan.',
  addedToList: (count: number) => `${items(count, 'vara', 'varor')} lades till i inköpslistan.`,
  addToList: 'Lägg till i inköpslista',

  noFitTitle: 'Inga recept passar dina allergier och din kost',
  noFit: (restrictions: string) => `Vi har inget recept som passar: ${restrictions}. Du kan ändra det i Profil.`,
  noSuggestions: 'Inga förslag just nu. Kontrollera dina preferenser i Profil.',
  total: (price: string) => `Totalt ${price}`,
  perPortion: '/portion',
  perPortionEstimate: '/portion (uppskattat)',
  travel: (minutes: number, modes: TransportMode[]) => `${minutes} min ${transportPhrase(modes)}`,
  expiringSoon: (count: number) => `${items(count, 'vara går', 'varor går')} ut snart`,
  missingAtHome: 'Saknas hemma:',
  // Order as in the Swedish UI: name first.
  missingItem: (name: string, amount: string, unit: string) => [name, amount, unit].filter(Boolean).join(' '),
  seeRecipe: 'Visa recept',
  addToListShort: 'Inköpslista',

  pantrySorted: 'Sorterat efter utgångsdatum',
  pantryEmpty: 'Skafferiet är tomt. Lägg till din första vara!',
  expired: 'Utgången',
  expiresToday: 'Går ut i dag',
  daysLeft: (days: number) => `${items(days, 'dag', 'dagar')} kvar`,
  categories: {
    mejeri: 'Mejeri',
    kött: 'Kött & fågel',
    fisk: 'Fisk & skaldjur',
    grönsaker: 'Grönsaker',
    frukt: 'Frukt & bär',
    skafferi: 'Skafferi',
    bröd: 'Bröd',
    övrigt: 'Övrigt',
  } as Record<PantryCategory, string>,
  units: {
    st: 'st', g: 'g', kg: 'kg', ml: 'ml', l: 'l', dl: 'dl', msk: 'msk', tsk: 'tsk', påse: 'påse', burk: 'burk', förp: 'förp',
  } as Record<string, string>,

  camera: 'Kamera',
  cameraDenied: 'Kamerabehörighet krävs för att skanna.',
  aimBarcode: 'Rikta kameran mot streckkoden på förpackningen',
  photographReceipt: 'Fota ditt kvitto (demo — sparas inte än)',
  close: 'Stäng',
  scanBarcode: 'Skanna streckkod',
  snapReceipt: 'Fota kvitto',
  name: 'Namn',
  namePlaceholder: 't.ex. Mjölk 3%',
  amount: 'Mängd',
  unit: 'Enhet',
  category: 'Kategori',
  expiryDate: 'Utgångsdatum',
  minusDay: '−1 dag',
  plusDay: '+1 dag',
  plusWeek: '+7 dagar',
  smartDefault: (category: string, days: number) =>
    `Smart förval för ${category.toLowerCase()}: ${items(days, 'dag', 'dagar')}`,
  saving: 'Sparar…',
  saveItem: 'Spara vara',
  unknownProduct: (barcode: string) => `Okänd produkt (${barcode}). Skriv vad det är.`,
  chooseCategoryForDate: 'Välj en kategori så föreslår vi ett utgångsdatum.',
  noCategoryTitle: 'Kategori saknas',
  noCategory: 'Välj en kategori. Den bestämmer utgångsdatumet.',
  nameMissingTitle: 'Namn saknas',
  nameMissing: 'Ange ett namn på varan.',
  badAmountTitle: 'Ogiltig mängd',
  badAmount: 'Ange en mängd större än 0.',

  step: (step: number, total: number) => `Steg ${step} av ${total}`,
  welcome: 'Välkommen till Dish Suggestion App',
  welcomeText: 'Svara på några frågor så hittar vi rätt middag åt dig.',
  questions: [
    'Vilka kök gillar du? (välj flera)',
    'Vad ogillar du? (valfritt)',
    'Har du några allergier?',
    'Har du någon kosthållning?',
    'Vad får en middag kosta per person?',
    'Hur många är ni i hushållet?',
    'Hur tar du dig till butiken? (välj flera)',
  ],
  budgetOption: (budget: number) => `${budget} kr / mål`,
  fewerPeople: 'Färre personer',
  morePeople: 'Fler personer',
  people: (count: number) => items(count, 'person', 'personer'),
  back: 'Tillbaka',
  next: 'Nästa',
  done: 'Klart!',
  chooseCuisine: 'Välj minst ett kök',
  chooseTransport: 'Välj minst ett färdsätt',

  choices: {
    Svenskt: 'Svenskt', Italienskt: 'Italienskt', Asiatiskt: 'Asiatiskt', Mexikanskt: 'Mexikanskt',
    Indiskt: 'Indiskt', Mellanöstern: 'Mellanöstern', Koriander: 'Koriander', Chili: 'Chili', Fisk: 'Fisk',
    Svamp: 'Svamp', Lök: 'Lök', Paprika: 'Paprika', Gluten: 'Gluten', Laktos: 'Laktos', Mjölk: 'Mjölk', Nötter: 'Nötter',
    Ägg: 'Ägg', Skaldjur: 'Skaldjur', Vegetariskt: 'Vegetariskt', Veganskt: 'Veganskt',
    Glutenfritt: 'Glutenfritt', Laktosfritt: 'Laktosfritt', 'Inget särskilt': 'Inget särskilt',
  } as Record<string, string>,
  difficulty: { lätt: 'lätt', medel: 'medel', svår: 'svår' } as Record<Difficulty, string>,
  allergyCheckFailed: 'Vi kunde inte kontrollera dina allergier och din kost, så inga recept visas.',
  tryAgain: 'Försök igen',
  allergyNote: 'Vi går på ingrediensernas namn. Läs alltid på förpackningen om du är allergisk.',
  milkNote:
    'Laktos: laktosfria mjölkprodukter går bra. Mjölk: inga mjölkprodukter alls, inte heller laktosfria. Välj Mjölk vid mjölkproteinallergi.',
  contains: (allergy: string) => `Innehåller ${allergy.toLowerCase()}`,
  mayContain: (allergy: string) => `Kan innehålla ${allergy.toLowerCase()}`,
  notDiet: (diet: string) => `Inte ${diet.toLowerCase()}`,
  maybeNotDiet: (diet: string) => `Kanske inte ${diet.toLowerCase()}`,
  rennet: (cheese: string) => `${cheese} innehåller löpe`,

  loading: 'Laddar…',
  budgetPerMeal: 'Budget per mål',
  householdSize: 'Hushållsstorlek',
  transportHeading: 'Transport (välj flera)',
  theme: 'Tema',
  themes: { light: 'Ljust', dark: 'Mörkt', system: 'Systemets' } as Record<ThemePreference, string>,
  systemLanguage: 'Systemets',
  cuisines: 'Favoritkök',
  dislikes: 'Ogillar',
  allergies: 'Allergier',
  diet: 'Kosthållning',
  saveFailed: 'Ändringen kunde inte sparas. Försök igen.',
  notSavedTitle: 'Inte sparat',

  sortedByTravel: (modes: TransportMode[]) => `Sorterat efter restid ${transportPhrase(modes)}`,
  cheapestNow: 'Billigast just nu',
  transportModes: { gang: 'Till fots', cykel: 'Cykel', kollektivtrafik: 'Kollektivtrafik', bil: 'Bil' } as Record<
    TransportMode,
    string
  >,
  allRecipes: 'Alla recept i katalogen',
  recipeMeta: (minutes: number, difficulty: string, price: string) => `${minutes} min · ${difficulty} · ${price}/port`,
  minutes: (minutes: number) => `${minutes} min`,
  portions: (count: number) => `${count} port`,
  ingredients: 'Ingredienser',
  haveAtHome: 'Har hemma',
  method: 'Gör så här',
  nutrition: 'Näringsvärde per portion',
  kcal: (kcal: number) => `${kcal} kcal`,
  protein: (grams: number) => `Protein ${grams} g`,
  carbs: (grams: number) => `Kolhydrater ${grams} g`,
  fat: (grams: number) => `Fett ${grams} g`,
};
