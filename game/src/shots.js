// shots.js — one job: stage the four screenshot scenes. Each scene rebuilds
// the same seeded world, puts the Kestrel somewhere worth looking at, and
// pre-fills the log, so a screenshot is a real render of the game's own code
// in a known state. Nothing here is used by normal play.
import { addLog } from './log.js';
import { CONFIG } from './config.js';

function seedLog(game, lines) {
  for (const [kind, text] of lines) addLog(game.log, kind, text);
}

function surveySite(game, id, he3, credits) {
  const site = game.world.sites.find((s) => s.id === id);
  site.surveyed = true;
  game.state.he3 += he3;
  game.state.credits += credits;
  return site;
}

export function stageShot(game, shot, seed) {
  // The world was already rebuilt from the fixed shot seed by main.js, so
  // every scene is identical run to run, whatever the page loaded with.
  void seed;
  game.phase = 'playing';
  game.log.clock = 0;
  game.mapView = false;
  game.freezeScan = false;
  const sable = game.world.sites.find((s) => s.id === 'sable');
  const wayfarer = game.world.sites.find((s) => s.id === 'wayfarer');
  const home = game.world.home;

  if (shot === 'start') {
    game.phase = 'title';
    game.ship.x = home.x + home.radius + 130;
    game.ship.y = home.y + 40;
    game.ship.heading = 0.3;
    game.camera.x = game.ship.x;
    game.camera.y = game.ship.y;
    return;
  }

  if (shot === 'map') {
    game.mapView = true;
    game.camera.zoom = 0.225;
    game.camera.x = CONFIG.worldWidth / 2;
    game.camera.y = CONFIG.worldHeight / 2;
    game.ship.x = 2100;
    game.ship.y = 1500;
    game.ship.heading = -0.6;
    surveySite(game, 'sable', 26, 120);
    surveySite(game, 'pale', 14, 80);
    game.log.clock = 184;
    seedLog(game, [
      ['discovery', 'Sable surveyed: Helium-3 vents (+26 He3, +120 cr). Rust-red dunes hide Helium-3 vents under the sand.'],
      ['discovery', 'Pale surveyed: Ice cores (+14 He3, +80 cr). A cratered moon of Sable, its ice cores drink starlight.'],
      ['info', 'Course set for Nivalis.'],
    ]);
    return;
  }

  if (shot === 'survey') {
    game.freezeScan = true;
    game.ship.x = wayfarer.x - 190;
    game.ship.y = wayfarer.y + 60;
    game.ship.heading = 0.15;
    game.ship.autopilot = null;
    game.ship.scan = { site: wayfarer, progress: 0.68 };
    game.camera.x = game.ship.x + 60;
    game.camera.y = game.ship.y;
    surveySite(game, 'sable', 26, 120);
    surveySite(game, 'nivalis', 30, 140);
    game.log.clock = 296;
    seedLog(game, [
      ['discovery', 'Sable surveyed: Helium-3 vents (+26 He3, +120 cr). Rust-red dunes hide Helium-3 vents under the sand.'],
      ['discovery', 'Nivalis surveyed: Frozen methane lakes (+30 He3, +140 cr). Ringed ice giant. Methane lakes glitter under a thin aurora.'],
      ['info', 'Scanning SS Wayfarer…'],
    ]);
    game.state.he3 = 56;
    game.state.credits = 260;
    game.ship.fuel = 61;
    game.ship.hull = 88;
    return;
  }

  if (shot === 'won') {
    game.phase = 'won';
    for (const site of game.world.sites) site.surveyed = true;
    game.state.he3 = 142;
    game.state.credits = 1130;
    game.log.clock = 398;
    game.ship.x = home.x + home.radius + 120;
    game.ship.y = home.y;
    game.ship.heading = 0;
    game.camera.x = game.ship.x;
    game.camera.y = game.ship.y;
    seedLog(game, [
      ['discovery', 'Sable surveyed: Helium-3 vents (+26 He3, +120 cr).'],
      ['discovery', 'Pale surveyed: Ice cores (+14 He3, +80 cr).'],
      ['discovery', 'Nivalis surveyed: Frozen methane lakes (+30 He3, +140 cr).'],
      ['discovery', 'Thicket surveyed: Spore forests (+22 He3, +150 cr).'],
      ['discovery', 'SS Wayfarer surveyed: Salvage holds (+10 He3, +220 cr).'],
      ['discovery', 'The Choir surveyed: Signal archive (+8 He3, +260 cr).'],
      ['discovery', 'Shatter Belt surveyed: Nickel-iron shards (+18 He3, +100 cr).'],
      ['discovery', 'Survey filed at Meridian Anchorage. Par-time bonus +150 cr.'],
    ]);
    return;
  }

  // Default 'play': mid-flight close to Sable, its rust-red disc filling the
  // frame right of the ship, two sites already charted. The ship is frozen
  // mid-thrust so the composed frame never drifts before the screenshot.
  game.freezeShip = true;
  game.ship.x = sable.x - 300;
  game.ship.y = sable.y + 190;
  game.ship.heading = Math.atan2(sable.y - game.ship.y, sable.x - game.ship.x);
  game.ship.thrusting = true;
  game.ship.autopilot = { x: sable.x, y: sable.y, site: sable };
  game.ship.vx = 120;
  game.ship.vy = -60;
  game.camera.x = game.ship.x + 60;
  game.camera.y = game.ship.y - 10;
  surveySite(game, 'pale', 14, 80);
  surveySite(game, 'nivalis', 30, 140);
  game.log.clock = 213;
  seedLog(game, [
    ['discovery', 'Pale surveyed: Ice cores (+14 He3, +80 cr). A cratered moon of Sable, its ice cores drink starlight.'],
    ['discovery', 'Nivalis surveyed: Frozen methane lakes (+30 He3, +140 cr). Ringed ice giant. Methane lakes glitter under a thin aurora.'],
    ['info', 'Course set for Sable.'],
  ]);
  game.state.he3 = 44;
  game.state.credits = 220;
  game.ship.fuel = 73;
  game.ship.hull = 96;
}
