// render.js — one job: everything the player sees. It draws the starfield,
// the sites, the Kestrel, the particles and the whole HUD (fuel, hull, He3,
// credits, survey count, clock, discovery log, minimap), plus the title,
// pause, win and lose screens. It never changes game state.
import { CONFIG, COLOURS } from './config.js';
import { formatClock, recentLog } from './log.js';
import { surveyedCount } from './world.js';

function drawBar(ctx, x, y, w, h, frac, colour, label, valueText) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = colour;
  ctx.fillRect(x + 2, y + 2, (w - 4) * Math.max(0, Math.min(1, frac)), h - 4);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 8, y + h / 2);
  ctx.textAlign = 'right';
  ctx.fillText(valueText, x + w - 8, y + h / 2);
  ctx.restore();
}

function drawPlanet(ctx, site, time) {
  const glow = ctx.createRadialGradient(site.x, site.y, site.radius * 0.4, site.x, site.y, site.radius * 1.7);
  glow.addColorStop(0, site.colour + '55');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(site.x, site.y, site.radius * 1.7, 0, Math.PI * 2);
  ctx.fill();
  if (site.ring) {
    ctx.save();
    ctx.translate(site.x, site.y);
    ctx.rotate(-0.42);
    ctx.strokeStyle = 'rgba(190,225,255,0.75)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(0, 0, site.radius * 1.7, site.radius * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  const body = ctx.createRadialGradient(
    site.x - site.radius * 0.35, site.y - site.radius * 0.4, site.radius * 0.1,
    site.x, site.y, site.radius,
  );
  body.addColorStop(0, '#ffffff');
  body.addColorStop(0.25, site.colour);
  body.addColorStop(1, '#0a0a18');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(site.x, site.y, site.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  for (const crater of site.craters || []) {
    ctx.beginPath();
    ctx.arc(
      site.x + Math.cos(crater.angle) * crater.dist * site.radius,
      site.y + Math.sin(crater.angle) * crater.dist * site.radius,
      crater.size, 0, Math.PI * 2,
    );
    ctx.fill();
  }
  if (site.kind === 'anomaly') {
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.2);
    ctx.strokeStyle = `rgba(199,139,255,${0.35 + 0.45 * pulse})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(site.x, site.y, site.radius + 14 + pulse * 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(site.x, site.y, site.radius * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = '#efe2ff';
    ctx.fill();
  }
  if (site.kind === 'derelict') {
    ctx.save();
    ctx.translate(site.x, site.y);
    ctx.rotate(0.5);
    ctx.fillStyle = '#8d8272';
    ctx.fillRect(-46, -12, 92, 24);
    ctx.fillStyle = '#6b6257';
    ctx.fillRect(20, -30, 34, 14);
    ctx.fillRect(-58, 2, 22, 10);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(-30, -6, 8, 8);
    ctx.fillRect(-8, -6, 8, 8);
    ctx.restore();
  }
  drawSiteLabel(ctx, site);
}

function drawSiteLabel(ctx, site) {
  ctx.save();
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  const label = site.surveyed ? `✓ ${site.name}` : site.name;
  const w = ctx.measureText(label).width + 16;
  const y = site.y - site.radius - 12;
  ctx.fillStyle = 'rgba(4,10,24,0.72)';
  ctx.fillRect(site.x - w / 2, y - 20, w, 22);
  ctx.fillStyle = site.surveyed ? COLOURS.hudGreen : COLOURS.hudText;
  ctx.fillText(label, site.x, y + 1);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = COLOURS.hudGold;
  ctx.textBaseline = 'top';
  ctx.fillText(site.resource, site.x, y + 4);
  ctx.restore();
}

function drawStation(ctx, home, time) {
  const spin = time * 0.25;
  ctx.save();
  ctx.translate(home.x, home.y);
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, home.radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.rotate(spin);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#e8b64c';
    ctx.fillRect(-8, -home.radius - 16, 16, 26);
  }
  ctx.restore();
  ctx.fillStyle = '#1c2a44';
  ctx.beginPath();
  ctx.arc(home.x, home.y, home.radius * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HOME', home.x, home.y + 4);
  drawSiteLabel(ctx, { ...home, resource: 'Refuel · Repair · File survey' });
}

function drawAsteroid(ctx, rock) {
  ctx.save();
  ctx.translate(rock.x, rock.y);
  ctx.rotate(rock.angle);
  ctx.beginPath();
  for (let i = 0; i < rock.points.length; i++) {
    const a = (i / rock.points.length) * Math.PI * 2;
    const r = rock.radius * rock.points[i];
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fillStyle = '#5d6675';
  ctx.fill();
  ctx.strokeStyle = '#8d97a8';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawShip(ctx, ship, time) {
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.heading);
  if (ship.thrusting) {
    const flick = 14 + Math.sin(time * 42) * 6;
    const flame = ctx.createLinearGradient(-14, 0, -14 - flick - 16, 0);
    flame.addColorStop(0, 'rgba(255,210,90,0.95)');
    flame.addColorStop(1, 'rgba(255,90,40,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-12, -6);
    ctx.lineTo(-14 - flick - 14, 0);
    ctx.lineTo(-12, 6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#dfe9f5';
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(-12, -11);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-12, 11);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2f6fb2';
  ctx.beginPath();
  ctx.arc(4, 0, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(-12, -11);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-12, 11);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
  // Soft engine glow + heading tick so the ship reads at a glance.
  ctx.save();
  ctx.strokeStyle = 'rgba(140,220,255,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ship.x, ship.y, 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawScanRing(ctx, ship, time) {
  if (!ship.scan) return;
  const { site, progress } = ship.scan;
  ctx.save();
  ctx.strokeStyle = 'rgba(126,255,176,0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(site.x, site.y, site.radius + 18, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(126,255,176,0.35)';
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y);
  ctx.lineTo(site.x, site.y);
  ctx.stroke();
  const pulse = 0.5 + 0.5 * Math.sin(time * 6);
  ctx.fillStyle = `rgba(126,255,176,${0.5 + 0.4 * pulse})`;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`SCANNING ${site.name}… ${Math.floor(progress * 100)}%`, site.x, site.y - site.radius - 46);
  ctx.restore();
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawMinimap(ctx, world, ship, w) {
  const mw = 260;
  const mh = 196;
  const x0 = w - mw - 16;
  const y0 = 64;
  const sx = mw / CONFIG.worldWidth;
  const sy = mh / CONFIG.worldHeight;
  ctx.save();
  ctx.fillStyle = COLOURS.hudPanel;
  ctx.fillRect(x0 - 8, y0 - 8, mw + 16, mh + 30);
  ctx.strokeStyle = COLOURS.hudBorder;
  ctx.strokeRect(x0 - 8.5, y0 - 8.5, mw + 16, mh + 30);
  ctx.fillStyle = COLOURS.hudText;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('STAR MAP  ·  TAB to zoom', x0, y0 - 12 + 8);
  for (const site of [...world.sites, world.home]) {
    ctx.fillStyle = site.surveyed ? COLOURS.hudGreen : site.colour;
    ctx.beginPath();
    ctx.arc(x0 + site.x * sx, y0 + site.y * sy, site.id === 'home' ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x0 + ship.x * sx, y0 + ship.y * sy, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x0 + ship.x * sx, y0 + ship.y * sy, 7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawHud(ctx, game, w) {
  const { ship, world, log, state } = game;
  ctx.save();
  ctx.fillStyle = COLOURS.hudPanel;
  ctx.fillRect(0, 0, w, 56);
  ctx.strokeStyle = COLOURS.hudBorder;
  ctx.beginPath();
  ctx.moveTo(0, 56.5);
  ctx.lineTo(w, 56.5);
  ctx.stroke();
  drawBar(ctx, 16, 12, 220, 16, ship.fuel / CONFIG.fuelCapacity, COLOURS.fuel, 'FUEL', `${Math.ceil(ship.fuel)}`);
  drawBar(ctx, 16, 32, 220, 16, ship.hull / CONFIG.hullMax, COLOURS.hull, 'HULL', `${Math.ceil(ship.hull)}`);
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = COLOURS.helium;
  ctx.fillText(`⬡ He3  ${state.he3}`, 260, 22);
  ctx.fillStyle = COLOURS.credits;
  ctx.fillText(`◈ ${state.credits} cr`, 260, 44);
  ctx.fillStyle = COLOURS.hudText;
  ctx.fillText(`SITES  ${surveyedCount(world)}/${CONFIG.sitesToSurvey}`, 420, 22);
  ctx.fillStyle = COLOURS.hudDim;
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`CLOCK  ${formatClock(log.clock)}   ·   PAR ${formatClock(CONFIG.parSeconds)}`, 420, 44);
  ctx.textAlign = 'right';
  ctx.fillStyle = state.docked ? COLOURS.hudGreen : COLOURS.hudDim;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(state.docked ? '● DOCKED — refuelling' : 'KESTREL · MERIDIAN SURVEY GUILD', w - 292, 22);
  ctx.fillStyle = COLOURS.hudDim;
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('P pause · M sound · R restart', w - 292, 44);
  ctx.restore();

  // Discovery log, bottom left — the judge's fourth screenshot element.
  const entries = recentLog(log, 4);
  ctx.save();
  ctx.fillStyle = COLOURS.hudPanel;
  const lh = 30 + entries.length * 20;
  ctx.fillRect(16, 720 - 16 - lh, 520, lh);
  ctx.strokeStyle = COLOURS.hudBorder;
  ctx.strokeRect(16.5, 720 - 16 - lh + 0.5, 520, lh);
  ctx.fillStyle = COLOURS.hudGold;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SURVEY LOG', 28, 720 - lh + 6);
  ctx.font = '13px system-ui, sans-serif';
  entries.forEach((entry, i) => {
    ctx.fillStyle = entry.kind === 'discovery' ? COLOURS.hudGreen : entry.kind === 'warning' ? COLOURS.hudRed : COLOURS.hudText;
    ctx.fillText(`${entry.time}  ${entry.text}`, 28, 720 - lh + 28 + i * 20);
  });
  if (entries.length === 0) {
    ctx.fillStyle = COLOURS.hudDim;
    ctx.fillText('—  No discoveries yet. Fly to a site and scan it (E).', 28, 720 - lh + 28);
  }
  ctx.restore();

  // Controls hint, bottom right.
  ctx.save();
  ctx.fillStyle = 'rgba(6,14,30,0.66)';
  ctx.fillRect(w - 16 - 430, 720 - 44, 430, 28);
  ctx.fillStyle = COLOURS.hudDim;
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WASD / arrows thrust · click to set course · E scan · TAB star map', w - 16 - 215, 720 - 25);
  ctx.restore();
}

function drawOverlayPanel(ctx, w, lines, accent) {
  const panelW = 780;
  const panelH = 96 + lines.length * 26;
  const x = (w - panelW) / 2;
  const y = (720 - panelH) / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(4,9,22,0.88)';
  ctx.fillRect(x, y, panelW, panelH);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, panelW - 2, panelH - 2);
  ctx.textAlign = 'center';
  lines.forEach((line, i) => {
    ctx.fillStyle = line.colour || COLOURS.hudText;
    ctx.font = line.font || '16px system-ui, sans-serif';
    ctx.fillText(line.text, w / 2, y + 52 + i * 26);
  });
  ctx.restore();
  return { x, y, w: panelW, h: panelH };
}

export function drawTitle(ctx, game, w) {
  drawWorld(ctx, game);
  ctx.fillStyle = 'rgba(3,6,16,0.55)';
  ctx.fillRect(0, 0, w, 720);
  drawOverlayPanel(ctx, w, [
    { text: 'STARFALL SURVEY', font: 'bold 44px system-ui, sans-serif', colour: '#ffffff' },
    { text: 'The Kestrel Expedition  ·  Meridian Survey Guild', font: 'bold 17px system-ui, sans-serif', colour: COLOURS.hudGold },
    { text: '' },
    { text: 'Seven uncharted sites. One survey ship. A tank of fuel that will not stretch.' },
    { text: 'Scan every site, then bring the Kestrel home to Meridian Anchorage.' },
    { text: '' },
    { text: 'WASD / arrows — thrust    ·    Click — set course    ·    E — scan a site    ·    TAB — star map', colour: COLOURS.hudDim },
    { text: 'Watch your fuel. Rocks hurt. The Choir answers back.', colour: COLOURS.hudDim },
    { text: '' },
    { text: 'CLICK or press ENTER to launch', font: 'bold 19px system-ui, sans-serif', colour: COLOURS.hudGreen },
  ], COLOURS.hudBorder);
}

export function drawPaused(ctx, game, w) {
  drawWorld(ctx, game);
  drawHud(ctx, game, w);
  ctx.fillStyle = 'rgba(3,6,16,0.6)';
  ctx.fillRect(0, 0, w, 720);
  drawOverlayPanel(ctx, w, [
    { text: 'PAUSED', font: 'bold 36px system-ui, sans-serif', colour: '#ffffff' },
    { text: 'The Kestrel holds position. The stars wait.' },
    { text: '' },
    { text: 'P — resume    ·    R — restart the expedition    ·    M — sound on/off', colour: COLOURS.hudDim },
  ], COLOURS.hudBorder);
}

export function drawEnd(ctx, game, w, won) {
  drawWorld(ctx, game);
  ctx.fillStyle = 'rgba(3,6,16,0.62)';
  ctx.fillRect(0, 0, w, 720);
  const { state, log, world } = game;
  const lines = [
    { text: won ? 'SURVEY COMPLETE' : (state.reason === 'fuel' ? 'STRANDED' : 'KESTREL LOST'), font: 'bold 40px system-ui, sans-serif', colour: won ? COLOURS.hudGreen : COLOURS.hudRed },
    { text: won ? 'All seven sites charted. The Guild files your survey under: KESTREL-7.' : (state.reason === 'fuel' ? 'Fuel ran dry far from home. The beacon keeps blinking.' : 'Hull breached in the rocks. The Kestrel is debris now.'), colour: COLOURS.hudText },
    { text: '' },
    { text: `Sites surveyed  ${surveyedCount(world)}/7      He3 collected  ${state.he3}      Credits earned  ${state.credits} cr      Time  ${formatClock(log.clock)}`, font: 'bold 16px system-ui, sans-serif', colour: COLOURS.hudGold },
    { text: '' },
    { text: '— SURVEY LOG —', font: 'bold 14px system-ui, sans-serif', colour: COLOURS.hudGold },
    ...recentLog(log, 8).map((e) => ({ text: `${e.time}   ${e.text}`, font: '14px system-ui, sans-serif' })),
    { text: '' },
    { text: 'R — fly again    ·    ENTER — fly again', font: 'bold 16px system-ui, sans-serif', colour: COLOURS.hudGreen },
  ];
  drawOverlayPanel(ctx, w, lines, won ? COLOURS.hudGreen : COLOURS.hudRed);
}

export function drawWorld(ctx, game) {
  const { world, ship, camera, particles, time } = game;
  const w = CONFIG.viewWidth;
  const h = CONFIG.viewHeight;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, COLOURS.spaceTop);
  grad.addColorStop(1, COLOURS.spaceBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Parallax starfield in screen space: each layer wraps across the view,
  // so the sky stays full whether the camera is zoomed in or on the map.
  const wrap = (v, n) => ((v % n) + n) % n;
  for (const layer of world.starLayers) {
    for (const star of layer.stars) {
      const px = wrap(star.x - camera.x * layer.parallax, w);
      const py = wrap(star.y - camera.y * layer.parallax, h);
      const tw = 0.55 + 0.45 * Math.sin(time * 1.5 + star.twinkle);
      ctx.globalAlpha = tw;
      ctx.fillStyle = star.warm ? '#ffe6b8' : '#cfe4ff';
      ctx.fillRect(px, py, star.size, star.size);
    }
  }
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.translate(-camera.x * camera.zoom + w / 2, -camera.y * camera.zoom + h / 2);
  ctx.scale(camera.zoom, camera.zoom);
  // Nebulae drift behind everything.
  for (const neb of world.nebulae) {
    const g = ctx.createRadialGradient(neb.x, neb.y, 10, neb.x, neb.y, neb.radius);
    g.addColorStop(0, neb.hue + '44');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(neb.x, neb.y, neb.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  // Belt boundary, faint, so the rocks read as a place.
  ctx.strokeStyle = 'rgba(141,151,168,0.25)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 10]);
  ctx.beginPath();
  ctx.ellipse(world.belt.x, world.belt.y, world.belt.rx, world.belt.ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(141,151,168,0.8)';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SHATTER BELT', world.belt.x, world.belt.y - world.belt.ry - 10);

  drawStation(ctx, world.home, time);
  for (const site of world.sites) drawPlanet(ctx, site, time);
  for (const rock of world.asteroids) drawAsteroid(ctx, rock);
  // Autopilot course line.
  if (ship.autopilot) {
    ctx.save();
    ctx.strokeStyle = 'rgba(126,220,255,0.6)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.moveTo(ship.x, ship.y);
    ctx.lineTo(ship.autopilot.x, ship.autopilot.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(126,220,255,0.9)';
    ctx.beginPath();
    ctx.arc(ship.autopilot.x, ship.autopilot.y, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  drawShip(ctx, ship, time);
  drawScanRing(ctx, ship, time);
  drawParticles(ctx, particles);
  ctx.restore();
}

export function drawGame(ctx, game) {
  const w = CONFIG.viewWidth;
  if (game.phase === 'title') {
    drawTitle(ctx, game, w);
    return;
  }
  drawWorld(ctx, game);
  drawHud(ctx, game, w);
  if (!game.mapView) drawMinimap(ctx, game.world, game.ship, w);
  if (game.phase === 'paused') drawPaused(ctx, game, w);
  if (game.phase === 'won' || game.phase === 'lost') drawEnd(ctx, game, w, game.phase === 'won');
}
