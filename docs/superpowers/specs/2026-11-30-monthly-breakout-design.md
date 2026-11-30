# Giants in their circles, and the monthly breakout

## Goal

The great creatures (Legendary, Mythical, Absolute) feel huge: they walk straight over the country and
knock down what stands in their way. They stay in their territory circles, except once a month, when
the field that holds them weakens and one breaks loose to march on a castle, with warning given three
days ahead.

## Decisions (agreed with the user)

- "A month" is 30 game days (`BREAKOUT_EVERY`). The first breakout is on day 30.
- The monthly breakout replaces the old disasters (every 5 to 7 days). Nothing else brings a great
  creature out of its circle. Hunts still wake one at home, as now.
- Who breaks loose: picked at random from the land territories within 600 tiles of the player that
  are alive, have a castle within reach, and are within the player's level reach (`withinReach`).
- Every great creature on land is a giant (all Legendary-and-above land creatures, whatever their size).
- At the castle it wrecks for about two minutes (`CASTLE_STAY`, 120 s), unless slain first, then goes home.

## Giants at home

- Territory radius 24 → 25 (50 tiles across).
- A creature at home wanders anywhere within 80% of the radius (not only the 8 tiles around the middle)
  and never steps outside the circle. A chase stops at the edge.
- A giant walks straight at its quarry, and does not path round obstacles. What blocks it:
  - natural pieces (trees, rocks, bushes: not placed by the player, not part of a settlement) fall at one
    blow and regrow on their usual days;
  - built pieces take `SMASH_HITS` (3) blows, as in raids;
  - chests holding things, hoards, caches and lost packs are never touched;
  - ledges up to 3 and drops up to 6 do not stop it; water and lava do, and it steps round them.
- The same walking (`src/game/giants.js`) is used by a giant on a raid.

## The monthly breakout

1. **Warning**, 3 days before (`WARN_DAYS`): the creature and the castle nearest its territory (within
   `CASTLE_REACH`) are chosen and announced with a large on-screen banner (`herald` event). The banner
   repeats each dawn with the days left. The HUD lists it, and the big map and minimap mark the territory
   and the castle. If the player slays that creature before the night, the field holds: no raid this month.
2. **Breakout**, at dusk on the day: the route is the straight line from the territory to the castle.
   Every village whose edge is within `PATH_WIDTH` (10) tiles of that line is a stop on the way, in order.
3. **March**: the raid runs whether or not the player is near. While the player is more than 60 tiles
   away, the creature's position moves along the route at its own speed, or faster when the route is
   long (the whole march takes at most `MARCH_TIME`, 240 s). Within 60 tiles it appears where it is and
   walks for real. Leaving takes it off the map again, keeping its health.
4. **Stops**: at a village it wrecks for `VILLAGE_STAY` (60 s), at the castle for `CASTLE_STAY`
   (120 s). Seen, it batters the nearest standing piece within its reach. Unseen, the stop loses
   pieces in proportion to how long nobody watched (`VILLAGE_BREAKS` 10, `OFFSCREEN_BREAKS` 20 for the
   castle). Everything broken is rebuilt 3 days on, as before.
5. **End**: slain (bounty, share, King's gold, castle pardon as before), or its castle stay is up: it goes
   home with its wounds. Natural dawn no longer ends a raid. Sleeping or fainting fast-forwards it: the
   rest of the route is wrecked unseen and it goes home.

## Saves

`disasters` saves `{ next, coming, current, ruins }`. An older save's running disaster (no `stops`) is
dropped. Its `next` is kept.

## Tests

Territory circle and roaming, trees knocked down in the way, chests left alone, warning 3 days ahead
with the right castle, villages on the route in order, the march going on unseen, stops wrecking pieces,
rewards, sleep fast-forwarding, the save round trip, and an old save.
