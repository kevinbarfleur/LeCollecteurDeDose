# The pictures of the event cards

The relic, its niche and the walls of the gift's room are vector drawings, in the style of the ascendancies' emblems.
The site puts the relic's pieces together and lights them (`utils/cardFinish/eventPuppet.ts`, `utils/cardFinish/eventScene.ts`, `utils/giftWalls.ts`).

- `enamel.mjs`: the drawing engine (enamel, gold lines, gems), which gives each shape its colours, its height and its own light.
- `engraved.mjs`, then `engraved.py`: the relic's pieces and the Vaal orb on one sheet, and the niche.
- `engraved-walls.mjs`, then `engraved_walls.py`: the two idols and the walls behind them.
- `niche.py`, `walls.py`: the channels of the niche and of the walls, and how far the liquid runs in them.
- `stills.mjs`: the still pictures of the cards, shown without WebGL.
- `share.mjs`: the picture of a shared link.

To rebuild everything, from the root of the project, `<work>` being an empty folder outside of it:

```powershell
$env:CLEAN = '1'; $env:OUT = '<work>'
python tools/event-art/niche.py
python tools/event-art/walls.py
node tools/event-art/engraved.mjs <work>
python tools/event-art/engraved.py <work> public/images/event/engraved
node tools/event-art/engraved-walls.mjs <work>
python tools/event-art/engraved_walls.py <work> public/images/event/engraved
# with the development server running
node tools/event-art/stills.mjs http://127.0.0.1:3000
node tools/event-art/share.mjs http://127.0.0.1:3000
```

`engraved.mjs` also writes `utils/cardFinish/eventRelicSheet.ts`, which says where each piece is on the sheet.
