import {
  PantryItem,
  Preference,
  Product,
  Store,
  TransportMode,
  User,
} from '../../models/types';
import { daysFromNow } from '../../utils';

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

export { RECIPES } from './recipes';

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
