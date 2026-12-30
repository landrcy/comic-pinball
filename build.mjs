import fs from 'node:fs';
import path from 'node:path';
import { rollup } from 'rollup';
import resolve from '@rollup/plugin-node-resolve';
import { minify } from 'terser';

const ROOT = path.resolve(process.cwd());
const DIST = path.join(ROOT, 'dist');
fs.mkdirSync(DIST, { recursive: true });

async function build() {
  const bundle = await rollup({
    input: path.join(ROOT, 'src/main.js'),
    plugins: [resolve()],
    treeshake: true,
  });

  const { output } = await bundle.generate({
    format: 'iife',
    name: 'ComicPinballApp',
    compact: true,
  });
  await bundle.close();

  const rawCode = output[0].code;
  const minRes = await minify(rawCode, {
    compress: { passes: 2, drop_console: false },
    mangle: true,
  });
  const jsCode = minRes.code || rawCode;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  <meta name="mobile-web-app-capable" content="yes" />
  <meta name="theme-color" content="#182036" />
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='12' fill='%23FFE600' stroke='%230D0D14' stroke-width='6'/%3E%3Ccircle cx='32' cy='32' r='16' fill='%2300D4FF' stroke='%230D0D14' stroke-width='5'/%3E%3Ccircle cx='27' cy='26' r='4' fill='%23FFFDF5'/%3E%3C/svg%3E" />
  <title>BOIL! Comic Pinball</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    [hidden] { display: none !important; }

    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      height: 100dvh;
      overflow: hidden;
      background: #182036;
      color: #0D0D14;
      font-family: "Arial Black", "Impact", system-ui, -apple-system, sans-serif;
      overscroll-behavior: none;
      user-select: none;
      -webkit-user-select: none;
      -webkit-touch-callout: none;
      -webkit-tap-highlight-color: transparent;
    }

    #game-canvas {
      position: fixed;
      inset: 0;
      width: 100%;
      height: 100%;
      display: block;
      touch-action: none;
    }

    #impact-veil {
      position: fixed;
      inset: 0;
      pointer-events: none;
      opacity: 0;
      mix-blend-mode: screen;
      z-index: 5;
    }

    /* Minimalist Pop-Art CMYK Comic HUD */
    .hud-top {
      position: fixed;
      top: calc(12px + env(safe-area-inset-top, 0px));
      left: calc(12px + env(safe-area-inset-left, 0px));
      right: calc(12px + env(safe-area-inset-right, 0px));
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
      pointer-events: none;
      z-index: 10;
    }

    .hud-group {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .comic-box {
      background: #FFFDF5;
      color: #0D0D14;
      border: 3px solid #0D0D14;
      box-shadow: 4px 4px 0 #0D0D14;
      padding: 6px 12px;
      line-height: 1;
      letter-spacing: 0.03em;
    }

    .score-card {
      display: flex;
      align-items: baseline;
      gap: 10px;
      transition: transform 95ms cubic-bezier(0.22, 1.4, 0.36, 1), background-color 95ms ease;
    }

    .score-card.is-mega-pop {
      transform: scale(1.09) rotate(-1deg);
      background: #FFE600;
    }

    .score-value {
      font-size: clamp(20px, 3.4vw, 30px);
      font-variant-numeric: tabular-nums;
      font-weight: 900;
    }

    .score-best {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      font-weight: 800;
      opacity: 0.65;
    }

    .pill-mult {
      background: #FFE600;
      font-size: 15px;
      font-weight: 900;
      padding: 7px 10px;
    }

    .pill-combo {
      background: #00D4FF;
      font-size: 13px;
      font-weight: 900;
      padding: 7px 10px;
    }

    /* Compact Comic Map Segmented Pill Switcher */
    .map-switcher {
      pointer-events: auto;
      display: inline-flex;
      align-items: stretch;
      background: #0D0D14;
      border: 3px solid #0D0D14;
      box-shadow: 4px 4px 0 #0D0D14;
      gap: 3px;
      padding: 0;
      flex-shrink: 0;
    }

    .map-pill {
      appearance: none;
      border: 0;
      margin: 0;
      cursor: pointer;
      background: #FFFDF5;
      color: #0D0D14;
      padding: 7px 11px;
      font-family: inherit;
      font-size: 11px;
      font-weight: 900;
      letter-spacing: 0.06em;
      line-height: 1;
      white-space: nowrap;
      touch-action: manipulation;
      transition: background-color 70ms ease, color 70ms ease;
    }

    .map-pill:hover {
      background: #00D4FF;
    }

    .map-pill.is-active {
      background: #FFE600;
      color: #0D0D14;
    }

    .pill-status {
      position: fixed;
      top: calc(64px + env(safe-area-inset-top, 0px));
      left: 50%;
      transform: translateX(-50%) rotate(-1.5deg);
      background: #FF006E;
      color: #FFFDF5;
      border: 3px solid #0D0D14;
      box-shadow: 5px 5px 0 #0D0D14;
      padding: 6px 16px;
      font-size: clamp(14px, 2.5vw, 18px);
      font-weight: 900;
      letter-spacing: 0.08em;
      pointer-events: none;
      z-index: 12;
      white-space: nowrap;
    }

    .balls-card {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 8px 10px;
    }

    .ball-pip {
      width: 13px;
      height: 13px;
      border-radius: 50%;
      border: 2.5px solid #0D0D14;
      background: #E2DDD0;
    }

    .ball-pip.is-live {
      background: #00D4FF;
    }

    .comic-btn {
      pointer-events: auto;
      cursor: pointer;
      background: #FFFDF5;
      color: #0D0D14;
      border: 3px solid #0D0D14;
      box-shadow: 4px 4px 0 #0D0D14;
      padding: 7px 11px;
      font-family: inherit;
      font-size: 12px;
      font-weight: 900;
      letter-spacing: 0.06em;
      touch-action: manipulation;
      transition: transform 70ms ease, box-shadow 70ms ease, background-color 70ms ease;
    }

    .comic-btn:hover {
      background: #FFE600;
    }

    .comic-btn:active,
    .comic-btn.is-pressed {
      transform: translate(2px, 2px);
      box-shadow: 2px 2px 0 #0D0D14;
    }

    /* Hold-to-launch plunger button (appears only when ball is in shooter lane) */
    #launch-btn {
      position: fixed;
      right: calc(16px + env(safe-area-inset-right, 0px));
      bottom: calc(20px + env(safe-area-inset-bottom, 0px));
      z-index: 16;
      padding: 14px 22px;
      font-size: 16px;
      background: linear-gradient(90deg, #FF006E var(--charge, 0%), #FFE600 var(--charge, 0%));
      color: #0D0D14;
      border: 3.5px solid #0D0D14;
      box-shadow: 5px 5px 0 #0D0D14;
      touch-action: none;
    }

    #launch-btn.is-charging {
      transform: translate(2px, 2px);
      box-shadow: 3px 3px 0 #0D0D14;
    }

    /* Mobile Touch Dock (hidden on wide mouse desktops, shown on touch & <= 820px viewports) */
    #mobile-dock {
      display: none;
      position: fixed;
      left: calc(10px + env(safe-area-inset-left, 0px));
      right: calc(10px + env(safe-area-inset-right, 0px));
      bottom: calc(10px + env(safe-area-inset-bottom, 0px));
      z-index: 15;
      gap: 10px;
      align-items: stretch;
      pointer-events: none;
    }

    .mob-pad {
      pointer-events: auto;
      touch-action: none;
      border: 3px solid #0D0D14;
      box-shadow: 4px 4px 0 #0D0D14;
      font-family: inherit;
      font-weight: 900;
      letter-spacing: 0.06em;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      height: 54px;
      color: #0D0D14;
      transition: transform 60ms ease, box-shadow 60ms ease;
    }

    .mob-pad.is-pressed {
      transform: translate(2px, 2px);
      box-shadow: 2px 2px 0 #0D0D14;
      background: #FFE600 !important;
      color: #0D0D14 !important;
    }

    #mob-left {
      flex: 1.35;
      background: #00D4FF;
      font-size: 16px;
    }

    #mob-nudge {
      flex: 0.72;
      background: #FFFDF5;
      font-size: 12px;
    }

    #mob-right {
      flex: 1.35;
      background: #FF006E;
      color: #FFFDF5;
      font-size: 16px;
    }

    /* Subtle single-line controls hint that fades after first launch */
    #hint-bar {
      position: fixed;
      left: 50%;
      bottom: calc(16px + env(safe-area-inset-bottom, 0px));
      transform: translateX(-50%);
      background: rgba(255, 253, 245, 0.94);
      border: 2.5px solid #0D0D14;
      box-shadow: 3px 3px 0 #0D0D14;
      padding: 6px 14px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.03em;
      white-space: nowrap;
      pointer-events: none;
      z-index: 10;
      transition: opacity 350ms ease;
    }

    #hint-bar.is-hidden {
      opacity: 0;
    }

    /* Game Over Comic Panel */
    #gameover-overlay {
      position: fixed;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      background: rgba(13, 13, 20, 0.62);
      z-index: 30;
      padding: 20px;
    }

    .gameover-panel {
      background: #FFFDF5;
      border: 4px solid #0D0D14;
      box-shadow: 10px 10px 0 #0D0D14;
      padding: 28px 32px;
      width: min(380px, 100%);
      text-align: center;
    }

    .gameover-title {
      margin: 0 0 14px;
      font-size: 32px;
      font-weight: 900;
      letter-spacing: 0.04em;
      color: #FF006E;
      text-shadow: 3px 3px 0 #0D0D14;
    }

    .gameover-score {
      font-size: 42px;
      font-weight: 900;
      font-variant-numeric: tabular-nums;
      margin: 0 0 6px;
    }

    .gameover-meta {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      font-weight: 800;
      opacity: 0.78;
      margin: 0 0 18px;
      line-height: 1.45;
    }

    #replay-btn {
      width: 100%;
      padding: 13px 18px;
      font-size: 17px;
      background: #00D4FF;
    }

    #replay-btn:hover {
      background: #FFE600;
    }

    @media (max-width: 960px) {
      .hud-top {
        flex-wrap: wrap;
        row-gap: 7px;
      }
      .map-switcher {
        order: 3;
        margin: 0 auto;
      }
      .pill-status {
        top: calc(96px + env(safe-area-inset-top, 0px));
      }
    }

    @media (max-width: 820px), (pointer: coarse) {
      #mobile-dock {
        display: flex;
      }
      #launch-btn {
        right: calc(10px + env(safe-area-inset-right, 0px));
        bottom: calc(74px + env(safe-area-inset-bottom, 0px));
        padding: 11px 16px;
        font-size: 14px;
      }
      #hint-bar {
        display: none;
      }
    }

    @media (max-width: 600px) {
      .hud-top {
        top: calc(8px + env(safe-area-inset-top, 0px));
        left: calc(8px + env(safe-area-inset-left, 0px));
        right: calc(8px + env(safe-area-inset-right, 0px));
        gap: 5px;
      }
      .hud-group { gap: 4px; flex-wrap: nowrap; }
      .comic-box { padding: 5px 7px; border-width: 2.5px; box-shadow: 3px 3px 0 #0D0D14; }
      .score-value { font-size: 16px; }
      .pill-mult { font-size: 11px; padding: 6px 6px; }
      .pill-combo { font-size: 10px; padding: 6px 6px; }
      .balls-card { gap: 4px; padding: 6px 6px; }
      .ball-pip { width: 9px; height: 9px; border-width: 2px; }
      .comic-btn { padding: 5px 6px; border-width: 2.5px; box-shadow: 3px 3px 0 #0D0D14; font-size: 10px; letter-spacing: 0.02em; white-space: nowrap; }
      .map-switcher { border-width: 2.5px; box-shadow: 3px 3px 0 #0D0D14; gap: 2px; }
      .map-pill { padding: 5px 9px; font-size: 10px; letter-spacing: 0.04em; }
      .pill-status { top: calc(82px + env(safe-area-inset-top, 0px)); font-size: 13px; padding: 5px 12px; }
      .score-best { display: none; }
    }

    @media (max-height: 460px) and (orientation: landscape) {
      #mobile-dock {
        justify-content: space-between;
      }
      #mob-left, #mob-right {
        flex: 0 0 148px;
        height: 44px;
        font-size: 13px;
      }
      #mob-nudge {
        flex: 0 0 84px;
        height: 36px;
        align-self: flex-end;
        font-size: 11px;
        margin-right: auto;
      }
      #launch-btn { bottom: calc(62px + env(safe-area-inset-bottom, 0px)); padding: 8px 14px; font-size: 12px; }
    }
  </style>
</head>
<body>
  <canvas id="game-canvas"></canvas>
  <div id="impact-veil"></div>

  <div class="hud-top">
    <div class="hud-group">
      <div id="score-card" class="comic-box score-card">
        <span id="hud-score" class="score-value">0</span>
        <span class="score-best">BEST <span id="hud-best">0</span></span>
      </div>
      <div id="hud-mult" class="comic-box pill-mult">1×</div>
      <div id="hud-combo" class="comic-box pill-combo" hidden>3 HIT</div>
    </div>

    <div id="map-switcher" class="map-switcher" role="tablist" aria-label="Pinball table map">
      <button class="map-pill is-active" data-map="classic" type="button" role="tab" aria-selected="true">CLASSIC</button>
      <button class="map-pill" data-map="doubledecker" type="button" role="tab" aria-selected="false">2-DECK</button>
      <button class="map-pill" data-map="giant" type="button" role="tab" aria-selected="false">GIANT</button>
    </div>

    <div class="hud-group">
      <div id="hud-balls" class="comic-box balls-card" aria-label="Balls remaining"></div>
      <button id="sfx-btn" class="comic-btn" type="button">SFX: ON</button>
      <button id="cam-btn" class="comic-btn" type="button">CAM: DYN</button>
      <button id="reset-btn" class="comic-btn" type="button">RESET</button>
    </div>
  </div>

  <div id="hud-status" class="pill-status" hidden>MULTIBALL!</div>

  <button id="launch-btn" class="comic-btn" type="button">HOLD LAUNCH</button>

  <div id="mobile-dock" aria-label="Touch controls">
    <button id="mob-left" class="mob-pad" type="button">◀ LEFT</button>
    <button id="mob-nudge" class="mob-pad" type="button">NUDGE</button>
    <button id="mob-right" class="mob-pad" type="button">RIGHT ▶</button>
  </div>

  <div id="hint-bar">A / D or ◀ ▶ Flippers · SPACE Launch · SHIFT Nudge · 1-3 Maps · C Camera</div>

  <div id="gameover-overlay" hidden>
    <div class="gameover-panel">
      <h2 class="gameover-title">GAME OVER</h2>
      <div id="final-score" class="gameover-score">0</div>
      <div class="gameover-meta">BEST <span id="final-best">0</span> · <span id="final-stats"></span></div>
      <button id="replay-btn" class="comic-btn" type="button">PLAY AGAIN</button>
    </div>
  </div>

  <script>${jsCode}</script>
</body>
</html>
`;

  const outPath = path.join(DIST, 'comic-pinball.html');
  fs.writeFileSync(outPath, html, 'utf8');
  const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
  console.log(`Built ${outPath} (${kb} KB)`);
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
