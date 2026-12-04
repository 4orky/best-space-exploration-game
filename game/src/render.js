// Drawing only: the world's state and the current screen in, pixels out. A camera follows
// the ship across the 4800x3600 sector; the HUD is drawn in the fixed 1280x720 logical field
// on top. Flat shapes, radial gradients and canvas text — no images, no assets, no network.
import { FIELD, FONT, FUEL_MAX, HULL_MAX, LOG_SHOWN, PALETTE, QUOTA, SECTOR, SHIP, STATION } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TWO_PI = Math.PI * 2;

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fuelLabel = cachedLabel('FUEL ');
  const hullLabel = cachedLabel('HULL ');
  const oreLabel = cachedLabel('ORE ');
  const crystalLabel = cachedLabel('CRYSTAL ');
  const gasLabel = cachedLabel('GAS ');
  const dataLabel = cachedLabel('DATA ');
  const scannedLabel = cachedLabel('SURVEYED ');
  const clockLabel = cachedLabel('');
  const bestLabel = cachedLabel('Best ');
  const scoreLabel = cachedLabel('SCORE ');

  // The starfield: three parallax layers, fixed in world space so they never repeat visibly.
  const rng = createRandom(20261204);
  const stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    const count = [150, 90, 50][layer];
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: rng() * SECTOR.width, y: rng() * SECTOR.height,
        r: 0.6 + rng() * (layer === 0 ? 0.7 : 1.3),
        a: 0.35 + rng() * 0.55, layer,
        tw: rng() * TWO_PI,
      });
    }
  }
  const nebulae = [
    { x: 900, y: 900, r: 900, color: PALETTE.nebulaA },
    { x: 3800, y: 2400, r: 1100, color: PALETTE.nebulaB },
    { x: 2400, y: 3000, r: 800, color: PALETTE.nebulaC },
    { x: 4200, y: 800, r: 700, color: PALETTE.nebulaA },
  ];

  // Surface marks and rock outlines are seeded once and cached: the same world always shows
  // the same craters, without rebuilding a random source every frame.
  const craterCache = new Map();
  function cratersFor(w) {
    if (!craterCache.has(w.id)) {
      const cr = createRandom(Math.floor(w.seed * 100000) + 7);
      const list = [];
      for (let i = 0; i < 7; i += 1) {
        const a = cr() * TWO_PI;
        const d = cr() * w.radius * 0.62;
        list.push({ dx: Math.cos(a) * d, dy: Math.sin(a) * d, r: 4 + cr() * w.radius * 0.16 });
      }
      craterCache.set(w.id, list);
    }
    return craterCache.get(w.id);
  }
  const rockShapeCache = new Map();
  function shapeFor(rock) {
    if (!rockShapeCache.has(rock.seed)) {
      const cr = createRandom(Math.floor(rock.seed * 100000) + 3);
      const list = [];
      for (let i = 0; i < 8; i += 1) list.push(0.75 + cr() * 0.4);
      rockShapeCache.set(rock.seed, list);
    }
    return rockShapeCache.get(rock.seed);
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  function bar(x, y, width, height, fraction, color, track) {
    context.fillStyle = track || 'rgba(255,255,255,0.12)';
    context.fillRect(x, y, width, height);
    context.fillStyle = color;
    context.fillRect(x, y, width * Math.max(0, Math.min(1, fraction)), height);
  }

  function cameraFor(state) {
    const halfW = FIELD.width / 2;
    const halfH = FIELD.height / 2;
    const cx = Math.max(halfW, Math.min(SECTOR.width - halfW, state.ship.x));
    const cy = Math.max(halfH, Math.min(SECTOR.height - halfH, state.ship.y));
    return { x: cx, y: cy };
  }

  function toScreen(cam, wx, wy) {
    return { x: (wx - cam.x + FIELD.width / 2), y: (wy - cam.y + FIELD.height / 2) };
  }

  function drawStars(cam, clock) {
    for (const s of stars) {
      const parallax = 1 - s.layer * 0.22;
      const sx = (s.x * parallax - cam.x * parallax + FIELD.width / 2) % SECTOR.width;
      const sy = (s.y * parallax - cam.y * parallax + FIELD.height / 2) % SECTOR.height;
      const px = sx < 0 ? sx + SECTOR.width : sx;
      const py = sy < 0 ? sy + SECTOR.height : sy;
      if (px < -10 || px > FIELD.width + 10 || py < -10 || py > FIELD.height + 10) continue;
      const twinkle = 0.75 + 0.25 * Math.sin(clock * 1.7 + s.tw);
      context.globalAlpha = s.a * twinkle;
      context.fillStyle = '#dfe8ff';
      context.beginPath();
      context.arc(px, py, s.r, 0, TWO_PI);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawNebulae(cam) {
    for (const n of nebulae) {
      const p = toScreen(cam, n.x, n.y);
      const g = context.createRadialGradient(p.x, p.y, 0, p.x, p.y, n.r);
      g.addColorStop(0, n.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      context.fillStyle = g;
      context.fillRect(p.x - n.r, p.y - n.r, n.r * 2, n.r * 2);
    }
  }

  function drawWorld(state, cam, clock) {
    for (const w of state.worlds) {
      const p = toScreen(cam, w.x, w.y);
      if (p.x < -w.radius - 160 || p.x > FIELD.width + w.radius + 160
        || p.y < -w.radius - 160 || p.y > FIELD.height + w.radius + 160) continue;
      // Atmosphere glow.
      const glow = context.createRadialGradient(p.x, p.y, w.radius * 0.7, p.x, p.y, w.radius * 1.45);
      glow.addColorStop(0, w.accent + '22');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      context.fillStyle = glow;
      context.beginPath();
      context.arc(p.x, p.y, w.radius * 1.45, 0, TWO_PI);
      context.fill();
      // Body.
      const body = context.createRadialGradient(
        p.x - w.radius * 0.35, p.y - w.radius * 0.4, w.radius * 0.1, p.x, p.y, w.radius,
      );
      body.addColorStop(0, w.base);
      body.addColorStop(0.75, w.base);
      body.addColorStop(1, w.dark);
      context.fillStyle = body;
      context.beginPath();
      context.arc(p.x, p.y, w.radius, 0, TWO_PI);
      context.fill();
      // Craters / surface marks, seeded per world so they never move.
      context.fillStyle = w.dark;
      for (const c of cratersFor(w)) {
        context.globalAlpha = 0.35;
        context.beginPath();
        context.arc(p.x + c.dx, p.y + c.dy, c.r, 0, TWO_PI);
        context.fill();
      }
      context.globalAlpha = 1;
      // Rings on the gas giant.
      if (w.rings) {
        context.strokeStyle = 'rgba(242, 226, 176, 0.55)';
        context.lineWidth = 5;
        context.beginPath();
        context.ellipse(p.x, p.y, w.radius * 1.7, w.radius * 0.42, -0.35, 0, TWO_PI);
        context.stroke();
        context.strokeStyle = 'rgba(242, 226, 176, 0.3)';
        context.lineWidth = 3;
        context.beginPath();
        context.ellipse(p.x, p.y, w.radius * 1.95, w.radius * 0.5, -0.35, 0, TWO_PI);
        context.stroke();
      }
      // Name + status.
      text(w.name, p.x, p.y - w.radius - 26, 20, w.scanned ? PALETTE.text : PALETTE.muted, 'center');
      text(
        w.scanned ? `${w.kind} — surveyed` : `${w.kind} — unscanned`,
        p.x, p.y - w.radius - 6, 14, w.scanned ? PALETTE.scan : PALETTE.warn, 'center',
      );
      // Scan / harvest rings while the ship is near.
      if (state.scanTarget === w) {
        context.strokeStyle = PALETTE.scan;
        context.lineWidth = 2;
        context.setLineDash([8, 6]);
        context.beginPath();
        context.arc(p.x, p.y, w.radius + SHIP.scanRange, 0, TWO_PI);
        context.stroke();
        context.setLineDash([]);
        if (w.scanProgress > 0) {
          context.strokeStyle = PALETTE.scan;
          context.lineWidth = 5;
          context.beginPath();
          context.arc(p.x, p.y, w.radius + 14, -Math.PI / 2, -Math.PI / 2 + (w.scanProgress / 2.5) * TWO_PI);
          context.stroke();
          text('SCANNING…', p.x, p.y + w.radius + 26, 16, PALETTE.scan, 'center');
        }
      }
      if (state.harvestTarget === w) {
        context.strokeStyle = PALETTE.ore;
        context.lineWidth = 2;
        context.setLineDash([4, 6]);
        context.beginPath();
        context.arc(p.x, p.y, w.radius + 12, 0, TWO_PI);
        context.stroke();
        context.setLineDash([]);
        text(`STOCK ${Math.floor(w.stock)}`, p.x, p.y + w.radius + 26, 14, PALETTE.ore, 'center');
      }
    }
  }

  function drawStation(state, cam, clock) {
    const p = toScreen(cam, STATION.x, STATION.y);
    if (p.x < -160 || p.x > FIELD.width + 160 || p.y < -160 || p.y > FIELD.height + 160) return;
    context.strokeStyle = '#8fa8cc';
    context.lineWidth = 6;
    context.beginPath();
    context.arc(p.x, p.y, STATION.radius, 0, TWO_PI);
    context.stroke();
    context.save();
    context.translate(p.x, p.y);
    context.rotate(clock * 0.25);
    context.strokeStyle = '#c8d4e8';
    context.lineWidth = 4;
    context.beginPath();
    context.arc(0, 0, STATION.radius + 14, 0, Math.PI * 1.4);
    context.stroke();
    context.fillStyle = '#ffd166';
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * TWO_PI;
      context.beginPath();
      context.arc(Math.cos(a) * (STATION.radius + 14), Math.sin(a) * (STATION.radius + 14), 4, 0, TWO_PI);
      context.fill();
    }
    context.restore();
    context.fillStyle = '#2a3a5c';
    context.beginPath();
    context.arc(p.x, p.y, 16, 0, TWO_PI);
    context.fill();
    context.fillStyle = PALETTE.data;
    context.beginPath();
    context.arc(p.x, p.y, 6, 0, TWO_PI);
    context.fill();
    text('MERIDIAN STATION', p.x, p.y - STATION.radius - 26, 16, PALETTE.text, 'center');
    text(state.docked ? 'DOCKED — refuelling' : 'Home — dock to refuel & finish', p.x, p.y - STATION.radius - 8, 13, state.docked ? PALETTE.hull : PALETTE.muted, 'center');
  }

  function drawAsteroids(state, cam) {
    for (const rock of state.asteroids) {
      const p = toScreen(cam, rock.x, rock.y);
      if (p.x < -40 || p.x > FIELD.width + 40 || p.y < -40 || p.y > FIELD.height + 40) continue;
      context.fillStyle = '#5d6474';
      context.beginPath();
      const shape = shapeFor(rock);
      const points = 8;
      for (let i = 0; i < points; i += 1) {
        const a = (i / points) * TWO_PI + rock.rot;
        const r = rock.radius * shape[i];
        const px = p.x + Math.cos(a) * r;
        const py = p.y + Math.sin(a) * r;
        if (i === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
      context.fill();
      context.strokeStyle = 'rgba(0,0,0,0.35)';
      context.lineWidth = 1;
      context.stroke();
    }
  }

  function drawShip(state, cam, clock, thrusting) {
    const ship = state.ship;
    const p = toScreen(cam, ship.x, ship.y);
    const blink = ship.invulnerable > 0 && Math.floor(ship.invulnerable * 10) % 2 === 0;
    context.save();
    context.translate(p.x, p.y);
    context.rotate(ship.angle);
    if (thrusting && !blink) {
      const flicker = 1 + 0.25 * Math.sin(clock * 40);
      context.fillStyle = PALETTE.flame;
      context.beginPath();
      context.moveTo(-12, 7);
      context.lineTo(-12 - 22 * flicker, 0);
      context.lineTo(-12, -7);
      context.closePath();
      context.fill();
    }
    if (!blink) {
      context.fillStyle = PALETTE.ship;
      context.beginPath();
      context.moveTo(18, 0);
      context.lineTo(-10, 11);
      context.lineTo(-6, 0);
      context.lineTo(-10, -11);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.shipAccent;
      context.beginPath();
      context.arc(6, 0, 4, 0, TWO_PI);
      context.fill();
      context.strokeStyle = '#7c8aa5';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(-8, 10);
      context.lineTo(-16, 16);
      context.moveTo(-8, -10);
      context.lineTo(-16, -16);
      context.stroke();
    }
    context.restore();
    // Scan beam.
    if (state.scanTarget && state.scanTarget.scanProgress > 0) {
      const t = toScreen(cam, state.scanTarget.x, state.scanTarget.y);
      context.strokeStyle = PALETTE.scan;
      context.globalAlpha = 0.7;
      context.lineWidth = 2;
      context.setLineDash([6, 5]);
      context.beginPath();
      context.moveTo(p.x, p.y);
      context.lineTo(t.x, t.y);
      context.stroke();
      context.setLineDash([]);
      context.globalAlpha = 1;
    }
  }

  function drawOffscreenArrow(state, cam) {
    let target = null;
    let best = Infinity;
    for (const w of state.worlds) {
      if (w.scanned) continue;
      const d = Math.hypot(w.x - state.ship.x, w.y - state.ship.y);
      if (d < best) { best = d; target = w; }
    }
    if (!target) return;
    const p = toScreen(cam, target.x, target.y);
    const onScreen = p.x > 40 && p.x < FIELD.width - 40 && p.y > 90 && p.y < FIELD.height - 40;
    if (onScreen) return;
    const cx = FIELD.width / 2;
    const cy = FIELD.height / 2;
    const angle = Math.atan2(p.y - cy, p.x - cx);
    const ax = cx + Math.cos(angle) * 300;
    const ay = cy + Math.sin(angle) * 220;
    context.save();
    context.translate(ax, ay);
    context.rotate(angle);
    context.fillStyle = PALETTE.warn;
    context.beginPath();
    context.moveTo(16, 0);
    context.lineTo(-8, 9);
    context.lineTo(-8, -9);
    context.closePath();
    context.fill();
    context.restore();
    text(`NEXT: ${target.name.toUpperCase()}  ${Math.floor(best)}u`, ax, ay + 26, 13, PALETTE.warn, 'center');
  }

  function drawHud(state, thrusting) {
    // Top bar.
    context.fillStyle = PALETTE.panel;
    context.fillRect(0, 0, FIELD.width, 64);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(0, 64.5);
    context.lineTo(FIELD.width, 64.5);
    context.stroke();
    text('STARLIGHT SURVEY', 20, 40, 24, PALETTE.text, 'left', 'middle');
    const ship = state.ship;
    text(fuelLabel(Math.floor(ship.fuel)), 272, 40, 18, ship.fuel < 25 ? PALETTE.danger : PALETTE.fuel, 'left', 'middle');
    bar(352, 30, 110, 14, ship.fuel / FUEL_MAX, ship.fuel < 25 ? PALETTE.danger : PALETTE.fuel);
    text(hullLabel(Math.floor(ship.hull)), 482, 40, 18, ship.hull < 30 ? PALETTE.danger : PALETTE.hull, 'left', 'middle');
    bar(572, 30, 110, 14, ship.hull / HULL_MAX, ship.hull < 30 ? PALETTE.danger : PALETTE.hull);
    text(oreLabel(Math.floor(state.cargo.ore)), 700, 40, 18, PALETTE.ore, 'left', 'middle');
    text(crystalLabel(Math.floor(state.cargo.crystal)), 800, 40, 18, PALETTE.crystal, 'left', 'middle');
    text(gasLabel(Math.floor(state.cargo.gas)), 920, 40, 18, PALETTE.gas, 'left', 'middle');
    text(dataLabel(state.data), 1010, 40, 18, PALETTE.data, 'left', 'middle');
    text(scannedLabel(`${state.scannedCount}/8`), 1090, 40, 18, PALETTE.scan, 'left', 'middle');
    text(clockLabel(`${String(Math.floor(state.clock / 60)).padStart(2, '0')}:${String(Math.floor(state.clock % 60)).padStart(2, '0')}`), 1265, 40, 18, PALETTE.muted, 'right', 'middle');

    // Objective strip under the top bar.
    const quota = `QUOTA  ORE ${Math.floor(state.cargo.ore)}/${QUOTA.ore}   CRYSTAL ${Math.floor(state.cargo.crystal)}/${QUOTA.crystal}   GAS ${Math.floor(state.cargo.gas)}/${QUOTA.gas}`;
    const objective = state.scannedCount < 8
      ? `Scan all 8 worlds — ${state.scannedCount}/8 done. Then fill the quota and dock at Meridian.`
      : (state.scannedCount === 8 && !(state.cargo.ore >= QUOTA.ore && state.cargo.crystal >= QUOTA.crystal && state.cargo.gas >= QUOTA.gas))
        ? 'All worlds charted. Fill the cargo quota, then dock at Meridian Station.'
        : 'Quota filled. Dock at Meridian Station to complete the survey!';
    text(objective, 20, 88, 16, PALETTE.text, 'left', 'middle');
    text(quota, 20, 110, 14, PALETTE.muted, 'left', 'middle');

    // Discovery log, right side.
    const logX = FIELD.width - 340;
    const logY = 132;
    const shown = state.log.slice(-LOG_SHOWN);
    const logH = 34 + shown.length * 24 + 12;
    context.fillStyle = PALETTE.panel;
    context.fillRect(logX, logY, 320, logH);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(logX + 0.5, logY + 0.5, 320, logH);
    text('DISCOVERY LOG', logX + 14, logY + 26, 15, PALETTE.data, 'left', 'middle');
    shown.forEach((entry, i) => {
      const y = logY + 52 + i * 24;
      text(entry.t, logX + 14, y, 13, PALETTE.dim, 'left', 'middle');
      let line = entry.text;
      if (line.length > 52) line = line.slice(0, 51) + '…';
      text(line, logX + 56, y, 13, PALETTE.log, 'left', 'middle');
    });

    // Controls hint, bottom left.
    text('WASD / arrows — fly    Mouse hold — steer to pointer    E — scan    H — harvest    P — pause    M — mute', 20, FIELD.height - 16, 13, PALETTE.dim, 'left', 'middle');

    // Minimap, bottom right.
    const mapW = 190;
    const mapH = 142;
    const mapX = FIELD.width - mapW - 16;
    const mapY = FIELD.height - mapH - 16;
    context.fillStyle = PALETTE.panel;
    context.fillRect(mapX, mapY, mapW, mapH);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(mapX + 0.5, mapY + 0.5, mapW, mapH);
    const sx = mapW / SECTOR.width;
    const sy = mapH / SECTOR.height;
    for (const w of state.worlds) {
      context.fillStyle = w.scanned ? w.accent : '#5d6b85';
      context.beginPath();
      context.arc(mapX + w.x * sx, mapY + w.y * sy, w.scanned ? 4 : 3, 0, TWO_PI);
      context.fill();
    }
    context.fillStyle = PALETTE.data;
    context.beginPath();
    context.arc(mapX + STATION.x * sx, mapY + STATION.y * sy, 4, 0, TWO_PI);
    context.fill();
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(mapX + state.ship.x * sx, mapY + state.ship.y * sy, 3.5, 0, TWO_PI);
    context.fill();

    // Flare warning.
    if (state.flarePhase === 'warn') {
      text(`SOLAR FLARE IN ${Math.ceil(state.flareLeft)}s — SHELTER NEAR A WORLD`, FIELD.width / 2, 140, 20, PALETTE.warn, 'center', 'middle');
    } else if (state.flarePhase === 'flare') {
      text('SOLAR FLARE — GET TO SHELTER', FIELD.width / 2, 140, 20, state.flareSheltered ? PALETTE.hull : PALETTE.danger, 'center', 'middle');
    }
    if (state.docked) {
      text('DOCKED — refuelling & repairs', FIELD.width / 2, FIELD.height - 48, 16, PALETTE.hull, 'center', 'middle');
    }
  }

  function drawPanel(title, lines, prompt) {
    const width = 640;
    const lineH = 30;
    const height = 150 + lines.length * lineH + 64;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, width, height);
    text(title, FIELD.width / 2, y + 72, 44, PALETTE.text, 'center');
    lines.forEach((line, i) => {
      text(line, FIELD.width / 2, y + 128 + i * lineH, 19, PALETTE.muted, 'center');
    });
    text(prompt, FIELD.width / 2, y + height - 36, 20, PALETTE.data, 'center');
  }

  function drawTitle(state, best) {
    drawPanel('STARLIGHT SURVEY', [
      'Chart the Veridian Reach: eight unmapped worlds, one survey ship.',
      'Scan every world, harvest ore, crystal and gas to fill the quota,',
      'dodge the asteroid belts, shelter from solar flares — and come home.',
      '',
      `Best score ${best}`,
    ], 'Press Space or click to launch');
  }

  function drawOver(state, best) {
    const title = state.won ? 'SURVEY COMPLETE' : 'SHIP LOST';
    const lines = state.won
      ? [
        `All 8 worlds charted — the Veridian Reach is on the map.`,
        `Worlds surveyed ${state.scannedCount}/8    Data ${state.data}`,
        `Cargo delivered: ore ${Math.floor(state.cargo.ore)}, crystal ${Math.floor(state.cargo.crystal)}, gas ${Math.floor(state.cargo.gas)}`,
        `Hull ${Math.floor(state.ship.hull)}    Time ${String(Math.floor(state.clock / 60)).padStart(2, '0')}:${String(Math.floor(state.clock % 60)).padStart(2, '0')}`,
        '',
        scoreLabel(Math.floor(state.score)),
        bestLabel(Math.floor(best)),
      ]
      : [
        `The SS Wayfinder is gone — ${state.scannedCount} of 8 worlds were charted.`,
        `Data recovered ${state.data}    Cargo lost with the ship.`,
        '',
        scoreLabel(Math.floor(state.score)),
        bestLabel(Math.floor(best)),
      ];
    drawPanel(title, lines, 'Press Space or click to fly again');
  }

  /** Paint one frame: the sector, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, thrusting) {
    const clock = state.clock;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const cam = cameraFor(state);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.fillStyle = PALETTE.sky;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    drawNebulae(cam);
    drawStars(cam, clock);
    drawWorld(state, cam, clock);
    drawStation(state, cam, clock);
    drawAsteroids(state, cam);
    drawShip(state, cam, clock, thrusting);
    if (screen === SCREEN_PLAY) drawOffscreenArrow(state, cam);
    // Flare tint over everything in the field.
    if (state.flarePhase === 'flare') {
      context.fillStyle = state.flareSheltered ? 'rgba(255, 180, 84, 0.05)' : 'rgba(229, 83, 75, 0.10)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    drawHud(state, thrusting);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The Reach will wait. Your fuel will not — it is fine, it waits too.'], 'Press P or Space to keep flying');
    } else if (screen === SCREEN_OVER) drawOver(state, best);
  }

  return { draw, resize };
}
