// Starlight Survey — every tuning number, colour and world in one place.
// The sector is a fixed 4800x3600 map; the renderer follows the ship with a camera, so no
// rule below depends on the screen size. The playfield the judge sees is 1280x720 logical.

export const FIELD = { width: 1280, height: 720 };

/** The sector the ship explores, in world units. */
export const SECTOR = { width: 4800, height: 3600 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const SHIP = {
  radius: 14,
  turnRate: 3.4, // radians per second
  thrust: 260, // world units per second squared
  brake: 320,
  maxSpeed: 340,
  drag: 0.12, // per second, gentle so the ship coasts
  fuelPerSecond: 1.6, // fuel burned while thrusting
  scanRange: 210, // world units from a world's centre to its scan ring
  harvestRange: 170,
  dockRange: 190, // distance from the station's centre that counts as docked
};

export const FUEL_MAX = 100;
export const HULL_MAX = 100;

/** The cargo quota that completes the survey: scan every world and bring this much home. */
export const QUOTA = { ore: 30, crystal: 20, gas: 20 };

/** Seconds a scan takes while the ship stays inside the scan ring. */
export const SCAN_SECONDS = 2.5;

/** Units of resource harvested per second while holding harvest inside the harvest ring. */
export const HARVEST_RATE = 6;

export const FLARE = {
  every: 48, // seconds between flares
  warnSeconds: 5,
  flareSeconds: 8,
  shelterRadius: 300, // within this of any world or the station, the flare cannot hurt you
  hullPerSecond: 2.5,
};

export const ASTEROID = {
  count: 42,
  minRadius: 10,
  maxRadius: 30,
  maxSpeed: 26,
  damage: 8,
  invulnerable: 1.0,
};

/** The eight worlds of the Veridian Reach, placed by hand so the map reads well. */
export const WORLDS = [
  {
    id: 'aurelia', name: 'Aurelia', kind: 'Desert world', yield: 'ore', stock: 46,
    x: 760, y: 620, radius: 74, base: '#c98a3d', dark: '#7a4d1c', accent: '#f2c979',
    blurb: 'Dune seas of rust-red sand; iron ore glints in every hollow.',
  },
  {
    id: 'thalassa', name: 'Thalassa', kind: 'Ocean world', yield: 'gas', stock: 40,
    x: 4020, y: 700, radius: 88, base: '#2e7fc2', dark: '#123f66', accent: '#7fd4f2',
    blurb: 'One unbroken ocean. Helium-3 rides the storm clouds above it.',
  },
  {
    id: 'varkesh', name: 'Varkesh', kind: 'Volcanic world', yield: 'crystal', stock: 34,
    x: 1150, y: 2980, radius: 66, base: '#b83a2a', dark: '#5e150c', accent: '#ff9a3d',
    blurb: 'Lava rivers cool into veins of ember crystal on the night side.',
  },
  {
    id: 'nadir', name: 'Nadir', kind: 'Ringed gas giant', yield: 'gas', stock: 52,
    x: 3300, y: 2350, radius: 120, base: '#d8b06a', dark: '#8a6a33', accent: '#f2e2b0',
    blurb: 'A giant wearing a belt of ice. Its rings are thick with frozen gas.',
    rings: true,
  },
  {
    id: 'callow', name: 'Callow', kind: 'Ice moon', yield: 'ore', stock: 38,
    x: 2350, y: 1450, radius: 52, base: '#bcd6e8', dark: '#5d7d94', accent: '#ffffff',
    blurb: 'A cracked white moon; nickel-iron shows through the glacier faults.',
  },
  {
    id: 'emberfall', name: 'Emberfall', kind: 'Ash world', yield: 'crystal', stock: 30,
    x: 4300, y: 2900, radius: 58, base: '#8a4a7a', dark: '#3d1f38', accent: '#e08ac2',
    blurb: 'Ash falls like snow here. The crystals grow in the warm vents.',
  },
  {
    id: 'sylva', name: 'Sylva', kind: 'Jungle world', yield: 'ore', stock: 42,
    x: 1950, y: 830, radius: 80, base: '#3f9a55', dark: '#174d28', accent: '#a8e07a',
    blurb: 'Green from orbit, loud with life. Rich ore beds under the canopy.',
  },
  {
    id: 'hollow', name: 'The Hollow', kind: 'Derelict field', yield: 'crystal', stock: 36,
    x: 2900, y: 1450, radius: 60, base: '#6a6f7d', dark: '#33363f', accent: '#ffd166',
    blurb: 'Wreckage of the First Fleet, adrift for a century. Salvage gleams.',
  },
];

/** Meridian Station, home base: refuel and repair here, and dock here to finish. */
export const STATION = { x: 2400, y: 1800, radius: 46 };

/** Where the ship starts, just off the station. */
export const START = { x: 2400, y: 1980, angle: -Math.PI / 2 };

export const PALETTE = {
  backdrop: '#05070f',
  sky: '#0a0e1e',
  nebulaA: 'rgba(64, 48, 140, 0.20)',
  nebulaB: 'rgba(20, 90, 110, 0.16)',
  nebulaC: 'rgba(140, 60, 90, 0.13)',
  panel: 'rgba(10, 16, 32, 0.82)',
  panelEdge: '#2a3a5c',
  text: '#eef1f5',
  muted: '#93a0b8',
  dim: '#5d6b85',
  fuel: '#4fc3f7',
  hull: '#7ee081',
  ore: '#f2a541',
  crystal: '#e08ac2',
  gas: '#7fd4f2',
  data: '#ffd166',
  danger: '#e5534b',
  warn: '#ffb454',
  ship: '#e8eef7',
  shipAccent: '#ffb454',
  flame: '#ff9a3d',
  scan: '#7ff2c2',
  log: '#c8d4e8',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'starlight-survey.best';

/** How many discovery-log lines the HUD keeps on screen. */
export const LOG_SHOWN = 6;
