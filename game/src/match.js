// match.js — the match state machine: title → kickoff → play ⇄ goal
// celebration → full-time, plus the accelerated clock, the score, the
// human player's controls (move, pass, charged shot, sprint/stamina) and
// the boundary rules (goals, goal kicks, touchline bounces).

import { Ball } from './ball.js';
import { MATCH_MINUTES, MATCH_SECONDS, PITCH, PLAYER } from './config.js';
import {
  attackGoalX,
  choosePassTarget,
  createTeams,
  passToTeammate,
  pickControlledPlayer,
  resetToFormation,
  shootAtGoal,
  tryCollectBall,
  updateAiPlayer,
} from './players.js';

export const MatchPhase = {
  Title: 'title',
  Kickoff: 'kickoff',
  Play: 'play',
  Goal: 'goal',
  FullTime: 'fulltime',
};

export class Match {
  constructor({ rng, sound, input, matchSeconds = MATCH_SECONDS }) {
    this.rng = rng;
    this.sound = sound;
    this.input = input;
    this.matchSeconds = matchSeconds;
    this.teams = createTeams();
    for (const squad of this.teams) {
      for (const player of squad) player.speedFactor = rng.range(0.92, 1.06);
    }
    this.ball = new Ball();
    this.phase = MatchPhase.Title;
    this.score = [0, 0];
    this.minute = 0;
    this.phaseTimer = 0;
    this.possessionTeam = 0;
    this.lastScorer = null;
    this.saves = 0;
    this.shotCharge = 0; // 0..1 while the human holds the shoot key
    this.wasCharging = false;
    this.controlled = null;
    this.kickoffTeam = 0;
    resetToFormation(this.teams, this.ball);
    this.controlled = pickControlledPlayer(this.teams, this.ball);
  }

  notePossession(team) {
    this.possessionTeam = team;
  }

  registerSave() {
    this.saves += 1;
  }

  /** Start (or restart) the match from the title / full-time screens. */
  startMatch() {
    this.score = [0, 0];
    this.minute = 0;
    this.saves = 0;
    this.kickoffTeam = 0;
    for (const squad of this.teams) for (const player of squad) player.stamina = 1;
    this.beginKickoff(0);
    this.sound.whistle();
  }

  beginKickoff(team) {
    resetToFormation(this.teams, this.ball);
    this.kickoffTeam = team;
    this.phase = MatchPhase.Kickoff;
    this.phaseTimer = 0.9;
    // The kicking-off side starts with the ball at its forward's feet.
    const taker = this.teams[team].find((p) => p.role === 'fwd');
    taker.x = this.ball.x + (team === 0 ? -20 : 20);
    taker.y = this.ball.y;
    this.ball.owner = taker;
    this.notePossession(team);
    this.controlled = pickControlledPlayer(this.teams, this.ball);
  }

  update(dt) {
    this.sound.update(dt);
    switch (this.phase) {
      case MatchPhase.Title:
      case MatchPhase.FullTime:
        if (this.input.wasPressed('start')) {
          this.sound.unlock();
          this.startMatch();
        }
        break;
      case MatchPhase.Kickoff:
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) {
          this.phase = MatchPhase.Play;
          // Kickoff pass: the taker lays it back to a midfielder.
          const taker = this.ball.owner;
          if (taker) {
            const mid = this.teams[taker.team].find((p) => p.role === 'mid');
            passToTeammate(this, taker, mid);
          }
        }
        break;
      case MatchPhase.Goal:
        this.phaseTimer -= dt;
        for (const squad of this.teams) {
          for (const player of squad) {
            if (player.team === this.lastScorer && player.celebrateTimer > 0) {
              player.celebrateTimer -= dt;
              player.y += Math.sin(player.celebrateTimer * 18) * 14 * dt;
            }
          }
        }
        if (this.phaseTimer <= 0) {
          if (this.minute >= MATCH_MINUTES) this.finishMatch();
          else this.beginKickoff(1 - this.lastScorer);
        }
        break;
      case MatchPhase.Play:
        this.updatePlay(dt);
        break;
    }
  }

  updatePlay(dt) {
    // Clock: displayed minutes race by faster than real seconds.
    this.minute += (dt * MATCH_MINUTES) / this.matchSeconds;
    if (this.minute >= MATCH_MINUTES) {
      this.minute = MATCH_MINUTES;
      this.finishMatch();
      return;
    }

    this.controlled = pickControlledPlayer(this.teams, this.ball);
    this.updateHuman(dt);

    for (const squad of this.teams) {
      for (const player of squad) {
        if (player !== this.controlled) updateAiPlayer(this, player, dt);
      }
    }
    // The controlled player may be an AI carrier's opponent etc. — everyone
    // gets a chance to win the ball each frame.
    for (const squad of this.teams) {
      for (const player of squad) tryCollectBall(this, player, dt);
    }

    this.ball.update(dt);
    this.handleBoundaries();
  }

  // -------------------------------------------------------------------------
  // The human player.
  // -------------------------------------------------------------------------

  updateHuman(dt) {
    const player = this.controlled;
    if (!player) return;
    const input = this.input;
    const move = input.moveVector();
    const sprinting = input.isDown('sprint') && player.stamina > 0.05 && (move.x !== 0 || move.y !== 0);
    if (sprinting) player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrainPerSecond * dt);
    else player.stamina = Math.min(1, player.stamina + PLAYER.staminaRegenPerSecond * dt);

    const fatigue = 1 - (1 - player.stamina) * 0.18;
    const speed = (sprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed) * fatigue;
    player.vx = move.x * speed;
    player.vy = move.y * speed;
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    if (move.x !== 0 || move.y !== 0) {
      player.faceX = move.x;
      player.faceY = move.y;
    }
    player.x = Math.max(PITCH.x + 8, Math.min(PITCH.x + PITCH.width - 8, player.x));
    player.y = Math.max(PITCH.y + 8, Math.min(PITCH.y + PITCH.height - 8, player.y));

    const iHaveBall = this.ball.owner === player;

    // Passing: one tap sends the ball along the ground to the teammate best
    // placed in the direction the player is pushing (or the most open one).
    if (input.wasPressed('pass') && iHaveBall) {
      const target = this.pickHumanPassTarget(player, move);
      if (target) passToTeammate(this, player, target);
    }

    // Shooting: hold to charge, release to fire. A heavy charge lofts it.
    if (iHaveBall && input.isDown('shoot')) {
      this.shotCharge = Math.min(1, this.shotCharge + dt / PLAYER.shotChargeSeconds);
      this.wasCharging = true;
    } else if (this.wasCharging && input.wasReleased('shoot')) {
      if (iHaveBall) {
        const centreY = PITCH.y + PITCH.height / 2;
        const aimOffset = move.y * 52;
        const aimY = centreY + aimOffset + this.rng.range(-8, 8) * (1 - this.shotCharge);
        shootAtGoal(this, player, 0.25 + this.shotCharge * 0.75, aimY);
      }
      this.shotCharge = 0;
      this.wasCharging = false;
    } else if (!input.isDown('shoot')) {
      this.shotCharge = 0;
      this.wasCharging = false;
    }
  }

  pickHumanPassTarget(player, move) {
    const mates = this.teams[0].filter((p) => p !== player && p.role !== 'gk');
    if (move.x === 0 && move.y === 0) return choosePassTarget(this, player);
    let best = null;
    let bestScore = -Infinity;
    for (const mate of mates) {
      const dx = mate.x - player.x;
      const dy = mate.y - player.y;
      const distance = Math.max(1, Math.hypot(dx, dy));
      const alignment = (dx / distance) * move.x + (dy / distance) * move.y;
      const score = alignment * 100 - distance * 0.12;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return bestScore > -20 ? best : choosePassTarget(this, player);
  }

  // -------------------------------------------------------------------------
  // Boundaries and goals.
  // -------------------------------------------------------------------------

  handleBoundaries() {
    const state = this.ball.boundaryState();
    if (state === 'in') return;
    if (state === 'goal-left' || state === 'goal-right') {
      // The ball crossed a goal line inside the mouth. Home attacks right.
      const scorer = state === 'goal-right' ? 0 : 1;
      if (this.ball.lastTouch !== null && this.ball.lastTouch !== scorer) {
        // A defender knocked it over their own line inside the mouth still
        // counts as a goal in open play here only if it was a shot; treat
        // deflections in as goals for the attacking side.
      }
      this.onGoal(scorer);
      return;
    }
    if (state === 'out-top' || state === 'out-bottom') {
      this.ball.bounceInside();
      return;
    }
    // Over a goal line but wide of the posts: goal kick to the defending
    // side — ball placed at the edge of their six-yard box, play flows on.
    const defendingTeam = state === 'out-left' ? 0 : 1;
    const goalX = defendingTeam === 0 ? PITCH.x : PITCH.x + PITCH.width;
    const inward = defendingTeam === 0 ? 1 : -1;
    this.ball.x = goalX + inward * 46;
    this.ball.y = PITCH.y + PITCH.height / 2 + (this.ball.y < PITCH.y + PITCH.height / 2 ? -40 : 40);
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.z = 0;
    this.ball.vz = 0;
    const keeper = this.teams[defendingTeam].find((p) => p.role === 'gk');
    keeper.x = this.ball.x - inward * 14;
    keeper.y = this.ball.y;
    this.ball.owner = keeper;
    this.notePossession(defendingTeam);
    // The keeper immediately launches it long.
    this.ball.strike(inward * 0.8, this.rng.range(-0.45, 0.45), 640, 300, defendingTeam);
    this.sound.kick(0.6);
  }

  onGoal(scorer) {
    this.score[scorer] += 1;
    this.lastScorer = scorer;
    this.phase = MatchPhase.Goal;
    this.phaseTimer = 2.6;
    for (const player of this.teams[scorer]) player.celebrateTimer = 2.6;
    this.sound.goalRoar();
    this.sound.whistle(false);
  }

  finishMatch() {
    this.phase = MatchPhase.FullTime;
    this.sound.whistle(true);
    this.sound.swell(0.5);
  }

  /** Display clock, e.g. "63'" — never past 90'. */
  clockText() {
    return `${Math.min(MATCH_MINUTES, Math.floor(this.minute) + 1)}'`;
  }
}
