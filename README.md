<img src="docs/logo/ember-sprout.svg" alt="Emberglade logo" width="96" align="right" />

# Emberglade

A cozy top-down voxel survival game that runs in the browser, built with [three.js](https://threejs.org/) and Vite.

![Emberglade: the character standing in a green meadow with trees, flowers and a pond](docs/screenshot.png)

Gather, craft, farm and build by day. When night falls it gets cold and gloomlings come out, so light a campfire, put on some armor, or get behind your own walls.

## Screenshots

| | |
| --- | --- |
| ![A village square with a hearth, villagers, slate-roofed houses and a fenced field](docs/screenshots/village.png) | ![A cliffside castle with a brick keep, slate towers and an outer ward](docs/screenshots/castle.png) |
| **Villages** of timber-framed houses round a square, with villagers to trade with | **Castles** with round towers under spires, a gatehouse fifteen tiles tall and a hoard |
| ![Pink and purple trees of the Blossom Grove beside the Autumn Woods](docs/screenshots/blossom-grove.png) | ![A sandy shore with kelp growing in the shallows](docs/screenshots/coast.png) |
| **Biomes** that run into one another: Blossom Grove and Autumn Woods | **The coast**, with kelp in the shallows and open ocean beyond |
| ![First-person view of a field of parked vehicles, with a crosshair and an axe held in the lower right](docs/screenshots/first-person.png) | ![A motorbike, buggy, tractor, car, tank and light aircraft parked on a field, seen from the driver's seat of the car with Fuel and Condition meters](docs/screenshots/vehicles.png) |
| **First person** (`V`): a crosshair and the held tool, here beside a tractor | **Real-scale vehicles**, with Fuel and Condition meters while you drive |
| ![The inventory beside the Vehicles tab of the crafting list, open at the light aircraft and its parts](docs/screenshots/crafting.png) | ![The character sheet with five stats, the bonus worn gear adds to each, and a three-branch skill tree](docs/screenshots/character-sheet.png) |
| **Inventory and crafting** (`Tab`): every vehicle lists its frame and parts | **Stats and skills** (`K`), with what your gear adds shown apart |
| ![The Enhance tab offering the next rank for a worn copper helmet, chestplate and leather boots](docs/screenshots/armor-enhancement.png) | ![The world map showing a coast, its named settlements and the sea](docs/screenshots/world-map.png) |
| **Gear upgrades**: three ranks a piece, each adding one to its stat | **World map** (`M`) with settlements marked |
| ![The game on a phone held sideways, with a stick, action buttons and the view button beside fullscreen](docs/screenshots/phone.png) | |
| **Touch controls** on a phone | |

## Features

- **Infinite seeded world** of whole continents and open oceans thousands of tiles across, with deep trenches and broad inland mountain ranges that climb to snowy peaks, one Frozen Wastes region and one Volcanic Lands region per world, and five lowland biomes (Green Meadow, Autumn Woods, Blossom Grove, Pine Forest, Sandy Flats). Everything is generated as you walk and nature regrows over time.
- **Rugged country:** three kinds of land rise out of the gentle lowlands, and their rock is truly three-dimensional: it overhangs, arches over and hollows into caves you can walk through. The Stack Coast has sheer limestone islands and sea stacks joined by arches a boat can pass under. The Tablelands are flat-topped plateaus in tiers, with forest on top. The Canyon Lands are sandstone mesas cut by winding canyons, with rock pillars and natural bridges. Every island, plateau and mesa has a trail to its top.
- **Mine anything:** every block of ground can be broken, from above, below or the side, with whatever is in your hand; a shovel makes short work of earth and a pickaxe of stone. Under the turf is earth, then stone, with coal, copper, iron and crystal the deeper you go, down to bedrock. Lay earth and stone back as blocks to fill a hole, raise a step or wall off a tunnel. Your hand reaches 4.5 blocks from your eyes in every direction, to lay, place, mine and take down. To build a pillar under your feet, hold a block, put the cursor on your character, then jump and right click. Ground beside water, and the bed of a pond or the sea, can be dug too: dig the surface down below the water next to it and the water pours into the hole (a tunnel dug under the ground stays dry); lay blocks back up to the waterline and it is dry ground again. Your tunnels stay yours: nothing follows you into them.
- **A camera that stays with you:** on foot the camera follows close behind you, Minecraft-style, in the open, underground and down a canyon alike, so it never zooms away on its own; rock in the way only brings it nearer for as long as it is in the way. Wheel or pinch to stand it further back. Riding, it pulls back for the wide view a vehicle needs.
- **Underground:** turn the camera to look along a passage, up at the roof or down a shaft, and mine what you point at. It is dim down there, dimmer the farther from daylight: hold a torch, or set torches on the floor and the walls. Castle and village ground can be dug like any other.
- **Live in the rock:** walls, floors, doors, a bed, a chest, a workbench, a campfire and tilled soil all go on the floor of a cave you dug and on ledges and arches of rock, wherever you stand, and a piece is only within reach if its floor is within a storey of your feet. Rock overhead shelters you like a roof. Crops under rock grow only with a torch, lamp, lantern or fire within three tiles, and rain does not reach them. Mine the floor under your things and they come back to your pack.
- **Creatures keep to floors:** monsters, animals, villagers and mounts stand on a real floor of the ground. A cliff is a wall to anything that cannot climb it, a monster over your tunnel cannot bite you, and rock stops spit, bolts and blows. Monsters can follow you into a cave you dug, but they meet the walls and doors you build; dark caves breed their own, at any hour, until you light them; and monsters under rock survive the dawn. Rain stops at the highest roof or rock, so caves stay dry.
- **Life on the rock:** grass, flowers, bushes and even trees grow on the broad tops of arches, overhangs and ledges, and natural caves are not empty: glowcap mushrooms glow blue-green on their floors (eat them raw or roasted at a fire; they light crops within three tiles and keep cave monsters from being born near them), with crystal to mine and a little ore. In the dark of a cave you dug, glowcaps slowly spread from ones already there, as long as no torch or fire is close.
- **Dressing and distance:** moss and lichen grow down the rock faces from their lips, and vines hang down some of the cliffs of the rugged country: press into one to climb it (it uses stamina; jump to let go). Landmarks stand in the wild, 200 or more tiles from the start: a ruined tower with a chest on its upper floor, a lighthouse with a lantern room, a wooden pier running out into the sea, and a shipwreck on the beach with a chest in its hold. The big map names them in teal once zoomed in. Their chests are treasure chests, and some hold a treasure map: read it (right click) to mark a buried chest near a landmark on the map. A lighthouse keeps night creatures out of 28 tiles of coast and has a safe bed in its lamp room, and the ruined tower can be restored: with 30 stone, 15 wood and a light in your hand, press F on its cold hearth to build it again, with a bed, a chest and a hearth of its own. A far terrain layer, hazed by distance, shows the land beyond the loaded chunks as far as the horizon. Worlds saved before landmarks have none.
- **Ports and cargo runs:** some coasts hold a port: a broad wooden deck out over the sea, lit along its edge, with a shed of crates and a harbourmaster who trades in fish, kelp and pearls and sells oars, sails and torches. He sets cargo runs: 2 to 6 crates to carry by boat to another port 120 to 900 tiles away, paid in coins and experience by the distance and the crates. Bring an empty boat alongside (a boat's hold takes six) to load, sail to the other port, and speak to its harbourmaster with the boat alongside to unload. A boat that is wrecked takes its cargo and the job down with it, and a loaded boat cannot be picked up until it is unloaded or the job given up. Ports are named on the big map. Worlds saved before landmarks have none.
- **Ships:** two ships for the sea trade, built like the boat from a hull and parts, with no fuel. A cutter is quick and holds twelve crates; a galleon is slow and tough, holds twenty-four, and fires two cannons (click to fire) whose shells burst as they go under the water, hurting the creatures of the sea. Hulls are crafted at a workbench (the galleon's needs gold bars) and a harbourmaster sells them, and cannons, dear. With a ship alongside, a harbourmaster sometimes offers a big run of eight crates or more, loaded into the nearest ship with room.
- **Caves with chambers:** the winding passages through the rugged country now open out into chambers, wider and roofed up to eight high, with bluish dark stone floors, spires of rock you can break for stone, and thicker glowcaps, crystal and ore. The heart of some caves holds a rich chest (tier three or better) guarded by a golem of three times the strength, which wakes when you come within twelve tiles and stays down once beaten. Worlds saved before chambers keep their old passages and have none.
- **Canyon rivers:** streams run along the floors of the Canyon Lands: fresh water you can wade and drink, widening into deep pools you swim and sail a boat on. The river steps down in waterfalls, drawn as a streaked white sheet; the water carries you over the edge into the pool, unhurt, and a fall of up to two tiles can be swum back up from the pool below; the pull at its lip is weaker than a swimmer going against it. Small fish swim in the deeper pools too, and can be caught like those of the sea. The sea is drawn in five bands of depth, from pale turquoise shallows to deep blue, with a lighter line where wading ends.
- **Deep ores:** below the iron lie silver and gold, then diamond, and starmetal just above the bedrock. Each makes a pickaxe, an axe, a sword and a suit of armour, better and longer-lasting the deeper it came from; diamond and starmetal picks break stone in a single blow, and their armour turns aside more of every hit than copper ever could.
- **Lightning katanas:** three thin, curved blades. Each blow sends lightning from the blade into the foes near the one you hit. The Sparkreed katana (silver) sends it into one foe. The Stormline katana (diamond) sends it through three foes and stuns them. The Nightbolt katana (starmetal relic) calls lightning down from the sky on every third blow. In Armament Will the lightning turns black and crimson, hits harder and goes further, and the Nightbolt calls it down on every blow. Small arcs crackle along a held katana's blade. A katana fights in three stances (`src/game/combat/katana-stances.js`; middle-click or 0 changes it): **Middle** (two hands at the waist, blade straight ahead): diagonal cut, horizontal cut that pushes light foes back 1 tile, then a thrust that steps 2 tiles in, goes through resistance and pins the foe for 0.3 s; hold the right button to guard the front, and a guard raised within 0.2 s of a blow deflects it for no stamina and staggers the attacker. **High** (blade over the head, back over the right shoulder): 30% slower walk, no guard; an overhead cleave after a 0.4 s pull back that breaks a rallying boss's guard and sends a 2-tile shockwave with a red trail, then a rising cut that throws small foes 2 tiles up; 0.5 s recovery after each. **Sheathed** (iai crouch): hold attack 0.6 s until the hilt flashes white, release to dash 5 tiles at the nearest foe, cutting everything on the line; press again within 0.3 s to snap the blade home for more damage on all of them. No jump during the charge. Craft them at a workbench (each from the one before), or take them from Kitsune, Thunderbirds and the Behemoth.
- **Better gear all round:** armour and clothing take enhancements too: golem plating or diamond studs for more armour, a fur or crystal lining against the cold or the heat, feather padding to move faster. A finished vehicle takes silver, gold or starmetal running gear to go faster, and diamond plating to shield its rider.
- **First-person view:** press `V`, or use the view button beside fullscreen on a phone, for a Minecraft-like eye-level view with a centred crosshair and the held item in the lower-right. It works on foot, underground, underwater and in every vehicle.
- **Water:** wade through ponds and shallows and swim in deep water, which drains your energy. Dive under the surface on a limited breath of air. Jump at the surface to leap clear of the water, onto a higher bank or up the next pool of a river; swimming up always wins over diving. Sea water is too salty to drink.
- **The sea floor:** kelp, clams with the odd pearl, coral, and iron ore in the deep. Fish to catch, and snappers that hunt swimmers. A diving mask doubles your air.
- **A random start:** every new world begins somewhere different: gentle lowland with trees, fresh water and the sea within a walk, never at a settlement's gate, in the water or in a harsh region.
- **Story or Exploration:** a new world asks how to begin. In **Story** you wake beside Hesper's camp, a lone tent and fire in the wild, with a task for your first day. In **Exploration** you wake somewhere a long walk from it (300 to 700 tiles): its smoke shows from 200 tiles off, and villagers will tell you which way it lies. Either way, Hesper, the seal-watcher, has a three-day prologue: a fire before dark and a night lived through, then tools, a shelter and a bed, then the nearest village and back. It ends with the tale of the Unmade Titan, the twelve seals and the Twelve who guard them, and she marks the Twelve's sites on your map. Worlds made before this are Exploration worlds with the camp waiting somewhere.
- **The Twelve:** one great creature of each country guards a seal of the Unmade Titan at a fixed site of its own, from the Griffin (level 35) to the Dragon Lord (level 940), each a boss with twice the health and half again the blow of its level, graded outward from Hesper's camp so the gentlest is nearest. Each site shows as **?** and its country on the world map once Hesper has told of them, and is found by coming within 60 tiles. A guardian waits at its site, never comes back once slain, and leaves its seal stone open: Use the stone to take the seal. The HUD names the next seal; Hesper wants to hear of each one, and closes the chapter when all twelve are brought back to her. Saves from before this get their sites on load.
- **Waking where you last made camp:** fainting no longer always sends you back to the start. You wake at whichever of these happened most recently and is still there: the campfire you last placed or used, the spot where you saw the last dawn, or the bed you last slept in. If a fire or bed is gone, or the spot is blocked, the one before it is used, and the original start is the last resort. The maps and compass mark where you would wake.
- **Vehicles:** a boat to cross open water without tiring, and a submarine that dives, holds its depth, carries its own air and lamp, and keeps sea creatures off you. On land there are a motorbike, a trail buggy, a tractor, a motor car and a tank.
- **Real-scale vehicles:** a tile is a metre, and every vehicle is its real size beside you: a 2.2 m motorbike, a 3.2 m buggy, a 4 m tractor, a 4.5 m car, a 5 m boat, a 6.5 m tank and an 8 m submarine. They take up that much ground too: a vehicle is set down, and driven, only where all of it fits, so a tank will not squeeze through a gap a motorbike rides through.
- **A light aircraft:** build a 9 m, 11 m-wingspan aeroplane from an airframe, landing gear, two wings, an engine, a propeller, flight controls, a fuel tank and a seat. Set the airframe down in a wide clearing. `Space` (or pushing forward) takes off, `Space` climbs, `Shift` sinks, and `F` lands it: it looks for the nearest open, level ground with room for its wings (up to about 96 tiles away, ahead before behind), flies itself in and parks there. `Space` on the way in pulls it back up. Over open sea or rugged country with nowhere to land, it stays up and says so.
- **Fuel:** everything with an engine has a tank that lasts nine or ten minutes at full speed; the sailboat needs none. Fuel burns only for ground actually covered (and a little for an aircraft's climb), never while parked. Make an empty canister from two iron bars at a workbench, fill it with three coal at a campfire, then hold it beside the vehicle and press `F` for a quarter of a tank; the empty comes back. On an empty tank a vehicle stops, and an aircraft settles to the ground. A vehicle you pick up keeps the fuel and condition it had.
- **Condition and repair:** a vehicle takes part of every blow meant for its rider (a quarter on an open one, half in a submarine, three quarters in a tank) and wears for it. At nothing it is wrecked: it stops, puts you out somewhere safe, and stays where it is until mended. A repair kit (an iron bar, wood and two fiber at a workbench), held beside it with `F`, restores a quarter of its condition.
- **Fuel and Condition meters** show while you ride, and the Use prompt beside a vehicle says what `F` will do: Repair, Refuel, Fit part or Board.
- **Gathering and tools:** pick sticks, stones, flowers, fiber and berries by hand; chop trees with an axe; mine stone, coal and copper with a pickaxe.
- **Crafting:** a list of recipes in tabs, each showing what it needs against what you have, with a Craft button (Shift makes 10). More recipes unlock beside a workbench or a campfire. Every item icon is rendered from its own voxel model.
- **See-through cover:** trees and walls between you and the camera thin out around the character, so you never lose sight of them.
- **Farming:** till soil, plant seeds, water them and harvest wheat to bake bread.
- **Survival:** health, food, water and energy bars. Eat, drink at ponds or from a flask, and catch your breath after sprinting.
- **Day and night:** a full sky with sun, moon, stars and clouds, and a gradual dawn.
- **Creatures:** gloomlings, brutes and spitting spitters hunt you after dark; golems guard the mountains at any hour. Fight them with swords, or stay near campfire light. Further out, twenty denizens of the countries span levels 50 to 970, one or two to every country and the open ocean: the Unique ones (below level 150) roam their own country by day and night, coming only for players within 30 levels of them, and the greater ones keep marked territories there alongside the country's Legendary creatures. Above Unique the tiers run Legendary I to III (levels 150 to 499: the 24 country creatures that are not of the Twelve, the Hydra and most denizens), Mythical I to V (the Twelve only, 500 to 949), Abomination (the Behemoth and the three greatest denizens, 950 to 999, rarely met) and Absolute (the Unmade Titan, 1000).
- **World map:** press M for a full map of the land and sea around you, with your start, bed, vehicles and dropped pack marked.
- **Glider:** jump from a height and glide. **Weather:** real falling rain with splashes and sound, which waters your fields.
- **Harsh regions:** the Frozen Wastes and the Volcanic Lands each lie in one place, marked on the world map. The Frozen Wastes cover a whole stretch of land and the sea beside it, frozen into an ice sheet you can walk across. The sea of the Volcanic Lands boils, and only a submarine can cross it. Going in without fur or crystal gear drains your health fast, and the deeper you go the more pieces you need. Snow falls harder toward the heart of the wastes; ash drifts over the volcanoes.
- **Armor and bags:** woven and copper armor reduce damage and night cold; bags add inventory rows.
- **Five-piece armor:** every family of clothing and armor has a head, body, arms, legs and feet piece: gloves and trousers for woven and leather, mittens and leggings of fur, crystal gloves and leggings, and gauntlets and greaves in every metal.
- **Armor sets:** wear pieces of one family together (woven, leather, fur, crystal, copper, iron, silver, gold, diamond or starmetal) for a stat bonus at three pieces, and a second stat plus a passive such as faster movement, slower hunger, extra armor or climate protection at all five. Each set has its own pixel badge, its worn pieces glow in the set colour, and a full set wears a faint aura of motes. Set bonuses are separate from gear, outfit and enhancements.
- **Gear stats:** every piece of clothing and armor adds to one fixed stat while worn. Woven pieces give +1 Agility; leather gives +2 (Vitality on the tunic, Agility on cap and boots); fur gives +2 Hardiness; the diving mask +2 Endurance; crystal heat gear +3 Endurance; copper armor +3 (Vitality on the chestplate, Strength on helmet and boots). These sit on top of the points you spend and never use them up; the character sheet shows them apart, as in `Strength 3 (+5 gear)`. Taking gear off never leaves you with more health or energy than you can now hold, and putting it on does not refill you.
- **Adventurers' Guild ranks:** rise from F through E, D, C, B, A, S, SS and SSS to EX, the highest of all, by guild quests, a trial and a fee. Every promotion hands you that rank's own five-piece armor set, never crafted and grander with every rank, from the green Fledgling plate at E to the iridescent Transcendent set at EX. A full set of rank S or above lets you fly: jump, then press jump again in the air; jump climbs and sprint sinks. Rank EX also grants the EX arts: double damage, health and mana, skills past their usual limits, a fatal blow turned to full health once a minute, and three arts of its own to cast.
- **Gear upgrades:** in the Enhance tab each worn piece takes three ranks, one at a time, each adding one more to its stat: +1 for a copper bar and a crystal, +2 for two iron bars and a golem core, +3 for a rimeglass, an emberglass and a golem core. The rank stays with the piece through chests, saves and a dropped pack.
- **Base building:** walls, doors, floors, fences, beds and chests, with a placement preview. Creatures cannot cross walls or step on built floors.
- **Hunting and light:** hunt deer for meat and hide, and carry a torch to see at night.
- **Wear and loss:** tools wear out, and fainting leaves your pack where you fell for you to fetch.
- **Minimap** with markers for where you would wake, your dropped pack and nearby creatures.
- **Sound and music** synthesised in the browser, with volume sliders.
- **Menu:** worlds, character, settings and controls as tabs, on the title screen and when paused. Three world slots, export / import, volume, and rebindable keys.
- **Character:** every look is freely combinable, and no option is tied to a gender. Choose five builds and three heights, fourteen hairstyles, facial hair, face details and colours, an accessory, and one of six free starter cuts (Trail Shirt, Layered Tunic, Work Apron, Long Coat, Wrapped Top, Field Vest), with a live preview. Undo, Redo, Randomize and Reset to default are always at hand, and every swatch has a spoken colour name.
- **Wardrobe:** twenty craftable outfits from Normal to Mythic are in the Clothing tab, each with its own silhouette. Crafting one unlocks its look for good in that world, even if you later drop it; wear any unlocked look from the Character menu. The outfit itself is a physical item for the separate Outfit slot beside your armor, giving one fixed perk (+1 for Normal up to +6 for Mythic) without replacing armor, bags or climate gear. Preview any design, locked or not, before you commit.
- **Twelve keepers:** one boss in every kind of place (each lowland biome, the mountains, the deep sea, the Frozen Wastes and the Volcanic Lands). The world map shows a bearing to each; find the site, bring the right sword and gear, dodge the ground it marks before each blow, and restore its hearth. Each one unlocks a carving, and the twelfth ends the long dusk.
- **Animals:** deer, foxes, boars, hens, rams, hares, grouse and cinder newts, each in its own biomes. They are jointed figures: legs step, heads dip to graze or peck, tails wag, hares bound and newts wriggle. Lead farm animals with wheat, feed a pair inside a closed pen to breed them, and gather eggs and fleece from tame ones.
- **Homestead:** roofs that lift out of view when you step under them, stairs, windows, brick walls and floors, tables, chairs, bookcases, cabinets, lamps and flower boxes. Turnips and pumpkins grow alongside wheat at their own pace, gates close a pen, and a cistern waters the crops beside it.
- **Villages and castles:** every world has villages of two- and three-storey timber-framed houses under steep gable roofs, set round a paved square with a hearth, a well and market stalls, with a chapel and its bell tower, an Adventurers' Guild hall with its guild master, an inn with tables outside, chimneys and porches, and gardens, fields, orchards, barns and a round tower beyond; and cliffside castles built far above a person's height: a 91-tile outer wall seven storeys high with round towers under tall spires, a gatehouse whose arch is four storeys high and whose teeth stand fifteen tiles up, and on the raised court a walled citadel around one of three keeps (a palace with a great tower seventeen storeys high, a twelve-storey square donjon, or a twin-towered hall), round or square towers throughout, and a hoard. Spiral stairs climb every round tower to the wall-walks. Follow the stone stair along the south cliff face to enter the outer ward. Cobbled highways, lit by lanterns, join each village to its nearest neighbours, and creatures keep off them. Both maps mark them. Villagers stand about the square; press F (or Use) beside one to trade for Glade coins. Farmers, hunters, smiths and traders each buy and sell different things.
- **Enhancing:** creatures drop shards, tusks, venom, fangs and cores, and animals give feathers, wool, bone and hide for leather. The Enhance tab works one of eight effects into the tool or weapon in your hand: poison, fire, chill, life-steal, weight, sharpness, speed or durability.
- **Accounts:** with cloud storage set up, sign in from the Worlds tab to play the same worlds on your phone, tablet and computer.
- **Castle roofing** — At a workbench, turn floors and fiber into batches of four roof pieces: stone floors make slate, brick floors clay tile, wood floors shingle. Each tier climbs a tile, from eave to crown, so a roof can span eleven tiles. For a five-tile tower, lay eave slopes and corners around the outside, pieces of the next tier one row inward, and a peak in the centre. Use the rotate control (default `T`) to aim each slope uphill. For a long hall, run a ridge along the centre instead. The castle barracks has a roof you can take apart to study, beds below and storage upstairs. The lookout at the top of the great tower has a chart table that locates another settlement.
- **Multi-storey houses:** build up to nineteen storeys. Stairs climb a whole storey the way you face, upper floors rest on what is below, and walls, doors, windows, furniture and roofs go on any storey. Aim at a face to put a piece against it: on top of the block below, or beside the block you point at, at any height in reach. Press `[` and `]` (or the Layer buttons on touch) to choose a storey by hand instead. Indoors, everything overhead lifts out of view. Wood, stone and brick each have walls, floors, stairs and a roof.
- **Built from parts:** every vehicle, from the boat to the aircraft, starts as a frame set down in the world and takes its parts one at a time. The Vehicles tab lists each one's frame and parts, and once the frame and every part are in your pack, **Assemble** puts the whole vehicle together in one go. On a touch screen, Place sets a vehicle down on the nearest spot in reach where all of it fits.
- **Treasure chests:** rare finds, about one to every 8,000 tiles of land and a few more on the seabed, in seven tiers: Common, Uncommon, Rare, Epic, Legendary, Mythic and Celestial. The better the tier, the brighter its bands and the richer the hoard. Every chest near you wears a faint white sheen; a Hunter or a Forager (or anyone with a rank in the Hunter branch) sees it glow in its tier's colour from much further off.
- **Aimed skills:** hold a skill's key or button to ready it, and a reticle marks where it will land, with a ring for its area; in third person a dotted flight path runs from your hand to it. Let go to cast. On a touch screen, drag the finger on the skill button to steer where it lands.
- **Levels, stats and skills:** earn experience from everything you do, up to level 100. Each level gives a stat point (Vitality, Endurance, Hardiness, Strength, Agility) and every third a skill point for a three-branch tree (Survivor, Explorer, Warrior). Press K for the character sheet.
- **Compass:** a strip across the top shows where the camera looks, with home, your markers and found keepers at their bearings.
- **Map markers:** click the world map, or right click the minimap, to pin up to five markers. Each one stands in the world as a beam of light with a turning gem, and a tag on screen shows the distance and points the way when it is out of view.
- **Harsh-region rewards:** rimeglass and emberglass make the best pickaxe and axe in the game, one-time hoards lie hidden in both regions, and every keeper leaves spoils.
- **Touch and gamepad** controls, a graphics quality setting, and a per-world difficulty.
- **33 guided goals** to learn every system, and autosave in the browser.

## Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` | Move (relative to the camera) |
| `Shift` | Sprint (uses energy); in deep water, dive |
| `Space` | Jump up ledges; under water, swim up |
| Left click | Use tool, mine, pick, harvest, attack |
| Right click | Place, lay earth and stone, plant, water, wear |
| Right-drag, `Q` / `E` | Turn and tilt the camera; tilt low to look at the sky |
| `R` | Reset the camera |
| `V` | Toggle first-person view; move the mouse to look while the pointer is captured |
| Mouse wheel | Zoom |
| `1`–`9` | Select a hotbar slot (drag slots to rearrange) |
| `Tab` | Inventory and crafting |
| `M` | World map (scroll to zoom) |
| `C` | Eat |
| `X` | Drink (next to a pond, or from a flask) |
| `F` | Use a bed, chest, campfire or workbench; get in or out of a vehicle; beside one, fit its next part, or repair or refuel it with a kit or canister in hand |
| `Space` / `Shift` in an aircraft | Take off and climb / sink; `F` flies in to the nearest clear, level ground and lands |
| `Shift` / `Space` in a submarine | Dive / rise |
| `K` | Character sheet: stats, gear bonuses and skills |
| `Esc` | Pause |

## Run it

Requires [Node.js](https://nodejs.org/) 20 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:5173. Add `?play` to the address to skip the title menu.

Animation prototype: open `/animation.html` on the dev server for the **Motion lab**.
It uses the game's real first/third-person character and weapon models in an isolated
training ground, without loading or saving a world. Compare **Fluid prototype** with
**Current game**, try sword/axe/pickaxe/staff/bare-hand poses, loop swings, preview
walking/running, and adjust body twist, stroke duration, guard bend, first-person sway,
breathing and grip placement. Sword cuts have a slow wind-up, a fast cut with follow-through,
a blade trail on the fast part only, and a training dummy that takes hit-stop, shake and a red flash.
Press again during a recovery to chain up to three cuts. Pick a sword stance: drawn, low guard (the tip rests just above the ground), two-handed long sword (its third cut is a spin leap that slams the ground) or draw from the sheath (iai: a deep crouch with the sword sheathed at the left hip; each cut draws it and the recovery puts it back). Pick one of the three katanas to try the draw with. Weapon placement sets blade length, grip, guard angle and blade roll; the blade keeps the game's grip and turns its edge into each fast cut.
In the game every sword carries its own attack pattern: katanas fight in their three stances (game/katana-stances.js times the moves; the Motion lab lists their poses), greatswords (claymores, cleavers, the Dawnbreaker, the Sovereign's blade) take the two-handed stance with the leap slam, rapiers and duelists' blades (silver rapier, Delver's fang, Runeblade) hold the low guard, and other swords take the drawn stance. A weapon sets its pattern with `stance` in its item entry. **Save to game** stores the timing and placement on this device for all of them; **Reset to default** clears that, and **Use the game's swing** goes back to the game's own animation. The game still decides when a swing happens and what it hits. Drag the
stage to look; focus it to use WASD, Shift, Space (jump), and F (swing). Slow motion,
pause, and JSON tuning export help inspect the result. This is an experimental spike;
the lab's own stance picker is only for trying a stance out. It is not included in the production build.

The dev server is for developing: vehicles never run out of fuel there (the Fuel meter reads `∞`), and `P` drops you into an aircraft on the spot and removes it again when you land. A production build (`npm run build`, then `npm run preview`) plays as players get it: fuel burns, and an aircraft has to be built.

Other scripts:

```bash
npm test        # unit tests for the game rules (Vitest)
npm run build   # production build into dist/
```

## Phones and tablets

Hold the device sideways. The left thumb moves the stick; the right thumb has Tool (hold to keep swinging), Place, Use, Jump and Run. On a tablet every control grows with the screen, so the buttons stay a thumb's width. Beside a vehicle the Use button names what it will do (Board, Fit part, Repair, Refuel), and while you ride it reads Get off, or Land in the air; Jump climbs an aircraft and Run sinks it. In deep water the buttons read Jump (or Up when under) and Dive: hold Dive to go down. The view button beside fullscreen toggles first person. Drag one finger on the world to look around, in first person too; there the centred crosshair is the target. Tap the ground to aim in third person, tap a foe to strike it, double-tap a creature to see its card, and pinch to zoom the third-person camera. Tool snaps to the nearest foe in reach, so a sword fights instead of digging; with a bow or a staff it shoots at the nearest foe, and while one is close it stays Attack instead of offering to eat or drink. Your Chronicle is the book beside the pack at the end of the hotbar.

On any device, when the frame rate stays under about 25 a second for a couple of seconds, the world is drawn at a lower resolution, a step at a time (never below half), and sharpened again once it runs smoothly. Choosing a Scene quality in Settings starts it at full resolution again.

## Cloud storage (optional)

The game saves in the browser and needs nothing else. To also keep worlds, progress and milestones in your own [Supabase](https://supabase.com) project:

1. Create a project, open the SQL Editor and run [`supabase/schema.sql`](supabase/schema.sql).
2. Turn on Authentication → Sign In / Providers → Anonymous sign-ins.
   - For player accounts (a name and a password, no email), also run [`supabase/accounts.sql`](supabase/accounts.sql). Without it everyone plays as a guest.
3. Copy `.env.example` to `.env.local` and fill in the project URL and anon key (Project Settings → API). On Vercel, add the same two variables to the project and redeploy.

Each browser then signs in as an anonymous guest and can only reach its own rows. The Worlds tab shows the connection and has buttons to save to, and load from, the cloud; the game also syncs every few minutes while you play.
## Project layout

- `src/main.js` starts the game. `src/core` holds shared settings, sound, cloud access, and noise functions.
- `src/game` groups rules for combat, creatures, equipment, progression, settlements, and story. Use `simulation` for the game loop and `persistence` for save and sync code.
- `src/world` groups terrain, geography, settlements, and world features. Use `generation` for world generation and state.
- `src/render` groups cameras, character models, creature rigs, equipment models, effects, and environment rendering. Use `engine` for the shared voxel and model tools.
- `src/ui` groups controls, equipment, the HUD, maps, menus, rankings, settlements, skills, and story screens.
- `src/dev` contains the animation lab, arena, bestiary, and performance overlay.
- `tests` groups Vitest suites by system. Use `npm test -- <file-name>` to run a suite by name.
- `scripts` groups account tools, asset tools, performance checks, and reports.
- `docs` – design notes and the screenshots above (`docs/screenshots`)

## Credits

- Sun and moon sprites from the [Kenney Voxel Pack](https://kenney.nl/assets/voxel-pack) by Kenney (CC0).
- Everything else in the world (terrain, trees, characters, creatures) is built from voxels in code.
