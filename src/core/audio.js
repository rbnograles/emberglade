import { settings } from './settings.js';

// All sound is synthesised with the Web Audio API: no audio files.
let ctx = null, sfxGain = null, musicGain = null, musicFilter = null, noiseBuffer = null, musicTimer = null;
let nightMood = false, musicMood = 'explore', rainGain = null, melodyBus = null;

// Browsers only allow audio after a click or key press; call this from one.
export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    sfxGain = ctx.createGain();
    musicGain = ctx.createGain();
    sfxGain.connect(ctx.destination);
    // music goes through a dynamic low-pass filter: warm when exploring, crisp when chased or in combat
    musicFilter = ctx.createBiquadFilter();
    musicFilter.type = 'lowpass';
    musicFilter.frequency.value = 2600;
    musicGain.connect(musicFilter).connect(ctx.destination);
    melodyBus = ctx.createGain();
    const echo = ctx.createDelay(1), feedback = ctx.createGain(), wet = ctx.createGain();
    echo.delayTime.value = 0.42;
    feedback.gain.value = 0.34;
    wet.gain.value = 0.4;
    melodyBus.connect(musicGain);
    melodyBus.connect(echo);
    echo.connect(feedback).connect(echo);
    echo.connect(wet).connect(musicGain);
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    // rain: a steady hiss of filtered noise whose loudness follows the weather
    const rain = ctx.createBufferSource(), band = ctx.createBiquadFilter();
    rain.buffer = noiseBuffer;
    rain.loop = true;
    band.type = 'bandpass';
    band.frequency.value = 2400;
    band.Q.value = 0.5;
    rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    rain.connect(band).connect(rainGain).connect(sfxGain);
    rain.start();
    applyVolume();
    musicTimer = setInterval(musicTick, 400);
  }
  if (ctx.state === 'suspended') ctx.resume();
}

export function applyVolume() {
  if (!ctx) return;
  sfxGain.gain.value = settings.sfx;
  musicGain.gain.value = settings.music * 0.9;
}

export function setNight(night) { nightMood = night; }

/**
 * Transitions the adaptive Web Audio soundtrack between `'explore'`, `'hunted'`, `'chased'`,
 * and `'combat'` moods, snapping the scheduler immediately when danger escalates.
 *
 * How: Updates `musicMood`, smoothly ramps `musicFilter.frequency` (`2600 Hz` calm explore,
 * `3400 Hz` hunted suspense, `4600 Hz` chased/combat clarity), and pulls `nextBar` forward to
 * `ctx.currentTime + 0.12` whenever escalating into higher tension so chase drums or battle brass
 * kick in without waiting for a calm 8-second explore bar to finish.
 * Why: Distinct musical layers let players immediately feel the shift from cozy survival to
 * tense bounty evasion, adrenaline mercenary chases, and intense sword-and-magic duels.
 * Benefits:
 * - Zero audio assets needed; seamless procedural cross-transition on Web Audio.
 * - Immediate musical punch on aggro and gentle return to peace once danger passes.
 *
 * @param {'explore'|'hunted'|'chased'|'combat'} mood - Target soundtrack mood.
 */
export function setMusicMood(mood) {
  const next = ['explore', 'hunted', 'chased', 'combat'].includes(mood) ? mood : 'explore';
  if (next === musicMood) return;
  const rank = { explore: 0, hunted: 1, chased: 2, combat: 3 };
  const escalated = rank[next] > rank[musicMood];
  musicMood = next;
  if (!ctx) return;
  const cutoff = next === 'combat' ? 4800 : next === 'chased' ? 4300 : next === 'hunted' ? 3200 : 2600;
  musicFilter?.frequency.setTargetAtTime(cutoff, ctx.currentTime, 0.35);
  // Snap the next bar quickly when escalating into combat or chase so drums hit immediately
  if (escalated && nextBar > ctx.currentTime + 0.25) {
    nextBar = ctx.currentTime + 0.14;
  }
}

/**
 * Returns the currently active soundtrack mood (`'explore'`, `'hunted'`, `'chased'`, or `'combat'`).
 *
 * How: Reads the module-scoped `musicMood` state variable.
 * Why: Exposes live audio mood for debugging, UI indicators, and playthrough verification.
 * Benefits:
 * - Pure read-only accessor with zero side effects.
 *
 * @returns {'explore'|'hunted'|'chased'|'combat'} Active music mood.
 */
export function getMusicMood() { return musicMood; }

// level 0..1: how hard it is raining (0 under water, where the hiss would be wrong)
export function setRain(level) {
  if (rainGain) rainGain.gain.setTargetAtTime(level * 0.28, ctx.currentTime, 0.6);
}

// A pitched blip. slide: Hz the pitch moves by over its length. delay: seconds from now.
function tone(freq, dur, type = 'sine', vol = 0.3, slide = 0, delay = 0, dest = sfxGain) {
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.linearRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(vol, t + Math.min(0.02, dur / 4));
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(dest);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

// A burst of filtered noise: thuds, crunches, rustles.
function noise(dur, vol, freq, type = 'lowpass', delay = 0) {
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
  src.buffer = noiseBuffer;
  filter.type = type;
  filter.frequency.value = freq;
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(gain).connect(sfxGain);
  src.start(t, Math.random() * 0.5, dur + 0.02);
}

const SFX = {
  pick: () => tone(620, 0.09, 'triangle', 0.22, 280),
  chop: () => { noise(0.1, 0.5, 900); tone(150, 0.1, 'square', 0.12, -60); },
  mine: () => { noise(0.07, 0.35, 2800, 'highpass'); tone(540, 0.07, 'square', 0.1, -220); },
  hit: () => noise(0.09, 0.5, 1400),
  // a bow: the creak of the stave bending, the twang of the string, the thunk of a miss going home
  draw: () => { tone(110, 0.45, 'sawtooth', 0.04, 70); noise(0.4, 0.06, 700, 'bandpass'); },
  shoot: () => { tone(260, 0.16, 'triangle', 0.22, -140); noise(0.05, 0.25, 2600, 'highpass'); },
  magic: () => { tone(680, 0.14, 'sine', 0.18, 320); tone(920, 0.18, 'triangle', 0.12, -240, 0.04); },
  // the tank's gun, and its shell bursting
  cannon: () => { noise(0.35, 0.6, 600); tone(70, 0.3, 'sawtooth', 0.3, -40); noise(0.08, 0.35, 3000, 'highpass'); },
  boom: () => { noise(0.9, 0.7, 380); tone(55, 0.7, 'sine', 0.45, -30); noise(0.25, 0.3, 1600, 'bandpass', 0.05); },
  thunk: () => { noise(0.05, 0.3, 500); tone(130, 0.07, 'square', 0.1, -50); },
  place: () => { tone(170, 0.12, 'sine', 0.35, -70); noise(0.05, 0.2, 600); },
  craft: () => { tone(520, 0.08, 'triangle', 0.22); tone(780, 0.14, 'triangle', 0.22, 0, 0.08); },
  eat: () => [0.22, 0.45, 0.68, 0.9].forEach((d) => noise(0.07, 0.3, 1100, 'bandpass', d)),
  drink: () => [0.22, 0.45, 0.68, 0.9].forEach((d, i) => tone(280 + i * 30, 0.1, 'sine', 0.2, 140, d)),
  hurt: () => { tone(230, 0.25, 'sawtooth', 0.25, -150); noise(0.1, 0.3, 700); },
  gone: () => tone(320, 0.35, 'triangle', 0.22, -260),
  step: () => noise(0.045, 0.1, 480),
  jump: () => tone(250, 0.13, 'sine', 0.14, 210),
  break: () => { noise(0.18, 0.5, 1800, 'highpass'); tone(200, 0.2, 'square', 0.12, -120); },
  goal: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.2, 'triangle', 0.22, 0, i * 0.09)),
  ui: () => tone(880, 0.035, 'square', 0.07),
  splash: () => { noise(0.3, 0.4, 900, 'bandpass'); tone(180, 0.25, 'sine', 0.15, -90); },
  // water running out of a can onto the soil, and the glugs of a can or flask filling (rising as it fills)
  pour: () => { noise(0.62, 0.13, 2300, 'bandpass', 0.14); noise(0.5, 0.07, 800, 'bandpass', 0.2); },
  fill: () => [0, 0.13, 0.25, 0.36, 0.46, 0.55].forEach((d, i) => tone(210 + i * 48, 0.08, 'sine', 0.13, 150, d)),
  winded: () => noise(0.4, 0.2, 500, 'bandpass'),
  morning: () => [392, 494, 587].forEach((f, i) => tone(f, 0.5, 'sine', 0.18, 0, i * 0.18)),
  /**
   * Synthesizes a deep, resonant brass bounty horn (AC Odyssey-style) when a bounty rises or a
   * Mercenary enters the hunt.
   *
   * How: Layers a low sawtooth fundamental (`110 Hz`) with a minor-sixth/fifth brass harmonic swell
   * (`165 Hz`, `146.8 Hz`) and filtered breath noise.
   * Why: Gives players an unmistakable, dramatic auditory cue that bounty hunters are now on their trail.
   * Benefits:
   * - Zero external audio assets; matches Emberglade's Web Audio synthesis architecture.
   */
  bounty: () => {
    tone(110, 1.05, 'sawtooth', 0.24, -8, 0);
    tone(165, 0.95, 'triangle', 0.2, -12, 0.08);
    tone(146.8, 0.85, 'sawtooth', 0.18, -14, 0.42);
    noise(0.55, 0.16, 420, 'bandpass', 0.04);
  },
  /**
   * Synthesizes a regal, ominous trumpet fanfare when an Adventurers' Guild Enforcer is dispatched.
   *
   * How: Plays an ascending minor-fifth brass call (`220 → 330 → 293.7 Hz`) with crisp triangle overtones.
   * Why: Distinguishes Guild Enforcer dispatches audibly from Free-Company Mercenaries.
   * Benefits:
   * - Players immediately hear when the Adventurers' Guild itself sends Wardens or Arbiters.
   */
  guild_horn: () => {
    tone(220, 0.32, 'sawtooth', 0.2, 0, 0);
    tone(329.6, 0.42, 'sawtooth', 0.22, -6, 0.24);
    tone(293.7, 0.78, 'triangle', 0.24, -18, 0.56);
    tone(146.8, 0.85, 'sawtooth', 0.18, -10, 0.56);
    noise(0.35, 0.14, 700, 'bandpass', 0.05);
  },
  /**
   * Sharp alert sting played when a hunting Mercenary or Guild Enforcer spots and taunts the player.
   *
   * How: Combines a tight metallic dissonant chime (`587 Hz` + `622 Hz`) with a low sub-bass thump.
   * Why: Signals the transition from distant tracking to active line-of-sight chase.
   * Benefits:
   * - Heightens AC Odyssey-style ambush tension.
   */
  spotted: () => {
    tone(88, 0.26, 'sine', 0.32, -32, 0);
    tone(587.3, 0.28, 'triangle', 0.18, 40, 0.02);
    tone(622.3, 0.34, 'sine', 0.14, -20, 0.04);
    noise(0.12, 0.22, 1800, 'bandpass', 0);
  },
  /**
   * Low double heartbeat warning played when hunters re-track you across regions.
   *
   * How: Emits two muted sub-bass pulses (`64 Hz`, `58 Hz`) separated by `0.24s`.
   * Why: Communicates relentless pursuit across biomes without jarring loud alarms.
   * Benefits:
   * - Atmospheric tension cue matching AC Odyssey's tracking feedback.
   */
  chase_beat: () => {
    tone(64, 0.18, 'sine', 0.36, -24, 0);
    tone(58, 0.22, 'sine', 0.32, -26, 0.24);
    noise(0.15, 0.12, 240, 'lowpass', 0.02);
  },
  /**
   * Crisp steel-on-steel clash when striking armored mercenaries, guild enforcers, or castle guards.
   *
   * How: Pairs high-pass metallic noise with twin ringing triangle/square partials (`1180 Hz`, `1760 Hz`).
   * Why: Makes sword fights against armored humanoid rivals sound punchy and distinct from chopping wood.
   * Benefits:
   * - Immediate tactile combat feedback during duels.
   */
  clash: () => {
    noise(0.08, 0.38, 2800, 'highpass', 0);
    tone(1180, 0.13, 'triangle', 0.16, -260, 0);
    tone(1760, 0.1, 'sine', 0.12, -420, 0.01);
    tone(180, 0.08, 'square', 0.14, -70, 0);
  },
  /**
   * Bright resonant strike chime when exploiting a hunter's AC Odyssey Weakness.
   *
   * How: Fires a sharp metallic clash layered with a rising fifth shimmer (`880 → 1320 Hz`).
   * Why: Audio confirmation rewards players for scouting traits and switching weapon/skill types.
   * Benefits:
   * - Instant positive reinforcement when countering hunter weaknesses.
   */
  weak_hit: () => {
    noise(0.08, 0.36, 3200, 'highpass', 0);
    tone(880, 0.14, 'triangle', 0.2, 220, 0);
    tone(1320, 0.18, 'sine', 0.18, 180, 0.04);
  },
  /**
   * Heavy muted iron thud when a hunter's Strength resists an attack.
   *
   * How: Emits a dull low-pass metallic clank (`210 Hz` drop) with short muffled impact noise.
   * Why: Audibly warns players that the hunter resists their current attack channel.
   * Benefits:
   * - Encourages tactical weapon switching mid-fight without needing to stop and read logs.
   */
  resist_hit: () => {
    tone(210, 0.16, 'square', 0.16, -110, 0);
    tone(320, 0.12, 'triangle', 0.12, -160, 0.02);
    noise(0.11, 0.28, 700, 'lowpass', 0);
  },
  /**
   * Triumphant victory chord + coin jingle when defeating a Mercenary or Guild Enforcer.
   *
   * How: Plays a heroic D-major/fifth brass resolution followed by bright high coin chimes.
   * Why: Celebrates winning a tough bounty duel and signals loot & XP payout.
   * Benefits:
   * - Memorable reward cadence distinct from regular monster kills.
   */
  hunter_down: () => {
    [293.7, 370, 440, 587.3].forEach((f, i) => tone(f, 0.34, 'triangle', 0.2, 0, i * 0.07));
    tone(1568, 0.14, 'sine', 0.14, 180, 0.32);
    tone(2093, 0.18, 'sine', 0.12, 120, 0.4);
  },
  /**
   * Warm harmonic release + coin chime when clearing your bounty via coin payoff or evasion.
   *
   * How: Plays a gentle resolving triad (`392 → 494 → 587 Hz`) with a crisp gold clink.
   * Why: Signals relief as hunters stand down and music returns to peaceful exploration.
   * Benefits:
   * - Clear audio bookend to every outlaw chase arc.
   */
  bounty_clear: () => {
    tone(1318, 0.1, 'sine', 0.12, 120, 0);
    [392, 494, 587.3].forEach((f, i) => tone(f, 0.42, 'sine', 0.16, 0, 0.08 + i * 0.11));
  },
  /**
   * Heroic Mediterranean brass & lyre fanfare played on defeating a Legendary creature or restoring
   * an Ancient Keeper Hearth.
   *
   * How: Anchors a warm timpani sub-thump beneath an ascending D-major/fifth brass-triangle chord
   * (`293.7 → 440 → 587.3 → 740 → 880 Hz`) with a subtle shimmer tail.
   * Why: Gives Legendary-tier victories an unmistakable console-RPG celebration moment.
   * Benefits:
   * - Synthesized purely with Web Audio oscillators and filtered noise (zero audio downloads).
   */
  announce_victory: () => {
    tone(73.4, 0.55, 'sine', 0.34, -18, 0);
    noise(0.18, 0.24, 340, 'lowpass', 0);
    [293.7, 440, 587.3, 740, 880].forEach((f, i) => {
      tone(f, 0.52 + i * 0.08, i < 2 ? 'sawtooth' : 'triangle', i < 2 ? 0.13 : 0.17, 0, i * 0.075);
    });
    tone(1174.7, 0.65, 'sine', 0.11, 20, 0.36);
  },
  /**
   * Deep orchestral victory swell for vanquishing Mythical (The Twelve), Abomination, or Absolute
   * apex creatures.
   *
   * How: Combines a resonant low brass drone (`110 Hz`, `164.8 Hz`) with a grand six-note ascending
   * harmonic bloom (`220 → 329.6 → 440 → 554.4 → 659.3 → 880 Hz`) and airy cymbal wash.
   * Why: Elevates endgame boss kills above standard Legendary victories with iconic weight and awe.
   * Benefits:
   * - Memorable sonic payoff fitting the Twelve Seal Guardians and the Unmade Titan.
   */
  announce_mythic: () => {
    tone(55, 1.35, 'sine', 0.38, -8, 0);
    tone(110, 1.2, 'sawtooth', 0.15, 0, 0.02);
    tone(164.8, 1.15, 'triangle', 0.14, 0, 0.06);
    noise(0.55, 0.18, 1600, 'bandpass', 0.12);
    [220, 329.6, 440, 554.4, 659.3, 880].forEach((f, i) => {
      tone(f, 0.72 + i * 0.08, i % 2 === 0 ? 'triangle' : 'sine', 0.16, 0, 0.1 + i * 0.09);
    });
    tone(1318.5, 0.9, 'sine', 0.1, 15, 0.62);
  },
  /**
   * Gentle atmospheric lyre/chime swell played when crossing into a visited Region, Village, or Port.
   *
   * How: Emits a soft open-fifth triad (`293.7 → 440 → 659.3 Hz`) with delicate airy breath noise.
   * Why: Signals geographic transitions gracefully without ever startling or fatiguing the player.
   * Benefits:
   * - Blends seamlessly over Emberglade's ambient exploration music.
   */
  announce_region: () => {
    noise(0.32, 0.07, 1400, 'bandpass', 0);
    [293.7, 440, 659.3].forEach((f, i) => tone(f, 0.62, 'sine', 0.12, 0, i * 0.09));
  },
  /**
   * Warm golden discovery chord played when uncovering a new Region, Landmark, Sanctum, or the
   * Great Exile Pardon City of Velaris for the first time.
   *
   * How: Arpeggiates an ascending warm D-major ninth chime (`293.7 → 370 → 440 → 587.3 → 659.3 Hz`)
   * using crystalline triangle & sine tones.
   * Why: Recreates AC Odyssey's rewarding "New Area Discovered" musical sparkle.
   * Benefits:
   * - Clearly distinguishes brand-new exploration discoveries from routine revisits.
   */
  announce_discover: () => {
    noise(0.28, 0.09, 2100, 'bandpass', 0.02);
    [293.7, 370, 440, 587.3, 659.3].forEach((f, i) => {
      tone(f, 0.58 + i * 0.06, i === 0 ? 'triangle' : 'sine', 0.14, 0, i * 0.075);
    });
  },
  /**
   * Ominous low war-drum & tense minor-second brass swell played when stepping into a Restricted
   * Fortress or Great Creature Territory.
   *
   * How: Strikes a muted low drum (`62 Hz`) followed by a brooding dark fifth/flat-sixth swell
   * (`110 Hz`, `164.8 → 155.6 Hz`) and filtered tension scrape.
   * Why: Immediately conveys AC Odyssey's "Restricted Area" danger aura as you cross castle walls
   * or enter a Legendary beast's lair.
   * Benefits:
   * - Instant auditory alertness before guards, towers, or a territory boss engage.
   */
  announce_restricted: () => {
    tone(62, 0.42, 'sine', 0.36, -24, 0);
    noise(0.24, 0.22, 300, 'lowpass', 0);
    tone(110, 0.9, 'sawtooth', 0.14, -4, 0.04);
    tone(164.8, 0.82, 'triangle', 0.15, -9.2, 0.08);
    noise(0.42, 0.12, 900, 'bandpass', 0.06);
  },
  // Apocalyptic world-crumble SFX: seal shattering, monster roars, deep earthquake rumble, and map collapse
  seal_break: () => {
    tone(140, 1.1, 'sawtooth', 0.45, -105);
    tone(980, 0.35, 'triangle', 0.28, -620, 0.04);
    noise(0.55, 0.65, 2200, 'highpass', 0.02);
    noise(1.2, 0.75, 260, 'lowpass', 0.08);
  },
  roar: () => {
    tone(95, 1.35, 'sawtooth', 0.42, -55);
    tone(62, 1.4, 'square', 0.26, -28, 0.06);
    noise(1.25, 0.6, 520, 'bandpass', 0.04);
    noise(0.9, 0.45, 950, 'bandpass', 0.25);
  },
  rumble: () => {
    tone(48, 2.1, 'sine', 0.55, -20);
    tone(56, 1.9, 'sawtooth', 0.22, -24, 0.05);
    noise(2.2, 0.7, 190, 'lowpass');
  },
  /**
   * Heavy footstep thud for walking giant creatures.
   * How: Combines a short sub-bass sine drop with low-passed earth noise.
   * Why: Gives giant footsteps tactile weight without overpowering continuous movement.
   * Benefits: Signals nearby giant threats aurally even before they enter the camera frustum.
   */
  stomp: () => {
    tone(68, 0.24, 'sine', 0.36, -34);
    noise(0.22, 0.35, 220, 'lowpass');
  },
  /**
   * Impactful ground-breaking slam for giant creature attacks.
   * How: Layers a deep sub-bass drop with a crunchy rock-fracture noise burst.
   * Why: Distinguishes landscape-breaking attacks from ordinary footsteps and standard melee hits.
   * Benefits: Reinforces the destructive force of giant attacks on terrain and foliage.
   */
  giant_slam: () => {
    tone(58, 0.38, 'sine', 0.48, -32);
    tone(110, 0.2, 'triangle', 0.22, -65);
    noise(0.36, 0.55, 360, 'lowpass');
    noise(0.16, 0.35, 1600, 'bandpass', 0.03);
  },
  /**
   * Concussive supersonic boom and rock-shatter slam for soaring takeoff and dive-landing craters.
   *
   * How: Combines a deep falling sub-bass thud, a rising/falling turbine wind sweep, and crisp rock debris crackles.
   * Why: Gives soaring takeoff boots and aerial dive-slams unmistakable sonic punch.
   * Benefits: Distinct from standard footsteps or sword swings, scaling cleanly with impact intensity.
   */
  soar_slam: () => {
    tone(82, 0.34, 'sine', 0.48, -50);
    tone(190, 0.22, 'triangle', 0.24, -120);
    noise(0.32, 0.52, 420, 'lowpass');
    noise(0.18, 0.34, 1500, 'bandpass', 0.02);
  },
  /**
   * Supersonic sonic-boom shockwave crack when igniting Shift Sonic Speed Boost in flight.
   *
   * How: Emits a crisp transient whip crack followed by a rushing high-pass wind roar.
   * Why: Distinct from heavy earth-cracking `soar_slam` so aerial Mach boosts feel electric.
   */
  sonic_boom: () => {
    tone(240, 0.14, 'sawtooth', 0.32, -160);
    tone(92, 0.32, 'sine', 0.4, -48);
    noise(0.28, 0.45, 950, 'bandpass', 0.01);
  },
  collapse: () => {
    [0, 0.28, 0.62, 1.05, 1.48].forEach((d, i) => {
      noise(0.85, 0.75 - i * 0.08, 340 - i * 35, 'lowpass', d);
      noise(0.4, 0.45, 1800 - i * 180, 'bandpass', d + 0.04);
      tone(72 - i * 8, 0.75, 'sawtooth', 0.35, -36, d);
    });
  },
};

export function sfx(name) {
  if (!ctx || settings.sfx <= 0) return;
  SFX[name]?.();
}

// ---------- background music ----------
// A slow, warm loop in the style of a lullaby: a soft pad holds each chord, a round bass sits under it,
// and a music-box melody wanders over the top with a little echo. Four chords, eight seconds each.
// By day it is in C major; at night it moves to the relative minor, slower-feeling and sparser.
// Around it, birds sing by day and crickets chirp at night.
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
const BAR = 8; // seconds per chord
const DAY_CHORDS = [
  [48, 55, 59, 64], // Cmaj7
  [45, 52, 55, 60], // Am7
  [41, 48, 52, 57], // Fmaj7
  [43, 50, 55, 59], // G
];
const NIGHT_CHORDS = [
  [45, 52, 55, 59], // Am9
  [41, 48, 52, 57], // Fmaj7
  [38, 45, 48, 53], // Dm7
  [40, 47, 52, 55], // Em7
];
const MELODY = [60, 62, 64, 67, 69, 72, 74, 76]; // C major pentatonic, fits every chord above
// Tense D-minor / Phrygian progressions for hunted stealth, adrenaline chase, and active combat
const HUNTED_CHORDS = [
  [50, 53, 57, 60], // Dm7
  [46, 50, 53, 57], // Bbmaj7
  [48, 51, 55, 58], // Cm7
  [45, 49, 52, 55], // A7
];
const CHASE_CHORDS = [
  [50, 57, 62], // D5
  [46, 53, 58], // Bb5
  [48, 55, 60], // C5
  [45, 52, 57], // A5
];
const COMBAT_CHORDS = [
  [50, 53, 57, 62], // Dm
  [46, 50, 53, 58], // Bb
  [43, 46, 50, 55], // Gm
  [45, 49, 52, 57], // A
];
const ACTION_SCALE = [62, 64, 65, 67, 69, 70, 73, 74]; // D harmonic minor
let nextBar = 0, barIndex = 0, lastNote = 3;

// One held note with a slow swell and fade: the building block of the pad.
function swell(freq, start, length, vol, type = 'sine') {
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  const atk = Math.min(2.2, length * 0.35);
  const rel = Math.min(1.2, length * 0.3);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(vol, start + atk);
  gain.gain.setValueAtTime(vol, Math.max(start + atk, start + length - rel));
  gain.gain.linearRampToValueAtTime(0.0001, start + length + 0.4);
  osc.connect(gain).connect(musicGain);
  osc.start(start);
  osc.stop(start + length + 0.5);
}

// A punchy staccato note for chase ostinatos, tense strings, and combat brass stabs.
function pulseNote(freq, start, dur, vol, type = 'sawtooth', dest = musicGain) {
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(vol, start + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(gain).connect(dest);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

// Synthesized war-drum hit (taiko kick, tom, or crisp shaker/snare) scheduled precisely on `start`.
function drumHit(start, kind = 'kick', vol = 0.22) {
  if (kind === 'kick' || kind === 'tom') {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'sine';
    const f0 = kind === 'kick' ? 115 : 165;
    const f1 = kind === 'kick' ? 42 : 78;
    const dur = kind === 'kick' ? 0.26 : 0.18;
    osc.frequency.setValueAtTime(f0, start);
    osc.frequency.exponentialRampToValueAtTime(f1, start + dur);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain).connect(musicGain);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  } else {
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    src.buffer = noiseBuffer;
    filter.type = kind === 'snare' ? 'bandpass' : 'highpass';
    filter.frequency.value = kind === 'snare' ? 1400 : 3800;
    const dur = kind === 'snare' ? 0.12 : 0.055;
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filter).connect(gain).connect(musicGain);
    src.start(start, Math.random() * 0.4, dur + 0.02);
  }
}

// A music-box pluck: bright at the first instant, then a long soft ring.
function pluck(freq, start, vol) {
  for (const [mult, level, type] of [[1, 1, 'triangle'], [2, 0.35, 'sine'], [3, 0.08, 'sine']]) {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq * mult;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(vol * level, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 2.6 / mult);
    osc.connect(gain).connect(melodyBus);
    osc.start(start);
    osc.stop(start + 2.8 / mult);
  }
}

/**
 * Schedules one musical bar matching the active `musicMood` (`explore`, `hunted`, `chased`, or
 * `combat`) and returns that bar's duration in seconds.
 *
 * How: Dispatches to distinct procedural arrangements:
 * - `'explore'`: 8s warm day/night lullaby chords + music-box melody.
 * - `'hunted'`: 4s dark Dorian drone + heartbeat sub-bass + sparse suspenseful plucks.
 * - `'chased'`: 2.4s driving taiko drums + racing 8th-note ostinato bass + urgent brass stabs.
 * - `'combat'`: 2.0s double-time battle percussion + fierce minor brass chords + aggressive lead.
 * Why: Gives every gameplay phase (exploration, bounty evasion, pursuit, and full combat) its own
 * unmistakable emotional tempo and instrumentation.
 * Benefits:
 * - Smoothly shifts tempo and energy per bar without jarring cuts.
 *
 * @param {number} start - Web Audio clock timestamp when the bar begins.
 * @returns {number} Duration of the scheduled bar in seconds.
 */
function scheduleBar(start) {
  if (musicMood === 'combat') {
    const len = 2.0, step = len / 8;
    const chord = COMBAT_CHORDS[barIndex % COMBAT_CHORDS.length];
    const root = chord[0] - 12;
    barIndex++;
    // Heavy double-time battle drums + metallic snare accents
    for (let i = 0; i < 8; i++) {
      const t = start + i * step;
      if (i === 0 || i === 3 || i === 4 || i === 6) drumHit(t, 'kick', i === 0 ? 0.32 : 0.24);
      if (i === 2 || i === 6) drumHit(t, 'snare', 0.16);
      if (i === 5 || i === 7) drumHit(t, 'tom', 0.15);
      drumHit(t, 'hat', i % 2 === 0 ? 0.07 : 0.045);
      // Driving 8th-note bass chug
      pulseNote(midi(root + (i === 7 ? 7 : i === 3 ? 5 : 0)), t, step * 0.85, 0.12, 'sawtooth');
    }
    // Aggressive brass power chord stabs on beats 1 and 3
    for (const n of chord) {
      pulseNote(midi(n), start, step * 2.4, 0.055, 'sawtooth');
      pulseNote(midi(n), start + step * 4, step * 2.2, 0.048, 'triangle');
    }
    // Fierce harmonic-minor lead phrase
    const motif = [0, 2, 4, 5, 7];
    for (const beat of motif) {
      if (Math.random() < 0.2) continue;
      lastNote = Math.max(0, Math.min(ACTION_SCALE.length - 1, lastNote + [-2, -1, 1, 2][(Math.random() * 4) | 0]));
      pulseNote(midi(ACTION_SCALE[lastNote]), start + beat * step, step * 1.4, 0.075, 'triangle', melodyBus);
    }
    return len;
  }

  if (musicMood === 'chased') {
    const len = 2.4, step = len / 8;
    const chord = CHASE_CHORDS[barIndex % CHASE_CHORDS.length];
    const root = chord[0] - 12;
    barIndex++;
    // Relentless pursuit war-drums & shaker cadence
    for (let i = 0; i < 8; i++) {
      const t = start + i * step;
      if (i === 0 || i === 3 || i === 5) drumHit(t, 'kick', 0.28);
      if (i === 2 || i === 6) drumHit(t, 'tom', 0.18);
      drumHit(t, 'hat', i % 2 === 1 ? 0.065 : 0.04);
      // Urgent staccato bass ostinato (AC Odyssey chase gallop)
      const off = [0, 0, 3, 5, 7, 5, 3, 2][i];
      pulseNote(midi(root + off), t, step * 0.72, 0.11, 'sawtooth');
    }
    // Tense brass chord swell + racing high string arpeggio
    for (const n of chord) swell(midi(n), start, len, 0.032, 'sawtooth');
    for (let i = 0; i < 4; i++) {
      const note = ACTION_SCALE[(barIndex + i * 2) % ACTION_SCALE.length];
      pulseNote(midi(note), start + i * step * 2, step * 1.1, 0.06, 'triangle', melodyBus);
    }
    return len;
  }

  if (musicMood === 'hunted') {
    const len = 4.0;
    const chord = HUNTED_CHORDS[barIndex % HUNTED_CHORDS.length];
    barIndex++;
    // Brooding dark string pad + double heartbeat pulse
    for (const n of chord) swell(midi(n), start, len, 0.032, 'triangle');
    swell(midi(chord[0] - 12), start, len, 0.075, 'sine');
    for (const beat of [0, 2.0]) {
      drumHit(start + beat, 'kick', 0.2);
      drumHit(start + beat + 0.28, 'kick', 0.14);
    }
    // Sparse suspenseful pizzicato notes
    for (const beat of [0.8, 2.6, 3.4]) {
      if (Math.random() < 0.35) continue;
      lastNote = Math.max(0, Math.min(ACTION_SCALE.length - 1, lastNote + [-1, 0, 1][(Math.random() * 3) | 0]));
      pulseNote(midi(ACTION_SCALE[lastNote] - 12), start + beat, 0.45, 0.065, 'triangle', melodyBus);
    }
    return len;
  }

  const chords = nightMood ? NIGHT_CHORDS : DAY_CHORDS;
  const chord = chords[barIndex % chords.length];
  barIndex++;
  // pad: each chord tone twice, a few cents apart, so it shimmers gently
  for (const n of chord) {
    swell(midi(n) * 1.003, start, BAR, 0.035, 'sine');
    swell(midi(n) * 0.997, start, BAR, 0.03, 'triangle');
  }
  // bass: the root, an octave down
  swell(midi(chord[0] - 12), start, BAR, 0.07, 'sine');

  // melody: a few plucks on the beat, stepping to nearby notes so it sings instead of jumping around
  const beats = nightMood ? [0, 3, 6] : [0, 1.5, 3, 4, 6, 7];
  for (const beat of beats) {
    if (Math.random() < (nightMood ? 0.35 : 0.25)) continue; // leave room to breathe
    lastNote = Math.max(0, Math.min(MELODY.length - 1, lastNote + [-2, -1, -1, 0, 1, 1, 2][(Math.random() * 7) | 0]));
    const note = MELODY[lastNote] - (nightMood ? 12 : 0);
    pluck(midi(note), start + beat + Math.random() * 0.04, nightMood ? 0.07 : 0.09);
  }
  return BAR;
}

// A bird: two or three quick rising chirps.
function bird() {
  const base = 2600 + Math.random() * 1400, chirps = 2 + ((Math.random() * 3) | 0);
  for (let i = 0; i < chirps; i++) tone(base + i * 120, 0.09, 'sine', 0.035, 700, i * 0.14, musicGain);
}

// Crickets: a short run of even, high pulses.
function crickets() {
  const pulses = 5 + ((Math.random() * 5) | 0);
  for (let i = 0; i < pulses; i++) tone(4300, 0.035, 'sine', 0.018, 0, i * 0.075, musicGain);
}

// Runs a few times a second: keeps the next chord scheduled a little ahead, and sprinkles in the wildlife.
function musicTick() {
  if (!ctx || ctx.state !== 'running') return;
  if (settings.music <= 0) {
    nextBar = 0;
    return;
  }
  const now = ctx.currentTime;
  if (nextBar < now) nextBar = now + 0.18;
  while (nextBar < now + 1.2) {
    nextBar += scheduleBar(nextBar);
  }
  if (musicMood === 'explore' && Math.random() < (nightMood ? 0.11 : 0.05)) (nightMood ? crickets : bird)();
}
