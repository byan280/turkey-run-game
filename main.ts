// Turkey Run: a turkey escape game.
// Run with: node main.ts
// Writes a single self-contained playable game page to the output directory.
// The page needs no network, no assets and no build step: open it in a browser.

const fs = require("node:fs");
const path = require("node:path");

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Turkey Run - A Thanksgiving Escape</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0;
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 16px;
    background: #2b1a12;
    background-image: radial-gradient(circle at 50% 20%, #4a2c1a 0%, #2b1a12 70%);
    font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    color: #fff7ea;
  }
  h1 {
    margin: 0;
    font-size: 30px;
    letter-spacing: 2px;
    color: #ffb703;
    text-shadow: 0 3px 0 #7f4f24, 0 6px 14px rgba(0,0,0,.5);
  }
  h1 span { color: #fb8500; }
  #wrap {
    width: min(960px, 96vw);
    border-radius: 14px;
    overflow: hidden;
    box-shadow: 0 18px 50px rgba(0,0,0,.6), 0 0 0 4px #7f4f24;
    background: #000;
  }
  canvas {
    display: block;
    width: 100%;
    aspect-ratio: 16 / 9;
    touch-action: none;
    cursor: pointer;
  }
  #controls {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
    justify-content: center;
    align-items: center;
  }
  #controls button {
    font: inherit;
    font-weight: 700;
    font-size: 16px;
    padding: 10px 22px;
    border: 0;
    border-radius: 999px;
    cursor: pointer;
    color: #3a2200;
    background: linear-gradient(#ffd60a, #fb8500);
    box-shadow: 0 4px 0 #7f4f24, 0 8px 16px rgba(0,0,0,.4);
  }
  #controls button:active { transform: translateY(3px); box-shadow: 0 1px 0 #7f4f24; }
  #controls .ghost {
    background: transparent;
    color: #ffd6a5;
    box-shadow: inset 0 0 0 2px #7f4f24;
  }
  #hint { margin: 0; font-size: 14px; color: #e0b48f; text-align: center; }
  #hint b { color: #ffd60a; }
</style>
</head>
<body>
<h1>TURKEY <span>RUN</span></h1>
<div id="wrap"><canvas id="game" width="960" height="540"></canvas></div>
<div id="controls">
  <button id="jumpBtn" type="button">Jump</button>
  <button id="duckBtn" type="button">Duck (hold)</button>
  <button id="pauseBtn" class="ghost" type="button">Pause</button>
  <button id="soundBtn" class="ghost" type="button">Sound: on</button>
</div>
<p id="hint"><b>Space / click</b> jump (hold for higher) &nbsp;·&nbsp; <b>Down / S</b> duck under hawks &nbsp;·&nbsp; <b>P</b> pause &nbsp;·&nbsp; <b>R</b> restart</p>
<script>
"use strict";
var W = 960, H = 540, GROUND_Y = 452;
var canvas = document.getElementById("game");
var ctx = canvas.getContext("2d");
var DPR = Math.min(2, window.devicePixelRatio || 1);
canvas.width = W * DPR;
canvas.height = H * DPR;
ctx.scale(DPR, DPR);

var state = "menu";
var time = 0, lastTs = 0;
var distance = 0, score = 0, bonus = 0, best = 0;
var hearts = 3, level = 1, speed = 6.2;
var shake = 0, flash = 0;
var obstacles = [], pickups = [], parts = [], leaves = [], clouds = [];
var nextGap = 580;
var jumpHeld = false, muted = false;
var audioCtx = null;

var bird = { x: 130, y: GROUND_Y, vy: 0, air: false, duck: false, inv: 0, legPhase: 0, wingPhase: 0 };

try { best = parseInt(localStorage.getItem("turkeyRunBest") || "0", 10) || 0; } catch (e) { best = 0; }

function hash(n) { var x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); }
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function overlap(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }

function tone(freq, dur, type, vol, slide) {
  if (muted) { return; }
  try {
    if (!audioCtx) { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); }
    if (audioCtx.state === "suspended") { audioCtx.resume(); }
    var o = audioCtx.createOscillator();
    var g = audioCtx.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, audioCtx.currentTime);
    if (slide) { o.frequency.exponentialRampToValueAtTime(slide, audioCtx.currentTime + dur); }
    g.gain.setValueAtTime(vol || 0.07, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + dur);
  } catch (e) { /* audio is a garnish, never fatal */ }
}
function sJump() { tone(300, 0.18, "square", 0.045, 640); }
function sPick() { tone(880, 0.09, "sine", 0.07, 1320); }
function sFeather() { tone(660, 0.14, "triangle", 0.07, 990); }
function sHit() { tone(160, 0.25, "sawtooth", 0.09, 60); }
function sOver() { tone(420, 0.55, "sawtooth", 0.08, 85); }
function sClick() { tone(520, 0.07, "sine", 0.05, 720); }
function sLevel() { tone(523, 0.1, "triangle", 0.06, 784); setTimeout(function () { tone(784, 0.12, "triangle", 0.06, 1046); }, 90); }

function reset() {
  distance = 0; score = 0; bonus = 0;
  hearts = 3; level = 1; speed = 6.2;
  obstacles = []; pickups = []; parts = [];
  nextGap = 580; shake = 0; flash = 0;
  bird.y = GROUND_Y; bird.vy = 0; bird.air = false; bird.duck = false; bird.inv = 0;
}
function startGame() {
  if (state === "menu" || state === "over") { reset(); state = "play"; sClick(); }
}
function gameOver() {
  state = "over";
  if (score > best) {
    best = score;
    try { localStorage.setItem("turkeyRunBest", String(best)); } catch (e) { /* private mode */ }
  }
  sOver();
}
function doJump() {
  if (state === "menu" || state === "over") { startGame(); return; }
  if (state === "pause") { return; }
  if (!bird.air) {
    bird.vy = -15.5;
    bird.air = true;
    bird.duck = false;
    sJump();
    dust(bird.x + 26, GROUND_Y, 6);
  }
}
function setDuck(down) {
  if (down && !bird.air) { bird.duck = true; }
  if (!down) { bird.duck = false; }
}
function togglePause() {
  if (state === "play") { state = "pause"; }
  else if (state === "pause") { state = "play"; }
}
function toggleSound() {
  muted = !muted;
  var b = document.getElementById("soundBtn");
  if (b) { b.textContent = muted ? "Sound: off" : "Sound: on"; }
}

document.addEventListener("keydown", function (e) {
  if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
    e.preventDefault();
    if (!e.repeat) { jumpHeld = true; doJump(); }
  } else if (e.code === "ArrowDown" || e.code === "KeyS") {
    e.preventDefault();
    setDuck(true);
  } else if (e.code === "KeyP") {
    togglePause();
  } else if (e.code === "KeyM") {
    toggleSound();
  } else if (e.code === "KeyR") {
    if (state === "over" || state === "pause") { startGame(); }
  } else if (e.code === "Enter") {
    startGame();
  }
});
document.addEventListener("keyup", function (e) {
  if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
    jumpHeld = false;
    if (bird.vy < -6) { bird.vy = -6; }
  } else if (e.code === "ArrowDown" || e.code === "KeyS") {
    setDuck(false);
  }
});
canvas.addEventListener("pointerdown", function (e) {
  e.preventDefault();
  if (state === "play") { jumpHeld = true; doJump(); }
  else { startGame(); }
});
window.addEventListener("pointerup", function () { jumpHeld = false; });
document.getElementById("jumpBtn").addEventListener("pointerdown", function (e) { e.preventDefault(); jumpHeld = true; doJump(); });
document.getElementById("jumpBtn").addEventListener("pointerup", function () { jumpHeld = false; if (bird.vy < -6) { bird.vy = -6; } });
document.getElementById("duckBtn").addEventListener("pointerdown", function (e) { e.preventDefault(); setDuck(true); });
document.getElementById("duckBtn").addEventListener("pointerup", function () { setDuck(false); });
document.getElementById("duckBtn").addEventListener("pointerleave", function () { setDuck(false); });
document.getElementById("pauseBtn").addEventListener("click", function () { togglePause(); });
document.getElementById("soundBtn").addEventListener("click", function () { toggleSound(); });

function dust(x, y, n) {
  for (var i = 0; i < n; i++) {
    parts.push({ x: x + (Math.random() * 20 - 10), y: y - 2, vx: Math.random() * 3 - 1.5, vy: -Math.random() * 2 - 0.5, life: 22, max: 22, size: 2 + Math.random() * 3, color: "#d9b38c", grav: 0.12 });
  }
}
function sparkle(x, y, color) {
  for (var i = 0; i < 10; i++) {
    var a = Math.random() * 6.283;
    var sp = 1 + Math.random() * 2.4;
    parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1, life: 26, max: 26, size: 2 + Math.random() * 2.5, color: color, grav: 0.05 });
  }
}
function featherBurst(x, y) {
  for (var i = 0; i < 14; i++) {
    parts.push({ x: x, y: y - 30, vx: Math.random() * 6 - 3, vy: -Math.random() * 4 - 1, life: 40, max: 40, size: 3 + Math.random() * 3, color: (i % 2 ? "#f5f0e6" : "#8b5a2b"), grav: 0.16 });
  }
}

function spawnObstacle() {
  var roll = Math.random();
  var type = "pumpkin";
  if (level >= 2 && roll < 0.22) { type = "hawk"; }
  else if (roll < 0.5) { type = "hay"; }
  else if (roll < 0.68) { type = "fence"; }
  var o = { type: type, x: W + 60, flap: Math.random() * 6.28, w: 46, h: 44, baseY: GROUND_Y };
  if (type === "hay") { o.w = 58; o.h = 50; }
  if (type === "fence") { o.w = 40; o.h = 56; }
  if (type === "hawk") { o.w = 54; o.h = 46; o.baseY = GROUND_Y - 92; }
  obstacles.push(o);
  if (Math.random() < 0.55) { spawnCornLine(o.x + 100); }
}
function spawnCornLine(x0) {
  var n = 3;
  var high = Math.random() < 0.4;
  for (var i = 0; i < n; i++) {
    pickups.push({ kind: "corn", x: x0 + i * 46, y: high ? GROUND_Y - 118 : GROUND_Y - 30, spin: Math.random() * 6.28, got: false });
  }
  if (Math.random() < 0.3) {
    pickups.push({ kind: "feather", x: x0 + n * 46 + 34, y: GROUND_Y - 152, spin: 0, got: false });
  }
}
function turkeyBox() {
  var h = bird.duck ? 40 : 64;
  return { x: bird.x + 16, y: bird.y - h + 4, w: 40, h: h - 4 };
}
function obstacleBox(o) {
  if (o.type === "hawk") {
    var bob = Math.sin(time * 0.1 + o.flap) * 6;
    return { x: o.x + 8, y: o.baseY + bob + 6, w: o.w - 16, h: o.h - 12 };
  }
  return { x: o.x + 6, y: o.baseY - o.h + 4, w: o.w - 12, h: o.h - 4 };
}
function pickupBox(p) {
  return { x: p.x - 14, y: p.y - 14, w: 28, h: 28 };
}
function initScenery() {
  clouds = [];
  for (var i = 0; i < 6; i++) {
    clouds.push({ x: hash(i * 3 + 1) * W, y: 26 + hash(i * 7 + 2) * 120, s: 0.7 + hash(i * 5 + 3) * 0.6 });
  }
  leaves = [];
  for (var j = 0; j < 24; j++) {
    leaves.push({ x: hash(j * 11 + 4) * W, y: hash(j * 13 + 5) * H, vy: 0.5 + hash(j * 17 + 6) * 0.9, sway: hash(j * 19 + 7) * 6.28, size: 4 + hash(j * 23 + 8) * 5, color: (j % 3 === 0 ? "#c1440e" : (j % 3 === 1 ? "#e07b39" : "#f4a259")) });
  }
}
function update(dt) {
  time += dt;
  var i, c;
  for (i = 0; i < clouds.length; i++) {
    c = clouds[i];
    c.x -= (0.35 + speed * 0.05) * dt;
    if (c.x < -160) { c.x = W + 120; c.y = 26 + Math.random() * 120; }
  }
  for (i = 0; i < leaves.length; i++) {
    var lf = leaves[i];
    lf.sway += dt * 0.03;
    lf.y += lf.vy * dt;
    lf.x += Math.sin(lf.sway) * 0.7 * dt - speed * 0.12 * dt;
    if (lf.y > H + 12) { lf.y = -12; lf.x = Math.random() * W; }
    if (lf.x < -14) { lf.x = W + 12; }
  }
  for (i = parts.length - 1; i >= 0; i--) {
    var pt = parts[i];
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += pt.grav * dt;
    if (pt.life <= 0) { parts.splice(i, 1); }
  }
  if (shake > 0) { shake = Math.max(0, shake - dt * 1.4); }
  if (flash > 0) { flash = Math.max(0, flash - dt); }
  if (state !== "play") { return; }

  speed = Math.min(12, 6.2 + (level - 1) * 0.45);
  distance += speed * dt;
  var newScore = Math.floor(distance / 12) + bonus;
  if (newScore !== score) {
    score = newScore;
    var newLevel = 1 + Math.floor(score / 250);
    if (newLevel > level) { level = newLevel; sLevel(); }
  }
  nextGap -= speed * dt;
  if (nextGap <= 0) {
    spawnObstacle();
    var base = 430 + Math.random() * 260 - level * 14;
    nextGap = Math.max(300, base);
  }

  if (bird.air) {
    var g = (bird.vy < 0 && jumpHeld) ? 0.55 : 0.9;
    bird.vy += g * dt;
    bird.y += bird.vy * dt;
    if (bird.y >= GROUND_Y) {
      bird.y = GROUND_Y;
      bird.vy = 0;
      bird.air = false;
      dust(bird.x + 26, GROUND_Y, 5);
    }
  }
  if (bird.inv > 0) { bird.inv -= dt; }
  bird.legPhase += dt * (bird.air ? 2 : speed * 1.35);
  bird.wingPhase += dt * (bird.air ? 14 : 4);

  for (i = obstacles.length - 1; i >= 0; i--) {
    var o = obstacles[i];
    o.x -= speed * dt;
    o.flap += dt * 0.35;
    if (o.x < -100) { obstacles.splice(i, 1); }
  }
  for (i = pickups.length - 1; i >= 0; i--) {
    var p = pickups[i];
    p.x -= speed * dt;
    p.spin += dt * 0.08;
    if (p.x < -50 || p.got) { pickups.splice(i, 1); }
  }

  var tb = turkeyBox();
  for (i = obstacles.length - 1; i >= 0; i--) {
    var ob = obstacles[i];
    if (bird.inv <= 0 && overlap(tb, obstacleBox(ob))) {
      hearts -= 1;
      bird.inv = 100;
      shake = 14;
      flash = 8;
      featherBurst(bird.x + 30, bird.y);
      obstacles.splice(i, 1);
      if (hearts <= 0) { gameOver(); return; }
      sHit();
    }
  }
  for (i = pickups.length - 1; i >= 0; i--) {
    var pk = pickups[i];
    if (!pk.got && overlap(tb, pickupBox(pk))) {
      pk.got = true;
      if (pk.kind === "corn") { bonus += 25; sparkle(pk.x, pk.y, "#ffd60a"); sPick(); }
      else { bonus += 50; sparkle(pk.x, pk.y, "#ffffff"); sFeather(); }
    }
  }
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function drawHeart(x, y, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, 8);
  ctx.bezierCurveTo(-14, -4, -9, -14, 0, -7);
  ctx.bezierCurveTo(9, -14, 14, -4, 0, 8);
  ctx.closePath();
  if (filled) { ctx.fillStyle = "#e63946"; ctx.fill(); }
  else { ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 2; ctx.stroke(); }
  ctx.restore();
}
function drawBackground() {
  var sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#7ec8e3");
  sky.addColorStop(0.55, "#ffd194");
  sky.addColorStop(1, "#ff9a56");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  var glow = ctx.createRadialGradient(822, 88, 8, 822, 88, 90);
  glow.addColorStop(0, "rgba(255, 240, 180, .95)");
  glow.addColorStop(0.35, "rgba(255, 220, 130, .55)");
  glow.addColorStop(1, "rgba(255, 220, 130, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(700, 0, 260, 220);
  ctx.fillStyle = "#fff3b0";
  ctx.beginPath();
  ctx.arc(822, 88, 42, 0, 6.2832);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 255, 255, .92)";
  for (var i = 0; i < clouds.length; i++) {
    var c = clouds[i];
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 52 * c.s, 18 * c.s, 0, 0, 6.2832);
    ctx.ellipse(c.x - 34 * c.s, c.y + 6 * c.s, 34 * c.s, 13 * c.s, 0, 0, 6.2832);
    ctx.ellipse(c.x + 36 * c.s, c.y + 6 * c.s, 36 * c.s, 13 * c.s, 0, 0, 6.2832);
    ctx.fill();
  }
  ctx.fillStyle = "#c9a06c";
  ctx.beginPath();
  ctx.moveTo(0, 330);
  ctx.quadraticCurveTo(240, 250, 480, 320);
  ctx.quadraticCurveTo(720, 380, W, 300);
  ctx.lineTo(W, GROUND_Y);
  ctx.lineTo(0, GROUND_Y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#a3b18a";
  ctx.beginPath();
  ctx.moveTo(0, 380);
  ctx.quadraticCurveTo(300, 320, 620, 380);
  ctx.quadraticCurveTo(800, 410, W, 360);
  ctx.lineTo(W, GROUND_Y);
  ctx.lineTo(0, GROUND_Y);
  ctx.closePath();
  ctx.fill();
  var barnX = W - ((time * 0.55) % (W + 320)) + 60;
  if (barnX > -160 && barnX < W + 160) {
    ctx.fillStyle = "#a63d2f";
    ctx.fillRect(barnX, 330, 92, 66);
    ctx.fillStyle = "#7f2d22";
    ctx.beginPath();
    ctx.moveTo(barnX - 10, 332);
    ctx.lineTo(barnX + 46, 296);
    ctx.lineTo(barnX + 102, 332);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#f5f0e6";
    ctx.fillRect(barnX + 34, 356, 24, 40);
    ctx.strokeStyle = "#f5f0e6";
    ctx.lineWidth = 3;
    ctx.strokeRect(barnX + 12, 344, 16, 16);
    ctx.strokeRect(barnX + 64, 344, 16, 16);
  }
  ctx.fillStyle = "#7a4a2b";
  ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.fillStyle = "#6a994e";
  ctx.fillRect(0, GROUND_Y, W, 14);
  ctx.fillStyle = "#588157";
  ctx.fillRect(0, GROUND_Y + 12, W, 4);
  ctx.strokeStyle = "#4c6b45";
  ctx.lineWidth = 2;
  var off = (distance * 1) % 46;
  for (var f = -1; f < 23; f++) {
    var fx = f * 46 - off;
    ctx.beginPath();
    ctx.moveTo(fx, GROUND_Y + 2);
    ctx.lineTo(fx + 5, GROUND_Y - 8);
    ctx.moveTo(fx + 10, GROUND_Y + 2);
    ctx.lineTo(fx + 5, GROUND_Y - 8);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(60, 30, 10, .25)";
  for (var t = 0; t < 26; t++) {
    var tx = (t * 97) % W;
    var tw = 20 + hash(t * 3 + 9) * 40;
    ctx.fillRect(tx, GROUND_Y + 26 + hash(t * 7 + 1) * 50, tw, 5);
  }
}
function drawLeaves() {
  for (var i = 0; i < leaves.length; i++) {
    var lf = leaves[i];
    ctx.save();
    ctx.translate(lf.x, lf.y);
    ctx.rotate(Math.sin(lf.sway) * 0.9 + lf.sway * 0.1);
    ctx.fillStyle = lf.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, lf.size, lf.size * 0.55, 0, 0, 6.2832);
    ctx.fill();
    ctx.restore();
  }
}
function drawTurkey() {
  if (bird.inv > 0 && Math.floor(time / 4) % 2 === 0) { return; }
  ctx.save();
  ctx.translate(bird.x + 36, bird.y);
  if (bird.air) {
    ctx.rotate(clamp(bird.vy * 0.012, -0.22, 0.3));
  }
  if (bird.duck) { ctx.scale(1.18, 0.62); }
  else if (!bird.air) { ctx.translate(0, Math.sin(bird.legPhase * 0.5) * 1.6); }
  var sway = Math.sin(time * 0.08) * 0.05;
  var i, ang;
  var featherColors = ["#b5651d", "#8b4513", "#d2691e", "#8b4513", "#b5651d"];
  for (i = 0; i < 5; i++) {
    ang = (i - 2) * 0.34 + sway;
    ctx.save();
    ctx.translate(-24, -46);
    ctx.rotate(ang - 0.5);
    ctx.fillStyle = featherColors[i];
    ctx.beginPath();
    ctx.ellipse(0, -20, 9, 24, 0, 0, 6.2832);
    ctx.fill();
    ctx.strokeStyle = "rgba(60, 30, 5, .45)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }
  var swing = bird.air ? 0 : Math.sin(bird.legPhase) * 9;
  ctx.strokeStyle = "#e07b39";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-8, -14);
  ctx.lineTo(-8 + swing, 0);
  ctx.lineTo(-3 + swing, 0);
  ctx.moveTo(8, -14);
  ctx.lineTo(8 - swing, 0);
  ctx.lineTo(13 - swing, 0);
  ctx.stroke();
  ctx.fillStyle = "#8b5a2b";
  ctx.strokeStyle = "rgba(60, 30, 5, .5)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, -34, 30, 24, 0, 0, 6.2832);
  ctx.fill();
  ctx.stroke();
  var flap = bird.air ? Math.sin(bird.wingPhase) * 0.55 : Math.sin(bird.legPhase * 0.5) * 0.1;
  ctx.save();
  ctx.translate(-2, -32);
  ctx.rotate(flap - 0.15);
  ctx.fillStyle = "#6b4423";
  ctx.beginPath();
  ctx.ellipse(-4, 0, 17, 10, 0, 0, 6.2832);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#8b5a2b";
  ctx.beginPath();
  ctx.arc(24, -62, 12, 0, 6.2832);
  ctx.fill();
  ctx.strokeStyle = "rgba(60, 30, 5, .5)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#f4a259";
  ctx.beginPath();
  ctx.moveTo(33, -66);
  ctx.lineTo(45, -61);
  ctx.lineTo(33, -58);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#d90429";
  ctx.beginPath();
  ctx.ellipse(29, -52, 4.5, 8, 0.2, 0, 6.2832);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(28, -66, 4, 0, 6.2832);
  ctx.fill();
  ctx.fillStyle = "#1a1a1a";
  ctx.beginPath();
  ctx.arc(29, -66, 2, 0, 6.2832);
  ctx.fill();
  ctx.restore();
}
function drawObstacle(o) {
  var bob = o.type === "hawk" ? Math.sin(time * 0.1 + o.flap) * 6 : 0;
  var top = o.baseY - o.h + bob;
  ctx.save();
  if (o.type === "pumpkin") {
    ctx.fillStyle = "rgba(0,0,0,.18)";
    ctx.beginPath();
    ctx.ellipse(o.x + o.w / 2, o.baseY + 4, o.w / 2, 6, 0, 0, 6.2832);
    ctx.fill();
    ctx.fillStyle = "#e76f1a";
    ctx.beginPath();
    ctx.ellipse(o.x + o.w / 2, top + o.h / 2, o.w / 2, o.h / 2, 0, 0, 6.2832);
    ctx.fill();
    ctx.strokeStyle = "#b45309";
    ctx.lineWidth = 2;
    for (var r = -1; r <= 1; r++) {
      ctx.beginPath();
      ctx.ellipse(o.x + o.w / 2, top + o.h / 2, (o.w / 2) * (0.55 + Math.abs(r) * 0.2), o.h / 2 - 2, 0, 0, 6.2832);
      ctx.stroke();
    }
    ctx.fillStyle = "#588157";
    ctx.fillRect(o.x + o.w / 2 - 3, top - 6, 6, 10);
    ctx.fillStyle = "#1a1a1a";
    ctx.beginPath();
    ctx.moveTo(o.x + 12, top + 18);
    ctx.lineTo(o.x + 20, top + 18);
    ctx.lineTo(o.x + 16, top + 24);
    ctx.closePath();
    ctx.moveTo(o.x + 26, top + 18);
    ctx.lineTo(o.x + 34, top + 18);
    ctx.lineTo(o.x + 30, top + 24);
    ctx.closePath();
    ctx.fill();
  } else if (o.type === "hay") {
    ctx.fillStyle = "rgba(0,0,0,.18)";
    ctx.beginPath();
    ctx.ellipse(o.x + o.w / 2, o.baseY + 4, o.w / 2, 6, 0, 0, 6.2832);
    ctx.fill();
    ctx.fillStyle = "#d9a441";
    roundRect(o.x, top, o.w, o.h, 8);
    ctx.fill();
    ctx.strokeStyle = "#a8763e";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = "rgba(140, 95, 30, .7)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(o.x + 6, top + 14);
    ctx.lineTo(o.x + o.w - 6, top + 12);
    ctx.moveTo(o.x + 6, top + 26);
    ctx.lineTo(o.x + o.w - 6, top + 28);
    ctx.moveTo(o.x + 6, top + 38);
    ctx.lineTo(o.x + o.w - 6, top + 36);
    ctx.stroke();
  } else if (o.type === "fence") {
    ctx.fillStyle = "#6b4423";
    ctx.fillRect(o.x + 2, top, 8, o.h);
    ctx.fillRect(o.x + o.w - 10, top, 8, o.h);
    ctx.fillRect(o.x, top + 8, o.w, 7);
    ctx.fillRect(o.x, top + 28, o.w, 7);
    ctx.fillStyle = "#8b5a2b";
    ctx.fillRect(o.x + 2, top, 8, 3);
    ctx.fillRect(o.x + o.w - 10, top, 8, 3);
  } else if (o.type === "hawk") {
    var flap = Math.sin(o.flap * 2.4) * 0.7;
    ctx.fillStyle = "#3d405b";
    ctx.beginPath();
    ctx.ellipse(o.x + o.w / 2, top + o.h / 2, 20, 11, 0, 0, 6.2832);
    ctx.fill();
    ctx.save();
    ctx.translate(o.x + o.w / 2 - 6, top + o.h / 2 - 4);
    ctx.rotate(-flap);
    ctx.fillStyle = "#2b2d42";
    ctx.beginPath();
    ctx.ellipse(-14, -6, 20, 7, -0.4, 0, 6.2832);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.translate(o.x + o.w / 2 + 6, top + o.h / 2 - 4);
    ctx.rotate(flap);
    ctx.fillStyle = "#2b2d42";
    ctx.beginPath();
    ctx.ellipse(14, -6, 20, 7, 0.4, 0, 6.2832);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#f4a259";
    ctx.beginPath();
    ctx.moveTo(o.x + o.w - 8, top + o.h / 2 - 3);
    ctx.lineTo(o.x + o.w + 2, top + o.h / 2 + 1);
    ctx.lineTo(o.x + o.w - 8, top + o.h / 2 + 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(o.x + o.w - 14, top + o.h / 2 - 4, 3.4, 0, 6.2832);
    ctx.fill();
    ctx.fillStyle = "#1a1a1a";
    ctx.beginPath();
    ctx.arc(o.x + o.w - 13, top + o.h / 2 - 4, 1.8, 0, 6.2832);
    ctx.fill();
  }
  ctx.restore();
}
function drawPickup(p) {
  ctx.save();
  ctx.translate(p.x, p.y);
  if (p.kind === "corn") {
    ctx.rotate(Math.sin(p.spin) * 0.25);
    ctx.fillStyle = "#ffd60a";
    ctx.beginPath();
    ctx.ellipse(0, 0, 10, 15, 0, 0, 6.2832);
    ctx.fill();
    ctx.fillStyle = "#e0a800";
    for (var r = -1; r <= 1; r++) {
      for (var c = -1; c <= 1; c++) {
        ctx.beginPath();
        ctx.arc(r * 5, c * 7, 1.8, 0, 6.2832);
        ctx.fill();
      }
    }
    ctx.fillStyle = "#588157";
    ctx.beginPath();
    ctx.moveTo(-9, 8);
    ctx.lineTo(0, 18);
    ctx.lineTo(9, 8);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.rotate(Math.sin(p.spin * 1.4) * 0.4);
    ctx.fillStyle = "#f8f5ee";
    ctx.beginPath();
    ctx.ellipse(0, 0, 8, 16, 0.3, 0, 6.2832);
    ctx.fill();
    ctx.strokeStyle = "#c9b896";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(0, 16);
    ctx.stroke();
  }
  ctx.restore();
}
function drawParts() {
  for (var i = 0; i < parts.length; i++) {
    var p = parts[i];
    ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, 6.2832);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function drawHud() {
  ctx.fillStyle = "rgba(43, 26, 18, .55)";
  roundRect(14, 12, 208, 62, 10);
  ctx.fill();
  ctx.fillStyle = "#fff7ea";
  ctx.font = "bold 26px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("SCORE " + score, 26, 20);
  ctx.font = "bold 15px system-ui, sans-serif";
  ctx.fillStyle = "#ffd60a";
  ctx.fillText("BEST " + best + "   LEVEL " + level, 26, 50);
  for (var i = 0; i < 3; i++) {
    drawHeart(W - 30 - i * 34, 34, i < hearts);
  }
  if (speed > 9) {
    ctx.strokeStyle = "rgba(255,255,255,.35)";
    ctx.lineWidth = 2;
    for (var s = 0; s < 4; s++) {
      var sy = 120 + s * 80 + hash(s * 3 + Math.floor(time / 8)) * 30;
      ctx.beginPath();
      ctx.moveTo(W - 60 - hash(s + Math.floor(time / 6)) * 120, sy);
      ctx.lineTo(W - 10, sy);
      ctx.stroke();
    }
  }
}
function panel(title, lines, hintText) {
  ctx.fillStyle = "rgba(30, 16, 8, .62)";
  ctx.fillRect(0, 0, W, H);
  var pw = 560, ph = 150 + lines.length * 30;
  var px = (W - pw) / 2, py = (H - ph) / 2;
  ctx.fillStyle = "rgba(43, 26, 18, .92)";
  roundRect(px, py, pw, ph, 16);
  ctx.fill();
  ctx.strokeStyle = "#ffb703";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = "#ffb703";
  ctx.font = "bold 44px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText(title, W / 2, py + 22);
  ctx.font = "18px system-ui, sans-serif";
  ctx.fillStyle = "#fff7ea";
  for (var i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], W / 2, py + 84 + i * 30);
  }
  if (hintText && Math.floor(time / 28) % 2 === 0) {
    ctx.font = "bold 17px system-ui, sans-serif";
    ctx.fillStyle = "#ffd60a";
    ctx.fillText(hintText, W / 2, py + ph - 36);
  }
}
function render() {
  ctx.save();
  if (shake > 0) {
    ctx.translate((Math.random() * 2 - 1) * shake * 0.4, (Math.random() * 2 - 1) * shake * 0.4);
  }
  drawBackground();
  drawLeaves();
  var i;
  for (i = 0; i < pickups.length; i++) { drawPickup(pickups[i]); }
  for (i = 0; i < obstacles.length; i++) { drawObstacle(obstacles[i]); }
  drawTurkey();
  drawParts();
  ctx.restore();
  if (flash > 0) {
    ctx.fillStyle = "rgba(230, 57, 70, " + (flash / 40) + ")";
    ctx.fillRect(0, 0, W, H);
  }
  drawHud();
  if (state === "menu") {
    panel("TURKEY RUN", ["A Thanksgiving escape: outrun the farmer,", "dodge pumpkins, hay bales, fences and hawks,", "and grab every corn and feather on the way.", "Hold jump to fly higher. Duck under hawks!"], "Press SPACE or tap to start");
  } else if (state === "pause") {
    panel("PAUSED", ["Take a breath. The farmer is waiting.", "Score so far: " + score], "Press P to keep running");
  } else if (state === "over") {
    panel("CAUGHT!", ["The farmer got you at score " + score + ".", best > 0 ? "Best escape so far: " + best + "." : "No best score yet. Run again!", "Level reached: " + level + "  ·  Corn and feathers: " + bonus + " bonus"], "Press R or tap to run again");
  }
}
function frame(ts) {
  requestAnimationFrame(frame);
  if (!lastTs) { lastTs = ts; }
  var dt = Math.min(2.5, (ts - lastTs) / 16.667);
  lastTs = ts;
  update(dt);
  render();
}
initScenery();
requestAnimationFrame(frame);
</script>
</body>
</html>`;

const outDir = process.env.MAKEFUN_OUTPUT_DIR || "output";
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "index.html"), html, "utf8");
console.log("Wrote index.html");
