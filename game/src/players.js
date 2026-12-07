// players.js — player entities and all of the AI: the human's teammates
// making runs and holding a loose formation, Saltwick pressing and passing,
// and both goalkeepers tracking, rushing and diving. The human-controlled
// player is chosen here too (nearest outfield Emberfield player to the ball).

import { BALL, PITCH, PLAYER, TEAMS } from './config.js';

let nextPlayerId = 1;

export function createPlayer(teamIndex, slot, mirror) {
  const homeX = mirror ? 1 - slot.spot[0] : slot.spot[0];
  return {
    id: nextPlayerId++,
    team: teamIndex,
    role: slot.role,
    kit: TEAMS[teamIndex],
    homeX: PITCH.x + homeX * PITCH.width,
    homeY: PITCH.y + slot.spot[1] * PITCH.height,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    faceX: mirror ? -1 : 1,
    faceY: 0,
    stamina: 1,
    speedFactor: 1, // per-player variation, set from the match RNG
    decisionTimer: 0, // AI rethinks on a staggered timer
    tackleCooldown: 0,
    diveTimer: 0, // > 0 while a keeper is mid-dive
    diveDirY: 0,
    celebrateTimer: 0,
    isControlled: false,
  };
}

export function createTeams() {
  return TEAMS.map((team, index) =>
    team.formation.map((slot) => createPlayer(index, slot, index === 1)),
  );
}

/** Place every player on their formation spot; used at kickoff. */
export function resetToFormation(teams, ball) {
  for (const squad of teams) {
    for (const player of squad) {
      player.x = player.homeX;
      player.y = player.homeY;
      player.vx = 0;
      player.vy = 0;
      player.diveTimer = 0;
      player.faceX = player.team === 0 ? 1 : -1;
      player.faceY = 0;
    }
  }
  ball.resetToCentre();
}

/** The goal each team attacks: home (0) attacks right, away (1) left. */
export function attackGoalX(team) {
  return team === 0 ? PITCH.x + PITCH.width : PITCH.x;
}

export function ownGoalX(team) {
  return team === 0 ? PITCH.x : PITCH.x + PITCH.width;
}

function moveToward(player, targetX, targetY, speed, dt) {
  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 2) {
    player.vx = 0;
    player.vy = 0;
    return;
  }
  const step = Math.min(distance, speed * dt);
  player.x += (dx / distance) * step;
  player.y += (dy / distance) * step;
  player.vx = (dx / distance) * speed;
  player.vy = (dy / distance) * speed;
  player.faceX = dx / distance;
  player.faceY = dy / distance;
}

function clampToPitch(player) {
  player.x = Math.max(PITCH.x + 6, Math.min(PITCH.x + PITCH.width - 6, player.x));
  player.y = Math.max(PITCH.y + 6, Math.min(PITCH.y + PITCH.height - 6, player.y));
}

/** Late in a match tired legs slow everyone: pace scales with stamina. */
function staminaPace(player, matchMinute) {
  const fatigue = matchMinute > 55 ? (1 - player.stamina) * 0.3 : (1 - player.stamina) * 0.12;
  return player.speedFactor * (1 - fatigue);
}

// ---------------------------------------------------------------------------
// The human's player: auto-switch to the nearest outfield Emberfield player.
// ---------------------------------------------------------------------------

export function pickControlledPlayer(teams, ball) {
  let best = null;
  let bestDistance = Infinity;
  for (const player of teams[0]) {
    if (player.role === 'gk') continue;
    const d = Math.hypot(player.x - ball.x, player.y - ball.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = player;
    }
  }
  for (const player of teams[0]) player.isControlled = player === best;
  return best;
}

// ---------------------------------------------------------------------------
// Ball winning: loose balls are collected on contact; carriers can be
// tackled by a close opponent whose cooldown has expired.
// ---------------------------------------------------------------------------

export function tryCollectBall(match, player, dt) {
  const { ball } = match;
  if (ball.owner === player) return;
  const distance = Math.hypot(player.x - ball.x, player.y - ball.y);
  if (ball.owner === null) {
    const canReach = ball.z < 26 && distance < PLAYER.controlRadius + BALL.radius;
    const isIntended = ball.intendedReceiver === player;
    if (canReach && (isIntended || ball.speed < 330 || distance < PLAYER.controlRadius)) {
      ball.owner = player;
      ball.intendedReceiver = null;
      match.notePossession(player.team);
    }
    return;
  }
  // Tackling the carrier.
  if (ball.owner.team !== player.team && player.tackleCooldown <= 0) {
    if (distance < PLAYER.tackleRadius && ball.z < 10) {
      player.tackleCooldown = 1.1;
      if (match.rng.chance(0.55)) {
        ball.owner = player;
        match.notePossession(player.team);
      } else {
        // A failed challenge knocks the ball loose ahead of the carrier.
        const carrier = ball.owner;
        ball.strike(carrier.faceX, carrier.faceY, 150, 0, player.team);
        ball.intendedReceiver = null;
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Striking actions shared by the human and the AI.
// ---------------------------------------------------------------------------

/** Pass along the ground to a teammate's leading position. */
export function passToTeammate(match, passer, receiver) {
  const { ball } = match;
  const lead = 0.22; // seconds of receiver movement to aim ahead of
  const targetX = receiver.x + receiver.vx * lead;
  const targetY = receiver.y + receiver.vy * lead;
  const dx = targetX - ball.x;
  const dy = targetY - ball.y;
  const distance = Math.max(1, Math.hypot(dx, dy));
  const speed = Math.min(640, 300 + distance * 1.15);
  ball.strike(dx / distance, dy / distance, speed, 0, passer.team);
  ball.intendedReceiver = receiver;
  match.sound.kick(0.35);
}

/** Shoot at a goal: aimY is the target height on the goal line. */
export function shootAtGoal(match, shooter, power, aimY) {
  const { ball } = match;
  const goalX = attackGoalX(shooter.team);
  const dx = goalX - ball.x;
  const dy = aimY - ball.y;
  const distance = Math.max(1, Math.hypot(dx, dy));
  const speed = 480 + power * 460;
  const loft = power > 0.55 ? (power - 0.55) * 620 : 0; // charged shots rise
  ball.strike(dx / distance, dy / distance, speed, loft, shooter.team);
  ball.intendedReceiver = null;
  match.sound.kick(power);
  match.sound.swell(0.35);
}

/** Best pass target: prefer a teammate in space, biased toward the attack. */
export function choosePassTarget(match, passer) {
  const mates = match.teams[passer.team].filter((p) => p !== passer && p.role !== 'gk');
  const forward = passer.team === 0 ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const advance = (mate.x - passer.x) * forward;
    const distance = Math.hypot(mate.x - passer.x, mate.y - passer.y);
    const marked = nearestOpponentDistance(match, mate);
    const score = advance * 0.9 + marked * 0.55 - distance * 0.25 + match.rng.range(0, 26);
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

function nearestOpponentDistance(match, player) {
  let best = Infinity;
  for (const foe of match.teams[1 - player.team]) {
    best = Math.min(best, Math.hypot(foe.x - player.x, foe.y - player.y));
  }
  return best;
}

// ---------------------------------------------------------------------------
// AI brains. One entry point updates every non-controlled player.
// ---------------------------------------------------------------------------

export function updateAiPlayer(match, player, dt) {
  const { ball } = match;
  player.tackleCooldown = Math.max(0, player.tackleCooldown - dt);
  player.decisionTimer -= dt;
  const minute = match.minute;
  const pace = staminaPace(player, minute) * PLAYER.aiSpeed;
  const myGoalX = ownGoalX(player.team);
  const theirGoalX = attackGoalX(player.team);
  const centreY = PITCH.y + PITCH.height / 2;

  if (player.role === 'gk') {
    updateKeeper(match, player, dt);
    return;
  }

  const iHaveBall = ball.owner === player;
  const teamHasBall = ball.owner !== null && ball.owner.team === player.team;
  const looseAndClose =
    ball.owner === null && isNearestToBall(match, player) && ball.lastTouch !== null;

  if (iHaveBall) {
    runCarrierAi(match, player, dt, pace);
  } else if (looseAndClose) {
    moveToward(player, ball.x, ball.y, pace * 1.08, dt);
  } else if (teamHasBall) {
    // Support: hold formation shifted toward the ball; forwards make a run
    // in behind when their team is attacking the final third.
    const shift = (ball.x - (PITCH.x + PITCH.width / 2)) * 0.22;
    let targetX = player.homeX + shift;
    let targetY = player.homeY + (ball.y - centreY) * 0.18;
    if (player.role === 'fwd') {
      const forward = player.team === 0 ? 1 : -1;
      targetX = Math.max(player.homeX, Math.min(ball.x + forward * 130, theirGoalX - forward * 60));
      targetY = centreY + (player.homeY - centreY) * 0.5;
    }
    moveToward(player, targetX, targetY, pace * 0.82, dt);
  } else if (ball.owner !== null) {
    // Defending: the nearest two press the carrier, the rest fall back
    // goal-side of their formation spots.
    const pressRank = pressRankOf(match, player);
    if (pressRank === 0) {
      moveToward(player, ball.owner.x, ball.owner.y, pace * 1.12, dt);
    } else if (pressRank === 1) {
      const goalSideX = ball.owner.x + (myGoalX - ball.owner.x) * 0.25;
      moveToward(player, goalSideX, ball.owner.y, pace, dt);
    } else {
      const targetX = player.homeX + (ball.x - player.homeX) * 0.16;
      const targetY = player.homeY + (ball.y - player.homeY) * 0.12;
      moveToward(player, targetX, targetY, pace * 0.8, dt);
    }
  } else {
    moveToward(player, player.homeX, player.homeY, pace * 0.6, dt);
  }
  clampToPitch(player);
}

/** The AI ball carrier: dribble at goal, dodge pressure, pass or shoot. */
function runCarrierAi(match, player, dt, pace) {
  const { ball } = match;
  const goalX = attackGoalX(player.team);
  const centreY = PITCH.y + PITCH.height / 2;
  const distanceToGoal = Math.abs(goalX - player.x);
  const pressure = nearestOpponentDistance(match, player);

  if (player.decisionTimer <= 0) {
    player.decisionTimer = match.rng.range(0.18, 0.34);
    const inRange = distanceToGoal < 300 && Math.abs(player.y - centreY) < 210;
    if (inRange && match.rng.chance(0.5)) {
      const aimY = centreY + match.rng.range(-46, 46);
      shootAtGoal(match, player, match.rng.range(0.45, 0.95), aimY);
      return;
    }
    if ((pressure < 52 && match.rng.chance(0.75)) || match.rng.chance(0.3)) {
      const target = choosePassTarget(match, player);
      if (target) {
        passToTeammate(match, player, target);
        return;
      }
    }
  }
  // Dribble: mostly at goal, veering away from the nearest marker.
  const marker = nearestOpponent(match, player);
  let veer = 0;
  if (marker && Math.hypot(marker.x - player.x, marker.y - player.y) < 90) {
    veer = player.y < marker.y ? -70 : 70;
  }
  moveToward(player, goalX, centreY + veer * 0.4 + (player.homeY - centreY) * 0.25, pace * 1.02, dt);
  player.faceX = goalX > player.x ? 1 : -1;
  ball.owner = player;
}

function nearestOpponent(match, player) {
  let best = null;
  let bestDistance = Infinity;
  for (const foe of match.teams[1 - player.team]) {
    const d = Math.hypot(foe.x - player.x, foe.y - player.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = foe;
    }
  }
  return best;
}

function isNearestToBall(match, player) {
  const mine = Math.hypot(player.x - match.ball.x, player.y - match.ball.y);
  for (const mate of match.teams[player.team]) {
    if (mate === player || mate.role === 'gk') continue;
    if (Math.hypot(mate.x - match.ball.x, mate.y - match.ball.y) < mine) return false;
  }
  return true;
}

function pressRankOf(match, player) {
  const carrier = match.ball.owner;
  if (!carrier) return 99;
  const sorted = match.teams[player.team]
    .filter((p) => p.role !== 'gk')
    .slice()
    .sort((a, b) => Math.hypot(a.x - carrier.x, a.y - carrier.y) - Math.hypot(b.x - carrier.x, b.y - carrier.y));
  return sorted.indexOf(player);
}

// ---------------------------------------------------------------------------
// Goalkeepers: track the ball's height on their line, rush a through ball,
// and dive at shots — a dive can parry the ball wide.
// ---------------------------------------------------------------------------

export function updateKeeper(match, player, dt) {
  const { ball } = match;
  const goalX = ownGoalX(player.team);
  const centreY = PITCH.y + PITCH.height / 2;
  const lineX = goalX + (player.team === 0 ? 16 : -16);
  const pace = PLAYER.keeperSpeed * player.speedFactor;

  if (player.diveTimer > 0) {
    player.diveTimer -= dt;
    player.y += player.diveDirY * 340 * dt;
    player.y = Math.max(centreY - 62, Math.min(centreY + 62, player.y));
    player.x = lineX;
    tryKeeperSave(match, player);
    return;
  }

  // Threat read: is the ball flying at my goal?
  const flyingAtMe =
    ball.owner === null &&
    ((player.team === 0 && ball.vx < -260) || (player.team === 1 && ball.vx > 260)) &&
    Math.abs(ball.x - goalX) < 260;

  if (flyingAtMe) {
    // Predict where the shot crosses the line and dive to meet it.
    const timeToLine = Math.abs((goalX - ball.x) / ball.vx);
    const predictedY = ball.y + ball.vy * timeToLine;
    if (Math.abs(predictedY - player.y) > 26 && timeToLine < 0.55) {
      player.diveTimer = 0.42;
      player.diveDirY = predictedY > player.y ? 1 : -1;
      player.y += player.diveDirY * 10;
      tryKeeperSave(match, player);
      return;
    }
    moveToward(player, lineX, predictedY, pace * 1.3, dt);
  } else if (ball.owner === null && Math.abs(ball.x - goalX) < 130 && ball.speed < 320) {
    // Rush a loose ball near the box and clear it upfield.
    moveToward(player, ball.x, ball.y, pace, dt);
    if (Math.hypot(player.x - ball.x, player.y - ball.y) < PLAYER.controlRadius + BALL.radius) {
      const upX = player.team === 0 ? 1 : -1;
      ball.strike(upX * 0.7, match.rng.range(-0.6, 0.6), 620, 260, player.team);
      ball.intendedReceiver = null;
      match.sound.kick(0.7);
    }
  } else {
    // Default: stay on the line, shaded toward the ball's height.
    const shadeY = centreY + (ball.y - centreY) * 0.55;
    moveToward(player, lineX, shadeY, pace, dt);
  }
  player.x = Math.max(PITCH.x - 4, Math.min(PITCH.x + PITCH.width + 4, player.x));
  tryKeeperSave(match, player);
}

/** A keeper whose body meets a fast ball parries it away. */
export function tryKeeperSave(match, keeper) {
  const { ball } = match;
  if (ball.owner !== null || ball.speed < 200) return;
  const towardMe = keeper.team === 0 ? ball.vx < 0 : ball.vx > 0;
  if (!towardMe) return;
  const distance = Math.hypot(keeper.x - ball.x, keeper.y - ball.y);
  const reach = keeper.diveTimer > 0 ? 34 : 24;
  if (distance < reach && ball.z < 60) {
    const away = keeper.team === 0 ? 1 : -1;
    ball.strike(away * 0.55, ball.y < keeper.y ? -0.8 : 0.8, ball.speed * 0.45, 120, keeper.team);
    ball.intendedReceiver = null;
    match.sound.saveSmack();
    match.sound.swell(0.3);
    match.registerSave();
  }
}
