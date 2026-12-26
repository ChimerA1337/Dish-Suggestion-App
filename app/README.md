# Dish Suggestion App — mobilapp (React Native / Expo)

Sverige-anpassad prototype som föreslår maträtter utifrån dina smaker, budget (SEK),
skafferivaror med utgångsdatum och hur långt det är till butikerna i Stockholm. Appen visar
inga priser eller lager från kedjorna. Den kör helt fristående med mock-data — ingen backend
behövs; bara inloggning och kontoanrop går mot servern (se nedan).

## Kom igång

```bash
cd app
npm install
npx expo start
```

Öppna sedan **Expo Go** på din telefon och skanna QR-koden som visas i terminalen.

- Android-emulator: tryck `a` i terminalen (eller `npm run android`)
- iOS-simulator: tryck `i` i terminalen (eller `npm run ios`, kräver macOS)
- Webbläsare: tryck `w` i terminalen (eller `npm run web`)

## Typecheck och tester

```bash
npm run typecheck   # kör tsc --noEmit
npm test            # Jest: modeller, tjänster, view models och klickflöden
```

## Struktur

```
app/
├── index.ts                    # ingångspunkt: registrerar App hos Expo
├── App.tsx                     # NavigationContainer + root stack
├── app.json                    # Expo-konfiguration (namn, slug, plattformar); SDK-versionen står i package.json
├── package.json
├── tsconfig.json
└── src/
    ├── navigation.ts           # nav-typer (root stack + bottom tabs)
    ├── utils.ts                # formatering: "45,00 kr", utgångsdatum, färgkodning
    ├── models/                 # domäntyper + ren logik (scoring, receptkostnad, skafferi)
    ├── data/
    │   ├── repositories.ts     # repository-gränssnitt
    │   ├── mock/               # minnesbaserad implementation + svenska mock-data
    │   └── http/               # inloggning, konto och API-klient (apiClient.ts); ännu ingen datarepository
    ├── services/               # tjänstegränssnitt (use cases) + implementation
    ├── di/                     # ServicesProvider + useServices()
    ├── viewmodels/             # en hook per skärm: tillstånd + åtgärder
    ├── i18n/                   # meddelandetabeller (sv, en), LanguageProvider, useI18n()
    ├── theme/                  # ljus/mörk palett, ThemeProvider, useTheme(), makeStyles()
    ├── components/             # SuggestionCard, PantryItemRow, ExpiryBadge, PriceTag, StoreRow, Slider, ChipGroup, AccountSection, AllergyNote m.fl.
    ├── screens/                # vyer: Login, Onboarding, Idag, Skafferi, Lägg till vara, Butiker, Recept, Inköpslista, Profil
    └── testing/                # testhjälpare (isolerade tjänster utan fördröjning)
__tests__/                      # Jest-tester: auth, data, models, services, viewmodels, flows, theme, entry
```

Arkitekturen är MVVM: vy → view model → tjänstegränssnitt → repository-gränssnitt → implementation.
Se `AGENTS.md` för reglerna per lager.

## Flöde

Språket följer telefonen (svenska telefoner får svenska, alla andra engelska) och kan väljas i
första onboarding-steget och under **Språk / Language** i Profil (Systemets / Svenska / English).
Valet gäller direkt och nollställs vid omstart, precis som övrig data.

1. **Onboarding** – flerstegsquiz: favoritkök, ogillat, allergier, kosthållning,
   budget per mål i SEK, hushållsstorlek och färdsätt (flera går att välja).
   Allergier och kosthållning filtreras på ingrediensernas namn (`src/models/restrictions.ts`,
   mönster genererade från `matching/restrictions.py`). Idag säger ifrån om inget recept klarar dem.
   Recept och receptvyn visar alla recept men märker dem som bryter mot en allergi eller kost
   (receptvyn även vilka ingredienser). Vegetarianer får dessutom upplysningen att t.ex. parmesan
   innehåller löpe, på förslagskortet och i receptvyn; receptet filtreras inte bort.
   Allergivalen har både **Laktos** (laktosfria mjölkprodukter går bra) och **Mjölk** (inga
   mjölkprodukter alls), med en förklaring under valen.
2. **Idag** – förslagskort med pris per portion och totalt i SEK, restid till butik,
   märkning "X varor går ut snart", saknade ingredienser samt knappar för
   "Visa recept" och "Lägg till i inköpslista".
3. **Skafferi** – varor sorterade efter utgångsdatum, färgkodade
   (röd < 2 dagar, gul < 5 dagar, grön annars) med FAB för att lägga till vara.
   En vara täcker en ingrediens bara om hela namnet betyder samma mat (plural, stavning och
   engelska namn räknas; "Ekologisk", varumärke och förpackningsstorlek spelar ingen roll) eller
   om paret står på listan över godkända ersättare, t.ex. rödlök för lök (i
   `src/models/scoring.ts`). Ett okänt ord ger ingen träff: "Mjölk" täcker inte "Laktosfri
   mjölk". Inget av detta påverkar allergifiltret.
4. **Lägg till vara** – manuellt formulär med smart förvalt utgångsdatum per kategori,
   streckkodsskanning via expo-camera (fungerar) och kvittofoto (bara kameravy så länge; läsningen finns på servern men inte i appen).
5. **Butiker** – butiker sorterade efter restid med det snabbaste av dina färdsätt, med taggen "Billigast just nu".
6. **Recept** – receptlista och detaljvy med ingredienser ("har jag detta hemma?"), instruktioner och näringsvärden.
   **Inköpslistan** nås med kundvagnen (med antal kvar) överst på Idag och Recept, och från
   meddelandet när något lagts till. Bocka av (avbockade hamnar sist), skriv till egna varor, ta
   bort med Ångra, **Rensa avprickade**. Samma ingrediens i samma enhet slås ihop. Inga priser
   visas: listan har inga riktiga butikspriser ännu.
7. **Profil** – budget- och hushållsstorlek-sliders, färdsätt, favoritkök, ogillat, allergier och
   kosthållning (samma val som i onboarding). Det finns ingen Spara-knapp: varje val sparas
   direkt, reglagen när man släpper. Sista köket och sista färdsättet går inte att ta bort.
   Under **Tema** väljs Ljust, Mörkt eller Systemets (förval, följer telefonen).
   Allt nollställs vid omstart så länge appen använder minnesdata.

## Sparat på telefonen

Skafferi, inköpslista, profil, val, tema, språk och borttagna tips sparas med AsyncStorage
(`src/data/local/localStorage.ts`), i ett versionerat dokument som skrivs helt eller inte alls.
Varje dokument har en ägare (`device`, `trial` eller `account:<adress>`): någon annans data läses
aldrig. Det som inte går att läsa ignoreras, och då räknas allergifrågorna som obesvarade. Ett
dokument från en nyare version, eller ett som telefonen inte vill ge oss, lämnas orört och inget
sparas över det. En skrivning som misslyckas provas igen vid nästa ändring; efter två misslyckanden
i rad visar appen ett meddelande om att ändringar kanske inte sparas. Utloggning och borttagning
rensar användardata (tema, språk och tips ligger kvar). Inloggningen ligger bara i SecureStore.

## Slå på inloggning

Utan inställningar syns ingen inloggning alls. Med dem startar appen på en välkomstsida
(e-post och 6-siffrig kod, eller **Prova utan konto**) och Profil får **Konto**. Skafferi,
inköpslista och inställningar sparas ännu inte på kontot.

Stegen (för Tim). Inget av detta är provat mot Supabase.

1. **Nycklar för inloggningsbevis.** Supabase → Project Settings → JWT signing keys: välj
   *Migrate JWT secret* och sedan *Rotate keys*, så att bevisen signeras med ES256. Servern
   godtar inget annat.
2. **Egen e-postserver.** Supabases inbyggda skickar bara till projektets egna medlemmar, högst 2
   brev i timmen, och nya gratisprojekt kan inte ändra mallarna med den. Skaffa SMTP hos en
   e-posttjänst (de kräver oftast en egen domän) och fyll i värd, port, användare, lösenord och
   avsändaradress under Authentication → Emails → SMTP settings. Gränsen blir då 30 brev i timmen
   och kan höjas under Rate Limits.
3. **Kod i stället för länk.** Authentication → Email Templates: lägg in `{{ .Token }}` och ta
   bort länken i både *Confirm sign up* och *Magic link or OTP*.
4. **Kodens giltighetstid.** Authentication → Sign In / Providers → Email: sänk
   *Email OTP expiration* från 3600 till t.ex. 600 sekunder.
5. **Inställningar.** Kopiera `app/.env.example` till `app/.env` och fyll i projektets URL, den
   *publishable* nyckeln (aldrig secret/service_role) och serverns adress (datorns adress i
   nätet, inte `localhost`). Sätt `SUPABASE_URL` i `backend/.env`, starta servern med
   `--host 0.0.0.0` och appen med `npx expo start -c`.

**Allt som heter `EXPO_PUBLIC_…` byggs in i appen** och kan läsas av alla som har den. Lägg
aldrig en hemlig nyckel där. Har det hänt, byt nyckeln i Supabase: det räcker inte att ta bort
raden. Adresserna måste börja med `https://`; `http://` godtas bara för `localhost` och privata
nätverksadresser. Annars stängs inloggningen av och utvecklingsloggen säger vilken inställning.

När någon loggar ut, blir utloggad eller tar bort kontot rensas skafferiet, inköpslistan och
valen på telefonen, och nästa person får svara på allergifrågorna själv. Tema och språk finns kvar.

Källor: Supabases guider *auth-smtp*, *auth-email-passwordless*, *rate-limits* och *signing-keys*.

## Peka appen mot den riktiga backend-servern

Inloggning och konto går redan mot servern (`src/data/http/`, se ovan). Skafferi, inköpslista och
val går ännu via mock-repositories. Nästa steg är HTTP-implementationer av
repository-gränssnitten i `src/data/repositories.ts`, ihopkopplade i `createDefaultServices()` i
`src/di/ServicesContext.tsx`. De läser `EXPO_PUBLIC_API_URL`, som på en telefon måste vara datorns
adress i nätet, inte `localhost`:

```bash
# servern: uvicorn app.main:app --host 0.0.0.0 --port 8000
EXPO_PUBLIC_API_URL=http://192.168.1.10:8000 npx expo start -c
```

Inga tjänster, view models eller skärmar behöver ändras.

## Krav

- Alla priser i SEK: `45,00 kr` på svenska, `45.00 kr` på engelska.
- All UI-text finns på svenska och engelska i `src/i18n/` (bygget faller om en nyckel saknas).
  Engelskan är bara visning: lagrade val, ingredienser och skafferinamn förblir svenska.
- Endast Expo-Go-kompatibla beroenden (expo-camera är enda "kameran"-modulen; slidern är byggd på PanResponder; `@react-native-community/datetimepicker` och `expo-secure-store` fungerar i Expo Go).
