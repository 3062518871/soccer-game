// Harbor Lights Soccer — everything the eye sees, drawn on one canvas.
// One job: paint the stands, the pitch, the players, the ball, the scoreboard
// and the overlays, from the game state. No game logic lives here.
import {
  CANVAS_W, CANVAS_H, PITCH, PITCH_CX, PITCH_CY, GOAL, GOAL_TOP, GOAL_BOTTOM,
  TEAMS, TUNING,
} from './config.js';
import { createRng, range, clamp } from './random.js';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

// --- crowd ------------------------------------------------------------------

// A fixed crowd for the stands: dots with home/away colours and a few neutrals.
export function createCrowd(seed) {
  const rng = createRng(seed);
  const dots = [];
  const palette = ['#dfe8f5', '#f5dfe0', '#ffe9b0', '#b0d8ff', '#ffb0a0', '#e8e8e8', '#ffd27f'];
  function band(x0, y0, x1, y1, n) {
    for (let i = 0; i < n; i++) {
      dots.push({
        x: range(rng, x0, x1),
        y: range(rng, y0, y1),
        r: range(rng, 2.2, 3.6),
        color: palette[Math.floor(rng() * palette.length)],
        phase: rng() * Math.PI * 2,
        home: rng() < 0.5,
      });
    }
  }
  band(60, 100, 1220, 138, 260); // top stand
  band(60, 682, 1220, 766, 260); // bottom stand
  band(18, 160, 128, 660, 90); // left stand
  band(1152, 160, 1262, 660, 90); // right stand
  return dots;
}

function drawCrowd(ctx, game, now) {
  const excite = game.crowdExcite;
  for (const d of game.crowd) {
    const bounce = excite > 0.02
      ? -Math.abs(Math.sin(now * 0.012 + d.phase)) * 7 * excite
      : Math.sin(now * 0.002 + d.phase) * 0.8;
    ctx.fillStyle = d.color;
    ctx.globalAlpha = 0.55 + 0.45 * (d.home ? 1 : 0.7);
    ctx.beginPath();
    ctx.arc(d.x, d.y + bounce, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// --- pitch ------------------------------------------------------------------

function drawPitch(ctx) {
  // Mowing stripes.
  const stripes = 10;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3d9b4f' : '#358a45';
    ctx.fillRect(PITCH.x + (PITCH.w / stripes) * i, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);

  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH_CX, PITCH.y);
  ctx.lineTo(PITCH_CX, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_CX, PITCH_CY, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(PITCH_CX, PITCH_CY, 4, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes, six-yard boxes, spots and arcs, both ends.
  for (const side of [1, -1]) {
    const edge = side === 1 ? PITCH.x + PITCH.w : PITCH.x;
    const boxW = 150;
    const boxH = 300;
    const sixW = 62;
    const sixH = 180;
    ctx.strokeRect(
      side === 1 ? edge - boxW : edge, PITCH_CY - boxH / 2, boxW, boxH,
    );
    ctx.strokeRect(
      side === 1 ? edge - sixW : edge, PITCH_CY - sixH / 2, sixW, sixH,
    );
    ctx.beginPath();
    ctx.arc(side === 1 ? edge - 104 : edge + 104, PITCH_CY, 4, 0, Math.PI * 2);
    ctx.fill();
    // The D: arc outside the box around the penalty spot.
    ctx.beginPath();
    ctx.arc(
      side === 1 ? edge - 104 : edge + 104, PITCH_CY, 62,
      side === 1 ? Math.PI * 0.62 : -Math.PI * 0.38,
      side === 1 ? Math.PI * 1.38 : Math.PI * 0.38,
    );
    ctx.stroke();
  }

  // Corner arcs.
  for (const [cx, cy, a0] of [
    [PITCH.x, PITCH.y, 0],
    [PITCH.x + PITCH.w, PITCH.y, Math.PI / 2],
    [PITCH.x + PITCH.w, PITCH.y + PITCH.h, Math.PI],
    [PITCH.x, PITCH.y + PITCH.h, -Math.PI / 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
}

function drawGoals(ctx) {
  for (const side of [1, -1]) {
    const edge = side === 1 ? PITCH.x + PITCH.w : PITCH.x;
    const x0 = side === 1 ? edge : edge - GOAL.depth;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(x0, GOAL_TOP, GOAL.depth, GOAL_BOTTOM - GOAL_TOP);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    for (let gx = x0 + 8; gx < x0 + GOAL.depth; gx += 8) {
      ctx.beginPath();
      ctx.moveTo(gx, GOAL_TOP);
      ctx.lineTo(gx, GOAL_BOTTOM);
      ctx.stroke();
    }
    for (let gy = GOAL_TOP + 10; gy < GOAL_BOTTOM; gy += 10) {
      ctx.beginPath();
      ctx.moveTo(x0, gy);
      ctx.lineTo(x0 + GOAL.depth, gy);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(edge - 3, GOAL_TOP - 4, 6, 8);
    ctx.fillRect(edge - 3, GOAL_BOTTOM - 4, 6, 8);
    ctx.fillRect(edge - 3, GOAL_TOP - 4, 6, GOAL_BOTTOM - GOAL_TOP + 8);
  }
}

// --- players and ball -------------------------------------------------------

function drawPlayer(ctx, game, p) {
  const team = TEAMS[p.team];
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 12, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body: kit colour with a trim ring, number on the shirt.
  ctx.fillStyle = team.color;
  ctx.beginPath();
  ctx.arc(p.x, p.y, TUNING.playerRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Facing tick: a little nose showing which way the player runs.
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x + Math.cos(p.facing) * 13, p.y + Math.sin(p.facing) * 13);
  ctx.stroke();
  // Number.
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 11px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), p.x, p.y + 0.5);
  // Goalkeeper gloves: yellow ring.
  if (p.role === 'GK') {
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, TUNING.playerRadius + 3.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Controlled player: white ring, stamina bar and charge bar.
  if (p === game.controlled) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, TUNING.playerRadius + 6, 0, Math.PI * 2);
    ctx.stroke();
    // Stamina bar under the feet.
    const bw = 34;
    const bx = p.x - bw / 2;
    const by = p.y + 22;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(bx - 1, by - 1, bw + 2, 7);
    ctx.fillStyle = p.tired ? '#ff5a4d' : p.stamina < 45 ? '#ffc94d' : '#5ee07a';
    ctx.fillRect(bx, by, bw * (p.stamina / 100), 5);
    // Shot charge bar above the head.
    if (game.charge > 0.02) {
      const cw = 40;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(p.x - cw / 2 - 1, p.y - 34, cw + 2, 8);
      ctx.fillStyle = game.charge > 0.75 ? '#ff5a4d' : '#ffd94d';
      ctx.fillRect(p.x - cw / 2, p.y - 33, cw * game.charge, 6);
    }
    // Pass target: a ring on the teammate the next pass would reach.
    if (game.passTarget && game.ball.owner === p) {
      const t = game.passTarget;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(t.x, t.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(t.x, t.y, TUNING.playerRadius + 5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawBall(ctx, game) {
  const ball = game.ball;
  const speed = Math.hypot(ball.vx, ball.vy);
  // Motion trail when it travels.
  if (speed > 260 && !ball.owner) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ball.x - (ball.vx / speed) * 26, ball.y - (ball.vy / speed) * 26);
    ctx.lineTo(ball.x, ball.y);
    ctx.stroke();
  }
  // Shadow stays on the turf; the ball lifts off it by its height.
  const lift = ball.z;
  const scale = 1 + lift / 220;
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 7, 9 * (1 + lift / 400), 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = ball.y - lift;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, by, TUNING.ballRadius * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Pentagons: a dark centre spot and dots so the ball reads at speed.
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(ball.x, by, 3.2 * scale, 0, Math.PI * 2);
  ctx.fill();
  for (const [dx, dy] of [[-6, -4], [6, -4], [0, 6], [-6, 3], [6, 3]]) {
    ctx.beginPath();
    ctx.arc(ball.x + dx * scale, by + dy * scale, 1.6 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawConfetti(ctx, game) {
  for (const c of game.confetti) {
    ctx.globalAlpha = clamp(c.life, 0, 1);
    ctx.fillStyle = c.color;
    ctx.fillRect(c.x - 3, c.y - 2, 6, 4);
  }
  ctx.globalAlpha = 1;
}

// --- scoreboard and text ----------------------------------------------------

export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function drawScoreboard(ctx, game) {
  const cx = CANVAS_W / 2;
  const w = 420;
  const h = 56;
  const x = cx - w / 2;
  const y = 26;
  ctx.fillStyle = 'rgba(10,16,24,0.88)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textBaseline = 'middle';
  // Home side.
  ctx.textAlign = 'right';
  ctx.fillStyle = TEAMS.home.color;
  ctx.fillRect(x + 14, y + 14, 10, 28);
  ctx.fillStyle = '#fff';
  ctx.font = `bold 21px ${FONT}`;
  ctx.fillText('HAR', x + 96, y + h / 2 + 1);
  ctx.font = `bold 30px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(String(game.score.home), x + 132, y + h / 2 + 1);
  // Clock in the middle.
  ctx.font = `bold 22px ${FONT}`;
  ctx.fillStyle = game.clock <= 10 && game.phase === 'playing' ? '#ff6b5e' : '#ffd94d';
  ctx.fillText(formatClock(game.clock), cx, y + h / 2 + 1);
  ctx.font = `11px ${FONT}`;
  ctx.fillStyle = '#9fb2c8';
  ctx.fillText(game.phase === 'fulltime' ? 'FULL TIME' : '2-MIN MATCH', cx, y + h - 12);
  // Away side.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = `bold 30px ${FONT}`;
  ctx.fillText(String(game.score.away), x + w - 132, y + h / 2 + 1);
  ctx.textAlign = 'left';
  ctx.font = `bold 21px ${FONT}`;
  ctx.fillText('EMB', x + w - 96, y + h / 2 + 1);
  ctx.fillStyle = TEAMS.away.color;
  ctx.fillRect(x + w - 24, y + 14, 10, 28);
  // Full team names under the board.
  ctx.textAlign = 'center';
  ctx.font = `12px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('Harbor Lights  vs  Ember Rovers', cx, y + h + 16);
}

function drawBanner(ctx, game, now) {
  if (game.phase !== 'goal') return;
  const t = game.goalTimer; // counts down from goalCelebrate
  const age = TUNING.goalCelebrate - t;
  const pop = age < 0.18 ? age / 0.18 : 1;
  const cx = CANVAS_W / 2;
  const cy = 300;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(pop, pop);
  ctx.rotate(Math.sin(now * 0.004) * 0.02);
  ctx.font = `900 92px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.strokeText('GOAL!', 0, 0);
  ctx.fillStyle = '#ffd94d';
  ctx.fillText('GOAL!', 0, 0);
  ctx.restore();
  ctx.font = `bold 22px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.fillText(game.goalScorerLine, cx, cy + 68);
}

function drawCommentary(ctx, game) {
  if (!game.commentary || game.commentaryTimer <= 0) return;
  const text = game.commentary;
  ctx.font = `15px ${FONT}`;
  const w = Math.min(860, ctx.measureText(text).width + 36);
  const x = (CANVAS_W - w) / 2;
  const y = CANVAS_H - 100; // above the controls hint, inside the bottom stand
  ctx.fillStyle = 'rgba(10,16,24,0.82)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, 28, 14);
  ctx.fill();
  ctx.fillStyle = '#e8eef5';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, CANVAS_W / 2, y + 15);
}

function drawControlsHint(ctx) {
  ctx.font = `12px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('WASD / arrows — move    X or click — pass    hold Space — shoot    Shift — sprint    M — mute', 24, CANVAS_H - 14);
}

// --- overlays -----------------------------------------------------------------

function drawTitle(ctx, game, now) {
  ctx.fillStyle = 'rgba(8,20,12,0.72)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  const cx = CANVAS_W / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Badge: a ball above the title.
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(cx, 168, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(cx, 168, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = `900 76px ${FONT}`;
  ctx.fillStyle = '#ffd94d';
  ctx.fillText('HARBOR LIGHTS', cx, 258);
  ctx.font = `900 44px ${FONT}`;
  ctx.fillStyle = '#fff';
  ctx.fillText('POCKET SOCCER', cx, 316);
  ctx.font = `19px ${FONT}`;
  ctx.fillStyle = '#cfe6ff';
  ctx.fillText('Harbor Lights  vs  Ember Rovers  —  a two-minute match under the lights', cx, 362);
  const lines = [
    ['Move', 'WASD or arrow keys'],
    ['Pass', 'X, or click a spot on the pitch'],
    ['Shoot', 'hold Space to charge, release to shoot — aim with W/S'],
    ['Sprint', 'Shift (drains stamina, watch the green bar)'],
    ['Switch', 'control jumps to the teammate nearest the ball'],
  ];
  ctx.font = `16px ${FONT}`;
  let y = 420;
  for (const [key, desc] of lines) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd94d';
    ctx.fillText(key, cx - 90, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#eef3f8';
    ctx.fillText(desc, cx - 70, y);
    y += 30;
  }
  const blink = Math.sin(now * 0.005) > -0.2;
  if (blink) {
    ctx.font = `bold 24px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.fillText('Press Enter or click to kick off', cx, 612);
  }
  ctx.font = `13px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillText('Arcade rules: no throw-ins, the ball stays in play. First to the final whistle wins.', cx, 660);
}

function drawFullTime(ctx, game) {
  ctx.fillStyle = 'rgba(8,16,24,0.66)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  const cx = CANVAS_W / 2;
  const w = 560;
  const h = 380;
  const x = cx - w / 2;
  const y = 190;
  ctx.fillStyle = 'rgba(12,20,30,0.96)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 44px ${FONT}`;
  ctx.fillStyle = '#ffd94d';
  ctx.fillText('FULL TIME', cx, y + 52);
  ctx.font = `bold 30px ${FONT}`;
  ctx.fillStyle = '#fff';
  ctx.fillText(`Harbor Lights ${game.score.home} – ${game.score.away} Ember Rovers`, cx, y + 112);
  ctx.font = `20px ${FONT}`;
  ctx.fillStyle = game.score.home > game.score.away ? '#5ee07a' : game.score.home < game.score.away ? '#ff6b5e' : '#cfe6ff';
  ctx.fillText(game.resultLine, cx, y + 150);
  const rows = [
    ['Shots', game.stats.shotsHome, game.stats.shotsAway],
    ['Shots on target', game.stats.onTargetHome, game.stats.onTargetAway],
    ['Saves', game.stats.savesHome, game.stats.savesAway],
    ['Goals', game.score.home, game.score.away],
  ];
  ctx.font = `16px ${FONT}`;
  let ry = y + 200;
  ctx.fillStyle = '#9fb2c8';
  ctx.fillText('HAR', cx - 130, ry - 24);
  ctx.fillText('EMB', cx + 130, ry - 24);
  for (const [label, home, away] of rows) {
    ctx.fillStyle = '#eef3f8';
    ctx.fillText(label, cx, ry);
    ctx.fillStyle = '#fff';
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillText(String(home), cx - 130, ry);
    ctx.fillText(String(away), cx + 130, ry);
    ctx.font = `16px ${FONT}`;
    ry += 28;
  }
  ctx.font = `bold 19px ${FONT}`;
  ctx.fillStyle = '#fff';
  const blink = Math.sin(performance.now() * 0.005) > -0.2;
  if (blink) ctx.fillText('Press R to play again', cx, y + h - 34);
}

// --- main entry -----------------------------------------------------------------

export function drawGame(ctx, game, now) {
  // Stands.
  ctx.fillStyle = '#1c2733';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  // Stand tiers: darker bands above and below the pitch.
  ctx.fillStyle = '#232f3d';
  ctx.fillRect(0, 92, CANVAS_W, 52);
  ctx.fillRect(0, 676, CANVAS_W, 92);
  drawCrowd(ctx, game, now);
  // Floodlight glow at the corners.
  ctx.fillStyle = 'rgba(255,240,180,0.05)';
  ctx.beginPath();
  ctx.arc(150, 150, 260, 0, Math.PI * 2);
  ctx.arc(1130, 150, 260, 0, Math.PI * 2);
  ctx.fill();

  drawPitch(ctx);
  drawGoals(ctx);

  // Players, furthest up the pitch first so nearer ones overlap.
  const sorted = [...game.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, game, p);
  drawConfetti(ctx, game);
  drawBall(ctx, game); // the ball reads on top of the confetti
  drawScoreboard(ctx, game);
  drawBanner(ctx, game, now);
  drawCommentary(ctx, game);
  drawControlsHint(ctx);

  if (game.phase === 'title') drawTitle(ctx, game, now);
  if (game.phase === 'fulltime') drawFullTime(ctx, game);
}
