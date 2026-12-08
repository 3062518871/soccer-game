// Harbor Lights Soccer — the ball: flight, bounce, goals and saves.
// One job: move the ball and say what happened to it (goal, save, or nothing).
import { PITCH, PITCH_CX, PITCH_CY, GOAL, GOAL_TOP, GOAL_BOTTOM, TUNING } from './config.js';
import { clamp } from './random.js';

export function createBall() {
  return {
    x: PITCH_CX, y: PITCH_CY, z: 0,
    vx: 0, vy: 0, vz: 0,
    owner: null, // the player carrying it, or null while it travels
    lastTouch: null, // 'home' | 'away' | null
    shotBy: null, // team of the last shot, for the keeper's dive
  };
}

export function resetBall(ball) {
  ball.x = PITCH_CX;
  ball.y = PITCH_CY;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = null;
  ball.lastTouch = null;
  ball.shotBy = null;
}

// Kick the ball from (x, y) along `angle` at `speed`, with a rising `lift`.
export function kickBall(ball, angle, speed, lift) {
  ball.owner = null;
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.vz = lift;
}

// A shot rises: the higher the charge, the more the ball climbs off the turf —
// but never so high that a well-struck shot from range clears the crossbar.
export function shootBall(ball, fromX, fromY, angle, power) {
  const speed = TUNING.shotMinSpeed + (TUNING.shotMaxSpeed - TUNING.shotMinSpeed) * power;
  ball.x = fromX + Math.cos(angle) * 18;
  ball.y = fromY + Math.sin(angle) * 18;
  ball.z = 2;
  kickBall(ball, angle, speed, 120 + 140 * power);
}

// Step the free ball one frame. Returns 'goal-home' | 'goal-away' | 'bar' | null:
// 'goal-home' means the ball crossed the right-hand line (Harbor Lights score).
export function stepBall(ball, dt) {
  if (ball.owner) {
    // Carried: the ball rides at the carrier's feet, a step ahead of them.
    const p = ball.owner;
    ball.x = p.x + Math.cos(p.facing) * 17;
    ball.y = p.y + Math.sin(p.facing) * 17;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    return null;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0 || ball.vz > 0) ball.vz -= TUNING.gravity * dt;
  if (ball.z < 0) {
    ball.z = 0;
    ball.vz = 0;
  }

  // Ground friction, heavier than air drag so a rolling ball dies quickly.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 0) {
    const drag = (ball.z > 1 ? TUNING.ballAirDrag : TUNING.ballFriction) * dt;
    const next = Math.max(0, speed - drag);
    ball.vx = (ball.vx / speed) * next;
    ball.vy = (ball.vy / speed) * next;
  }

  const inMouth = ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM;
  const underBar = ball.z < GOAL.bar;

  // Goal lines: only the mouth is open; the rest of the end line is a wall.
  if (ball.x < PITCH.x) {
    if (inMouth && underBar && ball.vx < 0) return 'goal-away';
    if (inMouth && !underBar && ball.vx < 0) {
      ball.x = PITCH.x;
      ball.vx = Math.abs(ball.vx) * 0.45; // off the crossbar
      return 'bar';
    }
    ball.x = PITCH.x;
    ball.vx = Math.abs(ball.vx) * 0.55;
  }
  if (ball.x > PITCH.x + PITCH.w) {
    if (inMouth && underBar && ball.vx > 0) return 'goal-home';
    if (inMouth && !underBar && ball.vx > 0) {
      ball.x = PITCH.x + PITCH.w;
      ball.vx = -Math.abs(ball.vx) * 0.45;
      return 'bar';
    }
    ball.x = PITCH.x + PITCH.w;
    ball.vx = -Math.abs(ball.vx) * 0.55;
  }
  // Touchlines: arcade rules, the ball stays in play and bounces back.
  if (ball.y < PITCH.y) {
    ball.y = PITCH.y;
    ball.vy = Math.abs(ball.vy) * 0.55;
  }
  if (ball.y > PITCH.y + PITCH.h) {
    ball.y = PITCH.y + PITCH.h;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }
  return null;
}

// A goalkeeper within reach parries a shot: the ball spills away from goal.
export function keeperParry(ball, keeper) {
  const awayFromGoal = keeper.team === 'home' ? 1 : -1;
  ball.vx = awayFromGoal * (240 + Math.random() * 120);
  ball.vy = (ball.y - keeper.y) * 4 + (Math.random() - 0.5) * 160;
  ball.vz = 240;
  ball.lastTouch = keeper.team;
}
