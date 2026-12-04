// The four staged scenes the screenshots show. Each one runs the real simulation with the
// autopilot (the same input the mouse fly-to uses), so every screenshot is the game's own
// code rendering a real play state — never a mock. `seed` fixes the world; the scenes are
// deterministic for a given seed.
import { STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Seconds of autopilot play that stages the title backdrop. */
const TITLE_SECONDS = 14;
/** Longest a scene may simulate, in seconds: the autopilot always finishes well inside it. */
const SCENE_LIMIT_SECONDS = 600;

function runFor(world, seconds, stopWhen) {
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    world.step(STEP, world.autopilot());
    if (stopWhen && stopWhen(world.state)) break;
  }
}

export function stageShot(name, world) {
  world.reset();
  if (name === 'title') {
    runFor(world, TITLE_SECONDS);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'scan') {
    // Fly until a scan is visibly under way: the beam, the progress ring and the log line.
    runFor(world, SCENE_LIMIT_SECONDS, (state) => (
      state.scanTarget !== null && state.scanTarget.scanProgress > 0.6
    ));
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'end') {
    // Play the whole survey to its conclusion: all worlds charted, quota home, docked.
    runFor(world, SCENE_LIMIT_SECONDS, (state) => state.over);
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  // Cover: mid-survey, several worlds charted, cargo aboard, the log already telling a story.
  runFor(world, SCENE_LIMIT_SECONDS, (state) => (
    state.scannedCount >= 3 && (state.cargo.ore + state.cargo.crystal + state.cargo.gas) >= 12
  ));
  return { screen: SCREEN_PLAY, best: 0 };
}
