// ship.js — one job: the survey vessel Kestrel. Position, velocity, heading,
// fuel and hull, plus thrust, autopilot steering and docking. It never draws.
import { CONFIG } from './config.js';

export function makeShip(home) {
  return {
    x: home.x + home.radius + 90,
    y: home.y,
    vx: 0,
    vy: 0,
    heading: 0,
    fuel: CONFIG.fuelCapacity,
    hull: CONFIG.hullMax,
    thrusting: false,
    autopilot: null, // { x, y, site } or null
    docked: false,
    scan: null, // { site, progress } while a scan runs
  };
}

function clampSpeed(ship) {
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > CONFIG.maxSpeed) {
    ship.vx = (ship.vx / speed) * CONFIG.maxSpeed;
    ship.vy = (ship.vy / speed) * CONFIG.maxSpeed;
  }
}

function turnToward(ship, targetHeading, rate, dt) {
  let diff = targetHeading - ship.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const step = Math.max(-rate * dt, Math.min(rate * dt, diff));
  ship.heading += step;
}

export function updateShip(ship, keys, dt) {
  ship.thrusting = false;
  let wantX = 0;
  let wantY = 0;
  if (keys.up) wantY -= 1;
  if (keys.down) wantY += 1;
  if (keys.left) wantX -= 1;
  if (keys.right) wantX += 1;

  if (wantX !== 0 || wantY !== 0) {
    // Manual thrust: the ship points where it flies.
    ship.autopilot = null;
    const len = Math.hypot(wantX, wantY);
    const ax = (wantX / len) * CONFIG.thrustAccel;
    const ay = (wantY / len) * CONFIG.thrustAccel;
    ship.vx += ax * dt;
    ship.vy += ay * dt;
    turnToward(ship, Math.atan2(ay, ax), CONFIG.turnRate, dt);
    ship.thrusting = true;
    ship.fuel = Math.max(0, ship.fuel - CONFIG.thrustFuelPerSecond * dt);
  } else if (ship.autopilot) {
    // Autopilot: steer toward the clicked point, ease off as we arrive.
    const dx = ship.autopilot.x - ship.x;
    const dy = ship.autopilot.y - ship.y;
    const dist = Math.hypot(dx, dy);
    const arrive = ship.autopilot.site ? ship.autopilot.site.radius + 90 : 60;
    if (dist < arrive) {
      ship.autopilot = null;
    } else {
      turnToward(ship, Math.atan2(dy, dx), CONFIG.autopilotTurnRate, dt);
      const facing = Math.abs(angleDiff(ship.heading, Math.atan2(dy, dx)));
      if (facing < 0.6 && ship.fuel > 0) {
        ship.vx += Math.cos(ship.heading) * CONFIG.thrustAccel * 0.8 * dt;
        ship.vy += Math.sin(ship.heading) * CONFIG.thrustAccel * 0.8 * dt;
        ship.thrusting = true;
        ship.fuel = Math.max(0, ship.fuel - CONFIG.thrustFuelPerSecond * dt);
      }
    }
  }

  const damp = Math.exp(-CONFIG.dragPerSecond * dt);
  ship.vx *= damp;
  ship.vy *= damp;
  clampSpeed(ship);
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.x = Math.max(40, Math.min(CONFIG.worldWidth - 40, ship.x));
  ship.y = Math.max(40, Math.min(CONFIG.worldHeight - 40, ship.y));
  if (ship.x <= 40 || ship.x >= CONFIG.worldWidth - 40) ship.vx *= -0.4;
  if (ship.y <= 40 || ship.y >= CONFIG.worldHeight - 40) ship.vy *= -0.4;
  if (ship.fuel <= 0) ship.autopilot = null;
  return ship;
}

export function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function setCourse(ship, x, y, site) {
  ship.autopilot = { x, y, site: site || null };
}

export function stopShip(ship) {
  ship.vx = 0;
  ship.vy = 0;
  ship.autopilot = null;
  ship.scan = null;
}
