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
  noSuggestions: 'No suggestions right now. Check your choices in Profile, or add more items to your pantry.',
  approx: (price) => `approx. ${price}`,
  total: (price) => `Total ${price}`,
  perPortion: '/portion',
  perPortionEstimate: '/portion',
  travel: (minutes, modes) => `${minutes} min ${transportPhrase(modes)}`,
  expiringSoon: (count) => `${items(count, 'item expires', 'items expire')} soon`,
  missingAtHome: "You'll need:",
  missingItem: (name, amount, unit) => [amount, unit, name].filter(Boolean).join(' '),
  seeRecipe: 'See recipe',
  addToListShort: 'Add to list',

  pantrySorted: 'The nearest date is at the top',
  pantryEmpty: "Your pantry is empty. Add what you have at home and we'll suggest recipes for it.",
  expired: 'Date has passed',
  expiresToday: 'Date is today',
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
  photographReceipt: "Demo: the receipt isn't saved or read yet.",
  close: 'Close',
  scanBarcode: 'Scan barcode',
  snapReceipt: 'Snap receipt',
  name: 'Name',
  namePlaceholder: 'e.g. Milk 3%',
  amount: 'Amount',
  unit: 'Unit',
  category: 'Category',
  expiryDate: 'Date on the packaging',
  expiryDateHelp:
    "Enter the date printed on the packaging. If it says best before, the food is often fine after the date: look, smell and taste. If it says use by, don't eat the food after the date. Store it as the packaging says.",
  expiredHint:
    "The date has passed. If it says best before, the food is often fine: look, smell and taste. If it says use by, don't eat it.",
  minusDay: '−1 day',
  plusDay: '+1 day',
  plusWeek: '+7 days',
  smartDefault: (category, days) => `We guess ${items(days, 'day', 'days')} for ${category.toLowerCase()}`,
  saving: 'Saving…',
  saveItem: 'Save item',
  unknownProduct: (barcode) => `Unknown product (${barcode}). Type what it is.`,
  changeDate: 'Choose a date',
  dateDone: 'Done',
  datePassed: 'The date has passed.',
  categorySuggested: 'The category is suggested from the name. Pick another if it is wrong.',
  moveToPantry: 'Move to the pantry',
  reviewPantryIntro: 'The dates are guesses. Change them to the date on the packaging when you have it. Choose a category where one is missing.',
  pantryChooseCategory: 'Choose a category to get a suggested date',
  suggestedDate: (date) => `Suggested date: ${date}`,
  saveToPantry: (count) => `Put ${count} ${count === 1 ? 'item' : 'items'} in the pantry`,
  saveFailedTitle: 'Could not save',
  dateFollowedCategory: 'The date changed because the category changed.',
  increase: 'Increase',
  decrease: 'Decrease',
  warningWord: 'Warning',
  dateFarAhead: 'That is a long time ahead for fresh meat or fish. Check the date on the package.',
  storageReadOnly: 'The phone could not read what was saved, so changes are not saved right now.',
  storageWriteFailing: 'Changes may not be saved on the phone right now.',
  pantrySaveFailed: 'Not everything could be saved. What was not saved is still on the list.',
  gotIt: 'Got it',
  tipToday:
    "How it works: add what you have at home under Pantry and we'll suggest dinners. Open a recipe and put what you're missing on your shopping list.",
  tipPantry:
    'Tip: scan the barcode or type the item. The date we suggest is only a guess, so check the packaging.',
  tipStores:
    'Shops are listed by how quickly you can get there. Prices are approximate and show a date when we have one.',
  tipRecipes:
    "Recipes that don't fit your allergies or diet are marked. Tap a recipe to see the ingredients.",
  tipList: "Tap an item once it's in your basket.",
  tipProfile: 'Your allergies and diet decide which recipes you see. You can change them at any time.',
  todayPantryEmpty:
    'Your pantry is empty, so these suggestions are general. Add what you have at home for suggestions that fit you.',
  storesEmpty: 'We have no shops to show right now. Pull down to try again.',
  recipesEmpty: 'No recipes to show right now.',
  dateIsSuggestion:
    "We've guessed a date. Change it to the date on the packaging when you have it, and always follow the storage advice on the packaging.",
  unopenedOnly: (days) => `Our guess of ${days} days is for an unopened pack.`,
  chooseCategoryForDate: 'Choose a category and we will suggest an expiry date.',
  noCategoryTitle: 'Category missing',
  noCategory: 'Choose a category. It decides the expiry date.',
  account: 'Account',
  logIn: 'Log in',
  logOut: 'Log out',
  logOutRemoves:
    "You'll be logged out on this phone. Your pantry, shopping list and choices, including allergies and diet, will be removed here, and you'll answer the questions again. They aren't saved to your account, so you can't get them back. Your account and email address stay.",
  loginIntro: 'Type your email address and we will send you a code. No password needed.',
  emailPlaceholder: 'you@example.com',
  sendCode: 'Send code',
  codeSentTo: (email) => `We have sent a code to ${email}. Type it here.`,
  codePlaceholder: 'Code',
  sendNewCode: 'Send a new code',
  changeEmail: 'Use another address',
  tryWithoutAccount: 'Try without an account',
  signedInAs: (email) => `Signed in as ${email}`,
  notSyncedYet: "What you add is saved on this phone, but not to your account yet.",
  downloadData: 'Download my data',
  deleteAccount: 'Delete account',
  deleteExplanation:
    "This is erased from our server and can't be undone: your account (email address and name), your settings and choices (including allergies, diet and your home location if you gave one), your pantry, shopping lists, saved suggestions, and the prices you entered or got from receipts, plus products only your receipts gave us. Your household is erased if nobody else is in it. What is in the app on this phone is removed too. It is deleted from our database at once, and any copies in backups are gone within 7 days. Your email address stays with Supabase, which handles login. If you log in again with the same address, you get a new, empty account.",
  sendDeleteCode: 'Send a code to delete',
  confirmDelete: 'Delete my account permanently',
  cancel: 'Cancel',
  authNetwork: 'No contact with the server. Check your connection and try again.',
  authServer: 'Something went wrong on our side. Try again shortly.',
  authRateLimited: 'Too many attempts. Wait a minute and try again.',
  authWrongCode: 'The code is wrong or has expired.',
  authInvalidEmail: 'Type a valid email address.',
  authSessionEnded: 'You have been logged out. What was on this phone has been removed. Log in again.',
  authAccountGone: 'The account no longer exists. What was on this phone has been removed.',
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
  budgetOption: (budget) => `${budget} kr per portion`,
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
    Lök: 'Onion', Paprika: 'Peppers', Gluten: 'Gluten', Laktos: 'Lactose', Mjölk: 'Milk', Nötter: 'Nuts, including peanuts',
    Ägg: 'Eggs', Skaldjur: 'Shellfish, including molluscs', Vegetariskt: 'Vegetarian', Veganskt: 'Vegan',
    Glutenfritt: 'Gluten-free', Laktosfritt: 'Lactose-free', 'Inget särskilt': 'Nothing in particular',
  },
  difficulty: { lätt: 'easy', medel: 'medium', svår: 'hard' },
  allergyCheckFailed: 'We could not check your allergies and diet, so no recipes are shown.',
  tryAgain: 'Try again',
  allergyNote:
    "We only check what the ingredients are called in the recipe. We can't see what a particular product contains, or traces. Always read the ingredients list on the packaging.",
  milkNote:
    'Lactose: recipes with lactose-free dairy are shown. Milk: recipes with any dairy are never shown, not even lactose-free. If you have a milk protein allergy, choose Milk.',
  contains: (allergy) => `Contains ${allergen(allergy)}`,
  mayContain: (allergy) => `May contain ${allergen(allergy)}`,
  notDiet: (value) => `Not ${diet(value)}`,
  maybeNotDiet: (value) => `May not be ${diet(value)}`,
  rennet: (cheese) => `${cheese} is made with animal rennet`,

  loading: 'Loading…',
  budgetPerMeal: 'Budget per portion',
  householdSize: 'Household size',
  transportHeading: 'Getting around (pick any)',
  theme: 'Theme',
  themes: { light: 'Light', dark: 'Dark', system: 'Same as phone' },
  systemLanguage: 'Same as phone',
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
