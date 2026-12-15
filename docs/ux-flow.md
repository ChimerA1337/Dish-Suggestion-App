# UX-flöde — Dish Suggestion App (Sverige)

Detta dokument beskriver hela användarflödet skärm för skärm, inklusive beslutspunkter och tom-/fel-lägen. UI-strängar är på svenska (sv-SE), alla priser i SEK, butiker begränsade till ICA, Hemköp, Coop, Willys (+ Lidl som bonus).

Designprinciper:
- Sverige först: SEK överallt, svenska kedjor och rätter (köttbullar, falukorv, pyttipanna).
- Tillgänglighet = restid med användarens färdsätt, inte bara avstånd i km.
- Utgångsdatum är killer-funktionen: "använd snart" ska synas tydligt överallt.
- Budgettransparens: kostnad per portion alltid synlig.

---

## 1. Onboarding (första uppstarten, 6–8 steg)

### 1.1 Välkomstskärm
- Logotyp, kort pitch: "Vad ska du äta idag? Vi föreslår rätter utifrån vad du har hemma, vad du gillar och vad som finns i närheten."
- Knapp: "Kom igång". Sekundärt: "Jag har redan ett konto" (inloggning).
- Tom-läge: om appen saknar behörighet till plats — förklara varför och erbjud "Fortsätt utan plats" (förslag begränsas då till recept utan butik).

### 1.2 Plats & färdsätt
- Fråga: "Var bor du?" — adressfält med autocomplete via OpenStreetMap/Nominatim (Sverige). Sparas som hemmaadress.
- Fråga: "Hur tar du dig vanligtvis till butiken?" — val: Gång / Cykel / Bil / Kollektivtrafik. (Påverkar restid på butikskort.)
- Beslutspunkt: "Tillåt platsåtkomst?" — Ja (rekommenderas) / Endast när appen används / Nej.
- Fel-läge: ingen träff på adress → fritext + karta att peka ut. Ingen GPS → butiker sorteras bort, förslag utan inköp visas.

### 1.3 Smakquiz ("Vad gillar du?")
- Flerval, stegvis (3–5 frågor per skärm):
  1. Favoritkök: Svenskt, Italienskt, Asiatiskt, Mellanöstern, Mexikanskt, Indiskt, Annat.
  2. Det här äter jag helst inte: fritext + förslag (koriander, nötter, laktos, gluten, skaldjur, stark mat).
  3. Allergier (hårt krav, filtrerar alltid bort): nötter, ägg, mjölk, gluten, soja, fisk, skaldjur, annat.
  4. Kosthållning: Allätare, Vegetariskt, Veganskt, Fisk (pesquetar), LCHF, Annat.
  5. Hushållsstorlek: antal personer (1–8+), påverkar portionsberäkning och budget.
- Allergival sparas som hård begränsning i profilen och kan inte åsidosättas av förslag.

### 1.4 Budget (SEK)
- "Budget per måltid" — reglage eller val: 25–40 kr / 40–60 kr / 60–90 kr / 90+ kr per portion.
- "Budget per vecka" — fält i SEK (förslag: standard 600–1200 kr/vecka beroende på hushållsstorlek).
- Förklaring: "Vi använder detta för att filtrera bort förslag som spränger din budget."

### 1.5 Skafferi — första inventeringen
- Erbjud tre vägar in (se avsnitt 4): streckkodsskanning, kvittofoto, manuellt.
- Det går att hoppa över ("Fyll på senare") — då visas bara receptförslag utan "vad du har hemma".
- Tom-läge: "Ditt skafferi är tomt — lägg till varor eller skanna ett kvitto."

### 1.6 Klart
- Sammanfattning: hemadress, färdsätt, budget, allergier.
- Knapp: "Visa dagens förslag" → går till fliken **Idag**.

---

## 2. Huvudnavigation (bottom tabs)

| Flik | Innehåll |
|---|---|
| **Idag** | Förslagsflöde (dagens rätter) |
| **Skafferi** | Pantry-lista med utgångsdatum |
| **Butiker** | Närbutiker med restid per färdsätt |
| **Recept** | Receptbibliotek (alla rätter, filtrerbart) |
| **Profil** | Inställningar, budgetöversikt, betygshistorik |

Badge på **Skafferi**-fliken när varor går ut inom 2 dagar: "3 varor går ut snart".

---

## 3. Idag — förslagsflödet

### 3.1 Förslagsfeed
- Rubrik: "Idag — tisdag 14 oktober" + underrubrik "3 förslag inom din budget".
- Kort per förslag (se SuggestionCard nedan), sorterade: 1) använder varor som går ut snart, 2) inom budget, 3) kort restid till butik.
- Filterchippar överst: "Använder det som går ut", "Under X kr/portion", "Vegetariskt", "< 15 min till butik".
- Pull-to-refresh hämtar nya förslag (matchningsmotorn körs om).
- Tom-läge: "Inga förslag just nu — testa att höja budgeten eller lägg till fler skafferivaror."
- Fel-läge: butiksdata otillgänglig → "Kunde inte hämta butikslager — visar förslag utan inköpslista." + "Försök igen".

### 3.2 SuggestionCard (i feedet)
Visar per förslag:
- Rättens namn + bild, t.ex. "Köttbullar med potatismos".
- "3 av 6 ingredienser har du hemma".
- Kostnad per portion i SEK: "42 kr/portion" (alltid synlig).
- Vald butik + restid med ditt färdsätt: "ICA Nära, 6 min promenad" (inte bara km).
- Badge: "Använder ägg som går ut imorgon" (röd/amber).
- Knappar: "Visa recept" (primär), "Spara" (bokmärke).

### 3.3 RecipeDetail ( efter tryck på kort)
- Stor bild, namn, total tid, svårighet, portioner (justerbart antal).
- Ingredienslista uppdelad: "Har du hemma" (grön bock) / " måste köpas" (med pris per vara).
- Saknade ingredienser länkade till vald butik med totalt inköpspris i SEK.
- Butiksväljare: lista närbutiker sorterade efter restid för ditt färdsätt, med prisjämförelse om samma vara skiljer sig.
- Summering: "Total kostnad: 168 kr för 4 portioner (42 kr/portion)" + "Restid: 6 min promenad".
- Badges: "Använd innan utgångsdatum: ägg (imorgon), grädde (3 dagar)".
- Knappar: "Lägg till i inköpslista", "Börja laga" (startar steg-för-steg-läge), "Spara recept".
- Fel-läge: vara slut i vald butik → förslag på nästa butik med samma vara + restid.

### 3.4 Steg-för-steg-läge ("Börja laga")
- Stegvis instruktioner, bocka av steg.
- Påminnelse om varor med kort datum: "Kom ihåg: använd äggen idag."
- Avsluta med betygsskärm (se 6).

---

## 4. Skafferi (pantry)

### 4.1 PantryList
- Lista grupperad/sorterad efter utgångsdatum (närmast först).
- Per vara: namn, mängd + enhet, utgångsdatum, kategori.
- Färgkod: röd "går ut idag/imorgon", gul "inom 7 dagar", grön "längre kvar".
- Sökfält + filter per kategori (mejeri, grönt, kött/fisk, skafferi, frys, övrigt).
- Tom-läge: "Ditt skafferi är tomt" + knappar "Skanna streckkod", "Fota kvitto", "Lägg till manuellt".
- Fel-läge: skanning misslyckas → "Kunde inte läsa streckkoden — lägg till varan manuellt."

### 4.2 AddPantryItem — tre inmatningsvägar
1. **Streckkodsskanning**: kamera, slår upp varan (produktdatabas), förifyller namn + kategori.
2. **Kvittofoto**: OCR läser kvitto, föreslår varor med mängd/pris; användaren bekräftar rad för rad.
3. **Manuellt**: namn, mängd, enhet (st/kg/g/l/ml/paket), kategori, utgångsdatum.

### 4.3 Förifyllda standarder för utgångsdatum
När kategori väljs föreslås förvalt datum (från öppningsdatum = idag):
- "Mjölk, öppnad" → 7 dagar
- "Fil/yoghurt" → 10 dagar
- "Ägg" → 28 dagar
- "Grädde, öppnad" → 5 dagar
- "Färsk kyckling" → 2 dagar
- "Nötfärs" → 2 dagar
- "Fryst kött/fisk" → 3 månader
- "Bröd" → 5 dagar
- "Grönsaker" → 5–14 dagar beroende på sort
- "Skafferivaror (mjöl, pasta, konserver)" → 12 månader
Användaren kan alltid ändra datumet manuellt.

### 4.4 ExpiryAlert
- Push/banner: "3 varor går ut inom 2 dagar: ägg (imorgon), mjölk (2 dagar), spenat (2 dagar)."
- Tryck öppnar Skafferi filtrerat på "går ut snart" + Idag-förslag som använder dessa varor.
- Inställning i Profil: tröskel (1/2/3/7 dagar) och tyst läge.

---

## 5. Butiker

### 5.1 StoreList
- Karta + lista över ICA / Hemköp / Coop / Willys (+ Lidl) inom rimligt avstånd.
- Sortering: restid med ditt färdsätt (standard), kan växlas till avstånd eller öppettid.
- Per butik: kedja + namn, restid ("8 min cykel"), avstånd i km inom parentes, öppettid idag, antal varor från din inköpslista som finns i lager.
- Tom-läge: "Inga butiker hittades inom 5 km — öka radien i Profil."
- Fel-läge: platstjänst avstängd → "Aktivera plats för att se restider."

### 5.2 StoreDetail
- Butikens öppettider, adress, restid per färdsätt.
- "Varor från din lista här": pris i SEK per vara, totalt.
- Lagerstatus: "Slut" på enskild vara → föreslå alternativbutik.

---

## 6. Inköpslista & betyg

### 6.1 ShoppingList
- Samlar saknade ingredienser från sparade/valda recept.
- Grupperad per butik (vald butik först), pris per vara i SEK, totalt.
- Bocka av varor när de köpts → kan läggas till i Skafferi (med förslag på utgångsdatum).
- Tom-läge: "Inköpslistan är tom — öppna ett receptförslag."

### 6.2 Efter måltid — betyg ("Hur gick det?")
- Fråga 1: "Hur gott var det?" — 1–5 stjärnor.
- Fråga 2: "Skulle du äta det igen?" — Ja / Nej / Kanske.
- Valfritt: kommentar + "var det för dyrt?" (påverkar budgetkalibrering).
- Feedback sparas i profilen och styr matchningsmotorn (favoritkök, rätter att nedprioritera).

---

## 7. Profil & budgetöversikt

- Inställningar: hemadress, färdsätt, notiser (utgångsdatum-tröskel), allergier/kost (redigera quiz-svar), hushållsstorlek.
- **Veckobudget**: stapeldiagram över veckans planerade/faktiska kostnad i SEK mot satt veckobudget; per måltid snittpris.
- Betygshistorik: senast lagade rätter med betyg.
- "Rensa data" / logga ut.

---

## 8. Globala tillstånd

| Tillstånd | Meddelande (sv-SE) |
|---|---|
| Ingen internet | "Ingen anslutning — visar sparade recept." |
| Butiks-API nere | "Butikslager kunde inte hämtas — försök igen om en stund." |
| Tomt skafferi | "Lägg till varor så blir förslagen bättre." |
| Inga förslag i budget | "Inga rätter inom budgeten — vill du höja gränsen tillfälligt?" |
| Första användning | Onboarding-wizard (avsnitt 1). |
