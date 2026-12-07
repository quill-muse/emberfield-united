// main.js — bootstrap: build the canvas, wire input/sound/match together,
// apply any ?shot= screenshot scene, and run the fixed-step game loop.

import { MATCH_SECONDS, VIEW_HEIGHT, VIEW_WIDTH } from './config.js';
import { Input } from './input.js';
import { SoundEngine } from './audio.js';
import { Match } from './match.js';
import { render } from './render.js';
import { seedFromUrl, createRng } from './rng.js';
import { applyShotScene, isShotMode } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_WIDTH;
canvas.height = VIEW_HEIGHT;

const params = new URLSearchParams(location.search);
const rng = createRng(seedFromUrl());
const input = new Input();
const sound = new SoundEngine();

// Audio can only start after a gesture; the first key press unlocks it.
addEventListener('keydown', () => sound.unlock(), { once: false });

// Test/short-match override: ?len=<seconds> shortens the real-time length
// of a match. The shipped default (no parameter) is the full MATCH_SECONDS.
const lenParam = Number.parseFloat(params.get('len'));
const matchSeconds = Number.isFinite(lenParam) && lenParam > 0 ? lenParam : MATCH_SECONDS;

const match = new Match({ rng, sound, input, matchSeconds });
const shotMode = isShotMode(params);
if (shotMode) applyShotScene(match, params.get('shot'));

// Exposed for automated playtests (and curious players in the console).
window.emberfield = match;

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (!shotMode) {
    match.update(dt);
    input.endFrame();
  }
  render(ctx, match);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
