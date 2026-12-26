# Kilder til banekartet

- **Banene** (`courses.ts`): navn og sted fra [OpenStreetMap](https://www.openstreetmap.org/copyright), hentet gjennom
  [Overture Maps](https://overturemaps.org) (utgaven 2026-12-16, `base/land_use` med klassen `golf_course` og `places/place`), 26.12.2026.
  © OpenStreetMap-bidragsytere, lisens [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Stedene fra Overture er under CDLA-Permissive 2.0.
  Listen i `courses.ts` er en bearbeidet database og er derfor også under ODbL 1.0. Kilden skal stå på siden der kartet vises.
- **Omrisset av Norge** (`outline.ts`): [Natural Earth](https://www.naturalearthdata.com) 1:10m, fri bruk.
- Navnene er rettet til klubbnavnet der kartet bare hadde banens navn. Rene treningsfelt, simulatorer, minigolf og diskgolf er utelatt.
  Geilo, Stryn, Grong, Karasjok og Mosjøen er navngitt etter stedet, fordi kartet mangler navn på dem. Nordvegen er fra klubbens egen konfigurasjon.
- Mangler det en bane: legg den til i `courses.ts`. `id` på en bane som finnes, endres aldri, for den ligger på telefonene.
