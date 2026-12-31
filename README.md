# Leonida Unscripted — v0.6.4

## v0.5.6 — Atlas-first navigation and smart map density

- The root URL, both home links and installed web app open the Atlas; Missions remains a primary navigation destination with its own generator, routes and live director.
- Clean overview groups overlapping locations into compact, color-segmented clusters without dropping source records. Select a cluster to inspect the grouped listing; choose an emphasized category and adjust the opacity of other categories.
- Mission routes and objective pins are off by default in the Atlas for a cleaner exploration view. Enable them under Map layers or select Fit route. The mission page retains its full route display.


Unofficial local second-screen procedural assignment director for GTA VI free roam. It does not modify or read the game. The map is an original vector visualization of open community map data; no game map artwork, screenshots, logos, or music are included.

## Start on Windows

Extract the ZIP to a folder. Install Node.js 20 or newer if needed, then double-click `START-LEONIDA.cmd`. Alternatively, run `npm start` in this folder and visit `http://localhost:4173`. No npm dependencies or API keys are required. Ctrl+C in the command window stops the server. The first load reads the bundled map dataset, which is approximately 14 MB uncompressed.

## v0.5.3 — MapGenie tracker backup and multi-category atlas filters

MapGenie display labels are cross-referenced to the native dataset categories. Unique exact names within a specific category (including card editions and stunt type suffixes) can match despite different district names. Ambiguous, duplicated, renamed, or numbered markers without a reliable identity stay unlinked. This is intentionally not a live MapGenie account integration. The actual progress file tested contained 257 completed records: 230 automatically linked and 27 requiring further verification.

Open Map → Import discoveries, review matches, and choose **Save tracker records & apply map marks**. All external records are stored in a separate browser-local tracker ledger using their source IDs. Mapped records are added to the native found set; unlinked records do not hide a random map marker or affect the mission director. Review saved tracker records later, search candidate markers by category, and compare coordinates on the native map. Export all discovery progress to transfer the native found marks and the external ledger between browsers. No user import data is embedded in the deployed site.

The atlas Categories panel supports independent checkboxes for whole groups and individual source categories. Select or deselect all, expand a group for specific categories, and combine categories freely. Filters affect the map's points of interest and the result list, not mission route overlays or the mission generation settings. Category visibility persists in this browser.

## v0.5.2 — geographic surface palette and web app

The terrain layer now uses sage-green unclassified land, forest-green mapped parks/green space, pale stone urban areas, gray pavement, sand-colored beaches, and distinct deep/shallow water tones. The map layer menu includes a color key. Turning Terrain off reverts to a neutral road-focused map. These are the existing community vector surface classifications, not a measured elevation model: actual mountain relief, contours, forest density and wetland boundaries are not supplied. No elevation or additional land has been invented. Live browser QA also found and fixed a delegated-click bug where interacting with ordinary controls could trigger a page redraw because the main content container itself held a data-page attribute.

For a hosted site, the application can be served as static files over HTTPS; Node.js is not needed on the player's device. In Settings → Install Leonida, use the browser's install prompt when supported, or follow the Safari/Chrome instructions. The existing service worker caches the map and app locally on supported secure contexts. Data stays per-browser, per-origin; export discovery progress before migrating from localhost or another device. Cloud sync is not included.

## v0.5.1 — complete map framing, checklist fix and discovery import

- **Full coastline:** the default overview and Full map now preserve the complete 762 Open Map land polygons and 2,116 exterior/interior rings. The coastline data was compared to the supplied reference visually and checked at desktop and phone aspect ratios. Genuine interior lakes, channels and wetlands are retained. Tiny islands are no longer overwhelmed by thick outlines. Shallow water has more subtle coastal shading. No additional land was fabricated and route coordinates were not changed. A map refresh missing land, roads or terrain uses the corresponding bundled Open Map layer rather than erasing it (only for compatible community data sources). Mission **Fit route** still frames the actual mission route; use **Full map** for the entire state.
- **Playable checklist:** the Start mission action is visible before the plan. During play the Live director and the current objective's completion control appear above the checklist. Preparation items, active events and pending branches show the reason why the main checkbox is locked. Actual objective progress is saved before optional director logic runs, so a failed event calculation does not lose the completed step. Report conditions directly from Live director, or request a compatible optional side objective after at least one mapped stop.
- **Discovery transfer:** open **Map → Import discoveries**. Choose a JSON/CSV/TXT file, or paste a list. Review each matched location, resolve ambiguous suggestions manually, then import the selected unique matches. Existing discovery marks are preserved; your own discovery backup can be exported from the same screen. A 358-record round trip was tested with the bundled data. Real MapGenie IDs differ from GTA6.GG IDs, and a list of external numeric IDs alone cannot identify locations. The program does not log into MapGenie or guess its coordinate system.

### Importing from MapGenie or another tracker

If your tracker can export found locations, use its export for **completed** markers, not the full database. If no export is available, ask MapGenie support for your tracked location records (IDs, names, categories and regions). No official MapGenie one-click progress export was verified. Keep the original data backup; the importer only adds found marks after your confirmation.

Supported CSV columns: `name,category,region,found` (optional `id`). You may omit the found column if the file contains only completed locations. JSON accepts arrays of found names/records, a native Leonida backup, or a found ID list joined to descriptive `locations` records. A full locations list without explicit found statuses is rejected. Coordinates can be used only when the file explicitly declares the compatible GTA6.GG or Open Map source and coordinate system; foreign coordinates do not trigger automatic matches.

All tracking and imports are local to your browser. The full desktop/mobile UI still requires device testing; the map preview was rendered using the actual map-rendering module, and the automated UI smoke test exercises start, checkoff, report, resolve and next-step actions.

## What's new in v0.5

- **Field-atlas design:** original parchment-and-teal cartography, route-first dispatch workspace, orange numbered objectives, larger category icons and tappable numbered clusters. The previous release opened with a closer overview; v0.5.1 fits the full coastline, and **Full map** fits the entire outline and **Fit route** frames the route. Layers can be toggled independently.
- **Mobile layout:** touch-friendly map pan, pinch zoom, and an expandable mission checklist over the map with bottom navigation. Settings now live in their own screen instead of taking space away from the map.
- **Stunt-focused missions:** the road and flight planners choose a mapped final stunt first, then attempt to assemble a compatible vehicle and route toward it. Road stunt missions use a sequence of actual stunt targets instead of unrelated errands. Each stunt has a separate preparation checklist for the necessary vehicle/equipment and checking the actual approach or landing area. The app will not accept the stunt checkbox until its preparation is checked. Add the exact secondary requirements displayed by your own game using **Add a verified in-game requirement**. These user-added criteria apply to that mission only. The map snapshot does not contain exact stunt-specific secondary conditions, clearance, speed, launch geometry or vehicle eligibility.
- **Contextual side objectives:** eligible branching choices and warm-up stunts keep the main objective type intact. Nearby optional side routes are budgeted and road-checked; arbitrary service/photo/coffee checkpoint detours are suppressed while preparing for a stunt. Vehicle damage, control restrictions, weather/drunk effects and incompatible vehicle switches are blocked where they would undermine the stunt.
- **Pay ’n’ Spray:** excluded from routine vehicle service and return objectives. A route-compatible optional stop may be offered only after you report **Currently wanted**, including after a road getaway stunt when a debrief remains. The game, not the director, determines whether the shop is accessible or can affect wanted status.
- **Clearer instructions:** objective titles explicitly identify robberies, individual stunt types, pickups and returns. Requirements, success and failure criteria, route audit and discovery tracking remain available in expandable mission sections.

## Phone or tablet

On your computer, extract the ZIP and run **START-MOBILE.cmd** (Windows), or run `npm run start:mobile` from the extracted application folder. Connect your phone to the same trusted private Wi-Fi, then open one of the LAN addresses printed in the command window in Safari or Chrome. Keep the computer running. If a firewall blocks the connection, allow the app on your trusted private network only; do not forward the port publicly.

The normal desktop launcher still listens only on localhost. The responsive web app includes a manifest, local fonts and a service worker for offline caching on secure contexts (localhost or HTTPS); plain LAN HTTP works for the mobile browser but may not support install/offline features. Settings, mission history and discoveries are per browser and are not synchronized between devices. Device-specific appearance and offline installation still require hands-on browser verification.

## Mission director — composition and compatibility

The default **Procedural director** assembles 2–6 mapped activities from seven styles: ordinary day, working shift, exploration/discoveries, road stunts, aviation challenges, water expedition, and high-stakes getaway. Select a style, transport, region, session duration, difficulty, and optional conditions. Each activity specifies a map category, its required capability and minimum chapter, allowed incoming transport and resulting transport. The independent compatibility audit checks those constraints, marker availability, declared missing equipment, prior stages, connected ground paths and estimated session budget. It never assumes a game unlock or spawn is actually present. A planned mission shows equipment, success/failure criteria, conditional unlocks and approximate travel estimates.

- **Bank job + car + stunt getaway:** a mapped road vehicle, bank target and road stunt, with optional partner and model constraints.
- **Three stores + aircraft stunt:** a road vehicle, three distinct mapped convenience stores, a candidate light fixed-wing aircraft, and an under-bridge or knife-flight finish. Allow a 45–60 minute budget for this six-stop chain.
- **Working shift:** acquire a mapped work vehicle, visit the mapped stops, park, exit and re-enter at each one; finally park and leave the vehicle at the designated return location. No fictional cargo transfer, wages or payments are required.
- **Basic assignments only:** the shorter original activity catalog (conditional in-game mechanics are still manual).

Choose an optional start from the Atlas. Advanced settings allow time of day, a strict time limit, no new vehicle damage, traffic-law compliance, no wanted level, exact vehicle and crew rules, and self-reported gear availability. A night mission prominently announces that requirement before starting. Random time-of-day is resolved in the briefing, never sprung on the player during a mission. Found locations can be excluded, and the planner prefers less-recently-used locations. Strict routing rejects disconnected ground legs; relaxed mode labels them unverified. Air/water legs are directional only. No estimated times are guarantees.

## Physical complications and recovery

While an assignment is active, the dynamic director can offer a physical challenge or a compatible mapped detour. Accept or skip the offer. Physical restrictions explicitly apply to a designated leg and cannot be marked resolved until that leg is finished. A failed accepted restriction can be recorded as failure; no game state is edited. The difficulty setting changes eligible complication intensity and event cap. Eligible physical challenges include flat tire, double blowout, no brakes/handbrake, sustained accelerator, short reverse-only segment, smoking engine, GTA wanted level or escalation, melee-only equipment restriction, and night-only headlight blackout. Vehicle downgrade and bicycle replacement require a compatible mapped pickup, remaining objectives and permission to change the assigned vehicle. A water escape is only offered at a compatible end of a high-stakes road route with a nearby mapped boat, road approach, coastline screening, directional water checkpoint and enough planning time. An actual navigable channel is still not guaranteed.

Drunk/Weather cheat challenges are **off by default** and only eligible when you declare that cheat verified and unlocked in your own save. Reported cheat sequences and unlock conditions are from community guide reporting: https://beebom.com/gta-6-cheat-codes/ and https://gta5portable.com/gta-6/cheats/. They have not been tested in-game by this project; do not enable unsupported cheats. The companion does not activate them automatically.

If the current mapped target is unavailable, use **Find a recovery**. The replacement must serve the same activity role, be geographically compatible with the previous and next waypoints, fit the budget, respect found exclusions and preserve completed stages. Accepted conditions may limit replacement eligibility. End/record failed if no feasible recovery is available. All objective completion and failure reports are player-verified.

## Adaptive Director — branching, surprise objectives and failure recovery (v0.4)

- **Gameplay compatibility audit.** The activity's exact marker category, chapter, declared equipment availability, prior transport state, allowed output transport, discovery exclusions, ground-road connection, time budget and accepted physical constraints are checked. Optional branch options are checked before offer and transactionally re-audited on acceptance. Conditional game unlocks remain explicitly marked; no live game status is available.
- **Branching objectives.** After a completed stage, the director may offer a route-changing decision. Choose an alternative verified activity/target, or keep the original route. Mandatory objectives (such as the three stores or bank getaway) cannot be silently replaced by a different activity type. Completed stages remain intact.
- **Surprise objectives.** Optional new mapped stops can appear at checkpoints, selected from the current profile and transport. Accepting adds a real objective and recalculates both adjacent legs. Declining leaves the original unchanged. Branches and physical events are not issued concurrently at a single checkpoint.
- **Difficulty scaling.** The difficulty preset (Relaxed, Balanced, Hard or Extreme) controls intensity. The activity-style and experience selectors control genre; the old excitement slider is removed. It adjusts automatic stage count, physical event severity, complication cap and event/branch chances. The planned intensity score is an estimate based on objective risks, count, transport switches, time utilization, and accepted conditions/complications—not measured in-game performance.
- **Mission diversity.** Recent generated plans and completed/ended assignments influence profile weighting, location preference and activity-chain reuse. Explicit user selections are preserved. Repeats remain possible when the available pool is sparse.
- **Failure recovery.** Reporting an unavailable or failed target offers same-role compatible replacement options and, where it won't compromise the profile, alternative activities. Retry the original, choose a verified recovery, or record partial completion. A failed accepted physical challenge may be marked as recovered if the original required transportation/equipment remains usable. A transport-changing challenge cannot be automatically rolled back. Recovered/partial runs are retained separately from clean success; no clean-completion XP is awarded for them.

All branches and complications are second-screen decisions, not injected Rockstar missions. They use real mapped points and actual/manual in-game actions; the app cannot confirm that a particular exercise is available in your save. Broader branching narratives, persistent career chains, live transit schedules, richer surprise types and true in-game telemetry remain future work.

## Atlas and discovery tracking

Browse or search imported categories and regions. Zoom or pan around the map; select a location from the map or list. Choose **Mark as found** to record a stunt, collectible, or other discovered point. You can mark a mission waypoint found from the Director as well. The Atlas has an independent **Hide found locations** toggle, and the generation settings contain **Exclude found locations**, allowing you to hide discovered points but still use them in missions, or exclude them from future assignments. Unhide points and select one to undo a found mark. Discovery status, mission history and settings persist in this browser's local storage.

## Live and offline data

The included `data-cache.json` contains a normalized snapshot of 18,984 gta6.gg marker records (source version 20261229-052816, generated 2026-12-29 05:28:23 UTC), with Open GTA 6 Map road, land, surface, rail, district and label geometry. The road network includes 6,337 source polylines and more than 100,000 graph nodes. The original map engine converts the gta6.gg game-coordinate system to Open GTA 6 Map units, assigns districts, draws original cartography and uses connected road geometry for pathfinding.

- Primary markers: https://gta6.gg/wp-json/gta6gg-map/v1/open/markers (API information: https://gta6.gg/apis/)
- Open GTA 6 Map vector data: https://gta6.fbritoferreira.com/ and https://github.com/fbritoferreira/gta6 ; data files `roads.json`, `land.json`, `surface.json`, `rails.json`, `districts.json`, `labels.json`.
- In **Data sources**, refresh the community data online, restore the bundled snapshot, or import an authorized JSON/GeoJSON dataset. An existing native-map cache can take precedence over the bundled snapshot. To sync from Node, run `npm run sync -- gg` (default) or `npm run sync -- open` for Open Map's location records. Note that the GTA6.GG source is recommended for specialized scenario categories.

**Attribution:** GTA6.GG and upstream GTAVIMap by Jean Ropke, and Open GTA 6 Map by fbritoferreira, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Source data was transformed to normalize coordinates/categories, omit imagery, classify geometry, and generate an original vector map and routing graph. The respective creators' licenses apply to their own contributions; game IP remains with its rights holders. Community data may be incomplete, inaccurate, duplicated or outdated. See the source pages for current terms.

**Expanded robbery targets (0.5.3):** The high-stakes mission style can target mapped banks, convenience stores, payday lenders, jewelry stores, pawn shops and liquor stores. Select the business family in Scenario variables, or leave mixed targets on. The three-store flight scenario retains its exact sequence. Restaurants and clothing shops are optional, conditional side opportunities only, with an unavailable-stop recovery that restores the main route. All are subject to native interaction, chapter, equipment, route and time checks; a mapped storefront alone is not proof of robbability.

**Cartography corrections (0.5.3):** Compared the broad geography at Waning Sands and the Vice City bay island chain with the official map. Four reviewed voids are filled using existing Open Map ring coordinates. Two missing built-up blocks are displayed as approximate street-derived envelopes, and mapped bay causeway segments have a light casing. No official artwork or manually traced coastline is used. Corrections are display-only, source-fingerprinted and do not change the road graph, marker coordinates, or original geometry. Remaining source gaps may still need review.

## Limitations

- No game telemetry, real-time NPC state, automatic control, or automatic completion detection. Vehicle spawns, bank and store activities, partner participation and stunts are conditional on the actual game and save. The app supplies candidate objectives, not guaranteed in-game jobs.
- Road paths are estimates based on community geometry; not lane-level navigation. Intersections and grade separations may be imperfect, and no live closures or turn restrictions are modeled. The app labels unavailable routes as unrouted instead of claiming an exact path.
- Flight and boat legs are directional only, not flight plans or navigable-water routes. Water escapes pass an additional map-coastline screen but channels and obstacles cannot be guaranteed. Altitude, aircraft clearance, actual stunt requirements and passenger capacity are not modeled.
- Transit stops can be used in assignments but real bus timetables, exact routes and transfers are not implemented. Real-world time and the game's time are not synchronized.
- Chapter gates are conservative and do not reflect every individual activity unlock. A mission may need a reroll if a target is not available.

## Tests

Run `npm test`. The suite tests source normalization, route geometry, all seven activity styles, compatibility rules, mapped delivery structure, found-location exclusion, chapter and equipment gates, physical complications, replacement, coastal screening, difficulty presets, activity-chain diversity, transactional branch insertion and failure recovery, and the app render/start smoke test. The smoke test runs the real UI module with a lightweight document stub; the map-view tests exercise clustering, zoom anchoring and a recording canvas.  it is not a full visual-browser or in-game playtest.

## Research references

- Rockstar Games: https://www.rockstargames.com/VI
- GTA6Transit reference: https://gta6transit.com/
- Any Austin (commute concept): https://www.youtube.com/watch?v=m8hc1ruWvuE

Unofficial fan companion. Not affiliated with Rockstar Games or Take-Two Interactive.

**Location details and stunt-first planning (0.5.3):** The full-width Atlas puts its location list below the map. Click a marker or list row for a detail panel, including available source notes, individually reviewed hints, secondary stunt completion, and editable personal notes. Ten stunt entries and four exact card editions have starter guide summaries with source links; other entries display only the available native/user notes. Five supported road-stunt conditions can drive compatible vehicle selection, crew and wanted-level planning. Personal-car, train timing and paired-stunt prerequisites remain advisory. Manual notes are preserved in discovery exports and can be included in imported progress.

## v0.5.4 — Gameplay-first location organization
The Atlas keeps native mission/import IDs and types unchanged, but now groups locations by gameplay purpose. Story mission chains, mysteries and Easter eggs, named characters and contacts, random encounters, Ultimate Edition locations, collectibles, treasure, sightseeing, stunts, races, sport, crime, stores, transport and vehicles have independent filter groups. Ultimate Edition tagging uses explicit source notes and the documented Wyman restoration series, not guesses about every location. Native source categories and model-level filters remain selectable; earlier saved filter states migrate. Location lists can be sorted by category, name, region, or original order and loaded in 250-record increments.

### v0.6.0 — Atlas & Navigation
- The Atlas and mission map each have a remembered Navigation toggle. Navigation keeps the existing layer and category selections, reduces terrain contrasts, suppresses extra map annotations and groups background markers more compactly.
- Four source road classes have distinct widths, outlines and colors, with minor/local detail appearing at closer zoom. The legend documents the source classifications. Street names are supported when explicitly supplied by the geometry; the currently bundled geometry has no road-name field.
- Road routes draw actual source polyline segments. Waypoint approaches, tolerance-snapped gaps and disconnected/air/water directional legs are dashed; the route is not confirmation of navigability, grade separation, traffic rules, or in-game vehicle access. No visual repair crossings are added to the routing graph.
- Keyboard pan/zoom and more generous mobile map controls. Existing storage keys and marker IDs remain unchanged.
- Preserves the unreleased aircraft access reporting work: player-reported aircraft west of Tequesta excluded unless access is verified or retested; report and reset individual spawns locally. No global profile/leaderboard service is implemented by this build.

Cloudflare continuous deployment enabled.

### v0.6.1 — Atlas performance & road quality

- Viewport spatial indexes for roads, terrain, rail, and markers; cached atlas filters and list sorting.
- Overscanned, bounded raster basemap reuses pixels while panning and during small interactive zoom changes. Labels return after movement settles, and road display geometry uses subpixel simplification without changing the routing graph.
- Seventeen reviewed disconnected community road fragments around the airport and Gloriana Key are hidden by default and excluded from routing. Enable **Unverified detached road details** to inspect them as dashed lines. These are topology-based flags, not verified claims that the roads do not exist in-game.
- Compact styling for short highway and arterial subdivisions reduces overlapping casing. All source geography, markers, saved discovery IDs, and mission data remain intact.

### v0.6.2 — Road junction readability
- Preserve exact shared vertices in display simplification and draw all casings before road interiors within each source class. Keep exact links between major routes visible at overview zoom.
- Persistent Atlas road legend; dedicated road reviewer instructions.

### v0.6.3 — Reference-map review
- Jean Ropke’s [community map](https://jeanropke.github.io/GTAVIMap/) provides a visual comparator, not a verified or authorized road-vector export. Its airport view distinguishes pavement/runways from surrounding roads; the existing mapped pavement category is more distinct now.
- Preserve normal width on exact, straight same-class arterial/highway subdivisions, while keeping short ramps compact. Connector widths respect current zoom. Optional all-road-class view bypasses visibility thresholds.
- Optional purple review rings at street zoom indicate reciprocal, closely spaced, facing source endpoints of the same class; they are candidates, not confirmed missing roads. They do not alter routing or source coordinates. No roads, names or classes are imported from the reference map.
- Whole-map land coverage screening and visual comparison found two additional developed blocks at Rockridge and Washington Beach. Bounded, fingerprint-guarded, street-supported display envelopes improve those visible holes without filling entire waterways. **Reviewed land corrections** toggles the raw land display. Muted enclosed-water color and lighter subpixel coastline outlines improve marsh readability while preserving original islands/channels. See [road and land review](docs/road-and-land-review-v063.md) for scope, limitations and reproducible screening.

### v0.6.4 — Player-informed road continuity
- Applies 41 bounded, user-reviewed visual joins (including G24) plus two additional inferred gaps along G24’s aligned highway corridor to the Atlas and mission-map basemap; G24's three original main-road pieces are displayed as highway. All feedback was unverified; these are approximate display edits, not verified routing connections.
- A separate geometric audit identifies 69 short lower-class pieces between exact, reciprocal highway anchors, plus nine facing cross-class gaps involving highways or main roads. Both inferred class and link corrections are enabled by default; disable the two road correction layers to inspect the original source.
- Exact feature fingerprints and endpoints guard all applied edits. Six unsettled feedback cases remain unchanged. Original source roads, discovery progress and route graph are untouched.

## v0.6.5 — Map Studio
Click the star next to “Leonida field atlas” at the bottom of the desktop sidebar, or open `/studio.html` directly. The editor opens the same bundled community geometry as the Atlas. It is a local drafting tool, not authenticated administration: no browser can write the shared map.

- **Roads:** click a line (zoom in first), choose from nearby candidates, reclassify or hide the entire original line or just the clicked edge.
- **Draw land / water:** click free-form points, select a fill, save the closed polygon. Add, move or delete draft vertices.
- **Edit boundaries:** select an existing land or surface ring (including water holes), then add, move or delete vertices. Only the selected ring displays handles. Zoom closer for dense vertices. The source order and dataset fingerprint guard edits.
- **Connect roads:** click endpoints (nearby source endpoints snap) and add bends if needed; choose a road class. Connections are visual only, not routed.
- Undo/redo, compare against published map, edit list, local draft autosave, and JSON export/import. Import replaces the local edit set and can be undone during the session. Existing discovery data is untouched.

After reviewing an exported JSON, a repository maintainer can run `npm run studio:publish -- /path/to/Leonida_Map_Studio_Edits.json`, then `npm test` and `npm run build:web`. Review and commit the generated `src/studio-published.js` to publish via Cloudflare. A different geometry snapshot rejects the edit set instead of applying it to the wrong roads. All corrections are display-only; source data and routing graphs stay intact. Manual edits are not official verification of game geography. Freeform overlays paint land cover in edit order; source boundary edits preserve other rings.

### v0.6.6 — Clear terrain view
Uncheck **Show roads & rail** in Map Studio to hide all road strokes, inferred links, gap markers, railway lines and street names while keeping land/water fills and selected vertices visible. Selecting Roads or Connect roads turns them back on. The checkbox changes rendering only; no geometry, routing, draft or discovery data is altered.

### v0.6.7 — Precise map editing
Lock map disables panning, wheel and pinch movement while allowing explicit zoom buttons. Edit boundaries and Join shapes lock automatically; Pan only unlocks. In Move point mode drag a vertex, or use the existing two-click move. Join shapes draws a width-adjustable, non-destructive terrain connector between two user-selected points; matching land/water fills visually join existing shapes without replacing source geometry. Save, undo and export use the existing draft format.

### v0.6.8 — Editor cache compatibility
Versioned editor script and stylesheet URLs prevent older cached code from loading with the new toolbar. The offline cache includes the versioned resources.

### v0.6.9 — Topology editing
Merge shapes selects two touching or overlapping matching-fill outlines, removes internal seams, and preserves holes. For water holes in the same mainland polygon, the union remains a hole. Merged geometry is editable and sources are hidden, not deleted; undo/export retain the original source edits. Join vertices welds adjacent handles or snaps one handle onto a neighboring boundary. The original connector is renamed Fill gap. Disconnected or point-only shapes require aligning edges or adding a connector first.

### Building footprints (v0.6.10)

The atlas includes 2,634 community-mapped building polygons from Open GTA 6 Map
([surface.json](https://github.com/fbritoferreira/gta6/blob/main/public/data/surface.json),
source blob `c3c486681c51fb5d0273c5bff4989b6313ba09ca`, CC BY 4.0).
The separately pinned layer retains the original map coordinates and existing
Studio draft snapshot. Buildings appear when zoomed in, can be disabled in map
layers, and can be selected and edited in Studio. Coverage is incomplete;
footprints do not establish interior access, gameplay availability, or routes.

### Road network reconstruction (v0.6.11)

The default atlas now uses an additional, independently switchable cartographic
continuity layer generated from the existing CC BY 4.0 Open GTA 6 Map vectors.
The snapshot-bound layer extends 54 pairs of facing road endpoints and 1,387
short, transverse junction gaps, and promotes 37 lower-class source fragments
that form a continuous corridor between matching major-road anchors. Three
long/unsupported water crossings were rejected. The source lines, mission
routing graph, collectible progress and Studio snapshot are unchanged.

Uniform major-road widths and a two-pass casing/interior renderer reduce the
appearance of fractured segments and dark junction caps. Smaller road classes
remain hidden at overview zoom. The Map layers menu offers **Rebuilt road
network (estimated)** and **Original roads only (comparison)**. The Studio
catalog includes the proposed connectors with their original stable draft IDs
so they can be reviewed, removed, or reclassified. Existing player-reviewed
roads remain active. Inferred links are visual estimates, not confirmed
in-game paths or routing shortcuts. Grade separations and exact road access
remain unverified.

Regenerate the pinned layer with `node tools/reconstruct-road-display.mjs`
after deliberately reviewing a changed source snapshot. A source signature
mismatch disables the generated layer rather than attaching corrections to
the wrong roads.
