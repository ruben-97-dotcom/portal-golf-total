# Kilder for klubblogoene og klubbbildene

Logoene er klubbenes egne, hentet uendret (bortsett fra beskjæring der det står) fra kildene under.
De brukes **bare i demoen for klubbene**. Klubben må godkjenne bruken før noe publiseres offentlig.

Vi tegner aldri en logo selv. Mangler en klubb god fil, viser appen et nøytralt tekstmerke med klubbnavnet.

| Klubb | Fil | Kilde | Merknad |
| --- | --- | --- | --- |
| Nordvegen Golfklubb | `nordvegen/logo-emblem.png` (640 × 467) | Repoet staalestokkeland1997-web/Nordvegen-Golf, `public/logo-emblem.png` | Emblemet (vikingskip i oval). PNG med gjennomsiktig bakgrunn. Ingen SVG funnet. |
| Nordvegen Golfklubb | `nordvegen/logo-liggende-negativ.png` (365 × 96) | Samme repo, `public/logo.png` | Liggende logo med hvitt ordmerke, for mørk flate. Ikke i bruk ennå. |
| Haugaland Golfklubb | `haugaland/logo.png` (94 × 115) | Repoet staalestokkeland1997-web/Haugaland-golf-klubb, `public/bilder/hg/hglogo.png` | Skjoldet, beskåret fra 285 × 118 (gjennomsiktig marg fjernet). **Lav oppløsning** – be klubben om SVG eller større PNG. |
| Karmøy Golfklubb | `karmoy/logo.png` (512 × 512) | www.karmoy-golfklubb.no, `https://www.karmoy-golfklubb.no/ny/wp-content/uploads/2024/11/logo-2.png` (sidens ikon og og:image) | Hvit bakgrunn, ikke gjennomsiktig. Vises på hvitt merke, så det synes ikke. Ingen SVG funnet. |
| Sola Golfklubb | `sola/logo.png` (180 × 180) | solagk.no, `https://solagk.no/files/images/favicons/apple-touch-icon.png` | S-emblemet, gjennomsiktig bakgrunn. Nettsidens `favicon.svg` er bare en innpakket PNG (129 px), så den er ikke bedre. **Lav oppløsning** – be klubben om SVG. |
| Sola Golfklubb | `sola/logo-liggende-negativ.png` (309 × 129) | solagk.no, `https://solagk.no/files/images/logo-header.png` | Hvit liggende logo for mørk flate. Ikke i bruk ennå. |

Lest 4. desember 2026.

## Bilder

Alle fire klubbene har bilder. Et bilde som mangler gir en mørk reserveflate (--ck-fallback) med modulens ikon; mangler flyfotoet, er bakgrunnen mørkegrønn. Bildene er klubbenes egne og brukes bare til demo inntil klubben har godkjent dem.

| Klubb | Filer | Kilde | Merknad |
| --- | --- | --- | --- |
| Nordvegen Golfklubb | `nordvegen/bilder/hero.jpg`, `simulator.jpg`, `golfbil.jpg`, `protime.jpg`, `ballmaskin.jpg`, `kurs.jpg`, `kafe.jpg`, `startid.jpg`, `traller.jpg`, `butikk.jpg` | Nordvegens egne bilder, levert med designpakke v4 for Clubkey (`clubkey-design/public/klubber/nordvegen/`, desember 2026) | **Brukes bare til demo.** Klubben må godkjenne bruken før noe publiseres offentlig. De åtte bildene fra designpakke v4 (hero, simulator, golfbil, protime, ballmaskin, kurs, kafe, startid) erstatter de eldre med samme navn. `kafe.jpg` er bildet til Kafé-kortet (nøkkelen `butikk` i konfigurasjonen). `traller.jpg` (scooter) og `butikk.jpg` er fra den eldre leveransen; `butikk.jpg` er ikke i bruk lenger. |
| Haugaland Golfklubb | `haugaland/bilder/hero.jpg`, `golfbil.jpg`, `protime.jpg`, `ballmaskin.jpg`, `kurs.jpg`, `traller.jpg`, `startid.jpg`, `butikk.jpg` | Repoet staalestokkeland1997-web/Haugaland-golf-klubb, `public/bilder/`: `hgk/drone-panorama.jpg`, `golfbil.jpg`, `hgk/hull-1-tee.jpg`, `hgk/range.jpg`, `hgk/vtg-kurs.jpg`, `golfbil-2.jpg`, `hgk/green-flagg.jpg`, `hgk/klubbhus.jpg` | **Brukes bare til demo**, klubben må godkjenne. Skalert ned (maks 1200 px). Ingen nærbilder av personer. Nettsidens `golfsimulator.jpg` er det samme bildet som Nordvegens simulator, og Haugaland bruker Nordvegens `simulator.jpg` i demoen. |
| Karmøy Golfklubb | `karmoy/bilder/hero.jpg`, `protime.jpg`, `ballmaskin.jpg`, `kurs.jpg`, `startid.jpg` | www.karmoy-golfklubb.no, `/ny/wp-content/uploads/`: `2022/04/20201003_180736.jpg`, `2024/04/PXL_20240418_155934736-scaled.jpg`, `2024/08/rangeballer.jpg`, `2023/05/IMG_1064-scaled.jpg` («Bamse Golf»), `2024/04/20240413_094340-scaled.jpg` | **Brukes bare til demo**, klubben må godkjenne. Hentet 4.12.2026, skalert ned. Ingen bilder av simulator eller golfbil på nettsiden (TrackMan-bildet der er en Sveio Golfpark-annonse). Reklamer, portretter og KI-genererte bilder er ikke brukt. Simulatoren viser Nordvegens `simulator.jpg` i demoen. |
| Sola Golfklubb | `sola/bilder/hero.jpg`, `golfbil.jpg`, `protime.jpg`, `kurs.jpg`, `startid.jpg`, `butikk.jpg` | solagk.no, `/files/images/archive/`: `full/_s1a6692.jpg`, `full/3018.jpg`, `half/1s1a6836.jpg`, `half/1s1a6748.jpg`, `original/img_8888.jpg`, `original/z72_3509.jpeg` | **Brukes bare til demo**, klubben må godkjenne. Hentet 4.12.2026. Sola GK driver også Solastranden-banen: bilder fra artikler om Solastranden er ikke brukt, så det ikke blandes med Solastranden Golfklubb. `protime.jpg` og `kurs.jpg` er bare 590 px brede. Ingen bilder av simulator, ballmaskin eller traller; simulatoren viser Nordvegens `simulator.jpg` i demoen. |

`nordvegen/logo-emblem.png` er den samme fila som før het `logo.png` (emblemet), nå med navnet designet bruker.

## Farger

| Klubb | Primær | Tekst på primær | Aksent | Kilde |
| --- | --- | --- | --- | --- |
| Nordvegen | `#1c5b9c` | `#f7f9fb` (6,6:1) | `#7cb0db` | Nettsidens `--moss` / `--moss-foreground` / `--moss-soft` |
| Haugaland | `#2f6e2a` | `#f7faf3` (5,9:1) | `#8cc63f` | Nettsidens `--moss` / `--moss-foreground` / `--moss-soft` (limegrønn fra logoen) |
| Karmøy | `#007a35` | `#ffffff` (5,5:1) | `#00923f` | Nettsidens grønn er `#00923f`, men hvit tekst på den er bare 4,05:1. Primær er samme grønn mørknet. |
| Sola | `#003862` | `#ffffff` (12,1:1) | `#0061a9` | Nettsidens `--mainColor` / `--mainColor-lighter` |

Kontrasten sjekkes i `config/clubs/clubs.test.ts`.

## SafeGolf og Clubkey

`../brand/safegolf-liggende-*.svg` er SafeGolf-logoen fra ruben-97-dotcom/fairview, `public/merke/` (uendret).
`../brand/clubkey-*.svg` er Clubkey-logoen, levert med designet.

Skriftene i `../fonts/` er SIL Open Font License 1.1: Outfit 300–800 (`outfit-latin-*-normal.woff2`, latin, fra
@fontsource/outfit, levert med designpakke v4) og Sora (`sora.woff2`, fra designpakken).

Været på forsiden er fra Yr, levert av Meteorologisk institutt (MET Norway Locationforecast 2.0, CC BY 4.0).

## Proer og trenere (protime)

| Klubb | Filer | Kilde | Merknad |
| --- | --- | --- | --- |
| Haugaland, Nordvegen og Karmøy (Sveio Golfpark) | `haugaland/proer/gavin-hinds.jpg`, `lucas-shelton.jpg` | Repoet staalestokkeland1997-web/Haugaland-golf-klubb, `public/bilder/hgk/gavin-hinds.jpg` og `ansatt-1.jpg` (klubbens egen fotografering). Navn og titler fra `src/lib/club-info.ts`; prisen (500 kr / 30 min) fra `src/lib/prices.ts`. Karmøy: karmoy-golfklubb.no/pro-time («Pro timer med både Gavin og Lucas»). | **Brukes bare til demo**, klubbene og proene må godkjenne. Beskåret til 480 × 480. |
| Sola Golfklubb | `sola/proer/henning-lindanger.jpg`, `jan-inge-strand.jpg`, `jan-egil-naerland.jpg` | solagk.no/klubben/ansatte (profilbildene i `/files/images/profiles/`), priser fra /kurs-og-treninger/instruksjon. Hentet 10.12.2026. | **Brukes bare til demo**, klubben og trenerne må godkjenne. Joakim Olsen har ikke bilde på nettsiden og vises med initialer. |
