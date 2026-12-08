// Harbor Lights Soccer — staged screenshot scenes and the scripted playthrough.
// One job: put the real game into a photogenic state (?shot=...) or drive it with
// synthetic keys (?test=playthrough) so a headless browser can prove a goal can be
// scored and a match can end. Every scene is the real state, posed, then frozen.
import { PITCH, PITCH_CX, PITCH_CY, GOAL_TOP, GOAL_BOTTOM, TUNING } from './config.js';
import { pick } from './random.js';
import { nearestPlayer, choosePassTarget } from './players.js';

const GOAL_LINES = [
  'finds the far corner — the harbor roars!',
  'smashes it home from the edge of the box!',
  'curls it past the keeper — what a finish!',
];

function setScore(game, home, away, clock) {
  game.score.home = home;
  game.score.away = away;
  game.clock = clock;
}

function freeze(game) {
  game.frozen = true;
  game.phase = game.phase; // keep the staged phase; the loop only renders
}

// Each scene poses the match mid-flow: real positions, a real scoreboard and clock.
export function stageShot(game, name) {
  game.startMatch();
  game.frozen = true;
  if (name === 'goal') {
    setScore(game, 2, 0, 48);
    game.phase = 'goal';
    game.goalTimer = 1.5;
    game.crowdExcite = 1;
    game.goalScorerLine = 'Harbor Lights No. 4 finds the far corner — the harbor roars!';
    game.commentary = 'GOAL! Harbor Lights double their lead with twelve minutes of the half left.';
    game.commentaryTimer = 99;
    // The ball is in the net, the scorer is following through, the keeper is beaten.
    game.ball.owner = null;
    game.ball.x = PITCH.x + PITCH.w + 22;
    game.ball.y = 400;
    game.ball.z = 6;
    game.ball.vx = 0;
    game.ball.vy = 0;
    game.ball.vz = 0;
    const scorer = game.players.find((p) => p.team === 'home' && p.role === 'FW' && p.number === 4);
    if (scorer) {
      scorer.x = PITCH.x + PITCH.w - 120;
      scorer.y = 392;
      scorer.facing = 0;
      scorer.kickFlash = 0.2;
      game.lastShooter = scorer;
    }
    const keeper = game.players.find((p) => p.team === 'away' && p.role === 'GK');
    if (keeper) {
      keeper.y = 470;
      keeper.diveTimer = 0.4;
      keeper.diveDir = 1;
    }
    game.spawnConfetti(PITCH.x + PITCH.w - 10, 400, 'home');
    return;
  }
  if (name === 'play') {
    setScore(game, 1, 0, 97);
    game.phase = 'playing';
    game.crowdExcite = 0.55;
    game.commentary = 'Harbor Lights break — the shot is away, the keeper dives!';
    game.commentaryTimer = 99;
    // A rising shot, mid-flight, the keeper already diving for the corner.
    game.ball.owner = null;
    game.ball.x = 985;
    game.ball.y = 392;
    game.ball.z = 36;
    game.ball.vx = 720;
    game.ball.vy = -46;
    game.ball.vz = 120;
    game.ball.shotBy = 'home';
    const shooter = game.players.find((p) => p.team === 'home' && p.role === 'FW' && p.number === 4);
    if (shooter) {
      shooter.x = 928;
      shooter.y = 408;
      shooter.facing = 0.1;
      shooter.kickFlash = 0.2;
      game.lastShooter = shooter;
    }
    const keeper = game.players.find((p) => p.team === 'away' && p.role === 'GK');
    if (keeper) {
      keeper.y = 372;
      keeper.diveTimer = 0.4;
      keeper.diveDir = -1;
    }
    const chaser = game.players.find((p) => p.team === 'away' && p.role === 'DF' && p.number === 2);
    if (chaser) {
      chaser.x = 900;
      chaser.y = 470;
    }
    return;
  }
  if (name === 'fulltime') {
    setScore(game, 2, 1, 0);
    game.phase = 'fulltime';
    game.stats.shotsHome = 9;
    game.stats.shotsAway = 6;
    game.stats.onTargetHome = 5;
    game.stats.onTargetAway = 3;
    game.stats.savesHome = 2;
    game.stats.savesAway = 3;
    game.resultLine = 'Harbor Lights win — the harbor roars!';
    game.commentary = '';
    game.commentaryTimer = 0;
    return;
  }
  // Default ('kickoff'): the cover — mid-match, a pass travelling, both teams spread.
  setScore(game, 1, 0, 72);
  game.phase = 'playing';
  game.crowdExcite = 0.25;
  game.commentary = 'Harbor Lights lead 1–0 — can they hold on to it?';
  game.commentaryTimer = 99;
  game.ball.owner = null;
  game.ball.x = 700;
  game.ball.y = 382;
  game.ball.z = 0;
  game.ball.vx = 300;
  game.ball.vy = 55;
  game.ball.vz = 0;
  game.ball.lastTouch = 'home';
  const receiver = game.players.find((p) => p.team === 'home' && p.role === 'FW' && p.number === 5);
  if (receiver) {
    receiver.x = 800;
    receiver.y = 400;
  }
  const presser = game.players.find((p) => p.team === 'away' && p.role === 'DF' && p.number === 3);
  if (presser) {
    presser.x = 815;
    presser.y = 295;
  }
  const carrier = game.players.find((p) => p.team === 'home' && p.role === 'FW' && p.number === 4);
  if (carrier) {
    carrier.x = 640;
    carrier.y = 368;
    carrier.facing = 0.2;
    game.controlled = carrier;
  }
  freeze(game);
}

// --- scripted playthrough -----------------------------------------------------

// Drives the real game with synthetic keys: chase the ball, dribble at goal,
// charge a shot, and fast-forward the clock once a goal is scored. The game
// itself decides tackles, saves and goals; the driver only presses keys.
export function createPlaythroughDriver(game) {
  const input = game.input;
  const driver = {
    step: 'start',
    attempts: 0,
    chargeTime: 0,
    waitTimer: 0,
    chaseTimer: 0,
    passSent: false,
    sideStep: 0, // seconds left of a sidestep around a blocking defender
    sideDir: 1,
    scored: false,
    startedAt: performance.now(),
    done: false,
  };

  function pressMove(tx, ty, sprint) {
    const c = game.controlled;
    input.keys.delete('w');
    input.keys.delete('a');
    input.keys.delete('s');
    input.keys.delete('d');
    input.keys.delete('Shift');
    if (!c) return;
    if (tx - c.x > 12) input.keys.add('d');
    else if (tx - c.x < -12) input.keys.add('a');
    if (ty - c.y > 12) input.keys.add('s');
    else if (ty - c.y < -12) input.keys.add('w');
    if (sprint) input.keys.add('Shift');
  }

  function fail(reason) {
    if (driver.done) return;
    driver.done = true;
    window.__testResult = {
      scored: driver.scored,
      fullTime: game.phase === 'fulltime',
      score: { ...game.score },
      shots: game.stats.shotsHome,
      attempts: driver.attempts,
      durationMs: Math.round(performance.now() - driver.startedAt),
      error: reason,
    };
  }

  function finish() {
    if (driver.done) return;
    driver.done = true;
    window.__testResult = {
      scored: driver.scored,
      fullTime: game.phase === 'fulltime',
      won: game.score.home > game.score.away,
      score: { ...game.score },
      shots: game.stats.shotsHome,
      onTarget: game.stats.onTargetHome,
      attempts: driver.attempts,
      durationMs: Math.round(performance.now() - driver.startedAt),
      error: null,
    };
  }

  driver.update = function update(dt) {
    if (driver.done) return;
    if (performance.now() - driver.startedAt > 120000) {
      fail(`timed out in step ${driver.step}`);
      return;
    }
    const ball = game.ball;
    if (driver.step === 'start') {
      game.startMatch();
      driver.step = 'chase';
      driver.chaseTimer = 0;
      return;
    }
    if (driver.step === 'chase') {
      driver.chaseTimer += dt;
      if (ball.owner && ball.owner.team === 'home') {
        driver.step = 'attack';
        return;
      }
      if (driver.chaseTimer > 14) {
        driver.attempts += 1;
        if (driver.attempts > 8) {
          fail('could not win the ball after 8 chases');
          return;
        }
        driver.chaseTimer = 0;
      }
      // Chase where the ball will be, not where it is.
      const c = game.controlled;
      const chaseLead = c
        ? Math.min(0.6, Math.hypot(ball.x - c.x, ball.y - c.y) / TUNING.sprintSpeed)
        : 0;
      pressMove(ball.x + ball.vx * chaseLead, ball.y + ball.vy * chaseLead, true);
      return;
    }
    if (driver.step === 'attack') {
      const carrier = ball.owner;
      if (!carrier || carrier.team !== 'home') {
        driver.attempts += 1;
        driver.step = 'chase';
        driver.chaseTimer = 0;
        return;
      }
      // A pass that was just sent: let go of X, then chase the receiver.
      if (driver.passSent) {
        input.keys.delete('x');
        driver.passSent = false;
        driver.step = 'chase';
        driver.chaseTimer = 0;
        return;
      }
      // Run at the box, low and to the far side of the goal.
      const targetX = PITCH.x + PITCH.w - 190;
      const targetY = carrier.y < PITCH_CY ? 470 : 350;
      const distGoal = Math.hypot(PITCH.x + PITCH.w - carrier.x, PITCH_CY - carrier.y);
      if (distGoal < 250) {
        input.keys.delete('w');
        input.keys.delete('a');
        input.keys.delete('s');
        input.keys.delete('d');
        input.keys.delete('Shift');
        driver.step = 'charge';
        driver.chargeTime = 0;
        return;
      }
      // Pressed by a defender with a teammate open ahead: pass out of it.
      const nearestFoe = nearestPlayer(game.players, 'away', carrier.x, carrier.y);
      const foeDist = nearestFoe
        ? Math.hypot(nearestFoe.x - carrier.x, nearestFoe.y - carrier.y)
        : Infinity;
      if (driver.sideStep > 0) {
        // Sidestepping around a defender who got goal-side of the carrier.
        driver.sideStep -= dt;
        pressMove(carrier.x + 90, carrier.y + driver.sideDir * 150, true);
        return;
      }
      if (foeDist < 58) {
        const dirX = targetX - carrier.x;
        const dirY = targetY - carrier.y;
        const d = Math.hypot(dirX, dirY) || 1;
        if (choosePassTarget(game.players, carrier, dirX / d, dirY / d)) {
          pressMove(targetX, targetY, true);
          input.keys.add('x');
          driver.passSent = true;
          return;
        }
        // No pass on: cut sideways around the defender instead of running in.
        driver.sideStep = 0.45;
        driver.sideDir = carrier.y < nearestFoe.y ? -1 : 1;
        pressMove(carrier.x + 90, carrier.y + driver.sideDir * 150, true);
        return;
      }
      pressMove(targetX, targetY, true);
      return;
    }
    if (driver.step === 'charge') {
      const carrier = ball.owner;
      if (!carrier || carrier.team !== 'home') {
        input.keys.delete(' ');
        driver.attempts += 1;
        driver.step = 'chase';
        driver.chaseTimer = 0;
        return;
      }
      // Keep edging toward goal while the shot charges. A half-second charge
      // is a snapshot: quick enough to beat a tackle, hard enough from a wide
      // position to beat the keeper to the far corner.
      pressMove(PITCH.x + PITCH.w - 60, carrier.y < PITCH_CY ? 470 : 350, false);
      input.keys.add(' ');
      driver.chargeTime += dt;
      if (driver.chargeTime > 0.5) {
        input.keys.delete(' ');
        driver.step = 'watch';
        driver.waitTimer = 0;
      }
      return;
    }
    if (driver.step === 'watch') {
      driver.waitTimer += dt;
      if (game.phase === 'goal' && game.score.home > 0) {
        driver.scored = true;
        driver.step = 'finish';
        game.clock = 5; // fast-forward: the match ends seconds later
        game.timeScale = 10;
        return;
      }
      if (driver.waitTimer > 3) {
        driver.attempts += 1;
        if (driver.attempts > 8) {
          fail('shot never became a goal after 8 attempts');
          return;
        }
        driver.step = 'chase';
        driver.chaseTimer = 0;
      }
      return;
    }
    if (driver.step === 'finish') {
      if (game.phase === 'fulltime') finish();
    }
  };

  return driver;
}
