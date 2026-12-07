// config.js — every constant that shapes Emberfield United lives here:
// canvas geometry, pitch markings, team identities and kits, match timing
// and the physics/AI tuning numbers the other modules read.

export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;
export const HUD_HEIGHT = 64;

// The pitch rectangle inside the canvas (pixels). Everything in the game
// world is measured in these pitch pixels.
export const PITCH = {
  x: 40,
  y: 92,
  width: 1200,
  height: 600,
};

// Marking dimensions, loosely proportional to a real pitch.
export const MARKINGS = {
  centreCircleRadius: 68,
  penaltyBoxWidth: 150,
  penaltyBoxHeight: 310,
  sixYardWidth: 56,
  sixYardHeight: 176,
  penaltySpotDistance: 92,
  cornerArcRadius: 14,
  goalMouthHeight: 116, // gap in each goal line the ball can score through
  goalDepth: 22, // how far the net box sticks out behind the line
};

// Match timing: a full match is MATCH_MINUTES of displayed time compressed
// into MATCH_SECONDS of real time.
export const MATCH_MINUTES = 90;
export const MATCH_SECONDS = 240;

// Ball tuning.
export const BALL = {
  radius: 8,
  groundFriction: 0.42, // fraction of velocity kept per second is exp(-k dt); see ball.js
  airFriction: 0.12,
  bounceKeep: 0.45, // vertical velocity kept (and flipped) on a bounce
  gravity: 1500, // px/s^2 pulling a lofted ball back down
  dribbleDistance: 17,
};

// Player tuning.
export const PLAYER = {
  radius: 13,
  walkSpeed: 168,
  sprintSpeed: 252,
  aiSpeed: 158,
  keeperSpeed: 210,
  controlRadius: 15, // distance at which a player can take the ball
  tackleRadius: 21,
  staminaDrainPerSecond: 0.34,
  staminaRegenPerSecond: 0.16,
  shotChargeSeconds: 0.85,
};

// Team identities. `formation` entries are [x, y] fractions of the pitch for
// a side defending the LEFT goal and attacking right; the away side is
// mirrored when the teams are built. Roles: gk, def, mid, fwd.
export const TEAMS = [
  {
    id: 'emberfield',
    name: 'Emberfield United',
    short: 'EMB',
    shirt: '#f2a71b', // amber
    shirtTrim: '#1c1c1e',
    shorts: '#17171a', // black
    socks: '#f2a71b',
    skin: '#e8b98d',
    formation: [
      { role: 'gk', spot: [0.035, 0.50] },
      { role: 'def', spot: [0.20, 0.20] },
      { role: 'def', spot: [0.155, 0.50] },
      { role: 'def', spot: [0.20, 0.80] },
      { role: 'mid', spot: [0.38, 0.30] },
      { role: 'mid', spot: [0.35, 0.66] },
      { role: 'mid', spot: [0.52, 0.50] },
      { role: 'fwd', spot: [0.66, 0.44] },
    ],
  },
  {
    id: 'saltwick',
    name: 'Saltwick Rovers',
    short: 'SAL',
    shirt: '#0f766e', // teal
    shirtTrim: '#f4f4f0',
    shorts: '#f4f4f0', // white
    socks: '#0f766e',
    skin: '#8a5a3b',
    formation: [
      { role: 'gk', spot: [0.035, 0.50] },
      { role: 'def', spot: [0.20, 0.20] },
      { role: 'def', spot: [0.155, 0.50] },
      { role: 'def', spot: [0.20, 0.80] },
      { role: 'mid', spot: [0.38, 0.30] },
      { role: 'mid', spot: [0.35, 0.66] },
      { role: 'mid', spot: [0.52, 0.50] },
      { role: 'fwd', spot: [0.66, 0.44] },
    ],
  },
];

// Colours for the ground and line paint.
export const GROUND = {
  stripeLight: '#3e9e4f',
  stripeDark: '#358a44',
  surround: '#256b33',
  line: 'rgba(255,255,255,0.92)',
};
