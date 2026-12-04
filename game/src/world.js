// The game's rules and state, with no drawing and no browser in it: the ship, the eight
// worlds of the Veridian Reach, the asteroids, the solar flares, scanning, harvesting, fuel,
// hull, cargo and the discovery log. step() advances one fixed step and returns what happened
// as bit flags, so the caller can react (sounds, announcements) without the world knowing
// about screens or sound. Nothing here allocates after createWorld returns.

import {
  ASTEROID, FLARE, FUEL_MAX, HARVEST_RATE, HULL_MAX, QUOTA, SCAN_SECONDS,
  SECTOR, SHIP, START, STATION, WORLDS,
} from './config.js';

export const EVENT_SCAN_DONE = 1;
export const EVENT_HARVEST = 2;
export const EVENT_HIT = 4;
export const EVENT_OVER = 8;
export const EVENT_WIN = 16;
export const EVENT_FLARE_WARN = 32;
export const EVENT_DOCK = 64;

const TWO_PI = Math.PI * 2;

function angleDiff(a, b) {
  let d = (b - a) % TWO_PI;
  if (d > Math.PI) d -= TWO_PI;
  if (d < -Math.PI) d += TWO_PI;
  return d;
}

function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

/** Steering toward a point: turn -1..1 and thrust 0..1, a PD controller the autopilot and the
 *  mouse fly-to share. `slow` trims speed as the target nears, so the ship settles on it. */
export function seekControl(ship, tx, ty, slow) {
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  const want = Math.atan2(dy, dx);
  const diff = angleDiff(ship.angle, want);
  const turn = Math.max(-1, Math.min(1, diff * 2.2));
  const speed = Math.hypot(ship.vx, ship.vy);
  const cruise = slow ? Math.min(SHIP.maxSpeed, 90 + dist * 0.55) : SHIP.maxSpeed;
  const thrust = Math.abs(diff) < 1.1 && speed < cruise ? 1 : 0;
  return { turn, thrust, brake: dist < 60 && speed > 60 };
}

export function createWorld(random) {
  const ship = {
    x: START.x, y: START.y, vx: 0, vy: 0, angle: START.angle,
    fuel: FUEL_MAX, hull: HULL_MAX, invulnerable: 0,
  };
  const cargo = { ore: 0, crystal: 0, gas: 0 };
  const worlds = WORLDS.map((w) => ({
    ...w, scanned: false, stock: w.stock, scanProgress: 0, seed: random(),
  }));
  const asteroids = [];
  for (let i = 0; i < ASTEROID.count; i += 1) {
    const belt = i % 2 === 0;
    const cx = belt ? 1400 : 3600;
    const cy = belt ? 2100 : 1600;
    const a = random() * TWO_PI;
    const r = 180 + random() * 520;
    asteroids.push({
      x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * 0.7,
      vx: (random() - 0.5) * ASTEROID.maxSpeed, vy: (random() - 0.5) * ASTEROID.maxSpeed,
      radius: ASTEROID.minRadius + random() * (ASTEROID.maxRadius - ASTEROID.minRadius),
      rot: random() * TWO_PI, vr: (random() - 0.5) * 0.6, seed: random(),
    });
  }
  const log = [];
  const state = {
    ship, cargo, worlds, asteroids, log,
    clock: 0, scannedCount: 0, data: 0,
    flareTimer: FLARE.every - 12, flarePhase: 'calm', flareLeft: 0,
    docked: false, over: false, won: false, score: 0,
    scanTarget: null, harvestTarget: null, flareSheltered: true,
  };

  function clockText() {
    const total = Math.floor(state.clock);
    const mm = String(Math.floor(total / 60)).padStart(2, '0');
    const ss = String(total % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function addLog(text) {
    log.push({ t: clockText(), text });
    if (log.length > 40) log.shift();
  }

  function reset() {
    ship.x = START.x; ship.y = START.y; ship.vx = 0; ship.vy = 0;
    ship.angle = START.angle; ship.fuel = FUEL_MAX; ship.hull = HULL_MAX; ship.invulnerable = 0;
    cargo.ore = 0; cargo.crystal = 0; cargo.gas = 0;
    for (const w of worlds) { w.scanned = false; w.scanProgress = 0; }
    // Restock from the definitions (stock was drained by the last run).
    WORLDS.forEach((def, i) => { worlds[i].stock = def.stock; });
    state.clock = 0; state.scannedCount = 0; state.data = 0;
    state.flareTimer = FLARE.every - 12; state.flarePhase = 'calm'; state.flareLeft = 0;
    state.docked = false; state.over = false; state.won = false; state.score = 0;
    state.scanTarget = null; state.harvestTarget = null;
    log.length = 0;
    addLog('Survey launched from Meridian Station.');
    addLog('Objective: scan all 8 worlds, fill the cargo quota, dock home.');
  }

  function nearestWorld(x, y, scannedOnly) {
    let best = null;
    let bestDist = Infinity;
    for (const w of worlds) {
      if (scannedOnly && !w.scanned) continue;
      if (!scannedOnly && w.scanned) continue;
      const d = distance(x, y, w.x, w.y) - w.radius;
      if (d < bestDist) { bestDist = d; best = w; }
    }
    return best === null ? null : { world: best, edge: bestDist };
  }

  function quotaMet() {
    return cargo.ore >= QUOTA.ore && cargo.crystal >= QUOTA.crystal && cargo.gas >= QUOTA.gas;
  }

  function computeScore() {
    const cargoValue = cargo.ore * 10 + cargo.crystal * 25 + cargo.gas * 15;
    const timeBonus = Math.max(0, 6000 - Math.floor(state.clock) * 8);
    return state.data * 150 + cargoValue + Math.floor(ship.hull) * 5 + timeBonus;
  }

  /** One fixed step. `control` is { turn, thrust, brake, scan, harvest }. */
  function step(dt, control) {
    let events = 0;
    if (state.over) return events;
    state.clock += dt;

    // --- flight ---
    ship.angle += control.turn * SHIP.turnRate * dt;
    if (control.brake) {
      const speed = Math.hypot(ship.vx, ship.vy);
      if (speed > 1) {
        const nx = -ship.vx / speed;
        const ny = -ship.vy / speed;
        ship.vx += nx * SHIP.brake * dt;
        ship.vy += ny * SHIP.brake * dt;
      }
    } else if (control.thrust && ship.fuel > 0) {
      ship.vx += Math.cos(ship.angle) * SHIP.thrust * dt;
      ship.vy += Math.sin(ship.angle) * SHIP.thrust * dt;
      ship.fuel = Math.max(0, ship.fuel - SHIP.fuelPerSecond * dt);
    }
    const drag = Math.max(0, 1 - SHIP.drag * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    if (ship.x < 40) { ship.x = 40; ship.vx = Math.abs(ship.vx) * 0.5; }
    if (ship.x > SECTOR.width - 40) { ship.x = SECTOR.width - 40; ship.vx = -Math.abs(ship.vx) * 0.5; }
    if (ship.y < 40) { ship.y = 40; ship.vy = Math.abs(ship.vy) * 0.5; }
    if (ship.y > SECTOR.height - 40) { ship.y = SECTOR.height - 40; ship.vy = -Math.abs(ship.vy) * 0.5; }
    if (ship.invulnerable > 0) ship.invulnerable = Math.max(0, ship.invulnerable - dt);

    // --- docking: the station refuels and repairs ---
    const stationDist = distance(ship.x, ship.y, STATION.x, STATION.y);
    const wasDocked = state.docked;
    state.docked = stationDist < SHIP.dockRange;
    if (state.docked) {
      ship.fuel = Math.min(FUEL_MAX, ship.fuel + 22 * dt);
      ship.hull = Math.min(HULL_MAX, ship.hull + 5 * dt);
      if (!wasDocked) {
        events |= EVENT_DOCK;
        addLog('Docked at Meridian Station — refuelling, hull patched.');
      }
    }

    // --- scanning ---
    state.scanTarget = null;
    const scanNear = nearestWorld(ship.x, ship.y, false);
    if (scanNear && scanNear.edge < SHIP.scanRange) {
      state.scanTarget = scanNear.world;
      if (control.scan) {
        scanNear.world.scanProgress += dt;
        if (scanNear.world.scanProgress >= SCAN_SECONDS) {
          scanNear.world.scanned = true;
          scanNear.world.scanProgress = 0;
          state.scannedCount += 1;
          state.data += 1;
          events |= EVENT_SCAN_DONE;
          addLog(`Discovered ${scanNear.world.name} — ${scanNear.world.kind.toLowerCase()}. ${scanNear.world.blurb}`);
        }
      } else {
        scanNear.world.scanProgress = Math.max(0, scanNear.world.scanProgress - dt * 0.5);
      }
    }

    // --- harvesting ---
    state.harvestTarget = null;
    const harvNear = nearestWorld(ship.x, ship.y, true);
    if (harvNear && harvNear.edge < SHIP.harvestRange && harvNear.world.stock > 0) {
      state.harvestTarget = harvNear.world;
      if (control.harvest) {
        const take = Math.min(HARVEST_RATE * dt, harvNear.world.stock);
        harvNear.world.stock -= take;
        cargo[harvNear.world.yield] += take;
        events |= EVENT_HARVEST;
      }
    }

    // --- planet collision: the ship skims the surface, it never flies through a world ---
    for (const w of worlds) {
      const d = distance(ship.x, ship.y, w.x, w.y);
      const min = w.radius + SHIP.radius + 4;
      if (d < min && d > 0.01) {
        const nx = (ship.x - w.x) / d;
        const ny = (ship.y - w.y) / d;
        ship.x = w.x + nx * min;
        ship.y = w.y + ny * min;
        const into = ship.vx * nx + ship.vy * ny;
        if (into < 0) {
          ship.vx -= into * nx * 1.4;
          ship.vy -= into * ny * 1.4;
        }
      }
    }

    // --- asteroids ---
    for (const rock of asteroids) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.rot += rock.vr * dt;
      if (rock.x < 0) rock.x += SECTOR.width;
      if (rock.x > SECTOR.width) rock.x -= SECTOR.width;
      if (rock.y < 0) rock.y += SECTOR.height;
      if (rock.y > SECTOR.height) rock.y -= SECTOR.height;
      const d = distance(ship.x, ship.y, rock.x, rock.y);
      if (d < rock.radius + SHIP.radius && ship.invulnerable === 0) {
        ship.hull -= ASTEROID.damage;
        ship.invulnerable = ASTEROID.invulnerable;
        const nx = (ship.x - rock.x) / (d || 1);
        const ny = (ship.y - rock.y) / (d || 1);
        ship.vx = nx * 180 + rock.vx;
        ship.vy = ny * 180 + rock.vy;
        events |= EVENT_HIT;
        addLog(`Hull strike — asteroid impact, −${ASTEROID.damage} hull.`);
      }
    }

    // --- solar flares ---
    if (state.flarePhase === 'calm') {
      state.flareTimer -= dt;
      if (state.flareTimer <= 0) {
        state.flarePhase = 'warn';
        state.flareLeft = FLARE.warnSeconds;
        events |= EVENT_FLARE_WARN;
        addLog('WARNING — solar flare inbound. Shelter near a world or the station.');
      }
    } else if (state.flarePhase === 'warn') {
      state.flareLeft -= dt;
      if (state.flareLeft <= 0) {
        state.flarePhase = 'flare';
        state.flareLeft = FLARE.flareSeconds;
        addLog('Solar flare overhead — hull taking radiation outside shelter.');
      }
    } else {
      state.flareLeft -= dt;
      let sheltered = state.docked;
      if (!sheltered) {
        for (const w of worlds) {
          if (distance(ship.x, ship.y, w.x, w.y) - w.radius < FLARE.shelterRadius) { sheltered = true; break; }
        }
      }
      state.flareSheltered = sheltered;
      if (!sheltered) ship.hull -= FLARE.hullPerSecond * dt;
      if (state.flareLeft <= 0) {
        state.flarePhase = 'calm';
        state.flareTimer = FLARE.every;
        addLog('Flare passed. Radiation levels normal.');
      }
    }

    // --- endings ---
    if (ship.hull <= 0) {
      ship.hull = 0;
      state.over = true;
      state.won = false;
      state.score = computeScore();
      events |= EVENT_OVER;
      addLog('SS Wayfinder lost. The survey ends here.');
    } else if (state.scannedCount === worlds.length && quotaMet() && state.docked) {
      state.over = true;
      state.won = true;
      state.score = computeScore();
      events |= EVENT_WIN;
      addLog('Survey complete — all 8 worlds charted, quota delivered. Meridian salutes you.');
    }
    return events;
  }

  /** The autopilot the screenshot scenes use: fly, scan, harvest, come home. Pure sim input. */
  function autopilot() {
    if (state.over) return { turn: 0, thrust: 0, brake: false, scan: false, harvest: false };
    // Solar flare coming or overhead: get to shelter first, whatever else was planned.
    if (state.flarePhase === 'warn' || state.flarePhase === 'flare') {
      let sx = STATION.x;
      let sy = STATION.y;
      let best = distance(ship.x, ship.y, sx, sy);
      for (const w of worlds) {
        const d = distance(ship.x, ship.y, w.x, w.y) - w.radius;
        if (d < best) { best = d; sx = w.x; sy = w.y; }
      }
      const c = seekControl(ship, sx, sy, true);
      return { turn: c.turn, thrust: c.thrust, brake: c.brake, scan: false, harvest: false };
    }
    // Low on fuel: fly home and dock until the tanks are full.
    if (ship.fuel < 25 && !state.docked) {
      const c = seekControl(ship, STATION.x, STATION.y, true);
      return { turn: c.turn, thrust: c.thrust, brake: c.brake, scan: false, harvest: false };
    }
    if (state.docked && ship.fuel < 95) {
      return { turn: 0, thrust: 0, brake: true, scan: false, harvest: false };
    }
    // Finish: quota met and everything scanned — fly home and dock.
    if (state.scannedCount === worlds.length && quotaMet()) {
      const c = seekControl(ship, STATION.x, STATION.y, true);
      return { turn: c.turn, thrust: c.thrust, brake: c.brake, scan: false, harvest: false };
    }
    // A world in scan range that still needs scanning: hold still and scan.
    const scanNear = nearestWorld(ship.x, ship.y, false);
    if (scanNear && scanNear.edge < SHIP.scanRange) {
      const c = seekControl(ship, scanNear.world.x, scanNear.world.y, true);
      return { turn: c.turn, thrust: c.thrust * 0.4, brake: c.brake, scan: true, harvest: false };
    }
    // A scanned world in harvest range with stock: hold still and harvest.
    const harvNear = nearestWorld(ship.x, ship.y, true);
    if (harvNear && harvNear.edge < SHIP.harvestRange && harvNear.world.stock > 0) {
      const need = QUOTA[harvNear.world.yield] - cargo[harvNear.world.yield];
      if (need > 0) {
        const c = seekControl(ship, harvNear.world.x, harvNear.world.y, true);
        return { turn: c.turn, thrust: c.thrust * 0.4, brake: c.brake, scan: false, harvest: true };
      }
    }
    // Otherwise fly to the nearest world that still needs work.
    let target = null;
    let bestScore = Infinity;
    for (const w of worlds) {
      if (!w.scanned) {
        const d = distance(ship.x, ship.y, w.x, w.y);
        if (d < bestScore) { bestScore = d; target = w; }
      }
    }
    if (!target) {
      for (const w of worlds) {
        if (w.scanned && w.stock > 0 && QUOTA[w.yield] - cargo[w.yield] > 0) {
          const d = distance(ship.x, ship.y, w.x, w.y);
          if (d < bestScore) { bestScore = d; target = w; }
        }
      }
    }
    if (!target) {
      const c = seekControl(ship, STATION.x, STATION.y, true);
      return { turn: c.turn, thrust: c.thrust, brake: c.brake, scan: false, harvest: false };
    }
    const c = seekControl(ship, target.x, target.y, false);
    return { turn: c.turn, thrust: c.thrust, brake: c.brake, scan: false, harvest: false };
  }

  reset();
  return { state, reset, step, autopilot, nearestWorld, quotaMet, computeScore };
}
