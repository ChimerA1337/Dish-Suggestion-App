import {
  PantryItem,
  Preference,
  Product,
  Recipe,
  Store,
  TransportMode,
  User,
} from '../../models/types';
import { daysFromNow } from '../../utils';
import { RECIPE_TRANSLATIONS_EN } from './recipeTranslations';

// ---------------------------------------------------------------------------
// Butiker i Stockholm
// ---------------------------------------------------------------------------

export const STORES: Store[] = [
  {
    id: 'store-willys-sodermalm',
    chain: 'Willys',
    name: 'Willys Södermalm',
    address: 'Götgatan 100, 118 26 Stockholm',
    lat: 59.3142,
    lng: 18.0756,
    travelMinutes: { gang: 8, cykel: 4, kollektivtrafik: 10, bil: 6 } as Record<TransportMode, number>,
    cheapestNow: true,
  },
  {
    id: 'store-ica-maxi-nacka',
    chain: 'ICA',
    name: 'ICA Maxi Nacka',
    address: 'Skånegatan 1, 131 42 Nacka',
    lat: 59.3033,
    lng: 18.1089,
    travelMinutes: { gang: 22, cykel: 9, kollektivtrafik: 12, bil: 7 } as Record<TransportMode, number>,
    cheapestNow: false,
  },
  {
    id: 'store-hemkop-liljeholmen',
    chain: 'Hemköp',
    name: 'Hemköp Liljeholmen',
    address: 'Liljeholmsvägen 30, 117 63 Stockholm',
    lat: 59.3099,
    lng: 18.0236,
    travelMinutes: { gang: 14, cykel: 6, kollektivtrafik: 9, bil: 5 } as Record<TransportMode, number>,
    cheapestNow: false,
  },
  {
    id: 'store-coop-forum-nacka',
    chain: 'Coop',
    name: 'Coop Forum Nacka',
    address: 'Skånegatan 7, 131 42 Nacka',
    lat: 59.3045,
    lng: 18.1075,
    travelMinutes: { gang: 24, cykel: 10, kollektivtrafik: 13, bil: 8 } as Record<TransportMode, number>,
    cheapestNow: false,
  },
];

// ---------------------------------------------------------------------------
// Produkter med priser i SEK (urval per butik)
// ---------------------------------------------------------------------------

export const PRODUCTS: Product[] = [
  // Willys Södermalm (billigast just nu)
  { id: 'p-kottfars-willys', name: 'Köttfärs 12% 500 g', brand: 'Willys', priceSek: 44.9, unit: '500 g', category: 'kött', storeId: 'store-willys-sodermalm', barcode: '7310960123456' },
  { id: 'p-potatis-willys', name: 'Potatis 2 kg', brand: 'Willys', priceSek: 24.9, unit: '2 kg', category: 'grönsaker', storeId: 'store-willys-sodermalm', barcode: '7310960223456' },
  { id: 'p-mjolk-willys', name: 'Mjölk 3% 1 l', brand: 'Willys', priceSek: 13.9, unit: '1 l', category: 'mejeri', storeId: 'store-willys-sodermalm', barcode: '7310960323456' },
  { id: 'p-agg-willys', name: 'Ägg 15 st', brand: 'Willys', priceSek: 32.9, unit: '15 st', category: 'mejeri', storeId: 'store-willys-sodermalm', barcode: '7310960423456' },
  { id: 'p-gradde-willys', name: 'Vispgrädde 5 dl', brand: 'Willys', priceSek: 16.9, unit: '5 dl', category: 'mejeri', storeId: 'store-willys-sodermalm', barcode: '7310960523456' },
  { id: 'p-smor-willys', name: 'Smör 500 g', brand: 'Willys', priceSek: 49.9, unit: '500 g', category: 'mejeri', storeId: 'store-willys-sodermalm', barcode: '7310960623456' },
  { id: 'p-falukorv-willys', name: 'Falukorv 800 g', brand: 'Willys', priceSek: 39.9, unit: '800 g', category: 'kött', storeId: 'store-willys-sodermalm', barcode: '7310960723456' },
  { id: 'p-lax-willys', name: 'Laxfilé 400 g', brand: 'Willys', priceSek: 89.9, unit: '400 g', category: 'fisk', storeId: 'store-willys-sodermalm', barcode: '7310960823456' },
  { id: 'p-pasta-willys', name: 'Spaghetti 500 g', brand: 'Willys', priceSek: 12.9, unit: '500 g', category: 'skafferi', storeId: 'store-willys-sodermalm', barcode: '7310960923456' },
  { id: 'p-pannkaksmix-willys', name: 'Pannkaksmix 500 g', brand: 'Willys', priceSek: 22.9, unit: '500 g', category: 'skafferi', storeId: 'store-willys-sodermalm', barcode: '7310961023456' },
  { id: 'p-tacofars-willys', name: 'Tacoköttfärs 400 g', brand: 'Willys', priceSek: 54.9, unit: '400 g', category: 'kött', storeId: 'store-willys-sodermalm', barcode: '7310961123456' },
  { id: 'p-ost-willys', name: 'Ost 500 g', brand: 'Willys', priceSek: 45.9, unit: '500 g', category: 'mejeri', storeId: 'store-willys-sodermalm', barcode: '7310961223456' },
  { id: 'p-vitlok-willys', name: 'Vitlök 1 nät', brand: 'Willys', priceSek: 9.9, unit: '1 nät', category: 'grönsaker', storeId: 'store-willys-sodermalm', barcode: '7310961323456' },
  { id: 'p-olivolja-willys', name: 'Olivolja 500 ml', brand: 'Willys', priceSek: 49.9, unit: '500 ml', category: 'skafferi', storeId: 'store-willys-sodermalm', barcode: '7310961423456' },

  // ICA Maxi Nacka
  { id: 'p-kottfars-ica', name: 'Köttfärs nöt 12% 500 g', brand: 'ICA Basic', priceSek: 47.9, unit: '500 g', category: 'kött', storeId: 'store-ica-maxi-nacka', barcode: '7318690123456' },
  { id: 'p-potatis-ica', name: 'Potatis 2,5 kg', brand: 'ICA', priceSek: 27.9, unit: '2,5 kg', category: 'grönsaker', storeId: 'store-ica-maxi-nacka' },
  { id: 'p-lax-ica', name: 'Laxfilé 500 g', brand: 'ICA', priceSek: 99.0, unit: '500 g', category: 'fisk', storeId: 'store-ica-maxi-nacka' },
  { id: 'p-taco-ica', name: 'Tacokrydda 28 g', brand: 'Santa Maria', priceSek: 14.9, unit: '28 g', category: 'skafferi', storeId: 'store-ica-maxi-nacka' },
  { id: 'p-tortilla-ica', name: 'Tortillabröd 8 st', brand: 'ICA', priceSek: 24.9, unit: '8 st', category: 'bröd', storeId: 'store-ica-maxi-nacka' },
  { id: 'p-ost-ica', name: 'Riven ost 500 g', brand: 'ICA', priceSek: 52.9, unit: '500 g', category: 'mejeri', storeId: 'store-ica-maxi-nacka' },

  // Hemköp Liljeholmen
  { id: 'p-falukorv-hemkop', name: 'Falukorv 1 kg', brand: 'Scan', priceSek: 45.9, unit: '1 kg', category: 'kött', storeId: 'store-hemkop-liljeholmen', barcode: '7300510123456' },
  { id: 'p-gradde-hemkop', name: 'Vispgrädde 5 dl', brand: 'Arla', priceSek: 18.9, unit: '5 dl', category: 'mejeri', storeId: 'store-hemkop-liljeholmen' },
  { id: 'p-mjolk-hemkop', name: 'Mjölk 3% 1,5 l', brand: 'Arla', priceSek: 19.9, unit: '1,5 l', category: 'mejeri', storeId: 'store-hemkop-liljeholmen' },
  { id: 'p-pannkaksmix-hemkop', name: 'Pannkaksmix 1 kg', brand: 'Kungsörnen', priceSek: 29.9, unit: '1 kg', category: 'skafferi', storeId: 'store-hemkop-liljeholmen' },
  { id: 'p-sylt-hemkop', name: 'Lingonsylt 400 g', brand: 'Önos', priceSek: 24.9, unit: '400 g', category: 'skafferi', storeId: 'store-hemkop-liljeholmen' },

  // Coop Forum Nacka
  { id: 'p-kottfars-coop', name: 'Köttfärs 12% 600 g', brand: 'Coop', priceSek: 59.9, unit: '600 g', category: 'kött', storeId: 'store-coop-forum-nacka' },
  { id: 'p-lax-coop', name: 'Laxfilé 600 g', brand: 'Coop', priceSek: 119.0, unit: '600 g', category: 'fisk', storeId: 'store-coop-forum-nacka' },
  { id: 'p-pasta-coop', name: 'Penne 500 g', brand: 'Coop', priceSek: 14.9, unit: '500 g', category: 'skafferi', storeId: 'store-coop-forum-nacka' },
  { id: 'p-tomat-coop', name: 'Krossade tomater 400 g', brand: 'Coop', priceSek: 11.9, unit: '400 g', category: 'skafferi', storeId: 'store-coop-forum-nacka' },
  { id: 'p-tortilla-coop', name: 'Tortillabröd 8 st', brand: 'Coop', priceSek: 27.9, unit: '8 st', category: 'bröd', storeId: 'store-coop-forum-nacka' },
  { id: 'p-ost-coop', name: 'Riven ost 400 g', brand: 'Coop', priceSek: 47.9, unit: '400 g', category: 'mejeri', storeId: 'store-coop-forum-nacka' },
];

// ---------------------------------------------------------------------------
// Recept (svenska klassiker)
// ---------------------------------------------------------------------------

const SWEDISH_RECIPES: Recipe[] = [
  {
    id: 'r-kottbullar',
    title: 'Köttbullar med potatismos',
    description: 'Svensk husmanskost när den är som bäst. Servera med lingonsylt.',
    imageColor: '#8d5a2b',
    servings: 4,
    timeMinutes: 45,
    difficulty: 'medel',
    cuisines: ['Svenskt'],
    dietary: [],
    ingredients: [
      { name: 'Köttfärs', amount: 500, unit: 'g', estimatedPriceSek: 44.9 },
      { name: 'Potatis', amount: 1, unit: 'kg', estimatedPriceSek: 12.5 },
      { name: 'Mjölk', amount: 2, unit: 'dl', estimatedPriceSek: 2.8 },
      { name: 'Vispgrädde', amount: 2, unit: 'dl', estimatedPriceSek: 6.8 },
      { name: 'Ägg', amount: 1, unit: 'st', estimatedPriceSek: 2.2 },
      { name: 'Ströbröd', amount: 1, unit: 'dl', estimatedPriceSek: 4.0 },
      { name: 'Lök', amount: 1, unit: 'st', estimatedPriceSek: 3.0 },
      { name: 'Smör', amount: 50, unit: 'g', estimatedPriceSek: 5.0 },
      { name: 'Lingonsylt', amount: 2, unit: 'msk', estimatedPriceSek: 3.0 },
    ],
    instructions: [
      'Blanda köttfärs, ägg, ströbröd, riven lök, salt och peppar. Låt svälla 10 minuter.',
      'Forma små köttbullar och stek dem i smör tills de fått fin färg.',
      'Koka potatisen mjuk. Häll av vattnet och mosa med mjölk, grädde och smör. Smaka av med salt.',
      'Lägg köttbullarna i en ugnsform, häll över lite grädde och efterstek 10 minuter i 200 °C.',
      'Servera med potatismos och lingonsylt.',
    ],
    nutrition: { kcalPerServing: 620, proteinG: 28, carbsG: 48, fatG: 32 },
  },
  {
    id: 'r-falukorv',
    title: 'Falukorv i ugn med stuvad potatis',
    description: 'Enkel vardagsrätt som hela familjen gillar.',
    imageColor: '#c0392b',
    servings: 4,
    timeMinutes: 35,
    difficulty: 'lätt',
    cuisines: ['Svenskt'],
    dietary: [],
    ingredients: [
      { name: 'Falukorv', amount: 800, unit: 'g', estimatedPriceSek: 39.9 },
      { name: 'Potatis', amount: 1, unit: 'kg', estimatedPriceSek: 12.5 },
      { name: 'Mjölk', amount: 3, unit: 'dl', estimatedPriceSek: 4.2 },
      { name: 'Vetemjöl', amount: 2, unit: 'msk', estimatedPriceSek: 1.5 },
      { name: 'Smör', amount: 50, unit: 'g', estimatedPriceSek: 5.0 },
      { name: 'Ost', amount: 2, unit: 'dl riven', estimatedPriceSek: 9.2 },
      { name: 'Senap', amount: 1, unit: 'msk', estimatedPriceSek: 2.0 },
    ],
    instructions: [
      'Skär falukorven i skivor och lägg i en ugnsform.',
      'Stuva potatisen: koka potatisen i tärningar, häll av och rör ihop med mjölk, smör och vetemjöl.',
      'Toppa korven med riven ost och gratinera i 225 °C i ca 15 minuter.',
      'Servera med stuvad potatis och senap.',
    ],
    nutrition: { kcalPerServing: 580, proteinG: 24, carbsG: 42, fatG: 34 },
  },
  {
    id: 'r-lax-ugn',
    title: 'Lax i ugn med dill',
    description: 'Saftig lax med krämig dillsås och kokt potatis.',
    imageColor: '#e67e22',
    servings: 4,
    timeMinutes: 30,
    difficulty: 'lätt',
    cuisines: ['Svenskt'],
    dietary: ['glutenfritt'],
    ingredients: [
      { name: 'Laxfilé', amount: 600, unit: 'g', estimatedPriceSek: 89.9 },
      { name: 'Potatis', amount: 800, unit: 'g', estimatedPriceSek: 10.0 },
      { name: 'Vispgrädde', amount: 3, unit: 'dl', estimatedPriceSek: 10.2 },
      { name: 'Färsk dill', amount: 1, unit: 'knippe', estimatedPriceSek: 14.9 },
      { name: 'Citron', amount: 1, unit: 'st', estimatedPriceSek: 6.0 },
      { name: 'Smör', amount: 25, unit: 'g', estimatedPriceSek: 2.5 },
    ],
    instructions: [
      'Sätt ugnen på 200 °C. Lägg laxen i en smord form.',
      'Salta och peppra laxen. Pressa över citron.',
      'Grädda i mitten av ugnen i ca 15 minuter.',
      'Koka potatisen vid sidan av. Rör ihop grädde med hackad dill till en sås.',
      'Servera laxen med potatis, dillsås och citronklyftor.',
    ],
    nutrition: { kcalPerServing: 510, proteinG: 34, carbsG: 28, fatG: 26 },
  },
  {
    id: 'r-pasta-aglio',
    title: 'Pasta aglio e olio',
    description: 'Klassisk italiensk pasta med vitlök, olivolja och chili.',
    imageColor: '#2c3e50',
    servings: 2,
    timeMinutes: 20,
    difficulty: 'lätt',
    cuisines: ['Italienskt'],
    dietary: ['veganskt'],
    ingredients: [
      { name: 'Spaghetti', amount: 250, unit: 'g', estimatedPriceSek: 6.5 },
      { name: 'Vitlök', amount: 4, unit: 'klyftor', estimatedPriceSek: 5.0 },
      { name: 'Olivolja', amount: 1, unit: 'dl', estimatedPriceSek: 10.0 },
      { name: 'Chili', amount: 1, unit: 'st', estimatedPriceSek: 4.0 },
      { name: 'Persilja', amount: 1, unit: 'knippe', estimatedPriceSek: 9.9 },
    ],
    instructions: [
      'Koka spaghettin enligt anvisningen på paketet. Spara 1 dl kokvatten.',
      'Skiva vitlöken tunt och fräs den försiktigt i olivolja tillsammans med chilin.',
      'Blanda ner pastan i pannan med vitlöksoljan och lite kokvatten.',
      'Toppa med hackad persilja. Servera direkt.',
    ],
    nutrition: { kcalPerServing: 560, proteinG: 16, carbsG: 72, fatG: 22 },
  },
  {
    id: 'r-pannkakor',
    title: 'Pannkakor med lingonsylt',
    description: 'Tunna, frasiga pannkakor — perfekt till middag eller mellanmål.',
    imageColor: '#f1c40f',
    servings: 4,
    timeMinutes: 30,
    difficulty: 'lätt',
    cuisines: ['Svenskt'],
    dietary: ['vegetariskt'],
    ingredients: [
      { name: 'Pannkaksmix', amount: 5, unit: 'dl', estimatedPriceSek: 11.5 },
      { name: 'Mjölk', amount: 6, unit: 'dl', estimatedPriceSek: 8.4 },
      { name: 'Ägg', amount: 3, unit: 'st', estimatedPriceSek: 6.6 },
      { name: 'Smör', amount: 50, unit: 'g', estimatedPriceSek: 5.0 },
      { name: 'Lingonsylt', amount: 3, unit: 'msk', estimatedPriceSek: 4.5 },
      { name: 'Socker', amount: 1, unit: 'tsk', estimatedPriceSek: 1.0 },
    ],
    instructions: [
      'Vispa ihop mjölk, ägg och pannkaksmix till en slät smet. Låt svälla 10 minuter.',
      'Smält smör i en stekpanna och stek tunna pannkakor på medelvärme.',
      'Servera med lingonsylt och lite socker.',
    ],
    nutrition: { kcalPerServing: 480, proteinG: 15, carbsG: 58, fatG: 18 },
  },
  {
    id: 'r-tacogratang',
    title: 'Tacogratäng',
    description: 'Krämig gratäng med tacokrydda, nachochips och ost.',
    imageColor: '#27ae60',
    servings: 4,
    timeMinutes: 40,
    difficulty: 'medel',
    cuisines: ['Mexikanskt'],
    dietary: [],
    ingredients: [
      { name: 'Tacoköttfärs', amount: 400, unit: 'g', estimatedPriceSek: 54.9 },
      { name: 'Tacokrydda', amount: 1, unit: 'påse', estimatedPriceSek: 14.9 },
      { name: 'Krossade tomater', amount: 400, unit: 'g', estimatedPriceSek: 11.9 },
      { name: 'Majs', amount: 1, unit: 'burk', estimatedPriceSek: 12.9 },
      { name: 'Tortillabröd', amount: 4, unit: 'st', estimatedPriceSek: 12.5 },
      { name: 'Riven ost', amount: 3, unit: 'dl', estimatedPriceSek: 14.4 },
      { name: 'Nachochips', amount: 1, unit: 'påse', estimatedPriceSek: 24.9 },
      { name: 'Vispgrädde', amount: 2, unit: 'dl', estimatedPriceSek: 6.8 },
    ],
    instructions: [
      'Bryn köttfärsen och tillsätt tacokrydda och krossade tomater. Låt puttra 10 minuter.',
      'Blanda ner majs och grädde. Smaka av med salt och peppar.',
      'Varva sås och tortillabröd i en ugnsform. Toppa med riven ost och krossade nachochips.',
      'Gratinera i 200 °C i ca 20 minuter tills osten fått färg.',
    ],
    nutrition: { kcalPerServing: 640, proteinG: 26, carbsG: 55, fatG: 36 },
  },
  {
    id: 'r-fiskgratang',
    title: 'Fiskgratäng med potatismos',
    description: 'Mild fiskgratäng med purjolök och ostsås.',
    imageColor: '#16a085',
    servings: 4,
    timeMinutes: 45,
    difficulty: 'medel',
    cuisines: ['Svenskt'],
    dietary: [],
    ingredients: [
      { name: 'Torskfilé', amount: 600, unit: 'g', estimatedPriceSek: 79.9 },
      { name: 'Potatis', amount: 1, unit: 'kg', estimatedPriceSek: 12.5 },
      { name: 'Purjolök', amount: 1, unit: 'st', estimatedPriceSek: 12.9 },
      { name: 'Vispgrädde', amount: 3, unit: 'dl', estimatedPriceSek: 10.2 },
      { name: 'Mjölk', amount: 2, unit: 'dl', estimatedPriceSek: 2.8 },
      { name: 'Riven ost', amount: 2, unit: 'dl', estimatedPriceSek: 9.2 },
      { name: 'Smör', amount: 50, unit: 'g', estimatedPriceSek: 5.0 },
      { name: 'Dill', amount: 1, unit: 'knippe', estimatedPriceSek: 14.9 },
    ],
    instructions: [
      'Koka potatisen och gör ett mos med mjölk och smör.',
      'Lägg torsken i en smord form. Salta och peppra.',
      'Fräs purjolöken mjuk och fördela över fisken. Häll över grädde och toppa med ost.',
      'Gratinera i 200 °C i ca 20 minuter. Garnera med dill. Servera med moset.',
    ],
    nutrition: { kcalPerServing: 490, proteinG: 32, carbsG: 38, fatG: 22 },
  },
];

export const RECIPES: Recipe[] = SWEDISH_RECIPES.map((recipe) => ({
  ...recipe,
  translations: { en: RECIPE_TRANSLATIONS_EN[recipe.id] },
}));

// ---------------------------------------------------------------------------
// Demo-skafferi (ett datum sätts till i morgon relativt "nu")
// ---------------------------------------------------------------------------

export const DEMO_PANTRY: PantryItem[] = [
  { id: 'pan-1', name: 'Mjölk 3%', nameEn: 'Milk 3%', quantity: 1, unit: 'l', category: 'mejeri', expiresAt: daysFromNow(1), addedAt: daysFromNow(-3) },
  { id: 'pan-2', name: 'Ägg', nameEn: 'Eggs', quantity: 6, unit: 'st', category: 'mejeri', expiresAt: daysFromNow(6), addedAt: daysFromNow(-5) },
  { id: 'pan-3', name: 'Potatis', nameEn: 'Potatoes', quantity: 1.5, unit: 'kg', category: 'grönsaker', expiresAt: daysFromNow(10), addedAt: daysFromNow(-2) },
  { id: 'pan-4', name: 'Lök', nameEn: 'Onions', quantity: 3, unit: 'st', category: 'grönsaker', expiresAt: daysFromNow(8), addedAt: daysFromNow(-2) },
  { id: 'pan-5', name: 'Vispgrädde', nameEn: 'Whipping cream', quantity: 2, unit: 'dl', category: 'mejeri', expiresAt: daysFromNow(3), addedAt: daysFromNow(-1) },
  { id: 'pan-6', name: 'Köttfärs', nameEn: 'Mince', quantity: 400, unit: 'g', category: 'kött', expiresAt: daysFromNow(2), addedAt: daysFromNow(-1) },
  { id: 'pan-7', name: 'Olivolja', nameEn: 'Olive oil', quantity: 300, unit: 'ml', category: 'skafferi', expiresAt: daysFromNow(180), addedAt: daysFromNow(-30) },
  { id: 'pan-8', name: 'Spaghetti', nameEn: 'Spaghetti', quantity: 500, unit: 'g', category: 'skafferi', expiresAt: daysFromNow(365), addedAt: daysFromNow(-10) },
  { id: 'pan-9', name: 'Äpplen', nameEn: 'Apples', quantity: 4, unit: 'st', category: 'frukt', expiresAt: daysFromNow(4), addedAt: daysFromNow(-1) },
  { id: 'pan-10', name: 'Falukorv', nameEn: 'Falukorv', quantity: 300, unit: 'g', category: 'kött', expiresAt: daysFromNow(12), addedAt: daysFromNow(-4) },
];

export const DEMO_USER: User = {
  id: 'user-demo',
  name: 'Demo',
  householdSize: 2,
  transportModes: ['kollektivtrafik'],
  location: { address: 'Södermalm, Stockholm', lat: 59.3142, lng: 18.0756 },
  createdAt: daysFromNow(-30),
};

export const DEMO_PREFERENCES: Preference = {
  cuisines: ['Svenskt', 'Italienskt'],
  dislikes: ['Koriander'],
  allergies: [],
  dietary: [],
  budgetPerMealSek: 75,
};
