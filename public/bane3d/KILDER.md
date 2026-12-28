# Banene i 3D (banespillet)

`haugaland/` er laget med `scripts/build-course.py` fra 3D-modellen av banen. Vises bare hos testkunden.

- Fairwayer, greener, bunkere, vann og veier: kart © [OpenStreetMap-bidragsytere](https://www.openstreetmap.org/copyright) (ODbL). Grensene er veiledende.
- Terreng, trærnes plassering og høyde, og bygninger: laserdata © Kartverket (CC BY 4.0)
- Treslag: © NIBIO
- Farger rundt banen: Sentinel-2 cloudless 2016 av EOX, med endrede Copernicus Sentinel-data (CC BY 4.0)
- Bilder av trær (`traer.webp`): modeller fra [Poly Haven](https://polyhaven.com) (CC0)
- `kort.webp`: skjermbilde fra spillet

Bearbeidet av oss: slått sammen, forenklet og komprimert. 149 trær rett foran utslagsstedene er tatt bort, og flaggene står på plasser vi har
valgt selv. Kildene vises også i spillet.

## Spillerne (`spiller/`)

Laget med `scripts/spiller/bygg.py`. Svingen (`components/game/swing-data.ts`) er laget med `scripts/spiller/sving.py`.

- Kropp, ansikt, hender og klær: [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) (MIT, lisensen står under).
  Bearbeidet av oss: satt sammen av flere figurer, forenklet, klærne gjort om til golfklær i gråtoner.
- Bevegelsen i svingen: opptak 64_10 fra [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu), fritt til bruk.
  Omgjort til BVH av Bruce Hahne. "The data used in this project was obtained from mocap.cs.cmu.edu. The database was created
  with funding from NSF EIA-0196217."
- Skjørtet, bøttehatten, køllene og puttebevegelsen: laget av oss.

```
MIT License

Copyright (c) 2020 Microsoft

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
