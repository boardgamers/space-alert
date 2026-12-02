// Shared silhouettes keep the ship, cards and controls visually consistent.
const paths = {
  impact: "m12 2 2 6 6-4-3 7 5 3-7 1 1 7-5-5-5 4 1-7-5-3 7-1 3-8Z",
  escape: "M5 4H3v17h17v-2M9 15 21 3M12 3h9v9",
  wait: "M6 3h12M6 21h12M7 3v4l5 5-5 5v4m10-18v4l-5 5 5 5v4",
  clock: "M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0Zm10-6v6l4 2",
  pause: "M7 4h3v16H7zM14 4h3v16h-3z",
  journal: "M5 3h14v18H5zM9 7h6M9 11h6M9 15h4",
  training: "m3 9 9-6 9 6-9 6-9-6Zm4 3v6l5 3 5-3v-6",
  ship: "m4 20 4-11L20 4l-5 12-11 4Zm4-11 7 7M3 15l6 6",
  crew: "M8 8a4 4 0 1 0 8 0 4 4 0 1 0-8 0ZM4 21v-3a8 8 0 0 1 16 0v3",
  guide: "M4 4h6l2 2 2-2h6v16h-6l-2 2-2-2H4V4Zm8 2v16",
  bots: "M7 11a5 5 0 0 1 10 0v5H7v-5Zm2-1h6M3 11h3v5H3v-5Zm15 0h3v5h-3v-5ZM8 16v4H5m11-4v4h3",
  android: "M5 7h14v13H5zM12 3v4M10 3h4M8 11h1m6 0h1M8 16h8M2 10v6m20-6v6",

  // Side-view barrel, pedestal, one beam and a small muzzle flash.
  laser: "M2 9h8v6H2zM5 15v4m-3 0h7M10 12h12M12 8l2 2m-2 6 2-2",
  pulse:
    "M9.5 12a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0ZM6.5 7.5a6.8 6.8 0 0 0 0 9m11-9a6.8 6.8 0 0 1 0 9M3.5 4.5a11 11 0 0 0 0 15m17-15a11 11 0 0 1 0 15",
  shield: "m12 2 8 3v6c0 5.2-3.6 8.6-8 11-4.4-2.4-8-5.8-8-11V5l8-3Z",
  armor: "M4 5h16l2 4v6l-2 4H4l-2-4V9l2-4Zm0 5h16M4 14h16M7 7.5h.01M17 7.5h.01M7 16.5h.01M17 16.5h.01",
  reactor: "m13 2-8 11h6l-1 9 9-12h-6l1-8Z",
  fuel: "M8 3h8l2 3v12l-2 3H8l-2-3V6l2-3Zm-2 4h12M6 17h12m-5.5-7.5-3 3.5h2.5l-.5 2.5 3-3.5H12l.5-2.5Z",
  computer: "M3 4h18v12H3V4Zm4 16h10m-5-4v4M7 8h4m-4 4h6m3-4h1m-1 4h1",
  observation:
    "M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12Zm7 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0ZM12 3v2m0 14v2",
  systems: "M3 6h18M3 12h18M3 18h18M7 3v6m10 0v6M9 15v6",
  rocket:
    "M9 15C7.5 8 12.5 3 20.5 3.5 21 11.5 16 16.5 9 15ZM9 9.5H5.5L3 14.5h5.5m6 0v3.5l-5 2.5V15M5.5 18.5 3 21m11.5-12.5a1 1 0 1 0 2 0 1 1 0 1 0-2 0Z",
  "no-rocket":
    "M9 15C7.5 8 12.5 3 20.5 3.5 21 11.5 16 16.5 9 15ZM9 9.5H5.5L3 14.5h5.5m6 0v3.5l-5 2.5V15M3 3l18 18",
  "no-heavy":
    "M2 9h8v6H2zM5 15v4m-3 0h7M10 12h12M3 3l18 18",
  interceptor: "m12 2 3 8.5 7 4.5v3l-7.5-2.5V20l-2.5-1.5L9.5 20v-4.5L2 18v-3l7-4.5L12 2Z",
  left: "M21 12H3m7-7-7 7 7 7",
  right: "M3 12h18m-7-7 7 7-7 7",
  up: "M12 21V3m-7 7 7-7 7 7",
  down: "M12 3v18m-7-7 7 7 7-7",
  lift: "M8 21V3L3 8m14-5v18l5-5",
  move: "M3 12h18M8 7l-5 5 5 5m8-10 5 5-5 5",
  lock: "M6 10h12v11H6zM8 10V6a4 4 0 0 1 8 0v4m-4 5v2",
  rewind: "M5 4v16m14-16L8 12l11 8V4Z",
  step: "m5 4 11 8L5 20V4Zm14 0v16",
  forward: "m2 5 9 7-9 7V5Zm10 0 9 7-9 7V5Z",
  restart: "M4 10a8 8 0 1 1 1 8M4 3v7h7",
  destination: "M5 21V3m0 0h14l-3 4 3 4H5",
  check: "m4 12 5 5L20 6",
  close: "m5 5 14 14M5 19 19 5",
  erase: "M8 5h13v14H8l-6-7 6-7Zm3 4 6 6m0-6-6 6",
  cards: "M7 7h13v15H7zM4 18H2V2h13v2",
  combine: "M2 6h7v12H2zM15 6h7v12h-7zM9 12h6m-3-3v6",
  speaker: "M3 9h4l5-5v16l-5-5H3V9Zm13-2a7 7 0 0 1 0 10m3-13a11 11 0 0 1 0 16",
  muted: "M3 9h4l5-5v16l-5-5H3V9Zm13 0 6 6m-6 0 6-6",
  comms:
    "M12 12v9m-4 0h8M8 7a6 6 0 0 0 0 8m8-8a6 6 0 0 1 0 8M5 3a11 11 0 0 0 0 16M19 3a11 11 0 0 1 0 16M11 10h2v2h-2z",
  warning: "m12 2 10 19H2L12 2Zm0 6v6m0 3v1",
  hull: "m12 2 9 5v10l-9 5-9-5V7l9-5Zm-5 6h10v8H7z",
  speed: "M3 18a9 9 0 1 1 18 0M12 14l5-7M10 16a2 2 0 1 0 4 0 2 2 0 1 0-4 0Z",
  star: "m12 2 3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1 3-7Z",
  medic: "M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3Z",
  teleport: "M7 2C1 5 1 19 7 22m10-20c6 3 6 17 0 20M5 12h14m-5-5 5 5-5 5",
  compass: "M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0Zm14-5-3 7-6 3 3-7 6-3Z",
  spy: "M3 8h18M5 8l3-6 4 2 4-2 3 6M4 13h6v4H4zM14 13h6v4h-6zM10 14h4",
  leader: "M6 3h12v18H6zM9 8l3-3 3 3m-6 5 3-3 3 3m-6 5 3-3 3 3",
  wrench: "m15 3-3 3 1 5 5 1 3-3a7 7 0 0 1-9 9l-6 5-4-4 6-6a7 7 0 0 1 7-10Z",
  knockout: "M12 3a7 7 0 0 0-7 7c0 2.6 1.4 4.8 3.5 6v2h7v-2c2.1-1.2 3.5-3.4 3.5-6a7 7 0 0 0-7-7ZM9 10h.01M15 10h.01M9 18v3m6-3v3",
  mine: "M12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10Zm0-5v5m0 10v5M2 12h5m10 0h5M5 5l3.5 3.5m7 7L19 19m0-14-3.5 3.5m-7 7L5 19",
  biohazard: "M12 10a2 2 0 1 0 0 4 2 2 0 1 0 0-4Zm0-7a5 5 0 0 1 4.3 7.5M19.8 16.5A5 5 0 0 1 12 19a5 5 0 0 1-7.8-2.5M7.7 10.5A5 5 0 0 1 12 3",
  chat: "M4 5h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 4v-4H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm4 5h8M8 14h5",
};

export const specializationIcons = {
  rocketeer: "rocket",
  "data-analyst": "cards",
  "energy-technician": "reactor",
  "pulse-gunner": "pulse",
  medic: "medic",
  teleporter: "teleport",
  hypernavigator: "compass",
  "special-ops": "spy",
  "squad-leader": "leader",
  mechanic: "wrench",
};

export function pictogram(name) {
  const action = { A: "fire", B: "energy", C: "systems" }[name];
  return `<svg class="pictogram${action ? ` action-icon action-${action}` : ""}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${paths[{ A: "laser", B: "reactor", C: "systems", battlebots: "bots" }[name] ?? name] ?? paths.star}"/></svg>`;
}

// A miniature of the actual six-room plan, readable without colour.
/** @param {string[]} stations @param {string | null} [incomingZone] */
export function shipLocator(stations, incomingZone = null) {
  const zones = ["red", "white", "blue"];
  const incoming = zones.includes(incomingZone);
  const offset = 0;
  const x = zones.indexOf(incomingZone) * 20 + 13;
  return `<svg class="ship-locator" viewBox="0 0 66 ${incoming ? 58 : 36}" aria-hidden="true" focusable="false">${incoming ? `<path class="incoming-arrow" d="M33 56v-5L${x} 43v-5m-4 5 4-5 4 5"/>` : ""}<path class="locator-hull" d="m7 ${2 + offset} 52 0 6 6v20l-6 6H7l-6-6v-20Z"/>${["upper", "lower"].flatMap((deck, row) => zones.map((zone, col) => `<rect x="${5 + col * 20}" y="${6 + row * 13 + offset}" width="16" height="10" rx="1" class="${stations.includes(`${zone}-${deck}`) ? "located" : ""}"/>`)).join("")}</svg>`;
}

// Unified tactical vector hardware: cool titanium (#d2e3ee), brushed steel (#6e8ea3),
// recessed dark housing (#1b3446), and semantic action glows (fire #ffad70, energy #79e8f5/#f4d06f, systems #6ee0d0).
const equipment = {
  android: `<path stroke="#d2e3ee" stroke-width="3.5" d="M32 5v10m-5-10h10"/><rect x="13" y="15" width="38" height="39" rx="7" fill="currentColor"/><rect x="19" y="22" width="26" height="15" rx="3" fill="#1b3446"/><path fill="#8ff2ff" stroke="none" d="M23 27h5v5h-5zm13 0h5v5h-5z"/><path stroke="#1b3446" stroke-width="3" d="M24 45h16"/><rect x="5" y="25" width="8" height="18" rx="3" fill="#6e8ea3"/><rect x="51" y="25" width="8" height="18" rx="3" fill="#6e8ea3"/>`,
  battlebots: `<path fill="#6e8ea3" d="M13 42h13v13H13zm25 0h13v13H38zM8 27h9v14H8zm39 0h9v14h-9z"/><path fill="#d2e3ee" d="M17 28a15 15 0 0 1 30 0v16H17V28Z"/><rect x="22" y="21" width="20" height="7" rx="3" fill="#1b3446"/><path stroke="#6ee0d0" stroke-width="3" d="M25 24.5h14"/><rect x="24" y="34" width="16" height="6" rx="2" fill="#6e8ea3"/><path fill="#ffad70" stroke="none" d="M10 23h5v5h-5zm39 0h5v5h-5z"/>`,
  observation: `<path fill="#6e8ea3" d="M15 48h34l4 8H11l4-8Z"/><path fill="#d2e3ee" d="M10 26l7-11h30l7 11v12l-7 10H17l-7-10V26Z"/><circle cx="32" cy="31" r="13" fill="#1b3446"/><circle cx="32" cy="31" r="8.5" fill="#215e69" stroke="#6ee0d0" stroke-width="2"/><circle cx="32" cy="31" r="3" fill="#b5faf0" stroke="none"/><path stroke="#6ee0d0" stroke-width="2" d="M32 15v4m0 24v4M16 31h4m24 0h4"/><path stroke="#b5faf0" stroke-width="2" d="m27 26 2-2"/>`,
  laser: `<path fill="#6e8ea3" d="M9 53l5-10h36l5 10H9Z"/><path fill="#d2e3ee" d="M15 31h34l3 13H12l3-13Z"/><rect x="21" y="35" width="22" height="5" rx="2" fill="#1b3446"/><path fill="#d2e3ee" d="M19 10h9v22h-9zm17 0h9v22h-9z"/><path fill="#6e8ea3" d="M18 22h11v5H18zm17 0h11v5H35z"/><path fill="#ffad70" d="M20 5h7v6h-7zm17 0h7v6h-7z"/><path fill="#ffe0b8" stroke="none" d="M22 6h3v4h-3zm17 0h3v4h-3z"/>`,
  "light-laser": `<path fill="#6e8ea3" d="M14 53l5-10h26l5 10H14Z"/><path fill="#d2e3ee" d="M19 31h26l3 13H16l3-13Z"/><rect x="25" y="35" width="14" height="5" rx="2" fill="#1b3446"/><path fill="#d2e3ee" d="M27 10h10v22H27z"/><path fill="#6e8ea3" d="M25 22h14v5H25z"/><path fill="#ffad70" d="M28 4h8v7h-8z"/><path fill="#ffe0b8" stroke="none" d="M30 5h4v4h-4z"/><rect x="40" y="34" width="4" height="7" rx="1" fill="#79e8f5" stroke="none"/>`,
  pulse: `<path fill="#6e8ea3" d="M14 53l5-10h26l5 10H14Z"/><path fill="#d2e3ee" d="M22 36h20v8H22z"/><path fill="#d2e3ee" d="M15 26q17 14 34 0l-4 11H19l-4-11Z"/><circle cx="32" cy="24" r="8" fill="#1b3446"/><circle cx="32" cy="24" r="5.5" fill="#79e8f5" stroke="none"/><circle cx="32" cy="24" r="2.5" fill="#ffe0b8" stroke="none"/><path stroke="#79e8f5" stroke-width="2.5" d="M16 17a18 18 0 0 1 32 0M10 11a25 25 0 0 1 44 0"/>`,
  shield: `<path fill="#6e8ea3" d="M14 48h36l4 8H10l4-8Z"/><path fill="#1b3446" d="M22 43h20v6H22z"/><path fill="#1e5c70" d="M32 6 52 14v13c0 12-9 20-20 25-11-5-20-13-20-25V14L32 6Z"/><path fill="#45b5cb" stroke="none" d="M32 10 48 16.5v10.5c0 9.5-7 16-16 20.5-9-4.5-16-11-16-20.5V16.5L32 10Z"/><path fill="#c8f9ff" stroke="none" d="m33.5 15-10 14h7.5l-1.5 11 11-16H33l.5-9Z"/><path stroke="#8ff2ff" stroke-width="1.8" d="M32 6 52 14v13c0 12-9 20-20 25-11-5-20-13-20-25V14L32 6Z"/>`,
  reactor: `<path fill="#d2e3ee" d="M15 7h34l3 7H12l3-7Zm-3 43h40l-3 7H15l-3-7Z"/><path fill="#6e8ea3" d="M14 14h7v36h-7zm29 0h7v36h-7z"/><rect x="21" y="14" width="22" height="36" fill="#1b3446"/><rect x="25" y="18" width="14" height="7" rx="2" fill="#79e8f5" stroke="none"/><rect x="25" y="28.5" width="14" height="7" rx="2" fill="#f4d06f" stroke="none"/><rect x="25" y="39" width="14" height="7" rx="2" fill="#79e8f5" stroke="none"/><path stroke="#d2e3ee" stroke-width="2" d="M21 26.75h22M21 37.25h22"/>`,
  computer: `<path fill="#6e8ea3" d="M17 44h30l6 11H11l6-11Z"/><rect x="7" y="9" width="50" height="35" rx="4" fill="#d2e3ee"/><rect x="12" y="14" width="40" height="25" rx="2" fill="#1b3446"/><path stroke="#6ee0d0" stroke-width="2.5" d="M17 21h12M17 27h20M17 33h9"/><rect x="37" y="19" width="10" height="6" rx="1.5" fill="#6ee0d0" stroke="none"/><rect x="33" y="31" width="14" height="4" rx="1.5" fill="#f4d06f" stroke="none"/><path stroke="#d2e3ee" stroke-width="2" d="M22 49h20"/>`,
  interceptor: `<path fill="#6e8ea3" d="m14 38-7 5v9l19-7v-8l-12 1Zm36 0 7 5v9l-19-7v-8l12 1Z"/><path fill="#d2e3ee" d="m32 5 7 21 15 14v7l-18-6v15h-8V41l-18 6v-7l15-14L32 5Z"/><path fill="#6ee0d0" d="m32 16 4 13h-8l4-13Z"/><path fill="#ffad70" stroke="none" d="M27 56h4v5h-4zm6 0h4v5h-4z"/><path stroke="#ffad70" stroke-width="2.5" d="M17 35v-6m30 6v-6"/>`,
  rocket: `<path fill="#6e8ea3" d="m23 34-12 11v11l14-7V34Zm18 0 12 11v11l-14-7V34Z"/><path fill="#d2e3ee" d="M23 48V22Q23 9 32 4q9 5 9 18v26H23Z"/><path fill="#ffad70" d="M23 20h18v8H23z"/><circle cx="32" cy="36" r="4" fill="#1b3446"/><circle cx="32" cy="36" r="2" fill="#6ee0d0" stroke="none"/><path fill="#ffad70" d="m26 49 6 11 6-11H26Z"/><path fill="#ffe0b8" stroke="none" d="m29 50 3 6 3-6h-6Z"/>`,
  fuel: `<path fill="#6e8ea3" d="M21 5h22l3 6H18l3-6Zm-3 48h28l-3 6H21l-3-6Z"/><rect x="16" y="11" width="32" height="42" rx="4" fill="#d2e3ee"/><rect x="22" y="17" width="20" height="30" rx="2" fill="#1b3446"/><rect x="25" y="20" width="14" height="24" rx="1.5" fill="#f4d06f" stroke="none"/><path fill="#fff4c4" stroke="none" d="m33.5 22-7 10.5h5l-1 9.5 7.5-11.5h-5l.5-8.5Z"/>`,
  fighter: `<path fill="#6e8ea3" d="M22 14h20v18H22z"/><path fill="#d8e7f0" d="m27 11-4 15L6 38v11l20-7 6 16 6-16 20 7V38L41 26l-4-15H27Z"/><path fill="#ff8c6b" d="m9 39 14-9-2 8-12 6v-5Zm46 0-14-9 2 8 12 6v-5Z"/><path fill="#79e8f5" d="m32 25 4.5 11L32 43l-4.5-7L32 25Z"/><path stroke="#ffad70" stroke-width="3" d="M26 7v7m12-7v7"/>`,
  cruiser: `<path fill="#6e8ea3" d="M5 17h13v33H5zm41 0h13v33H46z"/><path fill="#d8e7f0" d="m22 7 20 0 8 17-4 25-14 10-14-10-4-25 8-17Z"/><path fill="#ff8c6b" d="M19 20h7v23h-7zm19 0h7v23h-7z"/><path fill="#79e8f5" d="M28 14h8v14h-8z"/><path stroke="#ffad70" stroke-width="3" d="M9 36h5m36 0h5M9 43h5m36 0h5"/>`,
  asteroid: `<path fill="#c8bda0" d="m21 6 23 3 13 16-3 22-18 12-22-7L6 32l4-17 11-9Z"/><path fill="#8e8670" d="m21 15 10 3 2 9-9 6-9-7 6-11Zm18 22 10 2-2 10-12-2 4-10Z"/><path stroke="#f0e6ca" stroke-width="2" d="m14 35 5 9m23-28 7 7"/>`,
  "energy-cloud": `<path fill="#7d6bc2" stroke="#d5c8ff" stroke-width="2" d="M16 18c-2-13 21-17 27-5 15-1 21 18 11 27 0 15-20 21-29 13C7 59-3 35 10 27c-2-4 0-8 6-9Z"/><path fill="#a392e8" stroke="none" d="M20 21c1-8 15-10 20-3 10 0 13 12 7 19-1 10-14 13-20 8-10 3-16-12-7-17-1-3 0-6 0-7Z"/><path fill="#9ef7ff" stroke="none" d="m36 12-16 23h11l-4 17 18-26H33.5L36 12Z"/>`,
  organism: `<path fill="#5ea878" stroke="#b5f0c4" stroke-width="2" d="M11 23c-8-14 11-26 20-13 10-14 30-5 22 11 16 8 4 28-9 22-1 21-26 20-27 3C0 46-4 29 11 23Z"/><circle cx="33" cy="29" r="12" fill="#1d4440" stroke="#b5f0c4" stroke-width="2"/><circle cx="33" cy="29" r="5.5" fill="#ffbe6b" stroke="none"/><circle cx="35" cy="27" r="2" fill="#fff5d6" stroke="none"/>`,
  swarm: `<g fill="#d8e7f0"><path d="m19 5 4 11 10 9v7l-12-4-2 9-2-9-12 4v-7l10-9 4-11ZM45 9l4 11 10 9v7l-12-4-2 9-2-9-12 4v-7l10-9 4-11ZM32 31l4 11 10 9v7l-12-4-2 9-2-9-12 4v-7l10-9 4-11Z"/></g><path stroke="#ff8c6b" stroke-width="3" d="M19 18v7m26-3v7M32 44v7"/>`,
  satellite: `<path fill="#5d88a3" d="M4 13h15v38H4zm41 0h15v38H45z"/><path stroke="#b6e2f0" stroke-width="2" d="M5 26h13M5 38h13m28-12h13M46 38h13M19 32h26"/><path fill="#d8e7f0" d="M24 22h16v24H24z"/><path fill="#ff8c6b" d="M19 10h26c0 16-26 16-26 0Z"/><circle cx="32" cy="34" r="4" fill="#79e8f5" stroke="none"/><path stroke="#d8e7f0" stroke-width="2" d="M32 8V3m0 43v11"/>`,
  capsule: `<path fill="#d8e7f0" d="m22 5 20 0 8 12v30l-8 12H22l-8-12V17l8-12Z"/><path fill="#6e8ea3" d="M21 16h22v32H21z"/><path fill="#ff8c6b" d="M15 26h34v12H15z"/><path stroke="#ffe0b8" stroke-width="2.5" d="M26 32h12"/>`,
};

export function equipmentPicture(name) {
  const drawing = equipment[name === "bots" ? "battlebots" : name];
  return drawing
    ? `<svg class="equipment-art equipment-drawing" viewBox="0 0 64 64" fill="none" stroke="#0d1d29" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${drawing}</svg>`
    : null;
}
