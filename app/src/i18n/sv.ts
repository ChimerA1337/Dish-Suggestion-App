import { PantryCategory, ThemePreference, TransportMode, Difficulty } from '../models/types';

// The Swedish table defines the shape: en.ts must provide every key or the build fails.
// Keys for choices and units are the Swedish values that are stored; only their text is here.

const items = (count: number, one: string, other: string) => `${count} ${count === 1 ? one : other}`;

// Merged shopping amounts can turn a recipe's singular into a plural.
const swedishPlurals: Record<string, string> = { knippe: 'knippen', påse: 'påsar', burk: 'burkar' };

// Shorter forms for inside a sentence: the chips say the same, in full.
const allergens: Record<string, string> = {
  Nötter: 'nötter och jordnötter',
  Skaldjur: 'skaldjur, inklusive musslor',
};
const allergen = (allergy: string) => allergens[allergy] ?? allergy.toLowerCase();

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
  noSuggestions: 'Inga förslag just nu. Se över dina val i Profil, eller lägg till fler varor i skafferiet.',
  /** Every recipe price is a rough guess. */
  approx: (price: string) => `ca ${price}`,
  total: (price: string) => `Totalt ${price}`,
  perPortion: '/portion',
  perPortionEstimate: '/portion',
  travel: (minutes: number, modes: TransportMode[]) => `${minutes} min ${transportPhrase(modes)}`,
  expiringSoon: (count: number) => `${items(count, 'vara går', 'varor går')} ut snart`,
  missingAtHome: 'Saknas hemma:',
  // Order as in the Swedish UI: name first.
  missingItem: (name: string, amount: string, unit: string) => [name, amount, unit].filter(Boolean).join(' '),
  seeRecipe: 'Visa recept',
  addToListShort: 'Inköpslista',

  pantrySorted: 'Det som har närmast datum ligger överst',
  pantryEmpty: 'Ditt skafferi är tomt. Lägg till det du har hemma så föreslår vi recept på det.',
  expired: 'Datumet har passerat',
  expiresToday: 'Datum i dag',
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
  photographReceipt: 'Demo: kvittot sparas inte och läses inte av än.',
  close: 'Stäng',
  scanBarcode: 'Skanna streckkod',
  snapReceipt: 'Fota kvitto',
  name: 'Namn',
  namePlaceholder: 't.ex. Mjölk 3%',
  amount: 'Mängd',
  unit: 'Enhet',
  category: 'Kategori',
  expiryDate: 'Datum på förpackningen',
  expiryDateHelp:
    'Skriv datumet som står på förpackningen. Står det bäst före är maten ofta okej efter datumet: titta, lukta och smaka. Står det sista förbrukningsdag ska du inte äta maten efter datumet. Förvara den som det står på förpackningen.',
  expiredHint:
    'Datumet har passerat. Står det bäst före är maten ofta okej: titta, lukta och smaka. Står det sista förbrukningsdag ska du inte äta den.',
  minusDay: '−1 dag',
  plusDay: '+1 dag',
  plusWeek: '+7 dagar',
  smartDefault: (category: string, days: number) =>
    `Vi gissar ${items(days, 'dag', 'dagar')} för ${category.toLowerCase()}`,
  saving: 'Sparar…',
  saveItem: 'Spara vara',
  unknownProduct: (barcode: string) => `Okänd produkt (${barcode}). Skriv vad det är.`,
  changeDate: 'Välj datum',
  dateDone: 'Klar',
  datePassed: 'Datumet har passerat.',
  categorySuggested: 'Kategorin är föreslagen utifrån namnet. Välj en annan om den inte stämmer.',
  moveToPantry: 'Lägg i skafferiet',
  reviewPantryIntro: 'Datumen är gissningar. Byt till datumet på förpackningen när du har det. Välj kategori där den saknas.',
  pantryChooseCategory: 'Välj kategori för att få ett förslag på datum',
  suggestedDate: (date: string) => `Föreslaget datum: ${date}`,
  saveToPantry: (count: number) => `Lägg ${count} ${count === 1 ? 'vara' : 'varor'} i skafferiet`,
  saveFailedTitle: 'Kunde inte spara',
  dateFollowedCategory: 'Datumet ändrades när kategorin ändrades.',
  increase: 'Öka',
  decrease: 'Minska',
  warningWord: 'Varning',
  dateFarAhead: 'Det är långt fram för färskt kött eller fisk. Kontrollera datumet på förpackningen.',
  storageReadOnly: 'Telefonen kunde inte läsa det som sparats, så ändringar sparas inte just nu.',
  storageWriteFailing: 'Ändringar kanske inte sparas på telefonen just nu.',
  pantrySaveFailed: 'Allt kunde inte sparas. Det som inte sparades ligger kvar på listan.',
  gotIt: 'Uppfattat',
  tipToday:
    'Så funkar det: lägg till det du har hemma under Skafferi, så föreslår vi middagar. Öppna ett recept och lägg det du saknar i inköpslistan.',
  tipPantry:
    'Tips: skanna streckkoden eller skriv in varan. Datumet vi föreslår är bara en gissning, så titta på förpackningen.',
  tipStores:
    'Butikerna visas efter hur snabbt du tar dig dit. Priser är ungefärliga och har ett datum när vi har ett.',
  tipRecipes:
    'Recept som inte passar dina allergier eller din kost är märkta. Tryck på ett recept för att se ingredienserna.',
  tipList: 'Tryck på en vara när du har lagt den i korgen.',
  tipProfile: 'Allergier och kost styr vilka recept du ser. Du kan ändra dem när som helst.',
  todayPantryEmpty:
    'Ditt skafferi är tomt, så förslagen är allmänna. Lägg till det du har hemma för förslag som passar dig.',
  storesEmpty: 'Vi har inga butiker att visa just nu. Dra ner för att försöka igen.',
  recipesEmpty: 'Inga recept att visa just nu.',
  dateIsSuggestion:
    'Vi har gissat ett datum. Byt till datumet på förpackningen när du har det, och följ alltid förpackningens förvaringsråd.',
  unopenedOnly: (days: number) => `Gissningen på ${days} dagar gäller en oöppnad förpackning.`,
  chooseCategoryForDate: 'Välj en kategori så föreslår vi ett utgångsdatum.',
  noCategoryTitle: 'Kategori saknas',
  noCategory: 'Välj en kategori. Den bestämmer utgångsdatumet.',
  account: 'Konto',
  logIn: 'Logga in',
  logOut: 'Logga ut',
  logOutRemoves:
    'Du loggas ut från den här telefonen. Skafferiet, inköpslistan och dina val, även allergier och kost, tas bort här, och du får svara på frågorna igen. De är inte sparade på ditt konto, så du kan inte få tillbaka dem. Ditt konto och din e-postadress finns kvar.',
  loginIntro: 'Skriv din e-postadress så skickar vi en kod. Du behöver inget lösenord.',
  emailPlaceholder: 'din@adress.se',
  sendCode: 'Skicka kod',
  codeSentTo: (email: string) => `Vi har skickat en kod till ${email}. Skriv in den här.`,
  codePlaceholder: 'Kod',
  sendNewCode: 'Skicka en ny kod',
  changeEmail: 'Byt e-postadress',
  tryWithoutAccount: 'Prova utan konto',
  signedInAs: (email: string) => `Inloggad som ${email}`,
  notSyncedYet: 'Det du lägger in sparas på den här telefonen, men ännu inte på ditt konto.',
  downloadData: 'Ladda ner mina uppgifter',
  deleteAccount: 'Ta bort kontot',
  deleteExplanation:
    'Det här raderas från vår server och kan inte ångras: ditt konto (e-postadress och namn), dina inställningar och val (även allergier, kost och hemplats om du har angett den), ditt skafferi, dina inköpslistor, sparade förslag samt priser du har lagt in eller fått från kvitton och produkter som bara dina kvitton har gett oss. Ditt hushåll raderas om ingen annan är med i det. Det som finns i appen på den här telefonen tas också bort. Det raderas direkt ur vår databas, och eventuella kopior i säkerhetskopior är borta inom 7 dagar. Din e-postadress finns kvar hos Supabase, som sköter inloggningen. Loggar du in igen med samma adress får du ett nytt, tomt konto.',
  sendDeleteCode: 'Skicka en kod för att ta bort',
  confirmDelete: 'Ta bort mitt konto för alltid',
  cancel: 'Avbryt',
  authNetwork: 'Ingen kontakt med servern. Kontrollera nätet och försök igen.',
  authServer: 'Något gick fel hos oss. Försök igen om en stund.',
  authRateLimited: 'För många försök. Vänta en minut och försök igen.',
  authWrongCode: 'Koden stämmer inte eller har gått ut.',
  authInvalidEmail: 'Skriv en giltig e-postadress.',
  authSessionEnded: 'Du har loggats ut. Det som fanns på den här telefonen har tagits bort. Logga in igen.',
  authAccountGone: 'Kontot finns inte längre. Det som fanns på den här telefonen har tagits bort.',
  authEmailTaken: 'E-postadressen hör redan till ett annat konto.',
  authRecentLogin: 'Skicka en ny kod och försök igen.',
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
  budgetOption: (budget: number) => `${budget} kr per portion`,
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
    Svamp: 'Svamp', Lök: 'Lök', Paprika: 'Paprika', Gluten: 'Gluten', Laktos: 'Laktos', Mjölk: 'Mjölk', Nötter: 'Nötter och jordnötter',
    Ägg: 'Ägg', Skaldjur: 'Skaldjur (inklusive musslor)', Vegetariskt: 'Vegetariskt', Veganskt: 'Veganskt',
    Glutenfritt: 'Glutenfritt', Laktosfritt: 'Laktosfritt', 'Inget särskilt': 'Inget särskilt',
  } as Record<string, string>,
  difficulty: { lätt: 'lätt', medel: 'medel', svår: 'svår' } as Record<Difficulty, string>,
  allergyCheckFailed: 'Vi kunde inte kontrollera dina allergier och din kost, så inga recept visas.',
  tryAgain: 'Försök igen',
  allergyNote:
    'Vi kontrollerar bara vad ingredienserna heter i receptet. Vi ser inte vad en viss produkt innehåller, inte heller spår. Läs alltid innehållsförteckningen på förpackningen.',
  milkNote:
    'Laktos: recept med laktosfria mjölkprodukter visas. Mjölk: recept med mjölkprodukter visas aldrig, inte heller laktosfria. Har du mjölkproteinallergi, välj Mjölk.',
  contains: (allergy: string) => `Innehåller ${allergen(allergy)}`,
  mayContain: (allergy: string) => `Kan innehålla ${allergen(allergy)}`,
  notDiet: (diet: string) => `Inte ${diet.toLowerCase()}`,
  maybeNotDiet: (diet: string) => `Kanske inte ${diet.toLowerCase()}`,
  rennet: (cheese: string) => `${cheese} innehåller löpe`,

  loading: 'Laddar…',
  budgetPerMeal: 'Budget per portion',
  householdSize: 'Hushållsstorlek',
  transportHeading: 'Transport (välj flera)',
  theme: 'Tema',
  themes: { light: 'Ljust', dark: 'Mörkt', system: 'Som telefonen' } as Record<ThemePreference, string>,
  systemLanguage: 'Som telefonen',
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
  recipeMeta: (minutes: number, difficulty: string, price: string) => `${minutes} min · ${difficulty} · ${price}/portion`,
  minutes: (minutes: number) => `${minutes} min`,
  portions: (count: number) => items(count, 'portion', 'portioner'),
  ingredients: 'Ingredienser',
  haveAtHome: 'Har hemma',
  method: 'Gör så här',
  nutrition: 'Näringsvärde per portion',
  kcal: (kcal: number) => `${kcal} kcal`,
  protein: (grams: number) => `Protein ${grams} g`,
  carbs: (grams: number) => `Kolhydrater ${grams} g`,
  fat: (grams: number) => `Fett ${grams} g`,
};
