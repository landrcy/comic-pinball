import * as THREE from 'three';
import { PALETTE, SHARED_UNIFORMS } from './shaders.js';
import { BoilingParticleSystem } from './particles.js';
import { PinballPhysics } from './physics.js';
import { PinballTableView } from './table.js';
import { MAP_ORDER } from './maps.js';
import { SFX } from './audio.js';

function initApp() {
  const canvas = document.getElementById('game-canvas');
  const scoreCardEl = document.getElementById('score-card');
  const scoreEl = document.getElementById('hud-score');
  const bestEl = document.getElementById('hud-best');
  const multEl = document.getElementById('hud-mult');
  const comboEl = document.getElementById('hud-combo');
  const ballsEl = document.getElementById('hud-balls');
  const statusPillEl = document.getElementById('hud-status');
  const mapSwitcherEl = document.getElementById('map-switcher');
  const mapButtons = mapSwitcherEl ? Array.from(mapSwitcherEl.querySelectorAll('.map-pill')) : [];
  const launchBtn = document.getElementById('launch-btn');
  const sfxBtn = document.getElementById('sfx-btn');
  const camBtn = document.getElementById('cam-btn');
  const resetBtn = document.getElementById('reset-btn');
  const hintBar = document.getElementById('hint-bar');
  const mobileLeftBtn = document.getElementById('mob-left');
  const mobileRightBtn = document.getElementById('mob-right');
  const mobileNudgeBtn = document.getElementById('mob-nudge');
  const gameOverOverlay = document.getElementById('gameover-overlay');
  const finalScoreEl = document.getElementById('final-score');
  const finalBestEl = document.getElementById('final-best');
  const finalStatsEl = document.getElementById('final-stats');
  const replayBtn = document.getElementById('replay-btn');
  const flashVeil = document.getElementById('impact-veil');

  const haptic = (pattern) => {
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch {}
  };

  // Unlock real recorded CC0 WAV audio on first user gesture (iOS Safari + Desktop safe)
  const unlockAudio = () => SFX.unlock();
  window.addEventListener('pointerdown', unlockAudio, { passive: true });
  window.addEventListener('keydown', unlockAudio, { passive: true });

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x182036, 1);

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 260);
  let cameraMode = 'dynamic';

  // Hitstop, Camera Shake & HUD Pulse State
  let hitstopTimer = 0;
  let shakeTrauma = 0;
  let shakeKickX = 0;
  let shakeKickZ = 0;
  let zoomPunch = 0;
  let veilAlpha = 0;
  let veilColor = '#FFE600';
  let statusBannerTimer = 0;
  let scorePopTimer = 0;
  let lastBubblePopSfxMs = 0;
  let lastCaptiveTargetMs = 0;
  let lastSpinnerPillMs = 0;

  // 15-Type Event-Driven Boiling Particle System (ZERO random idle particles!)
  const particles = new BoilingParticleSystem(scene);

  function addImpactJuice({
    hitstop = 0.024,
    trauma = 0.35,
    kickX = 0,
    kickZ = 0,
    zoom = 0.45,
    flashColor = null,
    flashAlpha = 0,
  }) {
    hitstopTimer = Math.max(hitstopTimer, hitstop);
    shakeTrauma = Math.min(1.0, shakeTrauma + trauma);
    shakeKickX += kickX;
    shakeKickZ += kickZ;
    zoomPunch = Math.min(2.4, zoomPunch + zoom);
    if (flashColor && flashAlpha > veilAlpha) {
      veilColor = flashColor;
      veilAlpha = flashAlpha;
    }
  }

  function showStatusPill(text, bgColor = '#FFE600', duration = 1.6) {
    statusPillEl.textContent = text;
    statusPillEl.style.background = bgColor;
    statusPillEl.style.color = bgColor === '#FF006E' || bgColor === '#FF1E38' ? '#FFFDF5' : '#0D0D14';
    statusPillEl.hidden = false;
    statusBannerTimer = duration;
  }

  function syncMapButtons(activeId) {
    for (const btn of mapButtons) {
      const isMatch = btn.dataset.map === activeId;
      btn.classList.toggle('is-active', isMatch);
      btn.setAttribute('aria-selected', isMatch ? 'true' : 'false');
    }
  }

  // Camera Rig State (dynamically computed per mapConfig!)
  const baseCamPos = new THREE.Vector3();
  const baseCamLook = new THREE.Vector3();
  const curLook = new THREE.Vector3(1.0, 0, 1.5);
  const curPos = new THREE.Vector3(1.0, 34, 24);

  let tableView = null;
  let initialized = false;

  const physics = new PinballPhysics({
    onBallSpawn(ball) { tableView?.addBallMesh(ball); },
    onBallRemove(ball) { tableView?.removeBallMesh(ball); },
    onMapChange(mapConfig) {
      particles.clear?.();
      tableView?.rebuild();
      syncMapButtons(mapConfig.id);
      computeBaseCamera();
      curPos.copy(baseCamPos);
      curLook.copy(baseCamLook);
      if (initialized) {
        showStatusPill(`${mapConfig.name} TABLE`, mapConfig.id === 'giant' ? '#FF006E' : '#00D4FF', 1.4);
      }
      updateHud();
    },
    onReset() {
      tableView?.syncAllBalls();
      gameOverOverlay.hidden = true;
      hintBar.classList.remove('is-hidden');
      if (statusBannerTimer <= 0) statusPillEl.hidden = true;
      updateHud();
    },
    onPlungerRelease(x, z, power) {
      particles.emitPlungerLaunch(x, z, power);
      addImpactJuice({ hitstop: 0.018, trauma: 0.28 + power * 0.2, kickZ: 0.65, zoom: 0.35 });
      haptic(18);
      hintBar.classList.add('is-hidden');
    },
    onBumperHit(x, z, color, intensity = 1, nx = 0, nz = 0) {
      const cfg = physics.mapConfig;
      const hitBm = physics.bumpers.find((b) => Math.hypot(b.x - x, b.z - z) < 0.8);
      const y = hitBm?.deck === 1 && cfg?.upperDeck ? cfg.upperDeck.y + 0.65 : 0.65;
      particles.emitBumperBurst(x, z, color, intensity, y);
      haptic(16);
      addImpactJuice({
        hitstop: 0.032,
        trauma: 0.44 * intensity,
        kickX: -nx * 0.55,
        kickZ: -nz * 0.55,
        zoom: 0.65,
        flashColor: '#FF1E38',
        flashAlpha: 0.14,
      });
    },
    onOrbitShot(x, z, side) {
      for (let i = 0; i < 4; i++) {
        particles.spawnChevron({
          x, y: 0.85, z: z - i * 0.6,
          vx: -side * 2.5, vy: 1.8, vz: -16,
          scale: 0.9, life: 0.34, color: i % 2 === 0 ? PALETTE.magenta : PALETTE.yellow,
        });
      }
      particles.spawnVortex({ x, y: 0.6, z, vy: 7.5, startScale: 0.5, endScale: 2.6, life: 0.38, color: PALETTE.magenta });
      haptic(14);
      addImpactJuice({ hitstop: 0.018, trauma: 0.24, zoom: 0.35 });
      showStatusPill(side < 0 ? 'LEFT ORBIT' : 'RIGHT ORBIT', '#FF006E', 1.2);
    },
    onSlingshotHit(x, z, nx, nz, color) {
      particles.emitElectricBurst(x, z, nx, nz, color, 1.0);
      haptic(12);
      addImpactJuice({ hitstop: 0.024, trauma: 0.34, kickX: -nx * 0.5, kickZ: -nz * 0.35, zoom: 0.42 });
    },
    onDropTargetHit(x, z, nx, nz, color) {
      particles.emitTargetShatter(x, z, nx, nz, color, false);
      haptic(22);
      addImpactJuice({ hitstop: 0.04, trauma: 0.52, kickZ: 0.55, zoom: 0.8, flashColor: '#FFE600', flashAlpha: 0.16 });
    },
    onStandupHit(x, z, nx, nz, color) {
      particles.emitTargetShatter(x, z, nx, nz, color, true);
      haptic(16);
      addImpactJuice({ hitstop: 0.03, trauma: 0.40, kickX: -nx * 0.5, zoom: 0.6, flashColor: '#FFE600', flashAlpha: 0.12 });
    },
    onOverdriveStart() {
      particles.emitMultiballEruption();
      haptic([20, 25, 30]);
      addImpactJuice({ hitstop: 0.055, trauma: 0.72, zoom: 1.2, flashColor: '#FFE600', flashAlpha: 0.22 });
      showStatusPill('2× OVERDRIVE!', '#FFE600', 2.2);
    },
    onRolloverHit(x, z, color) {
      particles.emitElectricBurst(x, z, 0, 1, color, 0.72);
      addImpactJuice({ hitstop: 0.012, trauma: 0.16, zoom: 0.2 });
    },
    onMultiplierUp(mult) {
      const cfg = physics.mapConfig;
      const cx = ((cfg.leftWallX ?? -11) + (cfg.rightWallX ?? 11)) * 0.5;
      const topZ = (cfg.topArchZ ?? -14) - (cfg.topArchRz ?? 10.6) * 0.55;
      particles.emitMultiplierCelebration?.(cx, 1.0, topZ, mult);
      haptic([18, 30, 24]);
      addImpactJuice({ hitstop: 0.042, trauma: 0.5, zoom: 0.9, flashColor: '#FFE600', flashAlpha: 0.18 });
      if (performance.now() - lastCaptiveTargetMs > 120) {
        showStatusPill(`${mult}× MULTIPLIER`, '#FFE600', 1.8);
      }
    },
    onSpinnerSpin(x, y, z, omega, _deck) {
      const intensity = Math.min(1.6, Math.max(0.55, Math.abs(omega) / 28));
      particles.emitSpinnerBurst?.(x, y, z, intensity);
      SFX.play('rollover', Math.min(1.1, 0.55 + intensity * 0.35));
      haptic(8);
      addImpactJuice({ hitstop: 0.008, trauma: 0.16 * intensity, zoom: 0.16 });
      const nowMs = performance.now();
      if (Math.abs(omega) >= 22 && nowMs - lastSpinnerPillMs > 900) {
        lastSpinnerPillMs = nowMs;
        showStatusPill(`SPINNER ×${physics.multiplier}`, '#FFE600', 1.15);
      }
    },
    onCaptiveBash(x, y, z, _deck) {
      particles.emitCaptiveBash?.(x, y, z, false);
      SFX.play('ball_clack', 1.05);
      haptic(16);
      addImpactJuice({ hitstop: 0.024, trauma: 0.36, kickZ: -0.45, zoom: 0.45 });
    },
    onCaptiveTarget(x, y, z, newMult, _deck) {
      lastCaptiveTargetMs = performance.now();
      particles.emitCaptiveBash?.(x, y, z, true);
      particles.emitMultiplierCelebration?.(x, y + 0.3, z, newMult);
      SFX.play('drop_target', 1.15);
      haptic([20, 25, 28]);
      addImpactJuice({
        hitstop: 0.048,
        trauma: 0.62,
        kickZ: -0.6,
        zoom: 1.0,
        flashColor: '#FFE600',
        flashAlpha: 0.22,
      });
      showStatusPill(`CAPTIVE +2× (${newMult}×)`, '#FFE600', 2.0);
    },
    onMagnetHold(x, y, z, _deck) {
      particles.emitMagnetZap?.(x, y, z);
      SFX.play('ramp_enter', 0.85);
      haptic(15);
      addImpactJuice({
        hitstop: 0.022,
        trauma: 0.32,
        zoom: 0.55,
        flashColor: '#00D4FF',
        flashAlpha: 0.16,
      });
      showStatusPill('MAGNET LOCK', '#00D4FF', 1.25);
    },
    onMagnetRelease(x, y, z, isMultiball, _deck) {
      particles.emitMagnetZap?.(x, y, z);
      SFX.play(isMultiball ? 'multiball' : 'slingshot', 1.1);
      haptic([18, 20, 26]);
      addImpactJuice({
        hitstop: 0.036,
        trauma: 0.52,
        zoom: 0.85,
        flashColor: isMultiball ? '#FF006E' : '#00D4FF',
        flashAlpha: 0.22,
      });
      if (!isMultiball) {
        showStatusPill('MAGNET BLAST!', '#00D4FF', 1.25);
      }
    },
    onKickbackSave(x, y, z) {
      particles.emitKickbackBlast?.(x, y, z);
      SFX.play('plunger_release', 1.15);
      haptic([22, 20, 28]);
      addImpactJuice({
        hitstop: 0.042,
        trauma: 0.58,
        kickZ: -0.85,
        zoom: 0.9,
        flashColor: '#FFE600',
        flashAlpha: 0.22,
      });
      showStatusPill('KICKBACK!', '#FFE600', 1.7);
    },
    onDeckChange(x, y, z, toDeck, viaHole) {
      if (toDeck === 1) {
        particles.emitMultiplierCelebration?.(x, y, z, physics.multiplier);
        SFX.play('ramp_enter', 1.0);
        haptic(20);
        addImpactJuice({
          hitstop: 0.03,
          trauma: 0.40,
          zoom: 0.7,
          flashColor: '#00D4FF',
          flashAlpha: 0.18,
        });
        showStatusPill('UPPER DECK!', '#00D4FF', 1.6);
      } else {
        particles.emitDeckDrop?.(x, y, z, Boolean(viaHole));
        SFX.play(viaHole ? 'multiball' : 'bumper_alt', viaHole ? 1.0 : 0.85);
        haptic(viaHole ? [18, 22, 26] : 14);
        addImpactJuice({
          hitstop: viaHole ? 0.042 : 0.02,
          trauma: viaHole ? 0.55 : 0.30,
          zoom: viaHole ? 0.88 : 0.40,
          flashColor: viaHole ? '#00D4FF' : null,
          flashAlpha: viaHole ? 0.22 : 0,
        });
        if (viaHole) {
          showStatusPill('DROP HOLE!', '#00D4FF', 1.7);
        }
      }
    },
    onRampEnter(x, z) {
      particles.emitBumperBurst(x, z, PALETTE.cyan, 1.15);
      particles.spawnVortex({ x, y: 0.6, z, vy: 8.0, startScale: 0.6, endScale: 3.2, life: 0.45, color: PALETTE.cyan });
      haptic(20);
      addImpactJuice({ hitstop: 0.045, trauma: 0.48, kickZ: -0.65, zoom: 0.95, flashColor: '#00D4FF', flashAlpha: 0.18 });
      showStatusPill('RAMP COMBO!', '#00D4FF', 1.4);
    },
    onRampComplete(x, z) {
      particles.emitElectricBurst(x, z, 0, 1, PALETTE.cyan, 0.85);
    },
    onFlipperHit(x, z, vx, vz) {
      particles.emitFlipperHit(x, z, vx, vz);
      haptic(8);
      addImpactJuice({ hitstop: 0.014, trauma: 0.16, kickZ: -0.25, zoom: 0.2 });
    },
    onBallClack(x, z) {
      particles.emitElectricBurst(x, z, 0, 0, PALETTE.paper, 0.65);
      addImpactJuice({ hitstop: 0.016, trauma: 0.2, zoom: 0.25 });
    },
    onBallTrail(x, y, z, vx, vz, color, onRamp) {
      particles.emitBallTrail(x, y, z, vx, vz, color, onRamp);
    },
    onUnjam(x, z) {
      particles.spawnRing({ x, y: 0.65, z, startScale: 0.4, endScale: 2.2, life: 0.22, color: PALETTE.cyan });
    },
    onNudge(dirX) {
      haptic(14);
      addImpactJuice({ hitstop: 0.01, trauma: 0.42, kickX: dirX * 0.95, kickZ: -0.45, zoom: 0.3 });
    },
    onBallSaved() {
      const cfg = physics.mapConfig;
      const cx = ((cfg.leftWallX ?? -11) + (cfg.rightWallX ?? 11)) * 0.5;
      particles.emitBumperBurst(cx, (cfg.drainZ ?? 21.8) - 3.0, PALETTE.cyan, 1.1);
      haptic([15, 25, 20]);
      addImpactJuice({ hitstop: 0.035, trauma: 0.45, zoom: 0.7, flashColor: '#00D4FF', flashAlpha: 0.2 });
      showStatusPill('BALL SAVED', '#00D4FF', 1.6);
    },
    onMultiball(isJackpot) {
      particles.emitMultiballEruption();
      haptic([25, 30, 35]);
      addImpactJuice({ hitstop: 0.065, trauma: 0.85, zoom: 1.5, flashColor: '#FF006E', flashAlpha: 0.28 });
      showStatusPill(isJackpot ? 'JACKPOT +3500' : 'MULTIBALL!', '#FF006E', 2.4);
    },
    onBallDrain(_ballsLeft) {
      const cfg = physics.mapConfig;
      const cx = ((cfg.leftWallX ?? -11) + (cfg.rightWallX ?? 11)) * 0.5;
      particles.emitBumperBurst(cx, (cfg.drainZ ?? 21.8) - 0.8, PALETTE.crimson, 0.95);
      haptic(25);
      addImpactJuice({ hitstop: 0.03, trauma: 0.5, kickZ: 0.7, flashColor: '#FF1E38', flashAlpha: 0.18 });
    },
    onGameOver() {
      finalScoreEl.textContent = physics.score.toLocaleString();
      finalBestEl.textContent = physics.bestScore.toLocaleString();
      finalStatsEl.textContent =
        `${physics.bumpersHit} BUMPERS · ${physics.rampsCleared} RAMPS · ${physics.bubblesPopped} BUBBLES`;
      gameOverOverlay.hidden = false;
    },
  }, 'classic');

  // BUBBLE-POP SCORING: bigger popping bubbles award bigger points + sparkle + throttled pop audio!
  particles.onBubblePop = ({ x, y, z, scale, color, isMega } = {}) => {
    const s = Number.isFinite(scale) ? scale : 0.6;
    const mega = Boolean(isMega);
    const basePts = Math.max(15, Math.round(Math.pow(s, 1.85) * 95 * (mega ? 1.6 : 1.0)));
    physics.addBubblePoints(basePts, s);

    if (s >= 0.75 || mega) {
      particles.emitBubblePopSparkle?.(x, y, z, color, mega);
    }

    const nowMs = performance.now();
    if (nowMs - lastBubblePopSfxMs >= 50) {
      lastBubblePopSfxMs = nowMs;
      SFX.play('bubble_pop', mega ? 1.0 : Math.min(0.85, 0.4 + s * 0.35));
    }

    if (mega && scoreCardEl) {
      scorePopTimer = 0.14;
      scoreCardEl.classList.add('is-mega-pop');
    }
  };

  tableView = new PinballTableView(scene, physics);

  // Dynamic Adaptive Camera for ALL 3 Maps (Classic, Double Decker, Giant Mega-Board!)
  function computeBaseCamera() {
    const cfg = physics.mapConfig;
    const pfW = cfg.playfieldWidth ?? 26.0;
    const pfL = cfg.playfieldLength ?? 48.0;
    const pfCx = cfg.playfieldCx ?? 1.0;
    const pfCz = cfg.playfieldCz ?? -1.5;
    const isGiant = cfg.id === 'giant';
    const isDoubleDecker = cfg.id === 'doubledecker';

    const w = window.innerWidth;
    const h = window.innerHeight;
    const aspect = w / Math.max(h, 1);
    const isPortraitPhone = aspect < 0.78;
    const isShortLandscape = h < 520 && aspect > 1.25;

    camera.aspect = aspect;
    camera.fov = isPortraitPhone ? 44 : isShortLandscape ? 46 : 41;
    camera.updateProjectionMatrix();

    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);

    let dist;
    let pitch;
    let lookZ;

    if (cameraMode === 'full') {
      const padW = isPortraitPhone ? 5.2 : 3.4;
      const padL = isPortraitPhone ? 7.0 : 4.2;
      const widthNeed = ((pfW + padW) / 2) / Math.tan(hFov / 2);
      const heightNeed = ((pfL + padL) / 2) / Math.tan(vFov / 2);
      dist = Math.max(widthNeed, heightNeed) * 1.02;
      pitch = isDoubleDecker ? 1.01 : 0.98;
      lookZ = pfCz + (isPortraitPhone ? 3.0 : 0.6);
    } else if (isGiant) {
      // Giant Mega-Board: slightly zoomed-in punchy arcade camera that smoothly tracks the ball along Z!
      if (isPortraitPhone) {
        const widthNeed = ((pfW + 2.6) / 2) / Math.tan(hFov / 2);
        const heightNeed = ((pfL * 0.74) / 2) / Math.tan(vFov / 2);
        dist = Math.max(widthNeed, heightNeed) * 0.97;
        pitch = 0.92;
        lookZ = pfCz + 4.5;
      } else {
        const widthNeed = ((pfW + 1.8) / 2) / Math.tan(hFov / 2);
        const heightNeed = ((pfL * 0.66) / 2) / Math.tan(vFov / 2);
        dist = Math.max(widthNeed * 0.92, heightNeed) * (isShortLandscape ? 1.05 : 0.95);
        pitch = isShortLandscape ? 0.97 : 0.86;
        lookZ = pfCz + 3.2;
      }
    } else {
      // Classic & Double Decker crisp full-table framing
      if (isPortraitPhone) {
        const widthNeed = ((pfW + 2.6) / 2) / Math.tan(hFov / 2);
        const heightNeed = ((pfL - 2.6) / 2) / Math.tan(vFov / 2);
        dist = Math.max(widthNeed, heightNeed) * 0.96;
        pitch = isDoubleDecker ? 0.96 : 0.94;
        lookZ = pfCz + 3.5;
      } else {
        const widthNeed = ((pfW + 1.8) / 2) / Math.tan(hFov / 2);
        const heightNeed = ((pfL * 0.94) / 2) / Math.tan(vFov / 2);
        dist = Math.max(widthNeed * 0.94, heightNeed) * (isShortLandscape ? 1.05 : 1.00);
        pitch = isShortLandscape ? 0.98 : (isDoubleDecker ? 0.94 : 0.92);
        lookZ = pfCz + 1.2;
      }
    }

    baseCamLook.set(pfCx, isDoubleDecker ? 0.55 : 0.0, lookZ);
    baseCamPos.set(
      pfCx,
      Math.sin(pitch) * dist,
      baseCamLook.z + Math.cos(pitch) * dist * 1.02
    );

    if (w <= 820) {
      hintBar.textContent = 'TAP SIDES OR PADS · HOLD LAUNCH';
    } else {
      hintBar.textContent = 'A / D or ◀ ▶ Flippers · SPACE Launch · SHIFT Nudge · 1-3 Maps · C Camera';
    }
  }

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    SHARED_UNIFORMS.uResolution.value.set(w, h);
    computeBaseCamera();
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 120));
  resize();
  curPos.copy(baseCamPos);
  curLook.copy(baseCamLook);
  syncMapButtons(physics.mapId);
  initialized = true;

  // HUD Update
  let lastScore = -1;
  let lastBest = -1;
  let lastMultText = '';
  let lastCombo = -1;
  let lastBalls = -1;
  let lastShooter = null;

  function updateHud() {
    if (physics.score !== lastScore) {
      lastScore = physics.score;
      scoreEl.textContent = physics.score.toLocaleString();
    }
    if (physics.bestScore !== lastBest) {
      lastBest = physics.bestScore;
      bestEl.textContent = physics.bestScore.toLocaleString();
    }
    const effMult = physics.multiplier * (physics.overdriveTimer > 0 ? 2 : 1);
    const multText = physics.overdriveTimer > 0 ? `${effMult}× OD` : `${effMult}×`;
    if (multText !== lastMultText) {
      lastMultText = multText;
      multEl.textContent = multText;
      multEl.style.background = physics.overdriveTimer > 0 ? '#00D4FF' : '#FFE600';
    }
    if (physics.combo !== lastCombo) {
      lastCombo = physics.combo;
      if (physics.combo >= 3) {
        comboEl.textContent = `${physics.combo} HIT`;
        comboEl.hidden = false;
      } else {
        comboEl.hidden = true;
      }
    }
    if (physics.ballsLeft !== lastBalls) {
      lastBalls = physics.ballsLeft;
      ballsEl.innerHTML = '';
      for (let i = 0; i < 3; i++) {
        const dot = document.createElement('span');
        dot.className = 'ball-pip' + (i < physics.ballsLeft ? ' is-live' : '');
        ballsEl.appendChild(dot);
      }
    }
    const inShooter = physics.hasBallInShooter() && !physics.gameOver;
    if (inShooter !== lastShooter) {
      lastShooter = inShooter;
      launchBtn.hidden = !inShooter;
    }
  }
  updateHud();

  // Map Switcher Pill Listeners
  for (const btn of mapButtons) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const targetMap = btn.dataset.map;
      if (targetMap && targetMap !== physics.mapId) {
        physics.setMap(targetMap);
      }
    });
  }

  // Unified Multi-Input Flipper State
  const keyFlip = { left: false, right: false };
  const activePointers = new Map();

  function syncFlippers() {
    let left = keyFlip.left;
    let right = keyFlip.right;
    for (const side of activePointers.values()) {
      if (side < 0) left = true;
      if (side > 0) right = true;
    }
    physics.setFlipper(-1, left);
    physics.setFlipper(1, right);
    mobileLeftBtn?.classList.toggle('is-pressed', left);
    mobileRightBtn?.classList.toggle('is-pressed', right);
  }

  const plungeKeys = new Set(['Space', 'ArrowDown', 'Enter', 'KeyS']);

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp'].includes(e.code)) e.preventDefault();
    if (e.code === 'KeyA' || e.code === 'ArrowLeft' || e.code === 'KeyZ') {
      keyFlip.left = true; syncFlippers();
    } else if (e.code === 'KeyD' || e.code === 'ArrowRight' || e.code === 'Slash') {
      keyFlip.right = true; syncFlippers();
    } else if (plungeKeys.has(e.code)) {
      if (physics.gameOver) physics.resetGame();
      else physics.setPlunger(true);
    } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyW' || e.code === 'ArrowUp') {
      physics.nudge(e.code === 'ShiftLeft' ? 1 : e.code === 'ShiftRight' ? -1 : 0);
    } else if (e.code === 'KeyC') {
      toggleCameraMode();
    } else if (e.code === 'KeyM') {
      toggleMute();
    } else if (e.code === 'KeyR') {
      physics.resetGame();
    } else if (e.code === 'Digit1') {
      if (physics.mapId !== MAP_ORDER[0]) physics.setMap(MAP_ORDER[0]);
    } else if (e.code === 'Digit2') {
      if (physics.mapId !== MAP_ORDER[1]) physics.setMap(MAP_ORDER[1]);
    } else if (e.code === 'Digit3') {
      if (physics.mapId !== MAP_ORDER[2]) physics.setMap(MAP_ORDER[2]);
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyA' || e.code === 'ArrowLeft' || e.code === 'KeyZ') {
      keyFlip.left = false; syncFlippers();
    } else if (e.code === 'KeyD' || e.code === 'ArrowRight' || e.code === 'Slash') {
      keyFlip.right = false; syncFlippers();
    } else if (plungeKeys.has(e.code)) {
      physics.setPlunger(false);
    }
  });

  window.addEventListener('blur', () => {
    keyFlip.left = false; keyFlip.right = false; activePointers.clear(); syncFlippers();
  });

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    activePointers.set(e.pointerId, e.clientX - rect.left < rect.width * 0.5 ? -1 : 1);
    syncFlippers();
  });
  canvas.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  function bindFlipperPad(btn, side) {
    if (!btn) return;
    btn.addEventListener('pointerdown', (e) => {
      e.stopPropagation(); e.preventDefault();
      activePointers.set(e.pointerId, side);
      syncFlippers();
    });
    btn.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  }
  bindFlipperPad(mobileLeftBtn, -1);
  bindFlipperPad(mobileRightBtn, 1);

  if (mobileNudgeBtn) {
    mobileNudgeBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation(); e.preventDefault();
      mobileNudgeBtn.classList.add('is-pressed');
      physics.nudge(0);
    });
    const clearNudge = () => mobileNudgeBtn.classList.remove('is-pressed');
    mobileNudgeBtn.addEventListener('pointerup', clearNudge);
    mobileNudgeBtn.addEventListener('pointercancel', clearNudge);
    mobileNudgeBtn.addEventListener('pointerleave', clearNudge);
  }

  const endPointer = (e) => {
    if (activePointers.has(e.pointerId)) {
      activePointers.delete(e.pointerId);
      syncFlippers();
    }
  };
  window.addEventListener('pointerup', endPointer);
  window.addEventListener('pointercancel', endPointer);

  launchBtn.addEventListener('pointerdown', (e) => {
    e.stopPropagation(); e.preventDefault();
    launchBtn.classList.add('is-charging');
    physics.setPlunger(true);
  });
  launchBtn.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  const endLaunch = (e) => {
    if (physics.plungerCharging) {
      e.stopPropagation();
      launchBtn.classList.remove('is-charging');
      physics.setPlunger(false);
    }
  };
  launchBtn.addEventListener('pointerup', endLaunch);
  launchBtn.addEventListener('pointerleave', endLaunch);
  launchBtn.addEventListener('pointercancel', endLaunch);

  function toggleMute() {
    SFX.unlock();
    SFX.setMuted(!SFX.muted);
    sfxBtn.textContent = SFX.muted ? 'SFX: OFF' : 'SFX: ON';
    sfxBtn.style.background = SFX.muted ? '#E2DDD0' : '#FFFDF5';
  }
  sfxBtn?.addEventListener('click', (e) => { e.stopPropagation(); toggleMute(); });

  function toggleCameraMode() {
    cameraMode = cameraMode === 'dynamic' ? 'full' : 'dynamic';
    camBtn.textContent = cameraMode === 'dynamic' ? 'CAM: DYN' : 'CAM: FULL';
    computeBaseCamera();
  }
  camBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleCameraMode(); });
  resetBtn.addEventListener('click', (e) => { e.stopPropagation(); physics.resetGame(); });
  replayBtn.addEventListener('click', (e) => { e.stopPropagation(); physics.resetGame(); });

  // QA Hooks
  function launchBallImpl(power = 0.85) {
    physics.plungerCharging = true;
    physics.plungerCharge = power;
    physics.releasePlunger();
  }

  window.__PINBALL__ = {
    physics,
    particles,
    tableView,
    SFX,
    setMap(id) {
      physics.setMap(id);
      return physics.mapId;
    },
    getMap() {
      return physics.mapId;
    },
    launch: launchBallImpl,
    launchBall: launchBallImpl,
    setFlipper(side, pressed) {
      const s = side === 'left' ? -1 : side === 'right' ? 1 : Number(side);
      if (s < 0) keyFlip.left = Boolean(pressed);
      else if (s > 0) keyFlip.right = Boolean(pressed);
      syncFlippers();
    },
    triggerMultiball() { physics.triggerMultiball(); },
    showcaseParticles() {
      const cfg = physics.mapConfig;
      for (const bm of physics.bumpers.slice(0, 3)) {
        const y = bm.deck === 1 && cfg.upperDeck ? cfg.upperDeck.y + 0.65 : 0.65;
        particles.emitBumperBurst(bm.x, bm.z, bm.color, 1.2, y);
      }
      if (physics.spinners[0]) {
        const s = physics.spinners[0];
        const sy = s.deck === 1 && cfg.upperDeck ? cfg.upperDeck.y + 0.85 : 0.85;
        particles.emitSpinnerBurst?.(s.x, sy, s.z, 1.25);
      }
      if (physics.captiveBalls[0]) {
        const cb = physics.captiveBalls[0];
        const cy = cb.deck === 1 && cfg.upperDeck ? cfg.upperDeck.y + 0.75 : 0.75;
        particles.emitCaptiveBash?.(cb.laneX, cy, cb.zEnd, true);
      }
      if (physics.magnets[0]) {
        const m = physics.magnets[0];
        const my = m.deck === 1 && cfg.upperDeck ? cfg.upperDeck.y + 0.75 : 0.75;
        particles.emitMagnetZap?.(m.x, my, m.z);
      }
    },
    getState() {
      const activeParticles = typeof particles.getActiveCount === 'function'
        ? particles.getActiveCount()
        : (
            particles.bubbles.filter((p) => p.active).length +
            particles.rings.filter((p) => p.active).length +
            particles.shards.filter((p) => p.active).length +
            particles.bolts.filter((p) => p.active).length +
            particles.splats.filter((p) => p.active).length +
            particles.chevrons.filter((p) => p.active).length +
            particles.vortices.filter((p) => p.active).length
          );
      return {
        mapId: physics.mapId,
        score: physics.score,
        bestScore: physics.bestScore,
        ballsLeft: physics.ballsLeft,
        activeBalls: physics.balls.length,
        multiplier: physics.multiplier,
        bubblesPopped: physics.bubblesPopped,
        multiballActive: physics.multiballActive,
        gameOver: physics.gameOver,
        bumpersHit: physics.bumpersHit,
        rampsCleared: physics.rampsCleared,
        sfxBuffersLoaded: SFX.buffers.size,
        activeParticles,
        balls: physics.balls.map((b) => ({
          x: b.x,
          y: b.y,
          z: b.z,
          vx: b.vx,
          vy: b.vy || 0,
          vz: b.vz,
          deck: b.deck || 0,
          speed: Math.hypot(b.vx, b.vy || 0, b.vz),
          rampIndex: b.rampIndex,
        })),
      };
    },
  };

  let lastTime = performance.now();
  let elapsed = 0;

  function animate(now) {
    requestAnimationFrame(animate);
    const rawDt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    elapsed += rawDt;

    SHARED_UNIFORMS.uTime.value = elapsed;
    const targetBoilBoost = physics.multiballActive ? 1.85 : (hitstopTimer > 0 ? 2.15 : 1.0);
    SHARED_UNIFORMS.uGlobalBoilBoost.value +=
      (targetBoilBoost - SHARED_UNIFORMS.uGlobalBoilBoost.value) * Math.min(1, rawDt * 12);

    let simDt = rawDt;
    if (hitstopTimer > 0) {
      hitstopTimer = Math.max(0, hitstopTimer - rawDt);
      simDt = 0;
    }

    if (simDt > 0) {
      physics.step(simDt);
      tableView.update(simDt, elapsed);
    }

    particles.update(simDt > 0 ? simDt : rawDt * 0.25);

    if (scorePopTimer > 0) {
      scorePopTimer -= rawDt;
      if (scorePopTimer <= 0 && scoreCardEl) {
        scoreCardEl.classList.remove('is-mega-pop');
      }
    }

    if (statusBannerTimer > 0) {
      statusBannerTimer -= rawDt;
      if (statusBannerTimer <= 0) {
        if (physics.multiballActive) {
          statusPillEl.textContent = 'MULTIBALL';
          statusPillEl.style.background = '#FF006E';
          statusPillEl.style.color = '#FFFDF5';
          statusPillEl.hidden = false;
        } else {
          statusPillEl.hidden = true;
        }
      }
    } else if (!physics.multiballActive && !statusPillEl.hidden) {
      statusPillEl.hidden = true;
    }

    if (veilAlpha > 0.005) {
      veilAlpha = Math.max(0, veilAlpha - rawDt * 2.2);
      flashVeil.style.background = veilColor;
      flashVeil.style.opacity = veilAlpha.toFixed(3);
    } else if (flashVeil.style.opacity !== '0') {
      flashVeil.style.opacity = '0';
    }

    let followX = 0;
    let followZ = 0;
    let followY = 0;
    if (cameraMode === 'dynamic' && physics.balls.length > 0) {
      const cfg = physics.mapConfig;
      const isGiant = cfg.id === 'giant';
      const isPortrait = window.innerWidth / Math.max(window.innerHeight, 1) < 0.78;

      // Primary ball: lowest active playfield ball (highest Z) or average across active balls
      let avgX = 0;
      let avgZ = 0;
      let avgY = 0;
      for (const b of physics.balls) {
        avgX += b.x;
        avgZ += b.z;
        avgY += b.y;
      }
      avgX /= physics.balls.length;
      avgZ /= physics.balls.length;
      avgY /= physics.balls.length;

      const relX = avgX - (cfg.playfieldCx ?? 1.0);
      const relZ = avgZ - (cfg.playfieldCz ?? -1.5);

      if (isGiant) {
        followX = THREE.MathUtils.clamp(relX * (isPortrait ? 0.14 : 0.20), -3.2, 3.2);
        followZ = THREE.MathUtils.clamp(relZ * (isPortrait ? 0.42 : 0.56), -14.0, 10.5);
      } else {
        followX = THREE.MathUtils.clamp(relX * (isPortrait ? 0.10 : 0.14), -2.0, 2.0);
        followZ = THREE.MathUtils.clamp(relZ * (isPortrait ? 0.22 : 0.36), -8.5, 5.2);
      }

      if (cfg.upperDeck && avgY > cfg.upperDeck.y) {
        followY = 1.1;
      }
    }

    const desiredLookX = baseCamLook.x + followX * 0.45;
    const desiredLookY = baseCamLook.y + followY * 0.55;
    const desiredLookZ = baseCamLook.z + followZ * 0.85;
    const desiredPosX = baseCamPos.x + followX * 0.55;
    const desiredPosY = baseCamPos.y + followY * 0.35 - zoomPunch * 0.9;
    const desiredPosZ = baseCamPos.z + followZ * 0.85 - zoomPunch * 0.65;

    const damp = 1 - Math.exp(-6.5 * rawDt);
    curLook.x += (desiredLookX - curLook.x) * damp;
    curLook.y += (desiredLookY - curLook.y) * damp;
    curLook.z += (desiredLookZ - curLook.z) * damp;
    curPos.x += (desiredPosX - curPos.x) * damp;
    curPos.y += (desiredPosY - curPos.y) * damp;
    curPos.z += (desiredPosZ - curPos.z) * damp;

    shakeTrauma = Math.max(0, shakeTrauma - rawDt * 2.4);
    zoomPunch = Math.max(0, zoomPunch - rawDt * 5.5);
    shakeKickX *= Math.exp(-14 * rawDt);
    shakeKickZ *= Math.exp(-14 * rawDt);

    const shakeMag = shakeTrauma * shakeTrauma * 0.95;
    const jitterX = (Math.random() * 2 - 1) * shakeMag + shakeKickX;
    const jitterY = (Math.random() * 2 - 1) * shakeMag * 0.55;
    const jitterZ = (Math.random() * 2 - 1) * shakeMag + shakeKickZ;

    camera.position.set(curPos.x + jitterX, curPos.y + jitterY, curPos.z + jitterZ);
    camera.lookAt(curLook.x + jitterX * 0.4, curLook.y, curLook.z + jitterZ * 0.4);

    if (physics.plungerCharging) {
      launchBtn.style.setProperty('--charge', `${Math.round(physics.plungerCharge * 100)}%`);
    } else {
      launchBtn.style.setProperty('--charge', '0%');
    }

    updateHud();
    renderer.render(scene, camera);
  }

  requestAnimationFrame(animate);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
