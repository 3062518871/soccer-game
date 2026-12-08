// Harbor Lights Soccer — boot and the one loop.
// One job: own the match state, read input, advance the simulation in fixed
// 1/60 s steps, and paint. Phases: title, playing, goal (celebration), fulltime.
// ?seed=N fixes the random draws. ?shot=kickoff|goal|play|fulltime stages that
// scene and sets window.__shotReady once painted. ?test=playthrough drives the
// real game with synthetic keys and sets window.__testResult when it ends.
import { CANVAS_W, CANVAS_H, PITCH, PITCH_CX, PITCH_CY, GOAL_TOP, GOAL_BOTTOM, MATCH_SECONDS, TEAMS, TUNING } from './config.js';
import { createRng, clamp, distance, pick } from './random.js';
import { SoundBank } from './audio.js';
import { createBall, resetBall, stepBall, keeperParry } from './physics.js';
import {
  createTeams, resetPositions, teamPlayers, nearestPlayer, steerPlayer,
  integratePlayer, separatePlayers, tickStamina, choosePassTarget, doPass,
  doShoot, updateTackles, updateTraps, updateKeeperSave, updateAI,
} from './players.js';
import { createInput, moveVector } from './input.js';
import { createCrowd, drawGame } from './render.js';
import { stageShot, createPlaythroughDriver } from './shots.js';

const STEP = 1 / 60;
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shotParam = params.get('shot');
const testParam = params.get('test');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 20261208;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');

const KICKOFF_LINES = [
  'Harbor Lights kick off — the harbor is behind them.',
  'Ember Rovers kick off — Harbor Lights trail by one.',
  'Back under way at the Harbor Ground.',
];
const SAVE_LINES = [
  'What a save! The keeper gets a strong hand to it.',
  'The keeper reads it — pushed away at full stretch!',
];

export function createGame() {
  const game = {
    phase: 'title', // title | playing | goal | fulltime
    rng: createRng(seed),
    players: createTeams(),
    ball: createBall(),
    crowd: createCrowd(seed),
    confetti: [],
    input: createInput(canvas),
    sounds: new SoundBank(),
    score: { home: 0, away: 0 },
    clock: MATCH_SECONDS,
    timeScale: 1,
    controlled: null,
    charge: 0,
    prevSpace: false,
    prevX: false,
    prevClick: false,
    passTarget: null,
    lastShooter: null,
    goalTimer: 0,
    goalScorerLine: '',
    commentary: '',
    commentaryTimer: 0,
    crowdExcite: 0.08,
    resultLine: '',
    frozen: false,
    stats: { shotsHome: 0, shotsAway: 0, onTargetHome: 0, onTargetAway: 0, savesHome: 0, savesAway: 0, tackles: 0 },
  };
  game.controlled = game.players.find((p) => p.team === 'home' && p.role === 'FW' && p.number === 4);
  return game;
}

const game = createGame();
window.__game = game;
window.__testResult = null;
let driver = null;
if (testParam === 'playthrough') {
  driver = createPlaythroughDriver(game);
  window.__driver = driver; // lets a test harness watch the driver's steps
}

function announce(message) {
  status.textContent = message;
}

function spawnConfettiAt(x, y, team) {
  const colors = team === 'home'
    ? ['#2f7fe0', '#cfe6ff', '#ffd94d', '#ffffff']
    : ['#e05a2f', '#ffe0c2', '#ffd94d', '#ffffff'];
  for (let i = 0; i < 130; i++) {
    game.confetti.push({
      x: x + (game.rng() - 0.5) * 90,
      y: y + (game.rng() - 0.5) * 120,
      vx: (game.rng() - 0.5) * 260,
      vy: -game.rng() * 260 - 40,
      color: colors[Math.floor(game.rng() * colors.length)],
      life: 1 + game.rng() * 0.8,
    });
  }
}
game.spawnConfetti = (x, y, team) => spawnConfettiAt(x, y, team);

// Kick off: formations reset, the conceding team restarts with the ball.
function resetKickoff(kickoffTeam) {
  resetPositions(game.players);
  resetBall(game.ball);
  const kicker = game.players.find((p) => p.team === kickoffTeam && p.role === 'FW' && p.number === 4)
    || game.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
  // The kicker stands at the centre spot with the ball at their feet.
  kicker.x = PITCH_CX + (kickoffTeam === 'home' ? -24 : 24);
  kicker.y = PITCH_CY;
  kicker.facing = kickoffTeam === 'home' ? 0 : Math.PI;
  kicker.holdTimer = 0.5;
  game.ball.owner = kicker;
  game.ball.lastTouch = kickoffTeam;
  game.lastShooter = null;
  game.charge = 0;
  game.prevSpace = false;
  game.controlled = kickoffTeam === 'home'
    ? kicker
    : nearestPlayer(game.players, 'home', game.ball.x, game.ball.y);
  game.commentary = pick(game.rng, KICKOFF_LINES);
  game.commentaryTimer = 3.5;
}

function startMatch() {
  game.score.home = 0;
  game.score.away = 0;
  game.clock = MATCH_SECONDS;
  game.timeScale = 1;
  game.stats = { shotsHome: 0, shotsAway: 0, onTargetHome: 0, onTargetAway: 0, savesHome: 0, savesAway: 0, tackles: 0 };
  game.confetti = [];
  game.crowdExcite = 0.15;
  game.resultLine = '';
  resetKickoff('home');
  game.phase = 'playing';
  game.sounds.ensure();
  game.sounds.whistle(2);
  game.sounds.setCrowd(0.09);
  announce('Harbor Lights versus Ember Rovers. Two minutes on the clock.');
}
game.startMatch = startMatch;

function onGoal(scoringTeam) {
  game.score[scoringTeam] += 1;
  game.lastScorer = scoringTeam;
  game.phase = 'goal';
  game.goalTimer = TUNING.goalCelebrate;
  game.crowdExcite = 1;
  const scorer = game.lastShooter;
  const name = scoringTeam === 'home' ? 'Harbor Lights' : 'Ember Rovers';
  const num = scorer ? ` No. ${scorer.number}` : '';
  game.goalScorerLine = `${name}${num} ${pick(game.rng, [
    'finds the far corner — the harbor roars!',
    'smashes it home from the edge of the box!',
    'curls it past the keeper — what a finish!',
  ])}`;
  game.commentary = `GOAL! ${name} score — ${game.score.home}–${game.score.away}.`;
  game.commentaryTimer = 4;
  const goalX = scoringTeam === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  spawnConfettiAt(goalX, PITCH_CY, scoringTeam);
  game.sounds.goalCheer();
  game.sounds.whistle(1);
  game.sounds.setCrowd(0.3);
  announce(`Goal! ${name} score. ${game.score.home}–${game.score.away}.`);
}

function fullTime() {
  game.clock = 0;
  game.phase = 'fulltime';
  game.crowdExcite = 0.12;
  if (game.score.home > game.score.away) {
    game.resultLine = 'Harbor Lights win — the harbor roars!';
  } else if (game.score.home < game.score.away) {
    game.resultLine = 'Ember Rovers take it — Harbor Lights will be back.';
  } else {
    game.resultLine = 'All square after two minutes — honors shared.';
  }
  game.sounds.whistle(3);
  game.sounds.setCrowd(0.12);
  announce(`Full time. Harbor Lights ${game.score.home}, Ember Rovers ${game.score.away}.`);
}

// --- the human side -----------------------------------------------------------

function updateControlled(dt) {
  const p = game.controlled;
  if (!p) return;
  const ball = game.ball;
  const hasBall = ball.owner === p;
  const mv = moveVector(game.input);
  const sprinting = game.input.keys.has('Shift') && (mv.x !== 0 || mv.y !== 0) && !p.tired;
  tickStamina(p, sprinting, dt);

  // Moving: run where the keys point (slower while charging a shot).
  const speed = p.speed * (game.charge > 0 ? 0.45 : 1);
  if (mv.x !== 0 || mv.y !== 0) {
    p.vx += (mv.x * speed - p.vx) * Math.min(1, dt * 10);
    p.vy += (mv.y * speed - p.vy) * Math.min(1, dt * 10);
    p.facing = Math.atan2(mv.y, mv.x);
  } else {
    p.vx *= 0.8;
    p.vy *= 0.8;
  }

  // Pass: X, or a click on the pitch (toward where the mouse points).
  const xPressed = game.input.keys.has('x') && !game.prevX;
  const clickPressed = game.input.clicked && !game.prevClick;
  game.prevX = game.input.keys.has('x');
  game.prevClick = game.input.clicked;
  game.input.clicked = false;
  if (hasBall && (xPressed || clickPressed)) {
    let dirX;
    let dirY;
    if (clickPressed) {
      const dx = game.input.mouseX - p.x;
      const dy = game.input.mouseY - p.y;
      const d = Math.hypot(dx, dy) || 1;
      dirX = dx / d;
      dirY = dy / d;
    } else if (mv.x !== 0 || mv.y !== 0) {
      dirX = mv.x;
      dirY = mv.y;
    } else {
      dirX = Math.cos(p.facing);
      dirY = Math.sin(p.facing);
    }
    if (doPass(game, p, dirX, dirY)) game.charge = 0;
  }

  // Shoot: hold Space to charge, release to shoot. Aim with W (top corner)
  // or S (bottom corner); otherwise the far corner from the ball's side.
  const space = game.input.keys.has(' ');
  if (hasBall && space) {
    game.charge = Math.min(1, game.charge + dt / TUNING.shotChargeTime);
  }
  if (game.prevSpace && !space && hasBall && game.charge > 0.05) {
    let aim = 0.85 * (ball.y < PITCH_CY ? 1 : -1);
    if (game.input.keys.has('w') || game.input.keys.has('ArrowUp')) aim = -0.9;
    if (game.input.keys.has('s') || game.input.keys.has('ArrowDown')) aim = 0.9;
    doShoot(game, p, game.charge, aim);
  }
  if (!space) game.charge = 0;
  game.prevSpace = space;

  // The pass target the next pass would reach, for the on-pitch hint.
  if (hasBall) {
    const dirX = mv.x !== 0 || mv.y !== 0 ? mv.x : Math.cos(p.facing);
    const dirY = mv.x !== 0 || mv.y !== 0 ? mv.y : Math.sin(p.facing);
    game.passTarget = choosePassTarget(game.players, p, dirX, dirY);
  } else {
    game.passTarget = null;
  }
}

// Control jumps to the carrier when we win the ball, and to the teammate
// nearest the ball when defending — with hysteresis so it never flickers.
function autoSwitch() {
  const ball = game.ball;
  if (ball.owner && ball.owner.team === 'home') {
    game.controlled = ball.owner;
    return;
  }
  const nearest = nearestPlayer(
    game.players.filter((p) => p.team === 'home' && p.role !== 'GK'),
    'home', ball.x, ball.y,
  );
  if (!nearest) return;
  if (!game.controlled || game.controlled.team !== 'home') {
    game.controlled = nearest;
    return;
  }
  const dNear = distance(nearest.x, nearest.y, ball.x, ball.y);
  const dCur = distance(game.controlled.x, game.controlled.y, ball.x, ball.y);
  if (nearest !== game.controlled && dNear < dCur - 40) game.controlled = nearest;
}

// --- the frame ------------------------------------------------------------------

function update(dt) {
  // The scripted playthrough drives the keys; it must run in every phase,
  // so it can see the goal celebration and the full-time whistle.
  if (driver) driver.update(dt);
  // Confetti and the crowd live through every phase, even the goal freeze.
  for (let i = game.confetti.length - 1; i >= 0; i--) {
    const c = game.confetti[i];
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 420 * dt;
    c.life -= dt * 0.55;
    if (c.life <= 0) game.confetti.splice(i, 1);
  }
  game.crowdExcite = Math.max(0.08, game.crowdExcite - dt * 0.22);
  game.sounds.setCrowd(0.05 + game.crowdExcite * 0.22);
  if (game.commentaryTimer > 0) game.commentaryTimer -= dt;

  if (game.frozen) return;
  if (game.phase === 'goal') {
    game.goalTimer -= dt;
    if (game.goalTimer <= 0) {
      // The team that conceded kicks off again.
      resetKickoff(game.lastScorer === 'home' ? 'away' : 'home');
      game.phase = 'playing';
    }
    return;
  }
  if (game.phase !== 'playing') return;

  game.clock -= dt * game.timeScale;
  if (game.clock <= 0) {
    fullTime();
    return;
  }

  updateControlled(dt);
  updateAI(game, dt);
  for (const p of game.players) integratePlayer(p, dt);
  separatePlayers(game.players);
  autoSwitch();

  const result = stepBall(game.ball, dt);
  if (result === 'goal-home') onGoal('home');
  else if (result === 'goal-away') onGoal('away');
  else if (result === 'bar') game.sounds.thump(0.2);
  updateTraps(game);
  updateTackles(game, dt);
  updateKeeperSave(game);
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, MAX_FRAME);
  last = now;
  const input = game.input;

  // Title and full-time keys.
  if (input.keys.has('Enter') || input.anyKey) {
    if (game.phase === 'title') {
      input.anyKey = false;
      input.keys.delete('Enter');
      game.sounds.ensure();
      startMatch();
    }
  }
  if (input.keys.has('r') || input.keys.has('R')) {
    if (game.phase === 'fulltime') {
      input.keys.delete('r');
      input.keys.delete('R');
      startMatch();
    }
  }
  if (input.keys.has('m') || input.keys.has('M')) {
    input.keys.delete('m');
    input.keys.delete('M');
    game.sounds.setMuted(!game.sounds.muted);
  }
  // Clicking the title also kicks off.
  if (game.phase === 'title' && input.clicked) {
    input.clicked = false;
    game.sounds.ensure();
    startMatch();
  }

  if (!game.frozen) {
    let acc = dt;
    while (acc >= STEP) {
      update(STEP);
      acc -= STEP;
    }
  }
  drawGame(ctx, game, now);
}

let last = performance.now();

if (shotParam) {
  // A staged scene: pose it, paint it twice, and signal the screenshot tool.
  stageShot(game, shotParam);
  let painted = 0;
  (function paint() {
    drawGame(ctx, game, performance.now());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  })();
} else {
  game.sounds.ensure();
  announce('Harbor Lights Soccer. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}
