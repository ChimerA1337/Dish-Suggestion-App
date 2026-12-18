import { TransportMode } from '../models/types';
import type { Messages } from './messages';

const items = (count: number, one: string, other: string) => `${count} ${count === 1 ? one : other}`;

// Merged shopping amounts can turn a recipe's singular into a plural.
const englishPlurals: Record<string, string> = {
  bunch: 'bunches', tin: 'tins', bag: 'bags', sachet: 'sachets', pack: 'packs', clove: 'cloves',
  egg: 'eggs', onion: 'onions', lemon: 'lemons', 'chilli pepper': 'chilli peppers', leek: 'leeks',
};

// No Oxford comma: "on foot, by bike or by car".
const joinOr = (parts: string[]) =>
  parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} or ${parts[parts.length - 1]}`;

const transportPhrases: Record<TransportMode, string> = {
  gang: 'on foot',
  cykel: 'by bike',
  kollektivtrafik: 'by public transport',
  bil: 'by car',
};

const transportPhrase = (modes: TransportMode[]) => joinOr(modes.map((m) => transportPhrases[m]));

// Shorter than the option chips inside a sentence, as Creative wrote them.
const allergens: Record<string, string> = {
  Gluten: 'gluten',
  Laktos: 'lactose',
  Mjölk: 'milk',
  Nötter: 'nuts (including peanuts)',
  Ägg: 'egg',
  Skaldjur: 'shellfish (including molluscs)',
};
const allergen = (allergy: string) => allergens[allergy] ?? allergy.toLowerCase();

const diets: Record<string, string> = {
  Vegetariskt: 'vegetarian',
  Veganskt: 'vegan',
  Glutenfritt: 'gluten-free',
  Laktosfritt: 'lactose-free',
};
const diet = (value: string) => diets[value] ?? value.toLowerCase();

export const en: Messages = {
  locale: 'en-GB',

  tabs: { Idag: 'Today', Skafferi: 'Pantry', Butiker: 'Shops', Recept: 'Recipes', Profil: 'Profile' },
  addItemTitle: 'Add item',
  recipeTitle: 'Recipe',

  shoppingListTitle: 'Shopping list',
  listEmpty: 'Your shopping list is empty. Open a recipe suggestion.',
  typeItem: 'Add an item …',
  add: 'Add',
  clearChecked: 'Clear ticked',
  removeItem: (name) => `Remove ${name}`,
  removed: (name) => `Removed ${name}`,
  undo: 'Undo',
  openList: (count) => `Open shopping list, ${items(count, 'item', 'items')} left`,
  showList: 'View list',
  ok: 'OK',
  browseRecipes: 'Browse recipes',
  counted: (word, amount) => (amount > 1 ? (englishPlurals[word] ?? word) : word),
  shoppingList: 'Shopping list',
  missingAdded: "We've added what you're missing to your shopping list.",
  addedToList: (count) => `${items(count, 'item', 'items')} added to your shopping list.`,
  addToList: 'Add to shopping list',

  noFitTitle: 'No recipes fit your allergies and diet',
  noFit: (restrictions) =>
    `We don't have a recipe that works with: ${restrictions}. You can change this in Profile.`,
  noSuggestions: 'No suggestions right now. Check your preferences in Profile.',
  total: (price) => `Total ${price}`,
  perPortion: '/portion',
  perPortionEstimate: '/portion (estimate)',
  travel: (minutes, modes) => `${minutes} min ${transportPhrase(modes)}`,
  expiringSoon: (count) => `${items(count, 'item expires', 'items expire')} soon`,
  missingAtHome: "You'll need:",
  missingItem: (name, amount, unit) => [amount, unit, name].filter(Boolean).join(' '),
  seeRecipe: 'See recipe',
  addToListShort: 'Add to list',

  pantrySorted: 'Sorted by expiry date',
  pantryEmpty: 'Your pantry is empty. Add your first item!',
  expired: 'Past its date',
  expiresToday: 'Expires today',
  daysLeft: (days) => `${items(days, 'day', 'days')} left`,
  categories: {
    mejeri: 'Dairy',
    kött: 'Meat & poultry',
    fisk: 'Fish & shellfish',
    grönsaker: 'Vegetables',
    frukt: 'Fruit & berries',
    skafferi: 'Cupboard',
    bröd: 'Bread',
    övrigt: 'Other',
  },
  units: {
    st: 'pcs', g: 'g', kg: 'kg', ml: 'ml', l: 'l', dl: 'dl', msk: 'tbsp', tsk: 'tsp', påse: 'bag', burk: 'tin', förp: 'pack',
  },

  camera: 'Camera',
  cameraDenied: 'Allow camera access to scan.',
  aimBarcode: 'Point the camera at the barcode on the pack',
  photographReceipt: 'Take a photo of your receipt (demo: not saved yet)',
  close: 'Close',
  scanBarcode: 'Scan barcode',
  snapReceipt: 'Snap receipt',
  name: 'Name',
  namePlaceholder: 'e.g. Milk 3%',
  amount: 'Amount',
  unit: 'Unit',
  category: 'Category',
  expiryDate: 'Expiry date',
  minusDay: '−1 day',
  plusDay: '+1 day',
  plusWeek: '+7 days',
  smartDefault: (category, days) => `Our guess for ${category.toLowerCase()}: ${items(days, 'day', 'days')}`,
  saving: 'Saving…',
  saveItem: 'Save item',
  unknownProduct: (barcode) => `Unknown product (${barcode}). Type what it is.`,
  dateIsSuggestion: 'The date is only a suggestion. The date on the package comes first.',
  unopenedOnly: (days) => `${days} days is for an unopened package.`,
  chooseCategoryForDate: 'Choose a category and we will suggest an expiry date.',
  noCategoryTitle: 'Category missing',
  noCategory: 'Choose a category. It decides the expiry date.',
  account: 'Account',
  logIn: 'Log in',
  logOut: 'Log out',
  loginIntro: 'Type your email address and we will send you a code. No password needed.',
  emailPlaceholder: 'you@example.com',
  sendCode: 'Send code',
  codeSentTo: (email) => `We have sent a code to ${email}. Type it here.`,
  codePlaceholder: 'Code',
  sendNewCode: 'Send a new code',
  changeEmail: 'Use another address',
  tryWithoutAccount: 'Try without an account',
  signedInAs: (email) => `Signed in as ${email}`,
  notSyncedYet: 'Your pantry, shopping list and settings are not saved to the account yet.',
  downloadData: 'Download my data',
  deleteAccount: 'Delete account',
  deleteExplanation:
    'This is erased from our server and cannot be brought back: your account (email address and name), your settings, pantry, shopping list, and your receipts and prices. What the app shows on this phone is not affected. Your email address stays with our login service, Supabase.',
  sendDeleteCode: 'Send a code to delete',
  confirmDelete: 'Delete the account for good',
  cancel: 'Cancel',
  authNetwork: 'No contact with the server. Check your connection and try again.',
  authServer: 'Something went wrong on our side. Try again shortly.',
  authRateLimited: 'Too many attempts. Wait a minute and try again.',
  authWrongCode: 'The code is wrong or has expired.',
  authInvalidEmail: 'Type a valid email address.',
  authSessionEnded: 'You have been logged out. Log in again.',
  authAccountGone: 'The account no longer exists.',
  authEmailTaken: 'That email address already belongs to another account.',
  authRecentLogin: 'Send a new code and try again.',
  nameMissingTitle: 'Name missing',
  nameMissing: 'Give the item a name.',
  badAmountTitle: 'Check the amount',
  badAmount: 'Enter an amount greater than 0.',

  step: (step, total) => `Step ${step} of ${total}`,
  welcome: 'Welcome to Dish Suggestion App',
  welcomeText: "Answer a few questions and we'll find the right dinner for you.",
  questions: [
    'Which cuisines do you like? (pick any)',
    "Anything you don't like? (optional)",
    'Do you have any allergies?',
    'Do you follow a particular diet?',
    'What can dinner cost per person?',
    'How many people are in your household?',
    'How do you get to the shop? (pick any)',
  ],
  budgetOption: (budget) => `${budget} kr / meal`,
  fewerPeople: 'Fewer people',
  morePeople: 'More people',
  people: (count) => items(count, 'person', 'people'),
  back: 'Back',
  next: 'Next',
  done: 'Done!',
  chooseCuisine: 'Pick at least one cuisine',
  chooseTransport: 'Pick at least one way to travel',

  choices: {
    Svenskt: 'Swedish', Italienskt: 'Italian', Asiatiskt: 'Asian', Mexikanskt: 'Mexican', Indiskt: 'Indian',
    Mellanöstern: 'Middle Eastern', Koriander: 'Coriander', Chili: 'Chilli', Fisk: 'Fish', Svamp: 'Mushrooms',
    Lök: 'Onion', Paprika: 'Peppers', Gluten: 'Gluten', Laktos: 'Lactose', Mjölk: 'Milk', Nötter: 'Nuts (incl. peanuts)',
    Ägg: 'Eggs', Skaldjur: 'Shellfish (incl. molluscs)', Vegetariskt: 'Vegetarian', Veganskt: 'Vegan',
    Glutenfritt: 'Gluten-free', Laktosfritt: 'Lactose-free', 'Inget särskilt': 'Nothing in particular',
  },
  difficulty: { lätt: 'easy', medel: 'medium', svår: 'hard' },
  allergyCheckFailed: 'We could not check your allergies and diet, so no recipes are shown.',
  tryAgain: 'Try again',
  allergyNote: 'We only check ingredient names. If you have an allergy, always read the label on the pack.',
  milkNote:
    'Lactose: lactose-free dairy is fine. Milk: no dairy at all, not even lactose-free. Choose Milk if you are allergic to milk protein.',
  contains: (allergy) => `Contains ${allergen(allergy)}`,
  mayContain: (allergy) => `May contain ${allergen(allergy)}`,
  notDiet: (value) => `Not ${diet(value)}`,
  maybeNotDiet: (value) => `May not be ${diet(value)}`,
  rennet: (cheese) => `${cheese} is made with animal rennet`,

  loading: 'Loading…',
  budgetPerMeal: 'Budget per meal',
  householdSize: 'Household size',
  transportHeading: 'Getting around (pick any)',
  theme: 'Theme',
  themes: { light: 'Light', dark: 'Dark', system: 'System' },
  systemLanguage: 'System',
  cuisines: 'Favourite cuisines',
  dislikes: 'Dislikes',
  allergies: 'Allergies',
  diet: 'Diet',
  saveFailed: 'The change could not be saved. Try again.',
  notSavedTitle: 'Not saved',

  sortedByTravel: (modes) =>
    `Sorted by travel time (${joinOr(modes.map((m) => transportPhrases[m].replace(/^by /, '')))})`,
  cheapestNow: 'Cheapest right now',
  transportModes: { gang: 'On foot', cykel: 'Bike', kollektivtrafik: 'Public transport', bil: 'Car' },
  allRecipes: 'All our recipes',
  recipeMeta: (minutes, difficulty, price) => `${minutes} min · ${difficulty} · ${price}/portion`,
  minutes: (minutes) => `${minutes} min`,
  portions: (count) => items(count, 'portion', 'portions'),
  ingredients: 'Ingredients',
  haveAtHome: 'Got it',
  method: 'Method',
  nutrition: 'Nutrition per portion',
  kcal: (kcal) => `${kcal} kcal`,
  protein: (grams) => `Protein ${grams} g`,
  carbs: (grams) => `Carbs ${grams} g`,
  fat: (grams) => `Fat ${grams} g`,
};
