# v0.6.3 road and land coverage review

Reference: [Jean Ropke's community GTAVIMap](https://jeanropke.github.io/GTAVIMap/), rendered imagery attributed to Rockstar Games. This was visually inspected using public landmark searches. No map tiles, route coordinates, game files, or undocumented exports were copied. The Atlas retains its original community vector snapshot and its own visual style.

## Inventory and findings

- 6,337 road features: 858 highway, 591 main, 3,476 street, 1,412 minor; no unknown road classes in this snapshot. 304 railway features.
- 762 land polygons, 2,116 rings; 862 land-cover/shallows polygons. 18,984 location points.
- 47 reciprocal, aligned endpoint pairs between 0.22 and 0.75 source units apart. These are conservative review candidates, not confirmed new links; they are optional purple rings and do not affect routing.
- Airport: reference shows broad paved runways/aprons, distinct roads and ramps. Keep 13 reviewed disconnected source fragments unverified. Gloriana Key: four previously flagged detached fragments remain unverified. No road class was changed without authoritative class evidence.
- Rockridge: Bump & Grind Coffee and adjacent street grid visibly appeared in water on the Atlas, while the reference showed a developed block beside a genuine canal. A tightly clipped approximate envelope uses seven existing source street features, with the original local land-hole fingerprint as guard; does not fill the whole hole or canal.
- Washington Beach: Pay 'n' Spray and the local street network appear on a developed island tip in the reference but over water on the previous Atlas. A bounded approximate envelope uses four existing streets, guarded by the original coastline fingerprint; no bridges or lane connections added.
- Grassrivers/Watson Bay/Pelican Valley: reference shows dense marsh islands and channels. The bundled vectors are visibly more angular and less detailed. Retain every source island and hole; give enclosed water a distinct muted color, preserve mapped shallows, reduce tiny outline weight. No speculative marsh land, waterways, or shoreline detail added.
- Existing Waning Sands and bay-island corrections retained. All approximate display patches can be disabled via **Reviewed land corrections**.

## Whole-state screening

`python tools/audit-land-coverage.py` (Python with Pillow) scans the complete source land and non-water surface cover plus existing reviewed patches. It tests street/minor-road vertices and aligned shopping, food, robbery, service and hideout points at a coarse 4-pixel-per-source-unit resolution. A cell is flagged for review if its 3×3 neighborhood has at least three separate source roads and two ground POI records beyond the rendered dry mask and its 0.75-unit raster margin. Bridges, duplicate markers and source coordinate misalignment are possible false positives; roadless missing islands cannot be discovered this way.

Before the new blocks: 81 cells containing street/minor-road vertices outside dry cover, 24 ground-POI cells, 5 combined candidate cells grouped into the two reviewed areas. After the bounded display patches: 76 road cells, 21 POI cells, **0 combined candidate cells** under this heuristic. This is not proof that all missing land has been found. The remaining water-road and water-POI cells need independent evidence before geometry changes.

All overlay corrections are display-only, do not edit the bundled source files, and do not add routing graph edges. The exact street names, road classes and complete marsh shoreline are not verified by the reference. No source-based street name or navigable connection is invented.
