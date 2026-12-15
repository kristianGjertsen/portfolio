# Glass Arc V6 — Hybrid

En gjenbrukbar hero-komponent for React/TypeScript. Glassbåndet er dynamisk 3D-geometri, ikke et bilde eller en video. Den bygger på V5.1 og beholder formen, introen og idle-bevegelsen. V6 har mer blå/gull og kontrast som standard, justerbare materialparametere og en scrollstyrt Glass Separation, der lagene skiller lag mens neste seksjon scroller opp.

## Prøv og juster

Åpne `scripts/glass-arc/preview.html` i Chrome med maskinvareakselerasjon aktivert. Filen er selvstendig og fungerer uten npm, CDN eller eksterne bilder. Panelet øverst har 16 innstillinger, en scroll-slider, intro-replay, pause og reset. Klikk overskriften i panelet for å skjule det. Bruk **Last ned JSON** eller **Kopier JSON** for å ta med valgte parametere i prosjektet. Panelet viser hvor mye av heroen neste seksjon dekker når endene møtes.

## Slik er den integrert i porteføljen

- Forsiden (`src/Pages/FrontPage/FrontPage.tsx`) bruker `GlassArc` med eksisterende tittel, beskrivelse og knapper som `heroContent`. `FeaturedProjects.tsx` (de tre nyeste prosjektene, med samme kort og modal som `/projects`) sendes inn som `children`.
- Justerte verdier ligger i `src/Pages/FrontPage/glassArcConfig.json`. Debugpanelet vises bare i `npm run dev`, nederst til høyre. Det er åpent som standard og klappes sammen ved klikk på overskriften. Hver variabel har en ↺-knapp som setter den tilbake til standard. Lim eksportert JSON inn i den filen.
- Headeren er sticky. FrontPage måler høyden (`[data-site-header]`) og setter `--ga-offset-top`, slik at stage sticker rett under headeren og stage-høyden blir `100svh - header`.
- Introen (`IntroanimationPage`) sender `startIntro`; glassbåndet tegnes først når overlayet har fadet ut.
- Uten WebGL 2 vises det gamle bakgrunnsbildet (`back3_overlay_fill.png` + `back3LineOnly.png`) via `fallback`-propen.
- `npm run test:glass-arc` kjører de numeriske testene. `npm run glass-arc:preview` bygger `scripts/glass-arc/preview.html` på nytt.

## Endringer fra leveransen (V6)

Utseende, geometri, shadere og timing er uendret. Endringer i motoren:

- `renderer.js`: progress og `seek()` regnes fra stage sin sticky `top` (støtte for header). `--ga-travel` settes som `calc(var(--ga-stage-height) * scrollLength/100)`, slik at CSS og `scrollMetrics()` alltid bruker samme stage-høyde. Ny `holdIntro`-opsjon og `startIntro()`. `data-ga-mode="webgl|fallback"` settes på stage.
- `controls.js`: valgfri `{open}` (React-komponenten starter panelet lukket).
- `glass-arc.css`: `--ga-offset-top`, `.ga-fallback`, `scroll-margin-top` på cover, synlig fokus på scroll-lenken, og typografi for `h1`/`p` er flyttet ut av komponenten (den kom ellers i konflikt med sidens Tailwind-typografi; previewen har den fortsatt).
- `GlassArc.tsx`: nye props `fallback` og `startIntro`. `index.ts` re-eksporterer `DEFAULT_CONFIG` fra `config.js` (react-refresh-regel).

## Ytelse

Optimalisert i porteføljen (desember 2026).

- `geometry.js`: senterlinjen beregnes én gang per frame og deles av alle fem lagene, tverrsnittstabeller er forhåndsberegnet, og det er ingen trigonometri per vertex. Lagene skrives inn i gjenbrukte buffere, så det oppstår ikke søppel per frame (GC-pauser). Ca. 12 → 2 ms per frame. Den numeriske avstanden til V6 er 0.
- `renderer.js`: én vertex-opplasting per frame, i rotasjon mellom tre buffere (så en frame aldri skriver til en buffer GPU-en fortsatt leser), `blitFramebuffer` i stedet for en kopi-shader, clear og kopi begrenset til hvert lags bounding box, et depth-pre-pass (glass-shaderen kjøres én gang per piksel) og canvas uten MSAA/dybde (det får bare ett fullskjermspass).
- `shaders.js`: `env()` hoppes over i `sceneAt()` når vekten er 0.
- **Scroll-utjevning** (`scrollSmoothing`, standard 14): separasjonen glir mot scrollposisjonen i stedet for å hoppe med hvert hjulsteg. Selve scrollingen og cover-seksjonen er urørt. 0 = av.
- **Dispersjon:** rød og blå kanal følger den grønne kanalens vei gjennom glasset (samme lengde og utgangsnormal) og brytes bare ulikt ved utgangen. Det gir ett ekstra sceneoppslag per kanal i stedet for en full sporing med egen 10-stegs løkke og eget miljøoppslag. Fargefrynsene i det refrakterte bildet beholdes. 19 → 2 ms per frame ved 2x.
- **Adaptiv oppløsning** (`adaptiveResolution`, på som standard): måler frametiden over vinduer på 16 frames (de to tregeste ignoreres, så enkeltstående hakk ikke teller). Ved under ca. 55 fps hopper den rett til trinnet som skal gi 60 fps (kostnaden er omtrent proporsjonal med pikselantallet). Trinnene er 85/72/60/50/42/35 % av den konfigurerte oppløsningen, aldri under 0,75 piksler per CSS-piksel. Den går ett trinn opp igjen etter vedvarende frames på skjermens grense, men aldri innen 12 s etter et trinn ned. En treg maskin er dermed jevn etter 1–2 sekunder.
- **Standardoppløsning:** `maxPixelRatio` 2 og `supersampling` 1, dvs. enhetens egen oppløsning på Retina, skalert ned ved behov. Supersampling 1,5 (se «Kantutjevning») gir minst shimmer, men koster omtrent dobbelt så mye. Slå det på i panelet på maskiner som har råd til det.

Målt i Chrome med Apple M4/Metal, 1706×919 @2x (3412×1838 ut), scroll med vsync: forrige versjon 31 fps (p95 50 ms) → nå 59 fps (p95 16,8 ms). Adaptiv oppløsning havner på 85 % (1,7x). Ren rendertid per frame (målt med `readPixels`-synk): 88 → 53 ms med de gamle standardvalgene og 68 → 40 ms ved fast 2x.

## Glass Separation (scrollovergang)

Erstatter den sirkulære morphen (`joinAt`, `irregularity` og `fitGeometry` er fjernet). Ved toppen er båndet det samme som i V6, bortsett fra at siste del av buen nå flater ut ned mot høyre kant (omtrent en firedel fra toppen) i stedet for å gå ut gjennom øvre høyre hjørne. Når brukeren scroller, skreller de fem lagene seg fra hverandre. Lagene bak drar mot øvre venstre hjørne, lagene foran mot øvre høyre, og prosjektseksjonen scroller opp over resten.

- **Per lag** (`LAYERS[i].sep` i `geometry.js`): retning, fart, hvor mye banen bøyer seg (`arc`), rotasjon/vridning, bue, hvilken ende som slipper først (`lead`), rotasjonspunkt, rekkefølge, løft og fase. Verdiene er bevisst litt asymmetriske.
- **Skrelling:** hvert punkt langs båndet starter litt senere enn punktet foran det, så laget løsner fra én ende i stedet for å flyttes som en stiv kropp. Vridning og bue er null i endene og størst på midten, så tverrsnittene vrir seg kontinuerlig og refleksjonene endrer seg naturlig.
- **Deterministisk og reversibel:** formen er en ren funksjon av scrollposisjonen (pluss idle-klokke og mus), uten tilstand. Scroller man tilbake, spoles bevegelsen nøyaktig tilbake.
- **Synkronisert med seksjonen under:** rendereren måler `.ga-cover` sin faktiske posisjon (relativt til heroen) og regner ut hvor mye av scenen den dekker. Lagene løftes ekstra i takt med det.
- **Mus:** påvirkningen tones ned mot `separationMouse` etter hvert som separasjonen går.
- **Ingen folding:** der bøyingen strammer en sving, glattes normalrotasjonen langs båndet, og forskyvninger på innsiden av svingen komprimeres mykt før de krysser hverandre (κ·o < 1). Begge deler fases inn med lagets fremdrift, så hvileposituren er uendret. Ved sideforhold ≥ 1,5 er det null folder gjennom hele scrollen (testet). På smale skjermer har originalbuen allerede folder i den øverste svingen; de er beholdt som før.

Slidere under «Separasjon» i debugpanelet (også i JSON):

| Nøkkel | Standard | Effekt |
| --- | --- | --- |
| `separationStrength` | 1 | Total mengde bevegelse, rotasjon og bøy. 0 = lagene blir sammen. |
| `spreadDirection` | 0 | Tilter hele vifta: −1 mot øvre venstre, 1 mot øvre høyre. |
| `layerDelay` | 0,2 | Hvor mye lagene venter på hverandre (etter fast rekkefølge per lag). |
| `verticalMovement` / `horizontalMovement` | 1 / 1 | Skalerer vertikal og horisontal forflytning. Horisontalt dempes litt på smale skjermer. |
| `layerRotation` | 1 | Rotasjon i planet og ekstra vridning langs hvert lag. |
| `curvature` | 1 | Buede baner og bue i lagene. |
| `organicVariation` | 1 | Asymmetrisk bølging og vridning, «flytende glass». |
| `separationStart` / `separationEnd` | 0,02 / 0,8 | Scrollfremdrift der separasjonen starter og er ferdig. |
| `separationMouse` | 0,15 | Gjenværende musepåvirkning når separasjonen er ferdig. |

## Kantutjevning (temporal aliasing / shimmer)

Med alle valg av er bildet pikselidentisk med versjonen før kantutjevningen. Valgene ligger i debugpanelet under «Kantutjevning» og «Ytelse», og panelet viser intern oppløsning, utoppløsning, MSAA og fps.

- **Utoppløsning:** Canvaset er alltid i full enhetsoppløsning. Tidligere skalerte nettleseren et canvas på 1,5x opp til 2x på Retina; den ikke-heltalls skaleringen fikk tynne høylys til å krype. Nå resamples det interne bildet i rendereren.
- `maxPixelRatio` × `supersampling` (× adaptivt trinn) = intern oppløsning, begrenset til ca. 8,3 MP (og 21 M samples med MSAA). Statuslinjen viser «begrenset av minnebudsjett» når taket slår inn.
- `resampleFilter`: separabel Mitchell-Netravali-skalering i tonemappet rom (hvert tap tonemappes før filtrering, så HDR-høylys ikke dominerer en kant). 0 = maskinvare-bilineær.
- `backFilter`: validitetsbevisst bilineær sampling av baksidebufferen. Baksidepasset skriver (normal, dekning) og dybde (MRT); tomme texler er null i alle kanaler, så ett maskinvarefiltrert oppslag delt på dekningen gir snittet over dekkede texler. Treff/bom følger fortsatt nearest-grensen (dekning ≥ 0,5). 0 = nearest (originalen).
- `specularAA`: analytisk kantutjevning av smale striper og boks-lys i `env()`. Pikselutstrekningen for hver retning tas med `dFdx`/`dFdy` (i uniform kontrollflyt) og brukes til en energibevarende boksfiltrering av stripene og en symmetrisk utvidelse av boks-lysenes myke kant. 0 = av; 1 er kalibrert mot fasit.
- `msaaSamples`: MSAA på HDR-lagene (multisamplet buffer per lag, forhåndsfylt med scenen og resolvet etterpå). WebGL 2 har ikke multisample-teksturer, så resolve er et lineært snitt i HDR.
- `fxaa`: FXAA (Lottes) etter tonemapping; lav-kontrast-områder røres ikke.

Målt mot en fasit med 25 samples per piksel (5x supersampling), 1200×750 @2x, snitt over 3 scrollposisjoner, og fps ved 1440×900 @2x (Apple M4, headless Chrome, uten vsync):

| Oppsett | Snittfeil | fps |
| --- | --- | --- |
| V6 (1,5x, nettleser-skalert) | 0,612 | 63 |
| Ingen AA, 2x | 0,619 | 40 |
| Filtrert bakside + spekulær AA | 0,459 | 38 |
| + MSAA 4x | 0,453 | 23 |
| + FXAA | 0,423 | – |
| **SSAA 1,5x + bakside + spekulær** | **0,238** | 24 |
| Render-DPR 1,5 + SSAA 1,5x + bakside + spekulær | – | 29 |

Det meste av shimmeret sitter inne i glasset (refraksjon, indre refleksjoner, striper), ikke på silhuetten. Derfor er supersampling klart mest effektivt, mens MSAA gir lite for prisen. Lysstyrken er bevart (snittluminans +0,03 % mot uten AA). Gjenværende kilde: refraksjonen sampler scenen uten mipmaps, så sterk forminskning gjennom glasset kan fortsatt aliase uten supersampling.

## Integrasjon i et annet React/Vite/TypeScript-prosjekt

1. Kopier hele `src/` til f.eks. `src/components/glass-arc/` i vertsprosjektet. Behold `.js`-filene og tilhørende `.d.ts`-filer. Vite støtter dette direkte. Ingen Three.js eller nye npm-avhengigheter kreves. Komponenten forventer React 18+ og en nettleser med WebGL 2 og `EXT_color_buffer_float`.
2. Bruk komponenten der dagens hero ligger. Prosjektseksjonen skal sendes inn som `children`, slik at den faktisk scroller opp over heroen. Øvrige seksjoner kan ligge etter komponenten i vanlig dokumentflyt.
3. Aktiver `debug` under justering, og slå det av før produksjon. Importer de eksporterte JSON-verdiene som `config`, eller kopier verdiene til `config.js`. Bare avvik fra standardkonfigurasjonen trengs.

```tsx
import { GlassArc, type GlassArcConfig } from './components/glass-arc';
import tunedConfig from './glass-arc-config.json'; // JSON exported from preview

export default function HomePage() {
  const config: Partial<GlassArcConfig> = tunedConfig;
  return (
    <main>
      <GlassArc
        config={config}
        debug={import.meta.env.DEV}
        sectionId="selected-projects"
        heroContent={<>
          <h1>Kristian Gjertsen</h1>
          <p>Informatikkstudent ved NTNU</p>
          {/* Existing hero buttons, if desired */}
        </>}
      >
        <SelectedProjects />
      </GlassArc>
      <About />
      <Contact />
    </main>
  );
}
```

`SelectedProjects`, `About` og `Contact` er eksempler på eksisterende eller nye komponenter i vertsprosjektet, ikke medfølgende implementasjoner. Hvis TypeScript ikke støtter JSON-import i prosjektet, bruk et vanlig `const config = {...}` eller aktiver `resolveJsonModule`. Bruk en stabil config-referanse (modulkonstant, import eller `useMemo`) slik at debugjusteringer ikke overskrives av unødvendige React-renders.

## Scrollkontrakt

- Stage er `position: sticky`, med høyde 100svh. Heroens høyde er stage-høyde + scrollstrekning. Cover ligger i vanlig dokumentflyt med negativ margin tilsvarende stage-høyden.
- `scrollLength` = heroens scrollstrekning i vh, ikke hele elementets høyde. Standard 115 betyr at cover starter etter 15vh og dekker hele heroen etter 115vh.
- `separationStart`/`separationEnd` = andel av denne scrollstrekningen der separasjonen starter og er ferdig. Med standard 0,02–0,8 er den ferdig når cover dekker ca. 77 % av scenen.
- Ingen scroll-lock eller wheel-kapring. Overgangen reverseres naturlig når brukeren scroller tilbake. Ikke legg `overflow:hidden/auto` eller transform på en forelder som endrer sticky-oppførselen. Flytt eventuelt root-nav utenfor heroen, og bruk tilpasset z-index. Dersom vertssiden har en fast header, vurder om den skal ligge over heroen eller trekkes fra stage-høyden. CSS og JavaScript må fortsatt bruke samme stage-høyde.
- Separasjonen og `scrollLength` kan justeres separat. Løftet fra cover følger seksjonens faktiske posisjon, også hvis vertssiden endrer marginen. Panelet viser hvor i scrollen cover starter og separasjonens intervall.

## Kodeoversikt

| Fil | Ansvar |
| --- | --- |
| `src/GlassArc.tsx` | React-livssyklus, slots for hero og innhold, valgfritt debugpanel |
| `src/config.js` / `.d.ts` | Standardverdier, slidergrenser, scrollberegning og offentlige typer |
| `src/geometry.js` | Bézier-bue, fem vridde lag, Glass Separation per lag, mus, normals |
| `src/shaders.js` | GLSL, baksidebuffer, skjermromsrefraksjon, HDR-studiolys og Hybrid-materiale |
| `src/renderer.js` / `.d.ts` | WebGL-ressurser, frame loop, pointer og cleanup |
| `src/controls.js` / `.d.ts` | Live-parametere og JSON-eksport |
| `src/glass-arc.css` | Lokale stiler, sticky stage og cover |
| `scripts/glass-arc/build-preview.mjs` | Bygger standalone preview fra de samme modulene |
| `scripts/glass-arc/test.mjs` | Numeriske tester av geometri, separasjon og scroll |

`npm run test:glass-arc` kjører uten ekstra avhengigheter. `npm run glass-arc:preview` genererer HTML-preview på nytt.

## Viktige avgrensninger

- Rendering er flerlags skjermromsrefraksjon med prosedyregenerert HDR-miljø, ikke en fysisk korrekt path tracer. Lagene skilles geometrisk; det simuleres ikke fysisk væske mellom dem.
- På enheter uten nødvendig WebGL beholdes en statisk CSS-bakgrunn og lesbar hero. Redusert bevegelse bruker en statisk glassform uten intro, mouse warp og separasjon; vanlig scrolling beholdes.
- Ytelse er ikke produksjonsoptimalisert. Hvert lag har egne renderpass og full enhetsoppløsning. Profilering, eventuelt adaptiv oppløsning og mobiltesting bør gjøres i vertsprosjektet etter at utseendet er godkjent.
- Koden fjerner listeners, frame-loop og GPU-ressurser ved unmount. WebGL-context loss gir fallback, ikke automatisk gjenoppretting.
- Kontroller reell layout, stacking, tastaturnavigasjon, animasjon og farger i vertsprosjektets nettlesere. Den statiske fallbacken gjenskaper ikke det gamle bakgrunnsbildet; bruk eventuelt det eksisterende bildet som fallback ved integrasjon.

## Verifisering av denne leveransen

- 525 geometrisjekker bestått (fem sideforhold, scroll 0–100 %). Testene dekker endelige verdier, dybde innenfor klippområdet, at lagrekkefølgen i z er bevart og at lagene bare glir fra hverandre. De sjekker også kontinuitet: maks 0,005 forflytning per 0,2 % scroll, og normalene er glatte på desktop. I tillegg null folder ved sideforhold ≥ 1,6, at ingenting endres før start eller med styrke 0, determinisme/reversibilitet og at musen tones ned.
- Shaderne kompilert og lenket i OpenGL ES 3.2; HDR-bufferne komplette, statiske renderinger ved 0, 30 og 55 % uten GL-feil.
- Standalone HTML, debugpanel og scroll-slider kontrollert i Chromium med statisk fallback (WebGL 2 ikke tilgjengelig i testnettleseren). Full interaktiv WebGL og integrasjon i faktisk React-prosjekt er ikke verifisert. De statiske renderne er fortsatt lyse; bruk farge-, kontrast- og refleksjonssliderne til å finjustere materialet.
