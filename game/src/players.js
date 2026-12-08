// Harbor Lights Soccer — the players: who they are, how they move, how they think.
// One job: build the two teams and run their movement, stamina, tackling and AI.
// The human side is driven by the main loop; this file drives everyone else.
import { PITCH, PITCH_CX, PITCH_CY, GOAL_TOP, GOAL_BOTTOM, FORMATIONS, TUNING } from './config.js';
import { clamp, distance, angleTo } from './random.js';
import { kickBall, shootBall } from './physics.js';

let nextNumber = 1;

export function makePlayer(team, role, x, y, number) {
  return {
    team, role, number,
    x, y, vx: 0, vy: 0,
    homeX: x, homeY: y,
    facing: team === 'home' ? 0 : Math.PI, // home faces right, away faces left
    speed: TUNING.runSpeed,
    stamina: 100,
    sprinting: false,
    tired: false,
    tackleTimer: 0, // how long this player has pressed the carrier
    holdTimer: 0, // seconds a carrier settles with the ball before passing/shooting
    aiCooldown: 0, // small pause between AI decisions
    diveTimer: 0, // goalkeeper dive: seconds left in the dive
    diveDir: 0,
    kickFlash: 0, // frames of follow-through after a kick
  };
}

export function createTeams() {
  const players = [];
  for (const team of ['home', 'away']) {
    FORMATIONS[team].forEach((spot, i) => {
      players.push(makePlayer(team, spot.role, spot.x, spot.y, i + 1));
    });
  }
  return players;
}

export function resetPositions(players) {
  for (const p of players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.facing = p.team === 'home' ? 0 : Math.PI;
    p.stamina = 100;
    p.tired = false;
    p.tackleTimer = 0;
    p.diveTimer = 0;
    p.kickFlash = 0;
  }
}

export function teamPlayers(players, team) {
  return players.filter((p) => p.team === team);
}

export function nearestPlayer(players, team, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.team !== team) continue;
    const d = distance(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

// --- movement ---------------------------------------------------------------

// Steer a player toward a target point at up to `speed`, with soft acceleration.
export function steerPlayer(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) {
    p.vx *= 0.8;
    p.vy *= 0.8;
    return;
  }
  const want = speed;
  p.vx += ((dx / d) * want - p.vx) * Math.min(1, dt * 10);
  p.vy += ((dy / d) * want - p.vy) * Math.min(1, dt * 10);
  p.facing = Math.atan2(p.vy, p.vx);
}

export function integratePlayer(p, dt) {
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  // Players stay on the pitch (goalkeepers may step a little past the line).
  const margin = p.role === 'GK' ? 26 : 6;
  p.x = clamp(p.x, PITCH.x - margin, PITCH.x + PITCH.w + margin);
  p.y = clamp(p.y, PITCH.y + 4, PITCH.y + PITCH.h - 4);
  if (p.kickFlash > 0) p.kickFlash -= dt;
}

// Keep bodies apart so players never stand inside each other.
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = TUNING.playerRadius * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

// --- stamina ----------------------------------------------------------------

export function tickStamina(p, sprinting, dt) {
  p.sprinting = sprinting;
  if (sprinting && p.stamina > 0) {
    p.stamina = Math.max(0, p.stamina - TUNING.staminaDrain * dt);
  } else {
    p.stamina = Math.min(100, p.stamina + TUNING.staminaRegen * dt);
  }
  p.tired = p.stamina < TUNING.staminaTired;
  p.speed = p.tired
    ? TUNING.tiredSpeed
    : sprinting
      ? TUNING.sprintSpeed
      : TUNING.runSpeed;
}

// --- passing and shooting ---------------------------------------------------

// The best teammate to pass to: aligned with the pass direction, ahead of the
// carrier, and with space around them. Returns null when nobody is open.
export function choosePassTarget(players, carrier, dirX, dirY) {
  let best = null;
  let bestScore = -Infinity;
  for (const p of players) {
    if (p.team !== carrier.team || p === carrier) continue;
    const dx = p.x - carrier.x;
    const dy = p.y - carrier.y;
    const d = Math.hypot(dx, dy);
    if (d < 30 || d > 520) continue;
    const align = (dx * dirX + dy * dirY) / d; // 1 = straight where aimed
    const forward = carrier.team === 'home' ? dx / d : -dx / d;
    const nearestFoe = nearestPlayer(players, carrier.team === 'home' ? 'away' : 'home', p.x, p.y);
    const space = nearestFoe ? distance(p.x, p.y, nearestFoe.x, nearestFoe.y) : 200;
    const score = align * 2 + forward * 0.8 + Math.min(space, 200) / 200 - d / 800;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return bestScore > -0.4 ? best : null;
}

export function doPass(game, carrier, dirX, dirY) {
  const target = choosePassTarget(game.players, carrier, dirX, dirY);
  if (!target) return false;
  const ball = game.ball;
  const lead = 0.25;
  const tx = target.x + target.vx * lead;
  const ty = target.y + target.vy * lead;
  const angle = angleTo(ball.x, ball.y, tx, ty);
  ball.lastTouch = carrier.team;
  ball.shotBy = null;
  kickBall(ball, angle, TUNING.passSpeed, 0);
  carrier.kickFlash = 0.18;
  game.sounds.tick();
  return true;
}

// Shoot at the opposing goal. `aim` is -1 (low post) to 1 (high post);
// a charged shot aimed at a corner beats the keeper more often.
export function doShoot(game, shooter, power, aim) {
  const ball = game.ball;
  const attack = shooter.team === 'home' ? 1 : -1;
  const goalX = attack === 1 ? PITCH.x + PITCH.w : PITCH.x;
  const post = aim >= 0 ? GOAL_BOTTOM - 16 : GOAL_TOP + 16;
  const targetY = PITCH_CY + (post - PITCH_CY) * Math.abs(aim);
  const angle = angleTo(ball.x, ball.y, goalX, targetY);
  ball.lastTouch = shooter.team;
  ball.shotBy = shooter.team;
  game.lastShooter = shooter;
  shootBall(ball, shooter.x, shooter.y, angle, power);
  shooter.kickFlash = 0.22;
  game.sounds.thump(0.4 + 0.6 * power);
  game.stats[shooter.team === 'home' ? 'shotsHome' : 'shotsAway'] += 1;
  if (targetY > GOAL_TOP && targetY < GOAL_BOTTOM) {
    game.stats[shooter.team === 'home' ? 'onTargetHome' : 'onTargetAway'] += 1;
  }
  return true;
}

// --- tackling ---------------------------------------------------------------

// An opponent pressed against the carrier for tackleTime wins the ball loose.
export function updateTackles(game, dt) {
  const ball = game.ball;
  if (!ball.owner) return;
  const carrier = ball.owner;
  const foes = teamPlayers(game.players, carrier.team === 'home' ? 'away' : 'home');
  // A tackle only counts from the front or the side: a defender glued to the
  // carrier's back is chasing, not tackling — and in real soccer that is a foul.
  // This also stops a defender sitting on the carrier's shoulder (kept there by
  // body separation) from winning the ball just by standing there.
  const fx = Math.cos(carrier.facing);
  const fy = Math.sin(carrier.facing);
  for (const foe of foes) {
    const dx = foe.x - carrier.x;
    const dy = foe.y - carrier.y;
    const d = Math.hypot(dx, dy);
    const behind = d > 0.01 && (dx * fx + dy * fy) / d < -0.3;
    if (d < TUNING.playerRadius + TUNING.tackleRadius && !behind) {
      foe.tackleTimer += dt;
      if (foe.tackleTimer >= TUNING.tackleTime) {
        foe.tackleTimer = 0;
        game.stats.tackles += 1;
        ball.owner = null;
        const angle = Math.atan2(ball.y - foe.y, ball.x - foe.x) + (game.rng() - 0.5) * 1.2;
        ball.vx = Math.cos(angle) * 170;
        ball.vy = Math.sin(angle) * 170;
        ball.vz = 60;
        ball.lastTouch = foe.team;
        game.commentary = `${foe.team === 'home' ? 'Harbor Lights' : 'Ember Rovers'} win it back with a crunching tackle.`;
        game.commentaryTimer = 3;
        return;
      }
    } else {
      foe.tackleTimer = Math.max(0, foe.tackleTimer - dt * 2);
    }
  }
}

// --- trapping ---------------------------------------------------------------

// A slow ball rolling into a player is trapped: they take possession.
export function updateTraps(game) {
  const ball = game.ball;
  if (ball.owner) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > TUNING.trapMaxSpeed || ball.z > 30) return;
  for (const p of game.players) {
    if (distance(p.x, p.y, ball.x, ball.y) < TUNING.playerRadius + TUNING.trapRadius) {
      ball.owner = p;
      ball.lastTouch = p.team;
      ball.shotBy = null;
      p.holdTimer = 0.5; // settle with the ball before the next decision
      p.facing = Math.atan2(ball.vy, ball.vx) || p.facing;
      return;
    }
  }
}

// --- goalkeeper ---------------------------------------------------------------

// The keeper tracks the ball along his line and dives at a shot after a beat.
export function updateKeeper(game, keeper, dt) {
  const ball = game.ball;
  const lineX = keeper.team === 'home' ? PITCH.x + 16 : PITCH.x + PITCH.w - 16;
  const attack = keeper.team === 'home' ? -1 : 1; // direction shots come from
  const ballComing = ball.shotBy && ball.shotBy !== keeper.team;
  const closing = ballComing && Math.sign(ball.vx) === attack;
  const distToGoal = Math.abs(ball.x - lineX);

  if (keeper.diveTimer > 0) {
    keeper.diveTimer -= dt;
    keeper.y += keeper.diveDir * TUNING.keeperDiveSpeed * dt;
    keeper.y = clamp(keeper.y, GOAL_TOP - 20, GOAL_BOTTOM + 20);
    return;
  }

  if (closing && distToGoal < 340) {
    keeper.aiCooldown += dt;
    if (keeper.aiCooldown > TUNING.keeperReaction) {
      // Dive at where the ball will cross the line — but he reads it late and
      // cannot cover the whole mouth: a shot to the far corner, away from the
      // side he was tracking, beats him. A shot hit straight at him is his.
      const timeToLine = distToGoal / Math.max(1, Math.abs(ball.vx));
      const crossY = ball.y + ball.vy * timeToLine;
      keeper.diveDir = Math.sign(crossY - keeper.y) || 1;
      keeper.diveTimer = 0.45;
      keeper.aiCooldown = 0;
    }
    return;
  }

  keeper.aiCooldown = 0;
  // Shuffle along the line with the ball, rushing out a little when it is close.
  const targetY = clamp(ball.y, GOAL_TOP - 24, GOAL_BOTTOM + 24);
  const rush = ball.owner && ball.owner.team !== keeper.team
    ? clamp(1 - distance(ball.x, ball.y, lineX, keeper.y) / 420, 0, 0.5)
    : 0;
  const targetX = lineX + (keeper.team === 'home' ? 1 : -1) * rush * 46;
  steerPlayer(keeper, targetX, targetY, TUNING.runSpeed * 0.85, dt);
}

// A dive that meets the ball parries it away from goal.
export function updateKeeperSave(game) {
  const ball = game.ball;
  if (ball.owner || !ball.shotBy) return;
  for (const keeper of game.players) {
    if (keeper.role !== 'GK') continue;
    if (keeper.team === ball.shotBy) continue;
    if (distance(keeper.x, keeper.y, ball.x, ball.y) < TUNING.keeperSaveRadius && ball.z < 60) {
      // Parry: spill the ball away from the goal the keeper guards.
      const awayFromGoal = keeper.team === 'home' ? 1 : -1;
      ball.vx = awayFromGoal * (240 + game.rng() * 120);
      ball.vy = (ball.y - keeper.y) * 4 + (game.rng() - 0.5) * 160;
      ball.vz = 240;
      ball.lastTouch = keeper.team;
      ball.shotBy = null;
      keeper.diveTimer = 0;
      game.stats[keeper.team === 'home' ? 'savesHome' : 'savesAway'] += 1;
      game.sounds.saveThud();
      game.commentary = `What a save! The ${keeper.team === 'home' ? 'Harbor Lights' : 'Ember Rovers'} keeper gets a strong hand to it.`;
      game.commentaryTimer = 3;
      return;
    }
  }
}

// --- AI ---------------------------------------------------------------------

function goalTarget(team) {
  return team === 'home'
    ? { x: PITCH.x + PITCH.w, y: PITCH_CY }
    : { x: PITCH.x, y: PITCH_CY };
}

function updateCarrierAI(game, carrier, dt) {
  const goal = goalTarget(carrier.team);
  const distGoal = distance(carrier.x, carrier.y, goal.x, goal.y);
  const nearestFoe = nearestPlayer(game.players, carrier.team === 'home' ? 'away' : 'home', carrier.x, carrier.y);
  const pressed = nearestFoe && distance(nearestFoe.x, nearestFoe.y, carrier.x, carrier.y) < 34;

  carrier.aiCooldown -= dt;
  carrier.holdTimer -= dt;
  // A carrier who just won the ball settles first: dribble, don't instantly
  // pass or shoot, or the match turns into pinball.
  if (carrier.holdTimer > 0) {
    steerPlayer(carrier, goal.x, goal.y + (carrier.y < PITCH_CY ? 60 : -60), carrier.speed * 0.85, dt);
    tickStamina(carrier, false, dt);
    return;
  }
  if (distGoal < 280 && carrier.aiCooldown <= 0) {
    const aim = game.rng() < 0.5 ? -0.9 : 0.9;
    doShoot(game, carrier, 0.55 + game.rng() * 0.45, aim);
    carrier.aiCooldown = 1.2;
    return;
  }
  if (pressed && carrier.aiCooldown <= 0) {
    const dirX = goal.x > carrier.x ? 1 : -1;
    const dirY = (goal.y - carrier.y) / Math.max(1, Math.abs(goal.y - carrier.y)) || 0;
    if (doPass(game, carrier, dirX, dirY)) {
      carrier.aiCooldown = 1.0;
      return;
    }
  }
  // Dribble at goal, veering away from the nearest defender.
  let tx = goal.x;
  let ty = goal.y + (carrier.y < PITCH_CY ? 60 : -60);
  if (nearestFoe && distance(nearestFoe.x, nearestFoe.y, carrier.x, carrier.y) < 90) {
    ty = carrier.y + (carrier.y > nearestFoe.y ? 60 : -60);
  }
  steerPlayer(carrier, tx, ty, carrier.speed * 0.92, dt);
  tickStamina(carrier, false, dt);
}

function updateSupportAI(game, p, dt) {
  const ball = game.ball;
  const goal = goalTarget(p.team);
  const myGoal = goalTarget(p.team === 'home' ? 'away' : 'home');
  const attackDir = p.team === 'home' ? 1 : -1;

  if (ball.owner && ball.owner.team === p.team) {
    // Attacking shape: push up, stay wide, offer a passing lane.
    // In the attacking third the off-ball forward runs to the far post, so a
    // carrier who is closed down always has a cut-back to play.
    const attackingThird = p.team === 'home'
      ? ball.x > PITCH_CX + 150
      : ball.x < PITCH_CX - 150;
    if (attackingThird && p.role === 'FW' && ball.owner !== p) {
      const goalX = p.team === 'home' ? PITCH.x + PITCH.w - 110 : PITCH.x + 110;
      const farY = ball.owner.y < PITCH_CY ? PITCH_CY + 70 : PITCH_CY - 70;
      steerPlayer(p, goalX, farY, p.speed, dt);
    } else {
      const lane = p.role === 'DF' ? 0.35 : 0.7;
      const tx = clamp(p.homeX + attackDir * (ball.x - PITCH_CX) * lane, PITCH.x + 40, PITCH.x + PITCH.w - 40);
      const ty = clamp(p.homeY + (ball.y - PITCH_CY) * 0.4, PITCH.y + 30, PITCH.y + PITCH.h - 30);
      steerPlayer(p, tx, ty, p.speed * 0.75, dt);
    }
  } else if (ball.owner) {
    // Defending shape: drop toward our goal, goal-side of the ball.
    const tx = clamp(p.homeX + attackDir * (ball.x - PITCH_CX) * 0.25, PITCH.x + 40, PITCH.x + PITCH.w - 40);
    const ty = clamp(ball.y * 0.5 + p.homeY * 0.5, PITCH.y + 30, PITCH.y + PITCH.h - 30);
    steerPlayer(p, tx, ty, p.speed * 0.8, dt);
  } else {
    // Loose ball: the nearest outfielder chases, the rest hold shape.
    const nearest = nearestPlayer(
      game.players.filter((q) => q.team === p.team && q.role !== 'GK'),
      p.team, ball.x, ball.y,
    );
    if (nearest === p) {
      steerPlayer(p, ball.x, ball.y, p.speed, dt);
    } else {
      steerPlayer(p, p.homeX, p.homeY, p.speed * 0.7, dt);
    }
  }
  tickStamina(p, false, dt);
  void goal;
  void myGoal;
}

function updatePressAI(game, p, dt) {
  const ball = game.ball;
  if (!ball.owner) {
    updateSupportAI(game, p, dt);
    return;
  }
  const carrier = ball.owner;
  const foes = teamPlayers(game.players, p.team).filter((q) => q.role !== 'GK');
  const pressers = [...foes].sort(
    (a, b) => distance(a.x, a.y, carrier.x, carrier.y) - distance(b.x, b.y, carrier.x, carrier.y),
  );
  const rank = pressers.indexOf(p);
  if (rank === 0) {
    // First presser hunts the carrier, aiming a step ahead of them — clearly
    // slower than a sprinting carrier, so a chase from behind cannot glue on
    // and a steal needs a defender to cut the carrier off in front.
    steerPlayer(p, carrier.x + carrier.vx * 0.25, carrier.y + carrier.vy * 0.25, p.speed * 0.88, dt);
    tickStamina(p, true, dt);
  } else if (rank === 1) {
    // Second presser cuts the lane to the carrier's likeliest pass.
    const mates = teamPlayers(game.players, carrier.team).filter((q) => q !== carrier);
    const mate = mates.sort(
      (a, b) => distance(a.x, a.y, carrier.x, carrier.y) - distance(b.x, b.y, carrier.x, carrier.y),
    )[0];
    if (mate) {
      steerPlayer(p, (carrier.x + mate.x) / 2, (carrier.y + mate.y) / 2, p.speed * 0.9, dt);
    } else {
      updateSupportAI(game, p, dt);
    }
    tickStamina(p, false, dt);
  } else {
    updateSupportAI(game, p, dt);
  }
}

// Run one frame of AI for every player the human does not control.
export function updateAI(game, dt) {
  for (const p of game.players) {
    if (p === game.controlled) continue;
    if (p.role === 'GK') {
      updateKeeper(game, p, dt);
      continue;
    }
    const ball = game.ball;
    if (ball.owner === p) {
      updateCarrierAI(game, p, dt);
    } else if (ball.owner && ball.owner.team !== p.team) {
      updatePressAI(game, p, dt);
    } else {
      updateSupportAI(game, p, dt);
    }
  }
}
