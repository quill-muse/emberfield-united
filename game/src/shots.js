// shots.js — deterministic screenshot scenes selected with ?shot=:
//   ?shot=start  kickoff formation under the title card, 0–0, clock at 0'
//   ?shot=play   a live mid-match moment: Emberfield 2–1 up in the 63rd
//                minute, the ball in open play with a carrier and runners
//   ?shot=end    the full-time screen with the final score
// Scenes freeze the simulation so a screenshot always shows the same frame.

import { PITCH } from './config.js';
import { MatchPhase } from './match.js';
import { resetToFormation } from './players.js';

export function isShotMode(params) {
  return ['start', 'play', 'end'].includes(params.get('shot'));
}

export function applyShotScene(match, name) {
  if (name === 'start') setupKickoffScene(match);
  else if (name === 'play') setupMidMatchScene(match);
  else if (name === 'end') setupFullTimeScene(match);
}

function setupKickoffScene(match) {
  resetToFormation(match.teams, match.ball);
  match.phase = MatchPhase.Title;
  match.score = [0, 0];
  match.minute = 0;
  const taker = match.teams[0].find((p) => p.role === 'fwd');
  taker.x = match.ball.x - 20;
  taker.y = match.ball.y;
  match.ball.owner = taker;
  match.controlled = taker;
  taker.isControlled = true;
}

function setupMidMatchScene(match) {
  const { rng } = match;
  resetToFormation(match.teams, match.ball);
  match.phase = MatchPhase.Play;
  match.score = [2, 1];
  match.minute = 62.4; // displays as 63'
  match.phaseTimer = 0;

  const centreX = PITCH.x + PITCH.width / 2;
  const centreY = PITCH.y + PITCH.height / 2;

  // Ball in open play: an Emberfield midfielder carries it right of centre,
  // a forward makes a run ahead, Saltwick's nearest man closes him down.
  const carrier = match.teams[0].filter((p) => p.role === 'mid')[2];
  carrier.x = centreX + 120;
  carrier.y = centreY - 40;
  carrier.faceX = 1;
  carrier.faceY = 0.15;
  match.ball.owner = carrier;
  match.ball.x = carrier.x + 17;
  match.ball.y = carrier.y + 3;
  match.controlled = carrier;
  carrier.isControlled = true;

  const runner = match.teams[0].find((p) => p.role === 'fwd');
  runner.x = centreX + 300;
  runner.y = centreY - 110;

  // Nudge everyone else off their spots with the seeded RNG so the scene
  // reads as a moment from a real match, not a formation diagram.
  for (const squad of match.teams) {
    for (const player of squad) {
      if (player === carrier || player === runner) continue;
      player.x += rng.range(-46, 46) + (match.ball.x - centreX) * 0.12;
      player.y += rng.range(-38, 38);
      player.faceX = player.team === 0 ? 1 : -1;
    }
  }
  // One Saltwick midfielder presses the carrier directly.
  const presser = match.teams[1].filter((p) => p.role === 'mid')[0];
  presser.x = carrier.x + 58;
  presser.y = carrier.y + 26;
  presser.faceX = -1;
  // Saltwick's keeper shades toward the near post.
  const awayKeeper = match.teams[1].find((p) => p.role === 'gk');
  awayKeeper.y = centreY - 26;
}

function setupFullTimeScene(match) {
  resetToFormation(match.teams, match.ball);
  match.phase = MatchPhase.FullTime;
  match.score = [3, 2];
  match.minute = 90;
}
