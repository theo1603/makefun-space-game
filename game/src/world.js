// world.js — one job: build the star map. It places the home station, the
// seven survey sites and the asteroid belt, and grows the background
// starfields. Hand-placed sites with a little seeded jitter keep the map
// readable and the screenshots composed; nothing here knows about input.
import { CONFIG } from './config.js';
import { makeRandom } from './random.js';

// Every site the survey must visit. kind drives how it is drawn and scanned.
const SITE_PLANS = [
  {
    id: 'sable', name: 'Sable', kind: 'planet', x: 1350, y: 850, radius: 96,
    colour: '#c96b3a', ring: false,
    resource: 'Helium-3 vents', he3: 26, credits: 120,
    blurb: 'Rust-red dunes hide Helium-3 vents under the sand.',
  },
  {
    id: 'pale', name: 'Pale', kind: 'moon', x: 1620, y: 1120, radius: 44,
    colour: '#cfd6e4', ring: false,
    resource: 'Ice cores', he3: 14, credits: 80,
    blurb: 'A cratered moon of Sable, its ice cores drink starlight.',
  },
  {
    id: 'nivalis', name: 'Nivalis', kind: 'planet', x: 2650, y: 620, radius: 88,
    colour: '#9fd8ef', ring: true,
    resource: 'Frozen methane lakes', he3: 30, credits: 140,
    blurb: 'Ringed ice giant. Methane lakes glitter under a thin aurora.',
  },
  {
    id: 'thicket', name: 'Thicket', kind: 'planet', x: 3450, y: 1450, radius: 104,
    colour: '#4fae62', ring: false,
    resource: 'Spore forests', he3: 22, credits: 150,
    blurb: 'A green world breathing spores into low orbit.',
  },
  {
    id: 'wayfarer', name: 'SS Wayfarer', kind: 'derelict', x: 2350, y: 2250, radius: 60,
    colour: '#b8a888', ring: false,
    resource: 'Salvage holds', he3: 10, credits: 220,
    blurb: 'A colony ship, silent for forty years. Its holds are intact.',
  },
  {
    id: 'choir', name: 'The Choir', kind: 'anomaly', x: 3350, y: 2650, radius: 70,
    colour: '#c78bff', ring: false,
    resource: 'Signal archive', he3: 8, credits: 260,
    blurb: 'A signal that answers back in your own voice, a beat late.',
  },
  {
    id: 'shatter', name: 'Shatter Belt', kind: 'belt', x: 2900, y: 1850, radius: 120,
    colour: '#8d97a8', ring: false,
    resource: 'Nickel-iron shards', he3: 18, credits: 100,
    blurb: 'The remains of a world that never finished forming.',
  },
];

export function buildWorld(seed) {
  const rng = makeRandom(seed);
  const sites = SITE_PLANS.map((plan) => ({
    ...plan,
    x: plan.x + rng.range(-40, 40),
    y: plan.y + rng.range(-40, 40),
    surveyed: false,
    craters: Array.from({ length: 9 }, () => ({
      angle: rng.range(0, Math.PI * 2),
      dist: rng.range(0.15, 0.8),
      size: rng.range(4, 12),
    })),
  }));
  const home = {
    id: 'home', name: 'Meridian Anchorage', kind: 'station',
    x: 560, y: 1600, radius: 74, colour: '#ffd166', ring: false,
    resource: 'Home station', he3: 0, credits: 0,
    blurb: 'Guild station. Dock here to refuel, repair and file the survey.',
  };
  const belt = { x: 2900, y: 1850, rx: 620, ry: 300 };
  const asteroids = [];
  for (let i = 0; i < 34; i++) {
    const angle = rng.range(0, Math.PI * 2);
    const stretch = rng.range(0.55, 1);
    asteroids.push({
      x: belt.x + Math.cos(angle) * belt.rx * stretch,
      y: belt.y + Math.sin(angle) * belt.ry * stretch,
      radius: rng.range(12, 30),
      angle: rng.range(0, Math.PI * 2),
      spin: rng.range(-0.4, 0.4),
      vx: rng.range(-14, 14),
      vy: rng.range(-10, 10),
      points: Array.from({ length: 8 }, (_, k) => rng.range(0.7, 1.15)),
    });
  }
  // A few lone rocks drifting between the sites.
  for (let i = 0; i < 10; i++) {
    asteroids.push({
      x: rng.range(300, CONFIG.worldWidth - 300),
      y: rng.range(300, CONFIG.worldHeight - 300),
      radius: rng.range(10, 20),
      angle: rng.range(0, Math.PI * 2),
      spin: rng.range(-0.3, 0.3),
      vx: rng.range(-8, 8),
      vy: rng.range(-6, 6),
      points: Array.from({ length: 8 }, () => rng.range(0.7, 1.15)),
    });
  }
  // Stars live in a screen-sized tile and wrap with parallax: the field
  // stays dense at any zoom instead of thinning out across the world.
  const starLayers = [0.25, 0.5, 0.9].map((parallax, layer) => {
    const count = [120, 85, 55][layer];
    const stars = [];
    for (let i = 0; i < count; i++) {
      stars.push({
        x: rng.range(0, CONFIG.viewWidth),
        y: rng.range(0, CONFIG.viewHeight),
        size: rng.range(0.6, 1.4 + layer * 0.7),
        twinkle: rng.range(0, Math.PI * 2),
        warm: rng.next() < 0.25,
      });
    }
    return { parallax, stars };
  });
  const nebulae = Array.from({ length: 7 }, () => ({
    x: rng.range(200, CONFIG.worldWidth - 200),
    y: rng.range(200, CONFIG.worldHeight - 200),
    radius: rng.range(220, 420),
    hue: rng.pick(['#1d3a6e', '#3a1d5e', '#123f3a', '#5e2a1d']),
  }));
  return { seed, sites, home, belt, asteroids, starLayers, nebulae };
}

export function nearestSite(world, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const site of [...world.sites, world.home]) {
    const d = Math.hypot(site.x - x, site.y - y) - site.radius;
    if (d < bestDist) {
      bestDist = d;
      best = site;
    }
  }
  return { site: best, distance: bestDist };
}

export function surveyedCount(world) {
  return world.sites.filter((s) => s.surveyed).length;
}
