import * as THREE from 'three';
import { PALETTE, SHARED_UNIFORMS } from './shaders.js';
import { BoilingParticleSystem } from './particles.js';
import { PinballPhysics } from './physics.js';
import { PinballTableView } from './table.js';

function initApp() {
  const canvas = document.getElementById('game-canvas');
  const scoreEl = document.getElementById('hud-score');
  const bestEl = document.getElementById('hud-best');
  const multEl = document.getElementById('hud-mult');
  const comboEl = document.getElementById('hud-combo');
  const ballsEl = document.getElementById('hud-balls');
  const statusPillEl = document.getElementById('hud-status');
  const launchBtn = document.getElementById('launch-btn');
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

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x182036, 1);

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 220);
  let cameraMode = 'dynamic'; // 'dynamic' (full-screen zoomed follow) | 'full' (entire board locked)

  // Hitstop & Camera Shake State
  let hitstopTimer = 0;
  let shakeTrauma = 0;
  let shakeKickX = 0;
  let shakeKickZ = 0;
  let zoomPunch = 0;
  let veilAlpha = 0;
  let veilColor = '#FFE600';
  let statusBannerTimer = 0;

  // 10-Type Event-Driven Boiling Particle System (ZERO random idle particles!)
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
    zoomPunch = Math.min(2.2, zoomPunch + zoom);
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

  let tableView = null;
  const physics = new PinballPhysics({
    onBallSpawn(ball) { tableView?.addBallMesh(ball); },
    onBallRemove(ball) { tableView?.removeBallMesh(ball); },
    onReset() {
      tableView?.syncAllBalls();
      gameOverOverlay.hidden = true;
      hintBar.classList.remove('is-hidden');
      statusPillEl.hidden = true;
      statusBannerTimer = 0;
      updateHud();
    },
    onPlungerRelease(x, z, power) {
      particles.emitPlungerLaunch(x, z, power);
      addImpactJuice({ hitstop: 0.018, trauma: 0.28 + power * 0.2, kickZ: 0.65, zoom: 0.35 });
      haptic(18);
      hintBar.classList.add('is-hidden');
    },
    onBumperHit(x, z, color, intensity = 1, nx = 0, nz = 0) {
      particles.emitBumperBurst(x, z, color, intensity);
      haptic(16);
      addImpactJuice({
        hitstop: 0.032,
        trauma: 0.44 * intensity,
        kickX: -nx * 0.55,
        kickZ: -nz * 0.55,
        zoom: 0.65,
        flashColor: color === PALETTE.cyan ? '#00D4FF' : color === PALETTE.magenta ? '#FF006E' : '#FFE600',
        flashAlpha: 0.14,
      });
    },
    onWhirlHit(x, z, nx, nz) {
      particles.emitElectricBurst(x, z, nx, nz, PALETTE.yellow, 1.25);
      particles.spawnVortex({ x, y: 0.7, z, vy: 8.0, startScale: 0.6, endScale: 3.4, life: 0.42, color: PALETTE.cyan });
      haptic(18);
      addImpactJuice({ hitstop: 0.034, trauma: 0.46, kickX: -nx * 0.6, kickZ: -nz * 0.6, zoom: 0.7, flashColor: '#FFE600', flashAlpha: 0.14 });
    },
    onSaucerCharge(x, z) {
      particles.emitSaucerCharge(x, z);
    },
    onSaucerEject(x, z, dx, dz) {
      particles.emitSaucerEject(x, z, dx, dz);
      haptic([18, 25, 22]);
      addImpactJuice({ hitstop: 0.048, trauma: 0.62, kickX: -dx * 0.85, kickZ: -dz * 0.85, zoom: 1.05, flashColor: '#00D4FF', flashAlpha: 0.20 });
      showStatusPill('SAUCER EJECT!', '#00D4FF', 1.4);
    },
    onSpinnerTick(x, z, dirZ) {
      particles.emitSpinnerTick(x, z, dirZ);
      haptic(6);
    },
    onSlingshotHit(x, z, nx, nz, color) {
      particles.emitElectricBurst(x, z, nx, nz, color, 1.0);
      haptic(12);
      addImpactJuice({ hitstop: 0.024, trauma: 0.34, kickX: -nx * 0.5, kickZ: -nz * 0.35, zoom: 0.42 });
    },
    onDropTargetHit(x, z, nx, nz, color) {
      particles.emitTargetShatter(x, z, nx, nz, color, false);
      haptic(22);
      addImpactJuice({ hitstop: 0.04, trauma: 0.52, kickX: 0.65, zoom: 0.8, flashColor: '#FFE600', flashAlpha: 0.16 });
    },
    onStandupHit(x, z, nx, nz, color) {
      particles.emitTargetShatter(x, z, nx, nz, color, true);
      haptic(18);
      addImpactJuice({ hitstop: 0.032, trauma: 0.42, kickX: -0.55, zoom: 0.65, flashColor: '#00D4FF', flashAlpha: 0.14 });
    },
    onOverdriveStart() {
      particles.emitMultiballEruption();
      haptic([20, 25, 30]);
      addImpactJuice({ hitstop: 0.055, trauma: 0.72, zoom: 1.2, flashColor: '#FFE600', flashAlpha: 0.22 });
      showStatusPill('2× OVERDRIVE + KICKBACK', '#FFE600', 2.2);
    },
    onKickback(x, z) {
      particles.emitSaucerEject(x, z, 0, -1);
      haptic(24);
      addImpactJuice({ hitstop: 0.036, trauma: 0.5, kickZ: 0.75, zoom: 0.8, flashColor: '#00D4FF', flashAlpha: 0.18 });
      showStatusPill('KICKBACK SAVE!', '#00D4FF', 1.6);
    },
    onRolloverHit(x, z, color) {
      particles.emitElectricBurst(x, z, 0, 1, color, 0.72);
      addImpactJuice({ hitstop: 0.012, trauma: 0.16, zoom: 0.2 });
    },
    onMultiplierUp(mult) {
      particles.emitBumperBurst(0, -22.0, PALETTE.yellow, 1.2);
      particles.spawnVortex({ x: 0, y: 0.6, z: -22.0, vy: 8.5, startScale: 0.8, endScale: 4.4, life: 0.5, color: PALETTE.yellow });
      haptic([18, 30, 24]);
      addImpactJuice({ hitstop: 0.042, trauma: 0.5, zoom: 0.9, flashColor: '#FFE600', flashAlpha: 0.18 });
      showStatusPill(`${mult}× MULTIPLIER`, '#FFE600', 1.8);
    },
    onRampEnter(x, z) {
      particles.emitBumperBurst(x, z, PALETTE.cyan, 1.15);
      particles.spawnVortex({ x, y: 0.6, z, vy: 8.0, startScale: 0.6, endScale: 3.2, life: 0.45, color: PALETTE.cyan });
      haptic(20);
      addImpactJuice({ hitstop: 0.045, trauma: 0.48, kickZ: -0.65, zoom: 0.95, flashColor: '#00D4FF', flashAlpha: 0.18 });
      showStatusPill('RAMP LOCK', '#00D4FF', 1.5);
    },
    onRampComplete(x, z) {
      particles.emitElectricBurst(x, z, 0, 1, PALETTE.yellow, 0.85);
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
      particles.emitBumperBurst(0, 21.4, PALETTE.cyan, 1.1);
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
      particles.emitBumperBurst(0, 24.0, PALETTE.crimson, 0.95);
      haptic(25);
      addImpactJuice({ hitstop: 0.03, trauma: 0.5, kickZ: 0.7, flashColor: '#FF1E38', flashAlpha: 0.18 });
    },
    onGameOver() {
      finalScoreEl.textContent = physics.score.toLocaleString();
      finalBestEl.textContent = physics.bestScore.toLocaleString();
      finalStatsEl.textContent = `${physics.bumpersHit} BUMPERS · ${physics.rampsCleared} RAMPS`;
      gameOverOverlay.hidden = false;
    },
  });

  tableView = new PinballTableView(scene, physics);

  // Full-Screen Tight Arcade Camera Framing!
  // Fills the entire screen edge-to-edge on mobile and vertically on desktop with smooth dynamic follow!
  const baseCamPos = new THREE.Vector3();
  const baseCamLook = new THREE.Vector3();
  const curLook = new THREE.Vector3(1.0, 0, 2.0);
  const curPos = new THREE.Vector3(1.0, 36, 26);

  function computeBaseCamera() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const aspect = w / Math.max(h, 1);
    const isPortraitPhone = aspect < 0.78;
    const isShortLandscape = h < 520 && aspect > 1.25;

    camera.aspect = aspect;
    camera.fov = isPortraitPhone ? 44 : isShortLandscape ? 46 : 42;
    camera.updateProjectionMatrix();

    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);

    // Expanded cabinet spans X in [-14.4, +16.4] (w=30.8, cx=1.0), Z in [-29.4, +26.2] (len=55.6, cz=-1.6)
    let dist;
    let pitch;
    let lookZ;

    if (cameraMode === 'full') {
      const widthNeed = ((isPortraitPhone ? 34.5 : 32.2) / 2) / Math.tan(hFov / 2);
      const heightNeed = ((isPortraitPhone ? 61.0 : 57.5) / 2) / Math.tan(vFov / 2);
      dist = Math.max(widthNeed, heightNeed) * 1.02;
      pitch = 0.98;
      lookZ = isPortraitPhone ? 1.8 : -1.0;
    } else {
      // FULL-SCREEN DYNAMIC ARCADE POV: zoomed-in, bold, fills the viewport cleanly!
      if (isPortraitPhone) {
        // Fill the entire phone screen width tightly (minimal wasted side space!)
        const widthNeed = (31.8 / 2) / Math.tan(hFov / 2);
        const heightNeed = (50.0 / 2) / Math.tan(vFov / 2);
        dist = Math.max(widthNeed, heightNeed) * 0.96;
        pitch = 0.94;
        lookZ = 2.6;
      } else {
        // Desktop / Tablet: bold close-up 3/4 pinball view filling full viewport height!
        const widthNeed = (29.5 / 2) / Math.tan(hFov / 2);
        const heightNeed = (40.5 / 2) / Math.tan(vFov / 2);
        dist = Math.max(widthNeed * 0.92, heightNeed) * (isShortLandscape ? 1.05 : 0.94);
        pitch = isShortLandscape ? 0.98 : 0.86;
        lookZ = 1.4;
      }
    }

    baseCamLook.set(1.0, 0.0, lookZ);
    baseCamPos.set(
      1.0,
      Math.sin(pitch) * dist,
      baseCamLook.z + Math.cos(pitch) * dist * 1.02
    );

    if (w <= 820) {
      hintBar.textContent = 'TAP SIDES OR PADS · HOLD LAUNCH';
    } else {
      hintBar.textContent = 'A / D or ◀ ▶ Flippers · SPACE Launch · SHIFT Nudge · C Camera';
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
    } else if (e.code === 'KeyR') {
      physics.resetGame();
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

  function toggleCameraMode() {
    cameraMode = cameraMode === 'dynamic' ? 'full' : 'dynamic';
    camBtn.textContent = cameraMode === 'dynamic' ? 'CAM: DYN' : 'CAM: FULL';
    computeBaseCamera();
  }
  camBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleCameraMode(); });
  resetBtn.addEventListener('click', (e) => { e.stopPropagation(); physics.resetGame(); });
  replayBtn.addEventListener('click', (e) => { e.stopPropagation(); physics.resetGame(); });

  // QA Hooks
  window.__PINBALL__ = {
    physics,
    particles,
    tableView,
    launch(power = 0.85) {
      physics.plungerCharging = true;
      physics.plungerCharge = power;
      physics.releasePlunger();
    },
    triggerMultiball() { physics.triggerMultiball(); },
    showcaseParticles() {
      particles.emitBumperBurst(-4.6, -12.6, PALETTE.cyan, 1.2);
      particles.emitBumperBurst(4.6, -12.6, PALETTE.magenta, 1.2);
      particles.emitElectricBurst(0.0, 1.8, 0.7, 0.7, PALETTE.yellow, 1.3);
      particles.emitSaucerEject(-8.4, -15.5, 0.8, 0.6);
      particles.emitTargetShatter(10.4, 3.7, -1, 0, PALETTE.cyan, true);
      particles.emitSpinnerTick(-9.6, -7.2, -1);
    },
    getState() {
      return {
        score: physics.score,
        ballsLeft: physics.ballsLeft,
        activeBalls: physics.balls.length,
        multiplier: physics.multiplier,
        multiballActive: physics.multiballActive,
        gameOver: physics.gameOver,
        bumpersHit: physics.bumpersHit,
        rampsCleared: physics.rampsCleared,
        activeParticles:
          particles.bubbles.filter((p) => p.active).length +
          particles.rings.filter((p) => p.active).length +
          particles.shards.filter((p) => p.active).length +
          particles.bolts.filter((p) => p.active).length +
          particles.splats.filter((p) => p.active).length +
          particles.chevrons.filter((p) => p.active).length +
          particles.vortices.filter((p) => p.active).length,
        balls: physics.balls.map((b) => ({ x: b.x, y: b.y, z: b.z, onRamp: b.onRamp, inSaucer: b.inSaucer })),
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

    // Smooth Full-Screen Dynamic Ball Follow!
    let followX = 0;
    let followZ = 0;
    if (cameraMode === 'dynamic' && physics.balls.length > 0) {
      let avgX = 0;
      let avgZ = 0;
      for (const b of physics.balls) { avgX += b.x; avgZ += b.z; }
      avgX /= physics.balls.length;
      avgZ /= physics.balls.length;
      const isPortrait = window.innerWidth / Math.max(window.innerHeight, 1) < 0.78;
      followX = THREE.MathUtils.clamp(avgX * (isPortrait ? 0.12 : 0.16), -2.2, 2.2);
      followZ = THREE.MathUtils.clamp((avgZ - 1.0) * (isPortrait ? 0.26 : 0.42), -10.5, 6.5);
    }

    const desiredLookX = baseCamLook.x + followX * 0.45;
    const desiredLookZ = baseCamLook.z + followZ * 0.85;
    const desiredPosX = baseCamPos.x + followX * 0.55;
    const desiredPosY = baseCamPos.y - zoomPunch * 0.9;
    const desiredPosZ = baseCamPos.z + followZ * 0.85 - zoomPunch * 0.65;

    const damp = 1 - Math.exp(-6.5 * rawDt);
    curLook.x += (desiredLookX - curLook.x) * damp;
    curLook.y += (baseCamLook.y - curLook.y) * damp;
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
