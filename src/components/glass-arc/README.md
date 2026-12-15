# Glass Arc V6 — Hybrid

En gjenbrukbar hero-komponent for React/TypeScript. Glassbåndet er dynamisk 3D-geometri, ikke et bilde eller en video. Den bygger på V5.1 og beholder formen, introen og idle-bevegelsen. V6 har mer blå/gull og kontrast som standard, justerbare materialparametere og overlappende scroll/morph.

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

Optimalisert i porteføljen (desember 2026). Bildet er pikselidentisk med V6 ved samme oppløsning (sjekket med skjermbilder ved 30/55/80 % scroll).

- `geometry.js`: senterlinjen beregnes én gang per frame og deles av alle fem lagene, tverrsnittstabeller er forhåndsberegnet, og det er ingen trigonometri per vertex. Lagene skrives inn i gjenbrukte buffere, så det oppstår ikke søppel per frame (GC-pauser). Ca. 12 → 2 ms per frame. Den numeriske avstanden til V6 er 0.
- `renderer.js`: én vertex-opplasting per frame, `blitFramebuffer` i stedet for en kopi-shader, clear og kopi begrenset til hvert lags bounding box, et depth-pre-pass (glass-shaderen kjøres én gang per piksel) og canvas uten MSAA/dybde (det får bare ett fullskjermspass).
- `shaders.js`: `env()` hoppes over i `sceneAt()` når vekten er 0.
- **Scroll-utjevning** (`scrollSmoothing`, standard 14): morphen glir mot scrollposisjonen i stedet for å hoppe med hvert hjulsteg. Selve scrollingen og cover-seksjonen er urørt. 0 = av.
- **Oppløsning** (`maxPixelRatio`, standard 1.5): glass-shaderen er det dyreste, og kostnaden følger antall piksler. Er snittet over 21 ms per frame, går renderen automatisk ned i trinn (85/72/60 %). Totalen er også begrenset til 4,5 MP.
- Den største gjenværende kostnaden er `dispersion` (tre stråler per piksel, ca. 30 %). Sett den til 0 i panelet hvis maskinen sliter.

Målt i headless Chrome med Apple M4/Metal, 1440×900 @2x, scroll: V6 ≈ 17 fps → nå ≈ 44 fps (med adaptiv oppløsning). Med fast 2x: 17 → 24 fps.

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
- `joinAt` = andel av denne scrollstrekningen der båndets ender møtes. Standard .55 betyr 63.25vh. Cover har da beveget seg opp 48.25vh.
- Ingen scroll-lock eller wheel-kapring. Overgangen reverseres naturlig når brukeren scroller tilbake. Ikke legg `overflow:hidden/auto` eller transform på en forelder som endrer sticky-oppførselen. Flytt eventuelt root-nav utenfor heroen, og bruk tilpasset z-index. Dersom vertssiden har en fast header, vurder om den skal ligge over heroen eller trekkes fra stage-høyden. CSS og JavaScript må fortsatt bruke samme stage-høyde.
- `joinAt` og `scrollLength` kan justeres separat. For tidlig join kombinert med lang scroll kan føre til at formen lukkes før cover starter; panelet viser dekning ved unify.

## Kodeoversikt

| Fil | Ansvar |
| --- | --- |
| `src/GlassArc.tsx` | React-livssyklus, slots for hero og innhold, valgfritt debugpanel |
| `src/config.js` / `.d.ts` | Standardverdier, slidergrenser, scrollberegning og offentlige typer |
| `src/geometry.js` | Bézier-bue, fem vridde lag, asymmetrisk morph, mus, normals, viewport-fit |
| `src/shaders.js` | GLSL, baksidebuffer, skjermromsrefraksjon, HDR-studiolys og Hybrid-materiale |
| `src/renderer.js` / `.d.ts` | WebGL-ressurser, frame loop, pointer og cleanup |
| `src/controls.js` / `.d.ts` | Live-parametere og JSON-eksport |
| `src/glass-arc.css` | Lokale stiler, sticky stage og cover |
| `scripts/glass-arc/build-preview.mjs` | Bygger standalone preview fra de samme modulene |
| `scripts/glass-arc/test.mjs` | Numeriske tester av geometri, sveisesøm og scroll |

`npm run test:glass-arc` kjører uten ekstra avhengigheter. `npm run glass-arc:preview` genererer HTML-preview på nytt.

## Viktige avgrensninger

- Rendering er flerlags skjermromsrefraksjon med prosedyregenerert HDR-miljø, ikke en fysisk korrekt path tracer. Lagene lukkes geometrisk; det simuleres ikke fysisk væskesammensmelting mellom alle lagene.
- På enheter uten nødvendig WebGL beholdes en statisk CSS-bakgrunn og lesbar hero. Redusert bevegelse bruker en statisk glassform uten intro, mouse warp og morph; vanlig scrolling beholdes.
- Ytelse er ikke produksjonsoptimalisert. Hvert lag har egne renderpass og full enhetsoppløsning. Profilering, eventuelt adaptiv oppløsning og mobiltesting bør gjøres i vertsprosjektet etter at utseendet er godkjent.
- Koden fjerner listeners, frame-loop og GPU-ressurser ved unmount. WebGL-context loss gir fallback, ikke automatisk gjenoppretting.
- Kontroller reell layout, stacking, tastaturnavigasjon, animasjon og farger i vertsprosjektets nettlesere. Den statiske fallbacken gjenskaper ikke det gamle bakgrunnsbildet; bruk eventuelt det eksisterende bildet som fallback ved integrasjon.

## Verifisering av denne leveransen

- 120 geometritester bestått, med maksimal numerisk avstand mellom tilhørende endevertexer lik 0 ved lukking. Testet fire sideforhold med standardinnstillingene.
- Shaderne kompilert og lenket i OpenGL ES 3.2; HDR-bufferne komplette, statiske renderinger ved 0, 30 og 55 % uten GL-feil.
- Standalone HTML, debugpanel og scroll-slider kontrollert i Chromium med statisk fallback (WebGL 2 ikke tilgjengelig i testnettleseren). Full interaktiv WebGL og integrasjon i faktisk React-prosjekt er ikke verifisert. De statiske renderne er fortsatt lyse; bruk farge-, kontrast- og refleksjonssliderne til å finjustere materialet.
