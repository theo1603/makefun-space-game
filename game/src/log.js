// log.js — one job: the survey log. Every discovery, warning and milestone
// is one dated line the HUD shows and the win screen reprints in full.
export function makeLog() {
  return { entries: [], clock: 0 };
}

export function formatClock(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function addLog(log, kind, text) {
  log.entries.push({ time: formatClock(log.clock), kind, text });
  if (log.entries.length > 40) log.entries.shift();
}

export function recentLog(log, count) {
  return log.entries.slice(-count);
}
