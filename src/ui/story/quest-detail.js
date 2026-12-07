/**
 * Quest Details popup modal (`openQuestDetail`) and pure descriptor builder (`buildQuestDetail`)
 * for every item in the HUD Quests tracker that does not already have its own dedicated screen
 * (Guided Goals, Hesper's Main Story / The Twelve / Finale, Raids, Fortress Raids, Great Creature
 * Breakouts, Wanted Bounties, and carried Villager/Elder/Guild Jobs).
 *
 * How: `buildQuestDetail(game, key)` inspects live game state without touching the DOM and returns
 * a normalized descriptor `{ tone, eyebrow, title, status, summary, tip, checklist, facts, reward,
 * mapAction, extraAction }`. `openQuestDetail(game, key)` renders that descriptor inside Emberglade's
 * native `windowed('quest-detail-window', ...)` `<dialog>` with one-tap Map/Action and Close controls.
 * Why: On desktop and especially on mobile (where HUD rows truncate and goal tips are hidden),
 * players clicking a quest without a dedicated UI (unlike Progression Paths or World Story Chronicles)
 * had no way to read full instructions, progress checklists, or rewards.
 * Benefits:
 * - Every quest in the HUD Quests tracker is clickable and gives complete, actionable details.
 * - Pure `buildQuestDetail()` builder is 100% testable headlessly under Vitest.
 * - Reuses `windowed()` for bulletproof `Esc` dismissal, pointer isolation, and consistent theming.
 *
 * @module ui/quest-detail
 */
import { GOALS, rewardText } from '../../game/progression/goals.js';
import { ITEMS } from '../../game/equipment/items.js';
import { OBJECTS } from '../../world/features/objects.js';
import { END_COINS } from '../../game/story/story.js';
import { CHAPTER_COINS } from '../../game/story/twelve.js';
import { LORE, TWELVE_ORDER } from '../../game/creatures/mythics.js';
import { MAX_RAID_BREAKS } from '../../game/simulation/raids.js';
import { MAX_HEAT, MAX_BOUNTY } from '../../game/settlements/law.js';
import { jobRank } from '../../game/settlements/guild.js';
import { BREAKOUT_GUIDE_ID, bearing, placeOf, whereTo } from '../../game/story/guide.js';
import { windowed, stateOf } from '../settlements/guild.js';
import { touchWords } from '../hud/hud.js';

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined && text !== null && text !== '') node.textContent = text;
  return node;
};

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');

/**
 * Formats a goal or story requirement key (e.g. `'collect:copper_ore'`, `'place:wall'`, `'sleep'`)
 * into a concise, player-friendly checklist label.
 *
 * How: Matches known prefixes (`collect:`, `craft:`, `place:`, `wear:`, `ride:`, `talk:`) against
 * `ITEMS` and `OBJECTS`, then falls back to a curated map of survival/exploration milestones.
 * Why: Raw internal requirement keys like `collect:copper_ore` or `wear:back` should never leak
 * into player-facing quest detail popups.
 * Benefits:
 * - Gives players a clear per-requirement breakdown inside Guided Goals and Story popups.
 *
 * @param {string} key - Internal goal or story requirement key.
 * @returns {string} Human-readable label.
 */
export function formatNeedLabel(key) {
  if (key.startsWith('collect:')) {
    const id = key.slice(8);
    return `Gather ${ITEMS[id]?.name ?? id.replaceAll('_', ' ')}`;
  }
  if (key.startsWith('craft:')) {
    const id = key.slice(6);
    return `Craft ${ITEMS[id]?.name ?? id.replaceAll('_', ' ')}`;
  }
  if (key.startsWith('place:')) {
    const id = key.slice(6);
    return `Place ${OBJECTS[id]?.name ?? ITEMS[id]?.name ?? id.replaceAll('_', ' ')}`;
  }
  if (key.startsWith('ride:')) {
    const id = key.slice(5);
    return `Ride ${ITEMS[id]?.name ?? id.replaceAll('_', ' ')}`;
  }
  const KNOWN = {
    'wear:back': 'Wear a bag or pack',
    'wear:armor': 'Wear any piece of armor',
    'talk:hesper': 'Speak to Hesper',
    'talk:village': 'Speak to someone in the settlement',
    plant: 'Plant seeds in tilled soil',
    water: 'Water planted crops',
    drink: 'Drink fresh water',
    kill: 'Defeat a hostile creature',
    sleep: 'Sleep in a bed',
    dive: 'Dive under the sea',
    dawn: 'Survive the night until dawn',
    reach: 'Reach the marked destination',
    'travel:map': 'Open the world map',
    'travel:glide': 'Glide from a high ledge',
    'visit:frost': 'Enter the Frozen Wastes',
    'visit:heat': 'Enter the Ashlands or Volcano',
    'keeper:found': 'Discover a Keeper site',
    'keeper:restore': 'Restore Keeper hearths',
  };
  return KNOWN[key] ?? cap(key.replace(/[:_]/g, ' '));
}

/**
 * Formats distance and compass bearing from the player to a world coordinate `(x, z)`.
 *
 * How: Computes Euclidean distance in tiles and cardinal/intercardinal direction via `bearing()`.
 * Why: Reused across Story, Raid, Breakout, and Job popups so location readouts stay uniform.
 * Benefits:
 * - Players immediately know how far away and which direction to travel.
 *
 * @param {Object} player - Player coordinates `{ x, z }`.
 * @param {number} x - Target world X coordinate.
 * @param {number} z - Target world Z coordinate.
 * @returns {{ distance: number, way: string, text: string }} Distance summary.
 */
function distanceText(player, x, z) {
  const distance = Math.round(Math.hypot(x - player.x, z - player.z));
  const way = bearing(player.x, player.z, x, z);
  return {
    distance,
    way,
    text: distance < 8 ? 'Right here' : `${distance.toLocaleString()} tiles to the ${way}`,
  };
}

/**
 * Builds a structured Quest Detail descriptor for any HUD Quests row that does not already own a
 * dedicated full-screen UI.
 *
 * How: Routes `key` (`detail:goal`, `detail:story`, `detail:raid`, `detail:fortress`,
 * `detail:breakout`, `detail:wanted:<lawKey>`, `detail:job:<questId>`) to read live state from
 * `game` (`goals`, `story`, `twelve`, `finale`, `raids`, `worldStory`, `disasters`, `law`, `quests`)
 * and assembles title, status, full instructions, checklist progress, facts, rewards, and actions.
 * Why: Centralizes all quest detail formatting in one pure, DOM-free function so UI rendering stays
 * thin and every quest type can be unit-tested deterministically.
 * Benefits:
 * - Zero side effects during inspection; actions only execute when the player clicks a button.
 * - Cleanly returns `null` when a referenced quest or event is no longer active.
 *
 * @param {Object} game - Live `Game` instance.
 * @param {string} key - Quest detail key emitted from the HUD Quests tracker.
 * @returns {Object|null} Normalized quest detail payload, or `null` if unavailable.
 */
export function buildQuestDetail(game, key) {
  if (!game || typeof key !== 'string') return null;
  const p = game.player;

  if (key === 'detail:goal') {
    const goal = game.goals?.current;
    if (!goal) {
      return {
        tone: 'goal',
        eyebrow: 'Guided Goals',
        title: 'All Goals Complete',
        status: `${GOALS.length}/${GOALS.length}`,
        summary: 'You have finished every guided survival goal. Keep exploring, building, and taking on contracts across Emberglade.',
      };
    }
    const { done, total } = game.goals.status;
    const progress = game.goals.progress ?? {};
    const checklist = Object.entries(goal.need).map(([needKey, needCount]) => {
      const have = Math.min(needCount, progress[needKey] ?? 0);
      return { label: formatNeedLabel(needKey), progress: `${have}/${needCount}`, done: have >= needCount };
    });
    const reward = rewardText(goal.reward, (id) => ITEMS[id]?.name ?? id);
    return {
      tone: 'goal',
      eyebrow: `Guided Goal · ${game.goals.index + 1} / ${GOALS.length}`,
      title: goal.text,
      status: total > 1 ? `${done}/${total}` : 'In progress',
      summary: touchWords(goal.tip ?? 'Complete this objective to unlock the next guided goal.'),
      checklist,
      facts: [['Progress', `${done} / ${total}`]],
      reward: reward || undefined,
    };
  }

  if (key === 'detail:story') {
    const story = game.story;
    const tale = story?.hudLine?.();
    if (!tale) return null;

    // 1. Prologue (Hesper's 3-day arc)
    if (!story.done) {
      const camp = story.campPlace?.();
      const mapToCamp = camp?.seen
        ? {
            label: "Show Hesper's Camp on Map",
            run: () => {
              const dist = distanceText(p, camp.x, camp.z);
              game.emit('survey', { name: "Hesper's camp", x: camp.x, z: camp.z, distance: dist.distance, way: dist.way, note: tale.what, color: '#e8a24a' });
            },
          }
        : undefined;

      if (!story.met) {
        const facts = camp ? [['Location', camp.seen ? distanceText(p, camp.x, camp.z).text : 'Search for rising campfire smoke']] : [];
        return {
          tone: 'story',
          eyebrow: 'Act I · Stage 1/12',
          title: tale.what,
          status: tale.state || 'First Light',
          summary: camp?.seen
            ? "Hesper keeps a watch fire nearby. Walk up to her at her camp and press F to begin Emberglade's story."
            : 'Villagers speak of an old watcher named Hesper. Ask around in villages for rumours or look for a thin column of smoke on the horizon.',
          tip: touchWords('Walk near Hesper and press F to speak with her.'),
          facts,
          mapAction: mapToCamp,
        };
      }

      const step = story.current;
      const steps = story.stage.steps ?? [];
      const checklist = story.trialObjectives().map(({ text, done }) => ({ label: text, progress: done ? 'Done' : 'Open', done }));
      checklist.push(...steps.map((s, idx) => {
        const want = Object.values(s.need).reduce((a, b) => a + b, 0);
        const have = idx < story.step
          ? want
          : idx === story.step
            ? Object.entries(s.need).reduce((a, [k, n]) => a + Math.min(n, story.progress[k] ?? 0), 0)
            : 0;
        return {
          label: story.fill(s.text),
          progress: idx < story.step ? 'Done' : idx === story.step && want > 1 ? `${have}/${want}` : idx === story.step ? 'Now' : 'Next',
          done: idx < story.step,
        };
      }));

      let tip;
      if (step?.night) tip = 'Stay near a campfire or shelter indoors. Survive the night without fainting.';
      else if (step?.startsRaid) tip = 'Speak to Hesper (F) to launch the Dewhaven raid and win Ward Totems.';
      else if (step?.raidId) tip = 'Defeat every raider in the marked wave to collect your Ward Totems. Speak to Hesper or use her house ward totem if you need to restart the raid.';
      else if (step?.boss) tip = 'Travel to Duskhollow Pedestal and defeat Duskmaw to claim the fifth Ward Totem.';
      else if (step?.totemId) tip = 'Walk up to the marked Ward Pedestal and press F (or right-click with the Ward Totem) to place and light it.';
      else if (step?.need?.['talk:hesper']) tip = 'Press F near Hesper to report back.';
      else if (step?.need?.reach || step?.need?.['talk:village']) tip = 'Travel to the marked settlement. Speak to a citizen.';

      let mapAction = mapToCamp;
      const facts = [];
      const activeTotem = story.activeTotemTarget?.();
      const activeSpot = story.activeObjectiveSpot?.();
      const carriedTotems = game.inv?.count('dewhaven_totem') ?? 0;
      if (step?.raidId && activeSpot) {
        const dist = distanceText(p, activeSpot.x, activeSpot.z);
        facts.push(['Dewhaven Totems', `${story.totemsLitCount()} / 5 (1 at Hesper's house)`]);
        facts.push(['Raid Location', `${activeSpot.name} · ${dist.text}`]);
        mapAction = {
          label: `Show ${activeSpot.name} on Map`,
          run: () => game.emit('survey', {
            name: activeSpot.name,
            x: activeSpot.x,
            z: activeSpot.z,
            distance: dist.distance,
            way: dist.way,
            note: tale.what,
            color: activeSpot.color,
          }),
        };
      } else if (activeTotem) {
        const tx = activeTotem.x + 0.5, tz = activeTotem.z + 0.5;
        const dist = distanceText(p, tx, tz);
        facts.push(['Dewhaven Totems', `${story.totemsLitCount()} / 5 (1 at Hesper's house)`]);
        if (carriedTotems > 0) facts.push(['Ward Totems Carried', `${carriedTotems}`]);
        facts.push(['Target Ward', `${activeTotem.name} · ${dist.text}`]);
        mapAction = {
          label: `Show ${activeTotem.name} on Map`,
          run: () => game.emit('survey', {
            name: activeTotem.name,
            x: tx,
            z: tz,
            distance: dist.distance,
            way: dist.way,
            note: tale.what,
            color: activeTotem.boss && !story.dewhavenBossSlain ? '#d96bff' : '#78e8d8',
          }),
        };
      } else if ((step?.need?.reach || step?.need?.['talk:village']) && story.village) {
        const v = story.village;
        const dist = distanceText(p, v.x, v.z);
        facts.push(['Destination', `${v.name} · ${dist.text}`]);
        mapAction = {
          label: `Show ${v.name} on Map`,
          run: () => game.emit('survey', { name: v.name, x: v.x, z: v.z, distance: dist.distance, way: dist.way, note: tale.what, color: '#78e87c' }),
        };
      } else if (camp?.seen) {
        facts.push(["Hesper's Camp", distanceText(p, camp.x, camp.z).text]);
      }

      return {
        tone: 'story',
        eyebrow: tale.who,
        title: story.stage.title,
        status: tale.state || (steps.length > 1 ? `Step ${story.step + 1}/${steps.length}` : ''),
        summary: story.fill(step?.say ?? story.stage.say),
        tip: tip ? touchWords(tip) : undefined,
        checklist,
        facts,
        reward: story.day < 6 ? `Dewhaven ward & City report · ${END_COINS} coins · World Chronicles` : 'Complete Act I to reveal the Twelve Seals.',
        mapAction,
      };
    }

    // 2. Act II: The Twelve Seals
    const twelve = game.twelve;
    if (twelve && !twelve.done) {
      const taken = twelve.taken.length;
      const nextId = twelve.next;
      const site = nextId && twelve.sites?.get(nextId);
      const camp = story.campPlace?.();
      const facts = [['Seals Claimed', `${taken} / ${TWELVE_ORDER.length}`]];
      let mapAction;
      if (taken === TWELVE_ORDER.length && camp) {
        const dist = distanceText(p, camp.x, camp.z);
        facts.push(["Hesper's Camp", dist.text]);
        mapAction = {
          label: "Show Hesper's Camp on Map",
          run: () => game.emit('survey', { name: "Hesper's camp", x: camp.x, z: camp.z, distance: dist.distance, way: dist.way, note: 'Return to Hesper with all twelve seals.', color: '#ffd24a' }),
        };
      } else if (site) {
        const x = site.x + 0.5, z = site.z + 0.5;
        const dist = distanceText(p, x, z);
        const label = twelve.revealed.has(nextId) ? `${LORE[nextId]?.name ?? nextId}'s Seal` : 'Next Seal Site';
        facts.push(['Next Seal', dist.text]);
        mapAction = {
          label: 'Show Seal Site on Map',
          run: () => game.emit('survey', { name: label, x, z, distance: dist.distance, way: dist.way, note: tale.what, color: '#c58bff' }),
        };
      }
      return {
        tone: 'story',
        eyebrow: `Act II · The Twelve Seals (${taken}/${TWELVE_ORDER.length})`,
        title: tale.what,
        status: tale.state || `${taken}/${TWELVE_ORDER.length}`,
        summary: twelve.pointer?.() ?? tale.what,
        tip: touchWords(taken === TWELVE_ORDER.length
          ? 'Return to Hesper at her camp and press F to close Chapter I.'
          : 'Defeat the Guardian of each Seal, then press F on its Seal Stone to take the seal.'),
        facts,
        reward: `Chapter I finish: ${CHAPTER_COINS} coins · +1 full level XP`,
        mapAction,
      };
    }

    // 3. Finale: The Unmade Titan
    const finale = game.finale;
    const hall = finale?.site?.hall;
    const facts = [];
    let mapAction;
    if (hall) {
      const dist = distanceText(p, hall.x, hall.z);
      facts.push(['Caldera of the Unmade', dist.text]);
      mapAction = {
        label: 'Show Caldera on Map',
        run: () => game.emit('survey', { name: 'Caldera of the Unmade', x: hall.x, z: hall.z, distance: dist.distance, way: dist.way, note: tale.what, color: '#ff5a26' }),
      };
    }
    return {
      tone: 'story',
      eyebrow: 'Final Chapter · The Unmade Titan',
      title: tale.what,
      status: tale.state || 'Finale',
      summary: (finale?.words?.() ?? []).join(' ') || 'Confront the Last Warden and bind the Unmade Titan at the Caldera of the Unmade.',
      tip: touchWords('Defeat Oswin Lastlight at the Caldera stair, then descend with all twelve seals to face the Unmade Titan.'),
      facts,
      mapAction,
    };
  }

  if (key === 'detail:raid') {
    const raids = game.raids;
    const line = raids?.hudLine?.();
    if (!line) return null;
    const facts = [];
    let summary = 'Defend settlements from incoming creature raids and stop Great Creature breakouts before the world crumbles.';
    let tip = 'Prepare weapons, healing food, and armor before dusk.';
    let mapAction;

    if (raids.gameOver) {
      summary = `Twenty Great Creature breakouts went unstopped and the world has fallen after ${MAX_RAID_BREAKS} raid breaks.`;
      tip = '';
      facts.push(['Raid Breaks', `${raids.breaks} / ${MAX_RAID_BREAKS}`]);
    } else if (raids.crumbled) {
      const left = raids.daysLeft();
      summary = 'All Great Creatures have broken loose across Emberglade! Survive the tremors and unleashed beasts while time runs out.';
      tip = 'Keep high-tier gear equipped and avoid being overwhelmed at night.';
      facts.push(['Days Left', `${left} day${left === 1 ? '' : 's'}`], ['Raid Breaks', `${raids.breaks} / ${MAX_RAID_BREAKS}`]);
    } else if (raids.current) {
      const cur = raids.current;
      const alive = raids.respawn || game.enemies.filter((e) => e.raid && e.hp > 0).length;
      const dist = distanceText(p, cur.x, cur.z);
      summary = `A hostile wave is actively attacking ${cur.targetName}! Defeat every remaining raider before the timer expires to repel the raid and earn coin and XP rewards.`;
      tip = 'Do not sleep or faint while the raid is active, or the raiders will breach unopposed.';
      facts.push(
        ['Target', cur.targetName],
        ['Raiders Left', `${alive} / ${cur.total}`],
        ['Time Remaining', `${Math.max(1, Math.ceil(cur.timer))}s`],
        ['Location', dist.text],
      );
      mapAction = {
        label: 'Show Raid on Map',
        run: () => game.emit('survey', { name: `Raid: ${cur.targetName}`, x: cur.x, z: cur.z, distance: dist.distance, way: dist.way, note: line.what, color: '#ff5a3a' }),
      };
    } else if (raids.coming) {
      const c = raids.coming;
      const days = c.day - game.day;
      const dist = distanceText(p, c.x, c.z);
      summary = `Scouts report ${c.count} hostile creatures gathering near ${c.targetName}. They will strike at dusk ${days <= 0 ? 'tonight' : `in ${days} day${days === 1 ? '' : 's'}`}.`;
      tip = 'Travel to the target before dusk with weapons and healing food ready to repel the wave for bonus coins and XP.';
      facts.push(
        ['Target', c.targetName],
        ['Arrives', days <= 0 ? 'Tonight at dusk' : `In ${days} day${days === 1 ? '' : 's'} (at dusk)`],
        ['Wave Size', `${c.count} creatures`],
        ['Location', dist.text],
      );
      mapAction = {
        label: 'Show Target on Map',
        run: () => game.emit('survey', { name: `Raid Warning: ${c.targetName}`, x: c.x, z: c.z, distance: dist.distance, way: dist.way, note: line.what, color: '#ff9a5a' }),
      };
    } else if (raids.breaks > 0) {
      summary = `${raids.breaks} of ${MAX_RAID_BREAKS} Great Creature breakouts have gone unstopped. Reaching ${MAX_RAID_BREAKS} triggers the World Crumble apocalypse.`;
      tip = 'Intercept every 30-day Great Creature breakout before its march ends.';
      facts.push(['Raid Breaks', `${raids.breaks} / ${MAX_RAID_BREAKS}`], ['Remaining', `${raids.breaksLeft()} before crumble`]);
    }

    return {
      tone: 'danger',
      eyebrow: line.who,
      title: line.what,
      status: line.state,
      summary,
      tip: tip ? touchWords(tip) : undefined,
      facts,
      mapAction,
    };
  }

  if (key === 'detail:fortress') {
    const fort = game.worldStory?.fortressHud?.();
    if (!fort) return null;
    return {
      tone: 'fortress',
      eyebrow: `Fortress Raid · ${fort.tierLabel ?? 'Stronghold'} · Lv ${fort.level ?? '?'}`,
      title: fort.name,
      status: fort.liberated ? 'Liberated ✓' : fort.remaining > 0 ? `${fort.remaining} left` : 'Claim Banner',
      summary: fort.liberated
        ? `${fort.name} has been liberated for Emberglade.`
        : fort.remaining > 0
          ? `Defeat all ${fort.remaining} remaining garrison defenders inside ${fort.name}, then seize its Fortress War Banner.`
          : `The garrison of ${fort.name} is defeated! Walk up to the Fortress War Banner and press F to claim it.`,
      tip: fort.liberated ? undefined : touchWords('Press F beside the Fortress War Banner once the garrison falls.'),
      facts: [
        ['Fortress Level', `Lv ${fort.level ?? '?'}`],
        ['Defenders Remaining', String(fort.remaining)],
      ],
    };
  }

  if (key === 'detail:breakout' || key === BREAKOUT_GUIDE_ID) {
    const dis = game.disasters;
    const line = dis?.hudLine?.();
    if (!line) return null;
    const cur = dis.current, com = dis.coming;
    const active = cur ?? com;
    const facts = [];
    if (active?.name) facts.push(['Great Creature', active.name]);
    if (active?.placeName) facts.push(['Target', active.placeName]);
    if (cur) {
      const left = Math.max(1, Math.ceil(dis.daysLeft()));
      facts.push(['Time Left', `${left} day${left === 1 ? '' : 's'}`]);
      const dist = distanceText(p, cur.x, cur.z);
      facts.push(['Position', dist.text]);
      const inPath = cur.stops?.slice(cur.stop, -1)?.map((s) => s.name) ?? [];
      if (inPath.length) facts.push(['Villages in Path', inPath.join(', ')]);
    } else if (com) {
      const days = com.day - game.day;
      facts.push(['Breaks Loose', days <= 0 ? 'Tonight' : days === 1 ? 'Tomorrow night' : `In ${days} days`]);
      const dist = distanceText(p, com.from.x, com.from.z);
      facts.push(['Territory', dist.text]);
    }
    facts.push(['World Breaks', `${game.raids?.breaks ?? 0} / ${MAX_RAID_BREAKS}`]);

    return {
      tone: 'danger',
      eyebrow: line.who ?? 'Creature Breakout',
      title: line.what,
      status: line.state,
      summary: cur
        ? `The ${cur.name} has broken loose and is marching on ${cur.placeName}! Stop it before its rampage finishes to save the settlement and prevent a Raid Break.`
        : com
          ? `The hearthward around the ${com.name}'s territory is failing. Intercept it before or during its march on ${com.placeName} to protect the realm.`
          : 'A Great Creature breakout threatens the settlements of Emberglade.',
      tip: touchWords('Defeating the Great Creature awards coins, XP, King’s gold bars, and pardons local bounty at the saved castle.'),
      facts,
      mapAction: active
        ? {
            label: 'Show on Map & Track',
            run: () => game.emit('showguide', { quest: { id: BREAKOUT_GUIDE_ID }, follow: true }),
          }
        : undefined,
    };
  }

  if (key.startsWith('detail:wanted:')) {
    const lawKey = key.slice(14);
    const w = game.law?.list?.find((entry) => entry.key === lawKey);
    if (!w) return null;
    const fine = game.law.fine(w.key);
    const seen = game.law.seen(w.key);
    const who = w.kind === 'castle' ? 'a castle soldier' : 'a village guard';
    return {
      tone: 'danger',
      eyebrow: `Wanted ${'★'.repeat(w.heat)}${'☆'.repeat(MAX_HEAT - w.heat)}`,
      title: `Bounty in ${w.name}`,
      status: seen ? 'Hunted' : 'Lying low',
      summary: `${w.name} has placed a bounty on you for ${fine.toLocaleString()} coins. Stay out of sight to let local heat fade, or clear your name by paying ${who} or opening Mercenaries & Bounties.`,
      tip: touchWords('High global bounty draws Free-Company Mercenaries and Guild Enforcers after you.'),
      facts: [
        ['Fine', `${fine.toLocaleString()} coins`],
        ['Local Heat', `${w.heat} / ${MAX_HEAT}`],
        ['Global Bounty', `${game.law.bountyLevel} / ${MAX_BOUNTY}`],
        ['Status', seen ? 'Spotted by guards' : 'Out of sight (cooling down)'],
      ],
      extraAction: {
        label: 'Open Mercenaries & Bounties',
        run: () => game.emit('openbounty'),
      },
    };
  }

  if (key.startsWith('detail:job:')) {
    const qid = key.slice(11);
    const q = game.quests?.active?.get(qid);
    if (!q) return null;
    const rank = jobRank(q);
    const [done, of] = game.quests.progress(q);
    const spot = placeOf(game, q);
    const guide = whereTo(game, q);
    const who = q.guild
      ? (q.trial ? `Guild Promotion Trial · ${q.village}` : `Adventurers' Guild · ${q.village}`)
      : q.elder ? `${q.title} · ${q.village}` : `${q.giver}, ${q.village}`;
    const stepText = q.chain ? ` (Step ${q.chain.at + 1}/${q.chain.steps.length})` : '';
    const facts = [
      ['Giver', `${who}${stepText}`],
      ['Progress', `${done} / ${of}`],
    ];
    if (spot) facts.push(['Location', distanceText(p, spot.x, spot.z).text]);
    const rewardParts = [];
    if (q.coins) rewardParts.push(`${Math.round(q.coins).toLocaleString()} coins`);
    if (q.xp) rewardParts.push(`${Math.round(q.xp).toLocaleString()} xp`);
    if (q.bonus) rewardParts.push(ITEMS[q.bonus[0]]?.name ?? q.bonus[0]);
    return {
      tone: 'job',
      eyebrow: `Rank ${rank} · ${q.guild ? 'Guild Quest' : q.elder ? 'Elder Chain' : 'Villager Quest'}`,
      title: q.text,
      status: stateOf(game, q),
      summary: guide?.note ?? 'Complete this contract and return to claim your reward.',
      facts,
      reward: rewardParts.join(' · ') || undefined,
      mapAction: {
        label: 'Show on Map & Track',
        run: () => game.emit('showguide', { quest: q, follow: true }),
      },
      extraAction: {
        label: 'All Jobs',
        run: () => game.emit('openjobs'),
      },
    };
  }

  return null;
}

/**
 * Opens the Quest Details modal popup for a clicked item in the HUD Quests tracker.
 *
 * How: Resolves live quest details via `buildQuestDetail(game, key)`, releases pointer lock if
 * active in first-person view, and mounts a `windowed('quest-detail-window', ...)` `<dialog>` with
 * structured header, summary, checklist, facts, reward strip, and optional Map / Follow-up action buttons.
 * Why: Gives players a clean, readable popup for every quest that lacks a dedicated full-screen UI
 * (such as Guided Goals, Hesper's Story, Raids, Breakouts, and side quests on mobile/desktop).
 * Benefits:
 * - Zero truncation on mobile or desktop: tips, checklists, and rewards are displayed in full.
 * - One-tap "Show on Map" / "Open Mercenaries & Bounties" actions close the popup cleanly before acting.
 *
 * @param {Object} game - Live `Game` instance.
 * @param {string} key - Quest detail key (e.g. `'detail:goal'`, `'detail:story'`, `'detail:raid'`).
 * @returns {HTMLDialogElement|null} The opened `<dialog>`, or `null` if no details were found.
 */
export function openQuestDetail(game, key) {
  const initial = buildQuestDetail(game, key);
  if (!initial) return null;
  if (typeof document !== 'undefined' && document.pointerLockElement) document.exitPointerLock();

  return windowed(`quest-detail-window tone-${initial.tone ?? 'story'}`, (_redraw, close, foot) => {
    const info = buildQuestDetail(game, key) ?? initial;
    const out = [];

    const head = el('header', 'qd-head');
    const meta = el('div', 'qd-meta');
    meta.append(el('span', 'qd-eyebrow', info.eyebrow));
    if (info.status) meta.append(el('b', 'qd-status', info.status));
    const closeTop = el('button', 'jobs-close-top qd-close', '✕');
    closeTop.type = 'button';
    closeTop.setAttribute('aria-label', 'Close quest details');
    closeTop.addEventListener('click', close);
    head.append(meta, closeTop);
    out.push(head);

    out.push(el('h1', 'qd-title', info.title));
    if (info.summary) out.push(el('p', 'qd-summary', info.summary));
    if (info.tip) out.push(el('p', 'qd-tip', info.tip));

    if (info.checklist?.length) {
      const list = el('ul', 'qd-checklist');
      for (const item of info.checklist) {
        const li = el('li', item.done ? 'done' : '');
        li.append(
          el('i', 'qd-check', item.done ? '✓' : '○'),
          el('span', 'qd-step-label', item.label),
          el('b', 'qd-step-prog', item.progress),
        );
        list.append(li);
      }
      out.push(list);
    }

    if (info.facts?.length) {
      const facts = el('dl', 'qd-facts');
      for (const [label, value] of info.facts) {
        const row = el('div', 'qd-fact');
        row.append(el('dt', '', label), el('dd', '', value));
        facts.append(row);
      }
      out.push(facts);
    }

    if (info.reward) out.push(el('div', 'qd-reward', `Reward: ${info.reward}`));

    if (info.extraAction) {
      const btn = el('button', info.extraAction.danger ? 'danger' : '', info.extraAction.label);
      btn.type = 'button';
      btn.addEventListener('click', () => {
        close();
        info.extraAction.run();
      });
      foot.prepend(btn);
    }
    if (info.mapAction) {
      const btn = el('button', 'main', info.mapAction.label);
      btn.type = 'button';
      btn.addEventListener('click', () => {
        close();
        info.mapAction.run();
      });
      foot.prepend(btn);
    }

    return out;
  });
}
