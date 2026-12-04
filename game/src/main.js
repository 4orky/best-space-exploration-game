// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the sector layout. ?shot=title|cover|scan|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_DOCK, EVENT_FLARE_WARN, EVENT_HARVEST, EVENT_HIT, EVENT_OVER, EVENT_SCAN_DONE, EVENT_WIN, seekControl } from './world.js';
import { ACTION_CONFIRM, ACTION_HARVEST, ACTION_PAUSE, ACTION_SCAN, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
renderer.resize();
window.addEventListener('resize', () => renderer.resize());

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  window.__shotState = {
    screen: scene.screen,
    scanned: world.state.scannedCount,
    cargo: { ...world.state.cargo },
    fuel: Math.floor(world.state.ship.fuel),
    hull: Math.floor(world.state.ship.hull),
    won: world.state.won,
    over: world.state.over,
    score: world.state.score,
    log: world.state.log.map((e) => `${e.t} ${e.text}`),
  };
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastHarvestSound = 0;
  let lastScanTick = 0;
  let scanHeld = false;
  let harvestHeld = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    scanHeld = false;
    harvestHeld = false;
    screen = SCREEN_PLAY;
    announce('Playing. Scan all 8 worlds, fill the quota, dock at Meridian Station.');
  }

  function endGame(won) {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    if (won) audio.fanfare();
    announce(won
      ? `Survey complete. Score ${world.state.score}. Best ${best}.`
      : `Ship lost. Score ${world.state.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (actions & ACTION_SCAN) scanHeld = !scanHeld;
    if (actions & ACTION_HARVEST) harvestHeld = !harvestHeld;
  }

  function controlForFrame() {
    const state = world.state;
    const pointer = input.pointerTarget();
    let turn = input.turn();
    let thrust = input.thrusting() ? 1 : 0;
    let brake = input.braking();
    if (pointer) {
      // Mouse hold: fly toward the pointer. Convert CSS pixels to world coordinates through
      // the same camera the renderer uses: the field is centred and scaled to the window.
      const rect = canvas.getBoundingClientRect();
      const scale = Math.min(rect.width / 1280, rect.height / 720);
      const ox = (rect.width - 1280 * scale) / 2;
      const oy = (rect.height - 720 * scale) / 2;
      const fx = (pointer.x - ox) / scale;
      const fy = (pointer.y - oy) / scale;
      const halfW = 640;
      const halfH = 360;
      const camX = Math.max(halfW, Math.min(4800 - halfW, state.ship.x));
      const camY = Math.max(halfH, Math.min(3600 - halfH, state.ship.y));
      const wx = camX + (fx - halfW);
      const wy = camY + (fy - halfH);
      const c = seekControl(state.ship, wx, wy, true);
      turn = c.turn;
      thrust = c.thrust;
      brake = c.brake;
    }
    return { turn, thrust, brake, scan: scanHeld, harvest: harvestHeld };
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, world.autopilot());
      return;
    }
    const control = controlForFrame();
    const events = world.step(STEP, control);
    audio.engine(control.thrust && world.state.ship.fuel > 0 ? 1 : 0);
    if (events & EVENT_SCAN_DONE) {
      audio.scanDone();
      announce(`Discovered a world. ${world.state.scannedCount} of 8 surveyed.`);
    }
    if (events & EVENT_HARVEST && world.state.clock - lastHarvestSound > 0.25) {
      lastHarvestSound = world.state.clock;
      audio.harvest();
    }
    if (events & EVENT_HIT) {
      audio.thud();
      announce(`Hull hit. ${Math.floor(world.state.ship.hull)} hull left.`);
    }
    if (events & EVENT_FLARE_WARN) {
      audio.alarm();
      announce('Warning: solar flare inbound. Shelter near a world or the station.');
    }
    if (events & EVENT_DOCK) audio.dock();
    const scanning = world.state.scanTarget && world.state.scanTarget.scanProgress > 0;
    if (scanning && world.state.clock - lastScanTick > 0.5) {
      lastScanTick = world.state.clock;
      audio.scanTick();
    }
    if (events & EVENT_OVER) endGame(false);
    else if (events & EVENT_WIN) endGame(true);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const control = screen === SCREEN_PLAY ? controlForFrame() : { turn: 0, thrust: 0, brake: false, scan: false, harvest: false };
    renderer.draw(world.state, screen, best, control.thrust > 0 && screen === SCREEN_PLAY);
  }

  // Leaving the tab pauses a running game rather than letting the ship drift unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // M mutes the synthesised sound.
  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyM') {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
  });

  announce('Starlight Survey. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
