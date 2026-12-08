// Harbor Lights Soccer — tuning, layout and team constants.
// One job: every number the rest of the game agrees on lives here.
export const CANVAS_W = 1280;
export const CANVAS_H = 800;

// The pitch sits inside the stands; the scoreboard lives above it.
export const PITCH = { x: 150, y: 150, w: 980, h: 520 };
export const PITCH_CX = PITCH.x + PITCH.w / 2; // 640
export const PITCH_CY = PITCH.y + PITCH.h / 2; // 410

// Goal mouths are centred on the pitch's middle line.
export const GOAL = { mouth: 150, depth: 36, bar: 46 };
export const GOAL_TOP = PITCH_CY - GOAL.mouth / 2; // 335
export const GOAL_BOTTOM = PITCH_CY + GOAL.mouth / 2; // 485

export const MATCH_SECONDS = 120; // two-minute matches
export const TEAM_SIZE = 5; // goalkeeper + 2 defenders + 2 forwards

export const TEAMS = {
  home: {
    key: 'home',
    name: 'Harbor Lights',
    short: 'HAR',
    color: '#2f7fe0',
    dark: '#1d5cb0',
    trim: '#cfe6ff',
    attacks: 1, // attacks the right-hand goal
  },
  away: {
    key: 'away',
    name: 'Ember Rovers',
    short: 'EMB',
    color: '#e05a2f',
    dark: '#a83f1d',
    trim: '#ffe0c2',
    attacks: -1, // attacks the left-hand goal
  },
};

// Kickoff formations, in pitch coordinates. Home attacks right, away attacks left.
export const FORMATIONS = {
  home: [
    { role: 'GK', x: 188, y: 410 },
    { role: 'DF', x: 330, y: 275 },
    { role: 'DF', x: 330, y: 545 },
    { role: 'FW', x: 520, y: 320 },
    { role: 'FW', x: 520, y: 500 },
  ],
  away: [
    { role: 'GK', x: 1092, y: 410 },
    { role: 'DF', x: 950, y: 275 },
    { role: 'DF', x: 950, y: 545 },
    { role: 'FW', x: 760, y: 320 },
    { role: 'FW', x: 760, y: 500 },
  ],
};

export const TUNING = {
  playerRadius: 15,
  ballRadius: 9,
  runSpeed: 168, // px/s, jogging
  sprintSpeed: 242, // px/s, holding Shift
  tiredSpeed: 122, // px/s, stamina below the tired line
  staminaDrain: 26, // per second of sprinting
  staminaRegen: 15, // per second while not sprinting
  staminaTired: 15, // below this the player is tired
  passSpeed: 460,
  shotMinSpeed: 540,
  shotMaxSpeed: 920,
  shotChargeTime: 0.9, // seconds holding Space to reach full power
  shootRange: 330, // AI shoots inside this distance to goal
  ballFriction: 300, // px/s^2 on the ground
  ballAirDrag: 60,
  gravity: 900, // px/s^2 on the ball's height
  tackleRadius: 16,
  tackleTime: 0.65, // seconds pressed against the carrier to win it
  trapRadius: 14,
  trapMaxSpeed: 480, // a ball faster than this cannot be trapped
  keeperReaction: 0.15, // seconds before the keeper starts his dive
  keeperDiveSpeed: 260,
  keeperSaveRadius: 24,
  goalCelebrate: 2.6, // seconds the GOAL banner holds before kickoff
};
