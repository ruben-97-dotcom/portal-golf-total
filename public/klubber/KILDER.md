# Kilder for klubblogoene

Logoene er klubbenes egne, hentet uendret (bortsett fra beskjæring der det står) fra kildene under.
De brukes **bare i demoen for klubbene**. Klubben må godkjenne bruken før noe publiseres offentlig.

Vi tegner aldri en logo selv. Mangler en klubb god fil, viser appen et nøytralt tekstmerke med klubbnavnet.

| Klubb | Fil | Kilde | Merknad |
| --- | --- | --- | --- |
| Nordvegen Golfklubb | `nordvegen/logo.png` (640 × 467) | Repoet staalestokkeland1997-web/Nordvegen-Golf, `public/logo-emblem.png` | Emblemet (vikingskip i oval). PNG med gjennomsiktig bakgrunn. Ingen SVG funnet. |
| Nordvegen Golfklubb | `nordvegen/logo-liggende-negativ.png` (365 × 96) | Samme repo, `public/logo.png` | Liggende logo med hvitt ordmerke, for mørk flate. Ikke i bruk ennå. |
| Haugaland Golfklubb | `haugaland/logo.png` (94 × 115) | Repoet staalestokkeland1997-web/Haugaland-golf-klubb, `public/bilder/hg/hglogo.png` | Skjoldet, beskåret fra 285 × 118 (gjennomsiktig marg fjernet). **Lav oppløsning** – be klubben om SVG eller større PNG. |
| Karmøy Golfklubb | `karmoy/logo.png` (512 × 512) | www.karmoy-golfklubb.no, `https://www.karmoy-golfklubb.no/ny/wp-content/uploads/2024/11/logo-2.png` (sidens ikon og og:image) | Hvit bakgrunn, ikke gjennomsiktig. Vises på hvitt merke, så det synes ikke. Ingen SVG funnet. |
| Sola Golfklubb | `sola/logo.png` (180 × 180) | solagk.no, `https://solagk.no/files/images/favicons/apple-touch-icon.png` | S-emblemet, gjennomsiktig bakgrunn. Nettsidens `favicon.svg` er bare en innpakket PNG (129 px), så den er ikke bedre. **Lav oppløsning** – be klubben om SVG. |
| Sola Golfklubb | `sola/logo-liggende-negativ.png` (309 × 129) | solagk.no, `https://solagk.no/files/images/logo-header.png` | Hvit liggende logo for mørk flate. Ikke i bruk ennå. |

Lest 4. desember 2026.

## Farger

| Klubb | Primær | Tekst på primær | Aksent | Kilde |
| --- | --- | --- | --- | --- |
| Nordvegen | `#1c5b9c` | `#f7f9fb` (6,6:1) | `#7cb0db` | Nettsidens `--moss` / `--moss-foreground` / `--moss-soft` |
| Haugaland | `#2f6e2a` | `#f7faf3` (5,9:1) | `#8cc63f` | Nettsidens `--moss` / `--moss-foreground` / `--moss-soft` (limegrønn fra logoen) |
| Karmøy | `#007a35` | `#ffffff` (5,5:1) | `#00923f` | Nettsidens grønn er `#00923f`, men hvit tekst på den er bare 4,05:1. Primær er samme grønn mørknet. |
| Sola | `#003862` | `#ffffff` (12,1:1) | `#0061a9` | Nettsidens `--mainColor` / `--mainColor-lighter` |

Kontrasten sjekkes i `config/clubs/clubs.test.ts`.

## SafeGolf

`../merke/safegolf/` er SafeGolf-logoen fra ruben-97-dotcom/fairview, `public/merke/`.
