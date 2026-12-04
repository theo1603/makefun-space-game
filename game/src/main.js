// main.js — one job: run the game. It owns the loop, the phases (title,
// playing, paused, won, lost), scanning, docking, collisions and the win and
// lose conditions, and wires input, audio and rendering together.
import { CONFIG } from './config.js';
import { buildWorld, nearestSite, surveyedCount } from './world.js';
import { makeShip, updateShip, setCourse, stopShip } from './ship.js';
import { makeInput, attachInput, consumePress } from './input.js';
import { makeLog, addLog } from './log.js';
import { drawGame } from './render.js';
import {
  makeAudio, unlockAudio, playClick, playScanTick, playDiscovery, playThud,
  playRefuel, playWinFanfare, playLoseDrone, setThrustSound, toggleMute,
} from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const SHOT_SEED = 7;

function readSeed() {
  const raw = params.get('seed');
  if (raw !== null) {
    const n = Number(raw);
    if (Number.isFinite(n)) return n;
  }
  return (Date.now() % 100000) + 11;
}

function newGame(seed) {
  const world = buildWorld(seed);
  const ship = makeShip(world.home);
  const log = makeLog();
  return {
    world,
    ship,
    log,
    audio: makeAudio(),
    input: makeInput(),
    particles: [],
    camera: { x: ship.x, y: ship.y, zoom: 1 },
    phase: 'title',
    mapView: false,
    time: 0,
    state: { he3: 0, credits: 0, docked: false, reason: null },
    fuelEmptyFor: 0,
    hurtCooldown: 0,
    scanTickAt: 0,
    statusText: '',
  };
}

let game = newGame(params.get('shot') ? SHOT_SEED : readSeed());
let lastFrame = performance.now();

function screenToWorld(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const sx = ((clientX - rect.left) / rect.width) * CONFIG.viewWidth;
  const sy = ((clientY - rect.top) / rect.height) * CONFIG.viewHeight;
  const cam = game.camera;
  return {
    x: (sx - CONFIG.viewWidth / 2) / cam.zoom + cam.x,
    y: (sy - CONFIG.viewHeight / 2) / cam.zoom + cam.y,
  };
}

function siteAt(worldX, worldY) {
  for (const site of [...game.world.sites, game.world.home]) {
    if (Math.hypot(site.x - worldX, site.y - worldY) < site.radius + 36) return site;
  }
  return null;
}

function burst(x, y, colour, count, speed) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    game.particles.push({
      x, y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v,
      life: 0.7 + Math.random() * 0.5,
      maxLife: 1.2,
      size: 2 + Math.random() * 3,
      colour,
    });
  }
}

function startScan(site) {
  if (site.surveyed) return;
  if (game.ship.fuel < CONFIG.scanFuelCost) {
    addLog(game.log, 'warning', `Scan of ${site.name} refused — fuel too low.`);
    return;
  }
  game.ship.scan = { site, progress: 0 };
  game.ship.fuel = Math.max(0, game.ship.fuel - CONFIG.scanFuelCost);
  addLog(game.log, 'info', `Scanning ${site.name}…`);
  playScanTick(game.audio);
}

function finishScan(site) {
  site.surveyed = true;
  game.state.he3 += site.he3;
  game.state.credits += site.credits;
  addLog(game.log, 'discovery', `${site.name} surveyed: ${site.resource} (+${site.he3} He3, +${site.credits} cr). ${site.blurb}`);
  burst(site.x, site.y, '#7dffb0', 26, 160);
  playDiscovery(game.audio);
  const done = surveyedCount(game.world);
  if (done === CONFIG.sitesToSurvey) {
    addLog(game.log, 'info', 'All seven sites charted. Return to Meridian Anchorage to file the survey.');
  }
}

function winGame() {
  game.phase = 'won';
  game.ship.autopilot = null;
  game.ship.scan = null;
  setThrustSound(game.audio, false);
  const bonus = game.log.clock <= CONFIG.parSeconds ? 150 : 0;
  game.state.credits += bonus;
  addLog(game.log, 'discovery', `Survey filed at Meridian Anchorage. ${bonus > 0 ? `Par-time bonus +${bonus} cr.` : 'Filed after par time — no bonus.'}`);
  playWinFanfare(game.audio);
}

function loseGame(reason) {
  game.phase = 'lost';
  game.state.reason = reason;
  game.ship.autopilot = null;
  game.ship.scan = null;
  setThrustSound(game.audio, false);
  addLog(game.log, 'warning', reason === 'fuel' ? 'Fuel exhausted. The Kestrel drifts dark.' : 'Hull breached. The Kestrel is lost.');
  playLoseDrone(game.audio);
}

function restart() {
  const seed = readSeed();
  const fresh = newGame(seed);
  fresh.phase = 'playing';
  game = fresh;
  addLog(game.log, 'info', 'Expedition launched from Meridian Anchorage. Seven sites to chart.');
  // Input listeners are attached once at startup and read the live `game`,
  // so a restart needs no new listeners.
}

function launch() {
  game.phase = 'playing';
  addLog(game.log, 'info', 'Expedition launched from Meridian Anchorage. Seven sites to chart.');
  playClick(game.audio);
}

function onAction(code) {
  unlockAudio(game.audio);
  if (code === 'KeyM') {
    const muted = toggleMute(game.audio);
    addLog(game.log, 'info', muted ? 'Sound off.' : 'Sound on.');
    return;
  }
  if (game.phase === 'title') {
    if (code === 'Enter' || code === 'Space') launch();
    return;
  }
  if (game.phase === 'won' || game.phase === 'lost') {
    if (code === 'Enter' || code === 'KeyR') restart();
    return;
  }
  if (code === 'KeyP') {
    game.phase = game.phase === 'paused' ? 'playing' : 'paused';
    setThrustSound(game.audio, false);
    playClick(game.audio);
    return;
  }
  if (game.phase === 'paused') {
    if (code === 'KeyR') restart();
    return;
  }
  if (code === 'KeyR') {
    restart();
    return;
  }
  if (code === 'Tab') {
    game.mapView = !game.mapView;
    playClick(game.audio);
    return;
  }
  if (code === 'KeyE') {
    const { site } = nearestSite(game.world, game.ship.x, game.ship.y);
    if (site && site.id !== 'home') startScan(site);
  }
}

function onClick(clientX, clientY) {
  unlockAudio(game.audio);
  if (game.phase === 'title') {
    launch();
    return;
  }
  if (game.phase === 'won' || game.phase === 'lost') {
    restart();
    return;
  }
  if (game.phase !== 'playing') return;
  const world = screenToWorld(clientX, clientY);
  const site = siteAt(world.x, world.y);
  if (site) {
    setCourse(game.ship, site.x, site.y, site);
    addLog(game.log, 'info', `Course set for ${site.name}.`);
  } else {
    setCourse(game.ship, world.x, world.y, null);
  }
  playClick(game.audio);
}

function attachGameInput() {
  // Attached exactly once: the handlers read the live `game` binding, so
  // restarts keep working without duplicate listeners.
  attachInput(game.input, onAction, onClick);
}

function updateCamera(dt) {
  const cam = game.camera;
  if (game.mapView) {
    cam.zoom += (0.225 - cam.zoom) * Math.min(1, dt * 6);
    cam.x += (CONFIG.worldWidth / 2 - cam.x) * Math.min(1, dt * 6);
    cam.y += (CONFIG.worldHeight / 2 - cam.y) * Math.min(1, dt * 6);
    return;
  }
  cam.zoom += (1 - cam.zoom) * Math.min(1, dt * 6);
  const tx = Math.max(CONFIG.viewWidth / 2, Math.min(CONFIG.worldWidth - CONFIG.viewWidth / 2, game.ship.x));
  const ty = Math.max(CONFIG.viewHeight / 2, Math.min(CONFIG.worldHeight - CONFIG.viewHeight / 2, game.ship.y));
  cam.x += (tx - cam.x) * Math.min(1, dt * 5);
  cam.y += (ty - cam.y) * Math.min(1, dt * 5);
}

function update(dt) {
  game.time += dt;
  if (game.phase !== 'playing') {
    updateCamera(dt);
    return;
  }
  game.log.clock += dt;
  game.hurtCooldown = Math.max(0, game.hurtCooldown - dt);

  const wasThrusting = game.ship.thrusting;
  // A frozen ship (screenshot staging) holds its pose: no physics, no fuel
  // burn, the staged thrust flame and course line stay exactly as set.
  if (!game.freezeShip) updateShip(game.ship, game.input, dt);
  setThrustSound(game.audio, game.ship.thrusting);
  if (game.ship.thrusting && !wasThrusting) burst(game.ship.x, game.ship.y, '#ffb347', 2, 40);

  // Asteroids drift and spin.
  for (const rock of game.world.asteroids) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.angle += rock.spin * dt;
    if (rock.x < 20 || rock.x > CONFIG.worldWidth - 20) rock.vx *= -1;
    if (rock.y < 20 || rock.y > CONFIG.worldHeight - 20) rock.vy *= -1;
  }
  // Collision with rocks.
  if (game.hurtCooldown <= 0) {
    for (const rock of game.world.asteroids) {
      const d = Math.hypot(rock.x - game.ship.x, rock.y - game.ship.y);
      if (d < rock.radius + CONFIG.shipRadius - 2) {
        game.ship.hull -= CONFIG.asteroidDamage;
        game.hurtCooldown = 0.9;
        const push = Math.atan2(game.ship.y - rock.y, game.ship.x - rock.x);
        game.ship.vx += Math.cos(push) * 160;
        game.ship.vy += Math.sin(push) * 160;
        burst(game.ship.x, game.ship.y, '#ff6b6b', 18, 180);
        addLog(game.log, 'warning', `Hull strike in the rocks! Hull ${Math.max(0, Math.ceil(game.ship.hull))}.`);
        playThud(game.audio);
        if (game.ship.hull <= 0) {
          loseGame('hull');
          return;
        }
        break;
      }
    }
  }

  // Docking at home: refuel, repair, and file the survey to win.
  const home = game.world.home;
  const homeDist = Math.hypot(home.x - game.ship.x, home.y - game.ship.y);
  const wasDocked = game.state.docked;
  game.state.docked = homeDist < home.radius + CONFIG.dockRadius;
  if (game.state.docked) {
    const before = game.ship.fuel;
    game.ship.fuel = Math.min(CONFIG.fuelCapacity, game.ship.fuel + CONFIG.refuelPerSecond * dt);
    game.ship.hull = Math.min(CONFIG.hullMax, game.ship.hull + CONFIG.repairPerSecond * dt);
    game.fuelEmptyFor = 0;
    if (!wasDocked) {
      addLog(game.log, 'info', 'Docked at Meridian Anchorage — refuelling and repairs.');
      playRefuel(game.audio);
    }
    if (before < CONFIG.fuelCapacity && game.ship.fuel >= CONFIG.fuelCapacity && !wasDocked) {
      addLog(game.log, 'info', 'Tanks full.');
    }
    if (surveyedCount(game.world) === CONFIG.sitesToSurvey) {
      winGame();
      return;
    }
  } else if (game.ship.fuel <= 0) {
    game.fuelEmptyFor += dt;
    if (game.fuelEmptyFor > 4) {
      loseGame('fuel');
      return;
    }
  } else {
    game.fuelEmptyFor = 0;
  }

  // Autopilot arrival at a site starts its scan by itself.
  if (game.ship.autopilot && game.ship.autopilot.site && !game.ship.scan) {
    const target = game.ship.autopilot.site;
    if (Math.hypot(target.x - game.ship.x, target.y - game.ship.y) < target.radius + CONFIG.scanRadius) {
      if (!target.surveyed) startScan(target);
      game.ship.autopilot = null;
    }
  }

  // A scan in progress.
  if (game.ship.scan) {
    const { site } = game.ship.scan;
    const dist = Math.hypot(site.x - game.ship.x, site.y - game.ship.y);
    if (dist > site.radius + CONFIG.scanRadius + 90) {
      game.ship.scan = null;
      addLog(game.log, 'warning', `Scan of ${site.name} broken — drifted out of range.`);
    } else {
      // A frozen scan (screenshot staging) holds its progress ring still.
      if (!game.freezeScan) game.ship.scan.progress += dt / CONFIG.scanSeconds;
      if (game.time - game.scanTickAt > 0.3) {
        game.scanTickAt = game.time;
        playScanTick(game.audio);
      }
      if (game.ship.scan.progress >= 1) {
        game.ship.scan = null;
        finishScan(site);
      }
    }
  }

  // Exhaust particles while thrusting.
  if (game.ship.thrusting) {
    game.particles.push({
      x: game.ship.x - Math.cos(game.ship.heading) * 16,
      y: game.ship.y - Math.sin(game.ship.heading) * 16,
      vx: -Math.cos(game.ship.heading) * 60 + (Math.random() - 0.5) * 30,
      vy: -Math.sin(game.ship.heading) * 60 + (Math.random() - 0.5) * 30,
      life: 0.45,
      maxLife: 0.45,
      size: 2.5,
      colour: '#ffb347',
    });
  }
  for (const p of game.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);

  updateCamera(dt);

  const status = `Fuel ${Math.ceil(game.ship.fuel)}, hull ${Math.ceil(game.ship.hull)}, ${surveyedCount(game.world)} of ${CONFIG.sitesToSurvey} sites surveyed, ${game.state.he3} Helium-3, ${game.state.credits} credits.`;
  if (status !== game.statusText) {
    game.statusText = status;
    statusEl.textContent = status;
  }
}

function resizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = CONFIG.viewWidth * dpr;
  canvas.height = CONFIG.viewHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  update(dt);
  drawGame(ctx, game);
  if (!window.__shotReady) window.__shotReady = true;
  requestAnimationFrame(frame);
}

function runAutotest() {
  // Drives the real loop headlessly: launch, fly to Sable on autopilot,
  // scan it, and report what changed. Results land in #test-output.
  const out = document.getElementById('test-output');
  const errors = [];
  window.addEventListener('error', (event) => errors.push(String(event.message)));
  const steps = [];
  const target = game.world.sites.find((s) => s.id === 'sable');
  launch();
  const fuelBefore = game.ship.fuel;
  setCourse(game.ship, target.x, target.y, target);
  let guard = 0;
  while (guard++ < 60 * 120) {
    update(1 / 60);
    if (target.surveyed) break;
  }
  steps.push(`autopilot+scan frames=${guard} surveyed=${target.surveyed}`);
  steps.push(`fuel ${fuelBefore.toFixed(1)} -> ${game.ship.fuel.toFixed(1)}`);
  steps.push(`he3=${game.state.he3} credits=${game.state.credits} log=${game.log.entries.length}`);
  steps.push(`phase=${game.phase} docked=${game.state.docked}`);
  // Fly home and dock: warp the ship near home, then let physics finish it.
  game.ship.x = game.world.home.x + 200;
  game.ship.y = game.world.home.y;
  game.ship.vx = -60;
  game.ship.vy = 0;
  game.ship.autopilot = null;
  guard = 0;
  while (guard++ < 60 * 30 && !game.state.docked) update(1 / 60);
  steps.push(`docked=${game.state.docked} after ${guard} frames`);
  const result = {
    ok: target.surveyed && game.state.he3 > 0 && game.state.credits > 0 && game.log.entries.length >= 3,
    errors,
    steps,
  };
  out.textContent = JSON.stringify(result);
  document.title = result.ok ? 'AUTOTEST PASS' : 'AUTOTEST FAIL';
  window.__autotest = result;
}

resizeCanvas();
window.addEventListener('resize', resizeCanvas);
attachGameInput();
stopShip(game.ship);

// Screenshot staging: ?shot=start|play|map|survey|won with a fixed seed.
const shot = params.get('shot');
if (shot) {
  stageShot(game, shot, SHOT_SEED);
} else if (params.get('autotest') === '1') {
  runAutotest();
}
requestAnimationFrame(frame);
