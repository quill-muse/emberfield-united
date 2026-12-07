// render.js — everything drawn on the canvas: the HUD scoreboard, the fully
// marked pitch with both goals, the players in their kits, the ball with a
// loft shadow, and the title / goal / full-time overlays.

import { GROUND, HUD_HEIGHT, MARKINGS, PITCH, TEAMS, VIEW_HEIGHT, VIEW_WIDTH } from './config.js';
import { MatchPhase } from './match.js';

const centreX = PITCH.x + PITCH.width / 2;
const centreY = PITCH.y + PITCH.height / 2;

export function render(ctx, match) {
  ctx.clearRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  drawSurround(ctx);
  drawPitch(ctx);
  drawGoals(ctx);
  drawBallShadowAndBall(ctx, match);
  drawPlayers(ctx, match);
  drawScoreboard(ctx, match);
  if (match.phase === MatchPhase.Title) drawTitle(ctx, match);
  if (match.phase === MatchPhase.Kickoff) drawKickoffHint(ctx, match);
  if (match.phase === MatchPhase.Goal) drawGoalBanner(ctx, match);
  if (match.phase === MatchPhase.FullTime) drawFullTime(ctx, match);
  if (match.phase === MatchPhase.Play) drawControlsHint(ctx, match);
}

// ---------------------------------------------------------------------------
// Pitch and markings
// ---------------------------------------------------------------------------

function drawSurround(ctx) {
  ctx.fillStyle = GROUND.surround;
  ctx.fillRect(0, HUD_HEIGHT, VIEW_WIDTH, VIEW_HEIGHT - HUD_HEIGHT);
}

function drawPitch(ctx) {
  // Mowing stripes along the length of the pitch.
  const stripes = 12;
  const stripeWidth = PITCH.width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? GROUND.stripeLight : GROUND.stripeDark;
    ctx.fillRect(PITCH.x + i * stripeWidth, PITCH.y, stripeWidth + 1, PITCH.height);
  }

  ctx.strokeStyle = GROUND.line;
  ctx.fillStyle = GROUND.line;
  ctx.lineWidth = 2.5;

  // Touchlines and goal lines.
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);

  // Halfway line, centre circle and spot.
  line(ctx, centreX, PITCH.y, centreX, PITCH.y + PITCH.height);
  circle(ctx, centreX, centreY, MARKINGS.centreCircleRadius, false);
  dot(ctx, centreX, centreY, 3.5);

  for (const side of [0, 1]) {
    const dir = side === 0 ? 1 : -1;
    const lineX = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
    // Penalty box and six-yard box.
    ctx.strokeRect(
      Math.min(lineX, lineX + dir * MARKINGS.penaltyBoxWidth),
      centreY - MARKINGS.penaltyBoxHeight / 2,
      MARKINGS.penaltyBoxWidth,
      MARKINGS.penaltyBoxHeight,
    );
    ctx.strokeRect(
      Math.min(lineX, lineX + dir * MARKINGS.sixYardWidth),
      centreY - MARKINGS.sixYardHeight / 2,
      MARKINGS.sixYardWidth,
      MARKINGS.sixYardHeight,
    );
    // Penalty spot and the arc outside the box.
    const spotX = lineX + dir * MARKINGS.penaltySpotDistance;
    dot(ctx, spotX, centreY, 3.5);
    ctx.beginPath();
    ctx.arc(spotX, centreY, 62, side === 0 ? -0.62 : Math.PI - 0.62, side === 0 ? 0.62 : Math.PI + 0.62);
    ctx.stroke();
  }

  // Corner arcs.
  const corners = [
    [PITCH.x, PITCH.y, 0],
    [PITCH.x + PITCH.width, PITCH.y, Math.PI / 2],
    [PITCH.x + PITCH.width, PITCH.y + PITCH.height, Math.PI],
    [PITCH.x, PITCH.y + PITCH.height, -Math.PI / 2],
  ];
  for (const [x, y, start] of corners) {
    ctx.beginPath();
    ctx.arc(x, y, MARKINGS.cornerArcRadius, start, start + Math.PI / 2);
    ctx.stroke();
  }
}

function drawGoals(ctx) {
  for (const side of [0, 1]) {
    const dir = side === 0 ? -1 : 1;
    const lineX = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
    const mouth = MARKINGS.goalMouthHeight;
    const depth = MARKINGS.goalDepth;
    // Net box behind the line.
    ctx.fillStyle = 'rgba(240,244,240,0.35)';
    ctx.fillRect(Math.min(lineX, lineX + dir * depth), centreY - mouth / 2, depth, mouth);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(Math.min(lineX, lineX + dir * depth), centreY - mouth / 2, depth, mouth);
    // Posts.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(lineX, centreY - mouth / 2, 4, 0, Math.PI * 2);
    ctx.arc(lineX, centreY + mouth / 2, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---------------------------------------------------------------------------
// Ball — its shadow stays on the ground spot; the ball itself lifts with z,
// so a lofted shot visibly rises and its shadow shrinks beneath it.
// ---------------------------------------------------------------------------

function drawBallShadowAndBall(ctx, match) {
  const ball = match.ball;
  const lift = ball.z;
  const shadowScale = Math.max(0.45, 1 - lift / 220);
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 5, 9 * shadowScale + 2, 4.5 * shadowScale + 1, 0, 0, Math.PI * 2);
  ctx.fill();

  const drawY = ball.y - lift * 0.55;
  const radius = 8 + lift * 0.03;
  ctx.fillStyle = '#fdfdfa';
  ctx.strokeStyle = '#2b2b2e';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(ball.x, drawY, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Panel dots rotate with travel so the ball reads at speed.
  ctx.fillStyle = '#2b2b2e';
  for (let i = 0; i < 3; i++) {
    const angle = ball.spin + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(angle) * radius * 0.55, drawY + Math.sin(angle) * radius * 0.55, radius * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---------------------------------------------------------------------------
// Players — shirt-coloured body, shorts band, head, direction tick, and a
// selection ring + name flash for the human's controlled player.
// ---------------------------------------------------------------------------

function drawPlayers(ctx, match) {
  const sorted = [...match.teams[0], ...match.teams[1]].sort((a, b) => a.y - b.y);
  for (const player of sorted) drawPlayer(ctx, match, player);
}

function drawPlayer(ctx, match, player) {
  const kit = player.kit;
  const diving = player.diveTimer > 0;

  // Ground shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(player.x, player.y + 11, 12, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (player.isControlled && match.phase === 'play') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 19, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(player.x, player.y - 30);
    ctx.lineTo(player.x - 6, player.y - 39);
    ctx.lineTo(player.x + 6, player.y - 39);
    ctx.closePath();
    ctx.fill();
  }

  ctx.save();
  ctx.translate(player.x, player.y);
  if (diving) ctx.rotate(player.diveDirY * 1.15);

  // Shorts: a band across the lower body.
  ctx.fillStyle = kit.shorts;
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.closePath();
  ctx.fill();
  // Shirt.
  ctx.fillStyle = kit.shirt;
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0.85 * Math.PI, 2.15 * Math.PI);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Keeper gloves read differently: keepers wear a bright contrast shirt.
  if (player.role === 'gk') {
    ctx.fillStyle = player.team === 0 ? '#d93636' : '#7c3aed';
    ctx.beginPath();
    ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Head.
  ctx.fillStyle = kit.skin;
  ctx.beginPath();
  ctx.arc(0, 0, 5.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.stroke();
  // Facing tick.
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(player.faceX * 6, player.faceY * 6);
  ctx.lineTo(player.faceX * 12, player.faceY * 12);
  ctx.stroke();
  ctx.restore();

  // Shot-charge arc over the controlled player while charging.
  if (player.isControlled && match.shotCharge > 0) {
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 24, -Math.PI / 2, -Math.PI / 2 + match.shotCharge * Math.PI * 2);
    ctx.stroke();
  }
}

// ---------------------------------------------------------------------------
// HUD: scoreboard bar, clock, stamina meter.
// ---------------------------------------------------------------------------

function drawScoreboard(ctx, match) {
  ctx.fillStyle = '#101216';
  ctx.fillRect(0, 0, VIEW_WIDTH, HUD_HEIGHT);
  ctx.fillStyle = TEAMS[0].shirt;
  ctx.fillRect(0, HUD_HEIGHT - 4, VIEW_WIDTH / 2, 4);
  ctx.fillStyle = TEAMS[1].shirt;
  ctx.fillRect(VIEW_WIDTH / 2, HUD_HEIGHT - 4, VIEW_WIDTH / 2, 4);

  ctx.textBaseline = 'middle';
  // Home (left).
  ctx.fillStyle = TEAMS[0].shirt;
  ctx.fillRect(28, 18, 26, 26);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 24px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Emberfield United', 66, 32);
  // Away (right).
  ctx.textAlign = 'right';
  ctx.fillText('Saltwick Rovers', VIEW_WIDTH - 66, 32);
  ctx.fillStyle = TEAMS[1].shirt;
  ctx.fillRect(VIEW_WIDTH - 54, 18, 26, 26);

  // Score + clock in the middle.
  ctx.textAlign = 'center';
  ctx.font = '700 30px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  const phaseLabel =
    match.phase === MatchPhase.FullTime ? 'FULL TIME' : match.phase === MatchPhase.Title ? "0'" : match.clockText();
  ctx.fillText(`${match.score[0]}  –  ${match.score[1]}`, centreX, 26);
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23e';
  ctx.fillText(phaseLabel, centreX, 50);

  // Stamina of the controlled player, bottom-left of the bar.
  if (match.controlled) {
    const stamina = match.controlled.stamina;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(28, 50, 120, 7);
    ctx.fillStyle = stamina > 0.3 ? '#7ddc6a' : '#e5484d';
    ctx.fillRect(28, 50, 120 * stamina, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('STAMINA', 154, 54);
  }
}

// ---------------------------------------------------------------------------
// Overlays
// ---------------------------------------------------------------------------

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,14,10,0.78)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawTitle(ctx, match) {
  // Panel sits in the top half so the kickoff ball on the centre spot and
  // the taker beside it stay visible underneath.
  panel(ctx, centreX - 330, 168, 660, 182);
  ctx.textAlign = 'center';
  ctx.fillStyle = TEAMS[0].shirt;
  ctx.font = '800 52px system-ui, sans-serif';
  ctx.fillText('EMBERFIELD UNITED', centreX, 228);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 21px system-ui, sans-serif';
  ctx.fillText('vs  Saltwick Rovers', centreX, 266);
  ctx.font = '500 17px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('Press ENTER to kick off', centreX, 306);
  ctx.font = '500 14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText('WASD / arrows move · J pass · hold K to charge a shot · Shift sprint', centreX, 332);
}

function drawKickoffHint(ctx, match) {
  ctx.textAlign = 'center';
  ctx.font = '700 26px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillText('KICK OFF', centreX, PITCH.y + 40);
}

function drawGoalBanner(ctx, match) {
  panel(ctx, centreX - 300, 268, 600, 130);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = '800 58px system-ui, sans-serif';
  ctx.fillText('GOAL!', centreX, 322);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 22px system-ui, sans-serif';
  const scorerName = match.lastScorer === 0 ? 'Emberfield United' : 'Saltwick Rovers';
  ctx.fillText(`${scorerName}  ·  ${match.score[0]} – ${match.score[1]}`, centreX, 362);
}

function drawFullTime(ctx, match) {
  panel(ctx, centreX - 390, 238, 780, 220);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = '800 44px system-ui, sans-serif';
  ctx.fillText('FULL TIME', centreX, 292);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 31px system-ui, sans-serif';
  ctx.fillText(`Emberfield United  ${match.score[0]} – ${match.score[1]}  Saltwick Rovers`, centreX, 344);
  ctx.font = '500 17px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  const verdict =
    match.score[0] === match.score[1]
      ? 'Honours even at Emberfield.'
      : match.score[0] > match.score[1]
        ? 'Emberfield take the points!'
        : 'Saltwick take the points!';
  ctx.fillText(verdict, centreX, 382);
  ctx.fillText('Press ENTER to play again', centreX, 420);
}

function drawControlsHint(ctx, match) {
  ctx.textAlign = 'center';
  ctx.font = '500 13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillText('J pass · hold K to charge shot · Shift sprint', centreX, VIEW_HEIGHT - 8);
}

// Small helpers ------------------------------------------------------------

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function circle(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) ctx.fill();
  else ctx.stroke();
}

function dot(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
