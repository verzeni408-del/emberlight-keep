// Every tuning number and colour for Emberlight Keep, in one place.
// The arena is a fixed 1280x720 logical field; the renderer scales it to the
// window, so no rule below depends on the size of the screen it is played on.

export const FIELD = { width: 1280, height: 720 };

/** Fixed simulation step: 60 updates a second, whatever the display rate. */
export const STEP = 1 / 60;

/** The beacon stands at the centre of the field; the gloom walks toward it. */
export const BEACON = { x: 640, y: 360, radius: 46, integrity: 100 };

export const KEEPER = {
  radius: 16,
  speed: 340,
  fireInterval: 0.18,
  bulletSpeed: 640,
  bulletRadius: 5,
  invulnerable: 1.6,
  startX: 640,
  startY: 540,
};

export const LIVES = 3;

/** Enemy kinds, each with its own steering. Costs are the wave budget's currency. */
export const FOE = {
  mote:   { radius: 13, hp: 1, speed: 72,  score: 50,  cost: 1, colour: '#b388ff' },
  dart:   { radius: 11, hp: 1, speed: 168, score: 100, cost: 2, colour: '#ff5d8f' },
  wraith: { radius: 17, hp: 2, speed: 96,  score: 150, cost: 3, colour: '#7fe7d2' },
  hulk:   { radius: 30, hp: 6, speed: 40,  score: 300, cost: 5, colour: '#ff9f43' },
};

/** How many budget points a wave may spend, and how the mix shifts as waves rise. */
export const WAVE = {
  budgetBase: 12,
  budgetPerWave: 6,
  budgetCap: 110,
  spawnInterval: 0.5,
  minInterval: 0.2,
  breakSeconds: 3.5,
  maxAlive: 32,
};

/** Weighted drop table: what a slain foe may leave behind. */
export const DROP = [
  { kind: 'triple', weight: 30 },
  { kind: 'shield', weight: 24 },
  { kind: 'mend',   weight: 26 },
  { kind: 'nova',   weight: 20 },
];
export const DROP_CHANCE = 0.16;

export const POWER = {
  tripleSeconds: 10,
  shieldSeconds: 8,
  mendAmount: 30,
  novaRadius: 320,
  lifeSeconds: 9,
};

export const COMBO = { window: 2.5, max: 8 };

export const PARTICLE_POOL = 420;
export const BULLET_POOL = 96;

export const PALETTE = {
  backdrop: '#0a0817',
  nebulaA: '#171233',
  nebulaB: '#241239',
  arenaRing: '#2c2350',
  arenaLine: '#3a2d63',
  beaconCore: '#ffd166',
  beaconGlow: '#ff9f1c',
  beaconHurt: '#ff5964',
  keeper: '#ffd166',
  keeperRing: '#fff3c4',
  bullet: '#ffe08a',
  text: '#f5f1e6',
  bright: '#ffffff',
  muted: '#9d94c7',
  dim: '#6b6390',
  panel: 'rgba(12, 9, 28, 0.82)',
  panelEdge: '#4a3f7d',
  danger: '#ff5964',
  good: '#7fe7d2',
  waveBanner: '#ffd166',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const FONT_DISPLAY = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

/** Best score between visits, this browser only. */
export const BEST_KEY = 'emberlight-keep.best';
