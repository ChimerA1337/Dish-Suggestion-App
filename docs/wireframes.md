# Wireframes (low-fi) — Dish Suggestion App (Sverige)

Alla etiketter på svenska (sv-SE), alla priser i SEK. Färdsätt visas som restid, inte bara km. Low-fi ASCII — layout, inte grafik.

---

## 1. OnboardingQuiz

```
+------------------------------------------+
|  <  Steg 3 av 6                    Hoppa   |
|  [====------]  progress                      |
|                                          |
|  Vad gillar du?  (flera val möjliga)      |
|                                          |
|  [x] Svenskt      [ ] Italienskt          |
|  [ ] Asiatiskt    [x] Mexikanskt          |
|  [ ] Mellanöstern [ ] Indiskt            |
  [ ] Annat: ____________                 |
|                                          |
|  [< Tillbaka]          [Nästa >]         |
+------------------------------------------+
```

Variationer: allergier (hårt krav), kosthållning, hushållsstorlek, budget per måltid (25–40/40–60/60–90/90+ kr), budget per vecka (SEK), hemadress (autocomplete), färdsätt (Gång/Cykel/Bil/Kollektivtrafik).

---

## 2. SuggestionFeed ("Idag")

```
+------------------------------------------+
|  Idag — tis 14 okt          [Profil-ikon] |
|  3 förslag inom din budget               |
|  [Använd det som går ut] [<-60 kr] [Veg] |
+------------------------------------------+
| +--------------------------------------+ |
| | [bild]  Köttbullar med potatismos    | |
| | 3 av 6 ingredienser hemma            | |
| | 42 kr/portion                       | |
| | ICA Nära · 6 min promenad             | |
| | [!] Använder ägg som går ut imorgon   | |
| | [Visa recept]              [Spara ♡]  | |
| +--------------------------------------+ |
| +--------------------------------------+ |
| | [bild]  Falukorv i ugn med rotfrukter| |
| | 5 av 7 ingredienser hemma            | |
| | 35 kr/portion · Coop · 4 min cykel   | |
| | [Visa recept]              [Spara ♡]  | |
| +--------------------------------------+ |
+------------------------------------------+
| [Idag] [Skafferi!] [Butiker] [Recept] [Profil] |
+------------------------------------------+
   (! = badge: 3 varor går ut inom 2 dagar)
```

---

## 3. SuggestionCard (detaljerad vy)

```
+------------------------------------------+
|  Köttbullar med potatismos               |
|  25 min · Lätt · 4 portioner        [♡]   |
|  42 kr/portion                           |
+------------------------------------------+
|  Ingredienser:                           |
|  [✓] Nötfärs 500 g        (hemma)       |
|  [✓] Potatis 1 kg        (hemma)        |
|  [✓] Ägg 6 st            (hemma, går ut |
|                          imorgon!)       |
|  [ ] Gräddsås (färdig)   28 kr           |
|  [ ] Lingonsylt           22 kr          |
|                                          |
|  Köp hos: ICA Nära — 6 min promenad      |
|  (totalt 50 kr · 4 min cykel hos Coop)   |
|                                          |
|  [Lägg till i inköpslista]  [Börja laga] |
+------------------------------------------+
```

---

## 4. RecipeDetail

```
+------------------------------------------+
|  [<] Recept        Köttbullar i ugn      |
|  [storfoto]                              |
|  35 min · Medel · [4 portioner ▾]        |
|  38 kr/portion · Totalt 152 kr           |
+------------------------------------------+
|  Du har hemma (3):                       |
|   ✓ Falukorv  [!] går ut om 2 dagar      |
|   ✓ Potatis                              |
|   ✓ Morötter                             |
|  Måste köpas (2):                        |
|   ☐ Gräddsås  28 kr  (ICA Nära, 6 min)   |
|   ☐ Purjolök   12 kr  (ICA Nära, 6 min)  |
|                                          |
|  Restid: 6 min promenad (8 min cykel)     |
|                                          |
|  [Lägg till i inköpslista]               |
|  [Börja laga — steg för steg]            |
+------------------------------------------+
```

---

## 5. PantryList ("Skafferi")

```
+------------------------------------------+
|  Skafferi              [+] [📷] [⌗]     |
|  Sök vara...          Filter: [Alla ▾]    |
+------------------------------------------+
|  GÅR UT SNART                            |
|  Ägg 6 st        Utgår: imorgon   [röd]  |
|  Mjölk 1 L       Utgår: om 2 dgr   [röd]  |
|  Spenat 150 g    Utgår: om 2 dgr   [röd]  |
|  INOM EN VECKA                           |
|  Filmjölk       Utgår: om 5 dgr   [gul]  |
|  Morötter        Utgår: om 6 dgr   [gul]  |
|  LÄNGRE KVARR                            |
|  Potatis 1 kg    Utgår: om 3 mån   [grön]|
|  Pasta 500 g     Utgår: om 1 år    [grön]|
+------------------------------------------+
| [Idag] [Skafferi] [Butiker] [Recept] [Profil] |
+------------------------------------------+
```

---

## 6. AddPantryItem

```
+------------------------------------------+
|  [<] Lägg till vara                      |
|                                          |
|  [ Skanna streckkod ]  [ Fota kvitto ]   |
|                                          |
|  ─── eller manuellt ───                  |
|  Namn:      [ Mjölk ____________ ]       |
|  Mängd:     [ 1 ]  Enhet: [L ▾]         |
|  Kategori:  [Mejeri ▾]                   |
|  Utgångsdatum: [2025-10-21]  (förslag:   |
|                 7 dagar öppnad)          |
|                                          |
|  [Spara vara]                            |
+------------------------------------------+
```

Förifyllda datum per kategori: mjölk öppnad 7 d, fil 10 d, ägg 28 d, grädde öppnad 5 d, kyckling 2 d, nötfärs 2 d, fryst 3 mån, bröd 5 d, grönsaker 5–14 d, skafferi 12 mån.

---

## 7. ExpiryAlert (banner/push)

```
+------------------------------------------+
|  ⚠ 3 varor går ut inom 2 dagar:          |
|  ägg (imorgon), mjölk (2 dgr), spenat   |
|  [Se förslag som använder dem]  [Stäng]  |
+------------------------------------------+
```

---

## 8. StoreList ("Butiker")

```
+------------------------------------------+
|  Butiker nära dig        Sortera: [Restid▾]|
|  Färdsätt: Cykel          [karta ▲]      |
+------------------------------------------+
|  ICA Nära, Storgatan     4 min cykel    |
|  (0,6 km) · Öppet till 22 · 5 varor i lager |
|  ─────────────────────────────────────   |
|  Coop Konsum             7 min cykel    |
|  (1,1 km) · Öppet till 21 · 3 varor i lager |
|  ─────────────────────────────────────   |
|  Hemköp                  12 min cykel   |
|  (1,8 km) · Öppet till 22 · 2 varor        |
|  ─────────────────────────────────────   |
|  Willys                  15 min bil      |
|  (4,2 km) · Billigast totalt: 38 kr       |
+------------------------------------------+
| [Idag] [Skafferi] [Butiker] [Recept] [Profil] |
+------------------------------------------+
```

---

## 9. ShoppingList ("Inköpslista")

```
+------------------------------------------+
|  Inköpslista — ICA Nära (6 min promenad) |
+------------------------------------------+
|  Från: Köttbullar m. potatismos          |
|  [ ] Gräddsås (färdig)      28 kr        |
|  [ ] Lingonsylt             22 kr        |
|  Från: Pyttipanna                        |
|  [x] Bacon 250 g           34 kr  (köpt)|
|  [ ] Ägg 6 st (ersättare)   25 kr        |
|                                          |
|  Totalt: 109 kr (varav kvar: 75 kr)      |
+------------------------------------------+
|  [Klart — lägg till i skafferiet]        |
+------------------------------------------+
```

---

## 10. Profile/Budget ("Profil")

```
+------------------------------------------+
|  Profil                                  |
|  Hem: Storgatan 12, Stockholm             |
|  Färdsätt: [Gång ▾]  Hushåll: 2 pers     |
|  Budget: 50 kr/måltid · 1 800 kr/vecka   |
|  Allergier: nötter, skaldjur             |
|  Notiser: varna [2 dagar] innan utgång  |
|                                          |
|  Vecka 42 — budgetöversikt (SEK):        |
|   Veckobudget  1800 kr  ████████████████ |
|   Planerat     1240 kr  ██████████░░░░░░ |
|   Snitt/måltid  47 kr                    |
|                                          |
|  Senast lagat:                           |
|   ★★★★☆ Köttbullar · skulle äta igen: Ja |
|   ★★★☆☆ Falukorv   · skulle äta igen: Kanske|
+------------------------------------------+
| [Idag] [Skafferi] [Butiker] [Recept] [Profil] |
+------------------------------------------+
```

---

## 11. PostMealRating ("Hur gick det?")

```
+------------------------------------------+
|  Måltid klar!                            |
|  Hur gott var det?                       |
|   ☆ ☆ ☆ ☆ ☆   (1–5)                      |
|                                          |
|  Skulle du äta det igen?                 |
|   [ Ja ]  [ Kanske ]  [ Nej ]            |
|                                          |
|  För dyrt? [ Ja / Nej ]  Kommentar: ____  |
|                                          |
|  [Skicka betyg]                          |
+------------------------------------------+
```
