// ball.js — the ball: position, velocity, and a height (z) axis so charged
// shots can be lofted. The renderer reads `z` to lift the drawn ball away
// from its ground shadow, which is how the player reads a rising shot.

import { BALL, MARKINGS, PITCH } from './config.js';

export class Ball {
  constructor() {
    this.resetToCentre();
  }

  resetToCentre() {
    this.x = PITCH.x + PITCH.width / 2;
    this.y = PITCH.y + PITCH.height / 2;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.owner = null; // player currently dribbling, or null when loose
    this.intendedReceiver = null; // teammate a pass is travelling to
    this.lastTouch = null; // team index that last struck the ball
    this.spin = 0; // visual rotation for the panel pattern
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }

  get airborne() {
    return this.z > 1;
  }

  /** Strike the ball: direction (unit), ground speed, and optional loft. */
  strike(dx, dy, speed, loft = 0, byTeam = null) {
    this.vx = dx * speed;
    this.vy = dy * speed;
    this.vz = loft;
    this.owner = null;
    this.lastTouch = byTeam;
  }

  update(dt) {
    if (this.owner) {
      // Dribbled ball: glued a step ahead of the owner's facing.
      const owner = this.owner;
      this.x = owner.x + owner.faceX * BALL.dribbleDistance;
      this.y = owner.y + owner.faceY * BALL.dribbleDistance;
      this.vx = owner.vx;
      this.vy = owner.vy;
      this.z = 0;
      this.vz = 0;
      this.spin += dt * 4;
      return;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.spin += dt * this.speed * 0.06;

    if (this.airborne || this.vz > 0) {
      this.vz -= BALL.gravity * dt;
      this.z += this.vz * dt;
      if (this.z <= 0) {
        this.z = 0;
        this.vz = Math.abs(this.vz) > 130 ? -this.vz * BALL.bounceKeep : 0;
      }
    }

    const friction = this.airborne ? BALL.airFriction : BALL.groundFriction;
    const keep = Math.exp(-friction * dt);
    this.vx *= keep;
    this.vy *= keep;
    if (!this.airborne && this.speed < 4) {
      this.vx = 0;
      this.vy = 0;
    }
  }

  /**
   * Where the ball is relative to the boundary. Returns one of:
   * 'in', 'goal-left', 'goal-right' (through the mouth), 'out-left',
   * 'out-right', 'out-top', 'out-bottom'. The match decides what each means.
   */
  boundaryState() {
    const centreY = PITCH.y + PITCH.height / 2;
    const inMouth = Math.abs(this.y - centreY) <= MARKINGS.goalMouthHeight / 2;
    if (this.x < PITCH.x - BALL.radius) return inMouth ? 'goal-left' : 'out-left';
    if (this.x > PITCH.x + PITCH.width + BALL.radius) return inMouth ? 'goal-right' : 'out-right';
    if (this.y < PITCH.y - BALL.radius) return 'out-top';
    if (this.y > PITCH.y + PITCH.height + BALL.radius) return 'out-bottom';
    return 'in';
  }

  /** Bounce a loose ball back inside off a touchline (arcade flow keeper). */
  bounceInside() {
    if (this.y < PITCH.y + BALL.radius) {
      this.y = PITCH.y + BALL.radius;
      this.vy = Math.abs(this.vy) * 0.5;
    }
    if (this.y > PITCH.y + PITCH.height - BALL.radius) {
      this.y = PITCH.y + PITCH.height - BALL.radius;
      this.vy = -Math.abs(this.vy) * 0.5;
    }
  }
}
