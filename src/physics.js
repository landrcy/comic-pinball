import * as THREE from 'three';
import { PALETTE } from './shaders.js';
import { SFX } from './audio.js';
import { MAPS, getMapConfig } from './maps.js';

export const BALL_R = 0.62;
export const GRAVITY_Z = 22.0;
export const MAX_SPEED = 78.0;
export const SUBSTEPS = 12;

// Legacy export pointing to Classic map config for backwards compatibility
export const TABLE = MAPS.classic;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function closestPointOnSegment(px, pz, ax, az, bx, bz) {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  let t = lenSq > 1e-8 ? ((px - ax) * abx + (pz - az) * abz) / lenSq : 0;
  t = clamp(t, 0, 1);
  return { x: ax + abx * t, z: az + abz * t, t };
}

function readBestScore() {
  try {
    if (typeof localStorage !== 'undefined') {
      return Number(localStorage.getItem('comic_pinball_best') || 0);
    }
  } catch {}
  return 0;
}

function writeBestScore(val) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('comic_pinball_best', String(val));
    }
  } catch {}
}

export class PinballPhysics {
  constructor(callbacks = {}, mapId = 'classic') {
    this.cb = callbacks || {};
    this.nextBallId = 1;
    this.bestScore = readBestScore();

    this.mapConfig = getMapConfig(mapId);
    this.mapId = this.mapConfig.id;

    this.walls = [];
    this.posts = [];
    this.rampCurves = [];
    this.bumpers = [];
    this.slingshots = [];
    this.dropTargets = [];
    this.standupTargets = [];
    this.rollovers = [];
    this.orbits = [];
    this.flippers = [];
    this.spinners = [];
    this.captiveBalls = [];
    this.magnets = [];
    this.kickbacks = [];
    this.balls = [];

    this._initMapState(this.mapConfig);
    this._resetCounters();
    this.spawnBallInShooter(PALETTE.paper);
  }

  getActiveMap() {
    return this.mapConfig;
  }

  _deckY(deck) {
    if (deck === 1 && this.mapConfig.upperDeck) {
      return this.mapConfig.upperDeck.y;
    }
    return 0;
  }

  setMap(mapId) {
    const cfg = getMapConfig(mapId);
    this.mapConfig = cfg;
    this.mapId = cfg.id;

    this.balls = [];
    this._initMapState(cfg);
    this._resetCounters();

    this.cb.onMapChange?.(this.mapConfig);
    this.spawnBallInShooter(PALETTE.paper);
    this.cb.onReset?.();
  }

  _initMapState(cfg) {
    this.rampCurves = (cfg.ramps || []).map((r) => {
      const curve = new THREE.CatmullRomCurve3(r.points, false, 'catmullrom', 0.35);
      return {
        ...r,
        entryDeck: r.entryDeck ?? 0,
        exitDeck: r.exitDeck ?? 0,
        curve,
        length: curve.getLength(),
        flash: 0,
      };
    });

    this.bumpers = (cfg.bumpers || []).map((b) => ({ ...b, deck: b.deck ?? 0, flash: 0, recoil: 0 }));
    this.slingshots = (cfg.slingshots || []).map((s) => ({
      ...s,
      deck: s.deck ?? 0,
      a: { ...s.a },
      b: { ...s.b },
      c: { ...s.c },
      flash: 0,
    }));
    this.dropTargets = (cfg.dropTargets || []).map((d) => ({
      ...d,
      bank: d.bank || 'center',
      deck: d.deck ?? 0,
      down: false,
      dropAnim: 0,
      flash: 0,
    }));
    this.standupTargets = (cfg.standupTargets || []).map((s) => ({
      ...s,
      deck: s.deck ?? 0,
      lit: false,
      flash: 0,
    }));
    this.rollovers = (cfg.rollovers || []).map((r) => ({ ...r, deck: r.deck ?? 0, lit: false, flash: 0 }));
    this.orbits = (cfg.orbits || []).map((o) => ({ ...o, deck: o.deck ?? 0, flash: 0 }));
    this.flippers = (cfg.flippers || []).map((f) => ({
      ...f,
      deck: f.deck ?? 0,
      angle: f.restAngle,
      omega: 0,
      pressed: false,
      flash: 0,
    }));
    this.spinners = (cfg.spinners || []).map((sp) => ({
      ...sp,
      deck: sp.deck ?? 0,
      angle: 0,
      omega: 0,
      spins: 0,
      spinAccum: 0,
      flash: 0,
    }));
    this.captiveBalls = (cfg.captiveBalls || []).map((cb) => ({
      ...cb,
      deck: cb.deck ?? 0,
      ballZ: cb.zStart,
      vz: 0,
      flash: 0,
      targetFlash: 0,
      cooldown: 0,
    }));
    this.magnets = (cfg.magnets || []).map((mg) => ({
      ...mg,
      deck: mg.deck ?? 0,
      holdBallId: null,
      holdTimer: 0,
      lockCount: 0,
      cooldown: 0,
      flash: 0,
    }));
    this.kickbacks = (cfg.kickbacks || []).map((kb) => ({
      ...kb,
      deck: kb.deck ?? 0,
      lit: true,
      flash: 0,
      cooldown: 0,
    }));

    this.walls = [];
    this.posts = [];
    this._buildStaticGeometry();
  }

  _resetCounters() {
    this.score = 0;
    this.ballsLeft = 3;
    this.multiplier = 1;
    this.overdriveTimer = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.rampsCleared = 0;
    this.bumpersHit = 0;
    this.bubblesPopped = 0;
    this.rampLockCount = 0;
    this.multiballActive = false;
    this.multiballQueue = [];
    this.ballSaveTimer = 0;
    this.gameOver = false;
    this.started = false;
    this.plungerCharging = false;
    this.plungerCharge = 0;
    this.nudgeCooldown = 0;
  }

  _addWall(x1, z1, x2, z2, restitution = 0.56, oneWayNormal = null, deck = 0) {
    this.walls.push({ x1, z1, x2, z2, restitution, oneWayNormal, deck });
  }

  _addPost(x, z, r = 0.34, restitution = 0.78, deck = 0) {
    this.posts.push({ x, z, r, restitution, deck });
  }

  _buildStaticGeometry() {
    const cfg = this.mapConfig;
    const apronStartZ = cfg.apronStartZ ?? (cfg.drainZ - 4.8);
    const drainHalfW = cfg.drainHalfW ?? 2.7;
    const apronEndZ = cfg.drainZ - 0.4;
    const shooterBottomZ = cfg.drainZ - 0.6;

    // 1. Smooth 26-segment Top Arch (Deck 0)
    const segs = 26;
    let prevX = cfg.topArchCx + cfg.topArchRx;
    let prevZ = cfg.topArchZ;
    for (let i = 1; i <= segs; i++) {
      const t = (i / segs) * Math.PI;
      const nx = cfg.topArchCx + cfg.topArchRx * Math.cos(t);
      const nz = cfg.topArchZ - cfg.topArchRz * Math.sin(t);
      this._addWall(prevX, prevZ, nx, nz, 0.58, null, 0);
      prevX = nx;
      prevZ = nz;
    }

    // 2. Outer Walls & Steep Sloped Lower Aprons (ZERO stalling ledges!)
    this._addWall(cfg.leftWallX, cfg.topArchZ, cfg.leftWallX, apronStartZ, 0.56, null, 0);
    this._addWall(cfg.leftWallX, apronStartZ, -drainHalfW, apronEndZ, 0.48, null, 0);

    this._addWall(cfg.shooterRightX, cfg.topArchZ, cfg.shooterRightX, shooterBottomZ, 0.52, null, 0);
    this._addWall(cfg.shooterLeftX, shooterBottomZ, cfg.shooterRightX, shooterBottomZ, 0.30, null, 0);

    // Shooter Lane Divider
    this._addWall(cfg.rightWallX, cfg.topArchZ, cfg.rightWallX, apronStartZ, 0.56, null, 0);
    this._addWall(cfg.shooterLeftX, cfg.topArchZ, cfg.shooterLeftX, shooterBottomZ, 0.50, null, 0);
    this._addPost((cfg.rightWallX + cfg.shooterLeftX) * 0.5, cfg.topArchZ, 0.26, 0.68, 0);

    this._addWall(cfg.rightWallX, apronStartZ, drainHalfW, apronEndZ, 0.48, null, 0);

    // One-Way Shooter Gate (blocks playfield balls from re-entering shooter lane)
    const dxGate = (cfg.rightWallX - cfg.topArchCx) / cfg.topArchRx;
    const gateTopZ = cfg.topArchZ - cfg.topArchRz * Math.sqrt(Math.max(0.05, 1 - dxGate * dxGate)) - 0.1;
    this._addWall(cfg.rightWallX, cfg.topArchZ, cfg.rightWallX, gateTopZ, 0.62, { x: -1, z: 0 }, 0);

    // 3. Map-Specific Guide Walls & Posts (Deck 0 & Deck 1)
    for (const w of cfg.walls || []) {
      this._addWall(w.x1, w.z1, w.x2, w.z2, w.restitution ?? 0.56, w.oneWayNormal ?? null, w.deck ?? 0);
    }
    for (const p of cfg.posts || []) {
      this._addPost(p.x, p.z, p.r ?? 0.30, p.restitution ?? 0.78, p.deck ?? 0);
    }

    // 4. Slingshot Non-Kicker Walls (A->B and B->C) + Corner Rubber Posts
    for (const s of cfg.slingshots || []) {
      const deck = s.deck ?? 0;
      this._addWall(s.a.x, s.a.z, s.b.x, s.b.z, 0.58, null, deck);
      this._addWall(s.b.x, s.b.z, s.c.x, s.c.z, 0.52, null, deck);
      this._addPost(s.a.x, s.a.z, 0.28, 0.84, deck);
      this._addPost(s.b.x, s.b.z, 0.24, 0.74, deck);
      this._addPost(s.c.x, s.c.z, 0.28, 0.84, deck);
    }

    // 5. Captive Ball Lane Guide Rails + Peaked Anti-Stall Rear Caps
    for (const cb of cfg.captiveBalls || []) {
      const deck = cb.deck ?? 0;
      const halfLane = 0.68;
      const xL = cb.laneX - halfLane;
      const xR = cb.laneX + halfLane;
      const zFront = cb.zStart - 0.2;
      this._addWall(xL, cb.zEnd, xL, zFront, 0.54, null, deck);
      this._addWall(xR, cb.zEnd, xR, zFront, 0.54, null, deck);
      // Peaked roof behind zEnd so balls from above roll off cleanly instead of resting flat
      this._addWall(xL, cb.zEnd, cb.laneX, cb.zEnd - 0.45, 0.58, null, deck);
      this._addWall(cb.laneX, cb.zEnd - 0.45, xR, cb.zEnd, 0.58, null, deck);
      this._addPost(xL, zFront, 0.18, 0.75, deck);
      this._addPost(xR, zFront, 0.18, 0.75, deck);
    }

    // 6. Upper Deck Perimeter Walls (for Double Decker; open front edge at zMax!)
    if (cfg.upperDeck) {
      const ud = cfg.upperDeck;
      const cx = (ud.xMin + ud.xMax) * 0.5;
      const rx = (ud.xMax - ud.xMin) * 0.5;
      const rz = 4.8;
      const archBaseZ = ud.zMin + rz;

      const uSegs = 16;
      let upX = cx + rx;
      let upZ = archBaseZ;
      for (let i = 1; i <= uSegs; i++) {
        const t = (i / uSegs) * Math.PI;
        const nx = cx + rx * Math.cos(t);
        const nz = archBaseZ - rz * Math.sin(t);
        this._addWall(upX, upZ, nx, nz, 0.58, null, 1);
        upX = nx;
        upZ = nz;
      }

      // Straight upper left & right walls terminating cleanly at open front drop-off zMax
      this._addWall(ud.xMin, archBaseZ, ud.xMin, ud.zMax, 0.56, null, 1);
      this._addWall(ud.xMax, archBaseZ, ud.xMax, ud.zMax, 0.56, null, 1);
    }
  }

  resetGame() {
    this.balls = [];
    this._resetCounters();

    for (const b of this.bumpers) { b.flash = 0; b.recoil = 0; }
    for (const s of this.slingshots) { s.flash = 0; }
    for (const d of this.dropTargets) { d.down = false; d.dropAnim = 0; d.flash = 0; }
    for (const st of this.standupTargets) { st.lit = false; st.flash = 0; }
    for (const r of this.rollovers) { r.lit = false; r.flash = 0; }
    for (const o of this.orbits) { o.flash = 0; }
    for (const rc of this.rampCurves) { rc.flash = 0; }
    for (const f of this.flippers) { f.angle = f.restAngle; f.omega = 0; f.pressed = false; f.flash = 0; }
    for (const sp of this.spinners) { sp.angle = 0; sp.omega = 0; sp.spins = 0; sp.spinAccum = 0; sp.flash = 0; }
    for (const cb of this.captiveBalls) { cb.ballZ = cb.zStart; cb.vz = 0; cb.flash = 0; cb.targetFlash = 0; cb.cooldown = 0; }
    for (const mg of this.magnets) { mg.holdBallId = null; mg.holdTimer = 0; mg.lockCount = 0; mg.cooldown = 0; mg.flash = 0; }
    for (const kb of this.kickbacks) { kb.lit = true; kb.flash = 0; kb.cooldown = 0; }

    this.spawnBallInShooter(PALETTE.paper);
    this.cb.onReset?.();
  }

  spawnBallInShooter(color = PALETTE.paper) {
    const cfg = this.mapConfig;
    const z0 = cfg.plungerRestZ - BALL_R - 0.05;
    const ball = {
      id: this.nextBallId++,
      x: cfg.shooterCenterX,
      y: BALL_R,
      z: z0,
      vx: 0,
      vy: 0,
      vz: 0,
      speed: 0,
      deck: 0,
      onRamp: false,
      inShooter: true,
      rampIndex: -1,
      rampDist: 0,
      rampSpeed: 0,
      rolloverCooldown: 0,
      orbitCooldown: 0,
      standupCooldown: 0,
      spinnerCooldown: 0,
      magnetCooldown: 0,
      trailAcc: 0,
      stuckTimer: 0,
      lastCheckX: cfg.shooterCenterX,
      lastCheckZ: z0,
      color,
    };
    this.balls.push(ball);
    this.cb.onBallSpawn?.(ball);
    return ball;
  }

  spawnMultiballFromTop(color, side = -1) {
    const cfg = this.mapConfig;
    const x = side < 0 ? cfg.leftWallX + 1.8 : cfg.rightWallX - 1.8;
    const z = cfg.topArchZ + 1.5;
    const vx = -side * (8.5 + Math.random() * 4.0);
    const vz = 14.0 + Math.random() * 4.0;
    const ball = {
      id: this.nextBallId++,
      x,
      y: BALL_R,
      z,
      vx,
      vy: 0,
      vz,
      speed: Math.hypot(vx, vz),
      deck: 0,
      onRamp: false,
      inShooter: false,
      rampIndex: -1,
      rampDist: 0,
      rampSpeed: 0,
      rolloverCooldown: 0.4,
      orbitCooldown: 0.6,
      standupCooldown: 0,
      spinnerCooldown: 0.3,
      magnetCooldown: 0.5,
      trailAcc: 0,
      stuckTimer: 0,
      lastCheckX: x,
      lastCheckZ: z,
      color,
    };
    this.balls.push(ball);
    this.cb.onBallSpawn?.(ball);
    this.cb.onBumperHit?.(x, z, color, 0.9, -side, 0.5);
    return ball;
  }

  hasBallInShooter() {
    const threshold = this.mapConfig.plungerRestZ - 6.0;
    return this.balls.some((b) => b.inShooter && b.z > threshold);
  }

  setFlipper(side, pressed) {
    let anyNewPress = false;
    for (const f of this.flippers) {
      if (f.side === side) {
        if (pressed && !f.pressed) anyNewPress = true;
        f.pressed = pressed;
      }
    }
    if (anyNewPress) {
      SFX.play('flipper_up', 1.0);
      this._cycleRollovers(side);
    }
  }

  _cycleRollovers(dir) {
    const lits = this.rollovers.map((r) => r.lit);
    if (!lits.some(Boolean) || lits.every(Boolean)) return;
    const n = this.rollovers.length;
    for (let i = 0; i < n; i++) {
      const src = dir > 0 ? (i - 1 + n) % n : (i + 1) % n;
      this.rollovers[i].lit = lits[src];
    }
  }

  setPlunger(charging) {
    if (this.gameOver) return;
    if (charging) {
      if (this.hasBallInShooter()) this.plungerCharging = true;
    } else if (this.plungerCharging) {
      this.releasePlunger();
    }
  }

  _computeLaunchSpeed(power) {
    const cfg = this.mapConfig;
    const climbDist = cfg.plungerRestZ - (cfg.topArchZ - cfg.topArchRz);
    const minLaunchV = Math.sqrt(2 * GRAVITY_Z * climbDist) * 1.18;
    return clamp(minLaunchV + power * 18.0 + (Math.random() - 0.5) * 1.4, 48.0, MAX_SPEED - 1.0);
  }

  releasePlunger() {
    if (!this.plungerCharging) return;
    const cfg = this.mapConfig;
    const power = clamp(this.plungerCharge, 0.2, 1.0);
    this.plungerCharging = false;
    this.plungerCharge = 0;

    const threshold = cfg.plungerRestZ - 6.0;
    let launched = false;
    for (const ball of this.balls) {
      if (ball.inShooter && ball.z > threshold) {
        ball.vz = -this._computeLaunchSpeed(power);
        ball.vx = (Math.random() - 0.5) * 0.35;
        ball.speed = Math.hypot(ball.vx, ball.vy, ball.vz);
        ball.stuckTimer = 0;
        launched = true;
      }
    }
    if (launched) {
      this.started = true;
      if (this.ballSaveTimer <= 0) this.ballSaveTimer = 9.0;
      SFX.play('plunger_release', 0.7 + power * 0.4);
      this.cb.onPlungerRelease?.(cfg.shooterCenterX, cfg.plungerRestZ - 0.4, power);
    }
  }

  nudge(dirX = 0) {
    if (this.nudgeCooldown > 0 || this.gameOver) return;
    this.nudgeCooldown = 0.5;
    const nx = dirX !== 0 ? dirX : (Math.random() < 0.5 ? -1 : 1);
    for (const b of this.balls) {
      if (!b.inShooter && b.rampIndex < 0 && !this._isBallHeldByMagnet(b.id)) {
        b.vx += nx * 5.8;
        b.vz -= 4.2;
        b.stuckTimer = 0;
      }
    }
    SFX.play('nudge', 0.9);
    this.cb.onNudge?.(nx);
  }

  _isBallHeldByMagnet(ballId) {
    for (const mg of this.magnets) {
      if (mg.holdBallId === ballId) return true;
    }
    return false;
  }

  addScore(points, incrementCombo = true) {
    if (incrementCombo) {
      this.combo += 1;
      this.comboTimer = 3.0;
    }
    const comboMult = 1 + Math.min(Math.floor(this.combo / 4), 4) * 0.25;
    const odMult = this.overdriveTimer > 0 ? 2 : 1;
    const gained = Math.round(points * this.multiplier * comboMult * odMult);
    this.score += gained;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      writeBestScore(this.bestScore);
    }
    return gained;
  }

  addBubblePoints(basePoints, _bubbleScale = 1) {
    if (this.gameOver) return 0;
    const odMult = this.overdriveTimer > 0 ? 2 : 1;
    const gained = Math.round(basePoints * this.multiplier * odMult);
    this.score += gained;
    this.bubblesPopped += 1;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      writeBestScore(this.bestScore);
    }
    return gained;
  }

  _relightKickbacks() {
    for (const kb of this.kickbacks) {
      kb.lit = true;
      kb.flash = 0.85;
    }
  }

  triggerMultiball() {
    if (this.multiballActive) {
      this.addScore(3500, true);
      SFX.play('multiball', 1.0);
      this.cb.onMultiball?.(true);
      return;
    }
    this.multiballActive = true;
    this.ballSaveTimer = Math.max(this.ballSaveTimer, 11.0);
    this.addScore(2500, true);
    this.multiballQueue.push(
      { delay: 0.14, color: PALETTE.cyan, side: -1 },
      { delay: 0.62, color: PALETTE.magenta, side: 1 }
    );
    SFX.play('multiball', 1.0);
    this.cb.onMultiball?.(false);
  }

  step(dt) {
    if (this.gameOver) return;
    const cfg = this.mapConfig;

    if (this.balls.length === 0 && this.multiballQueue.length === 0) {
      this.spawnBallInShooter(PALETTE.paper);
    }

    if (this.nudgeCooldown > 0) this.nudgeCooldown = Math.max(0, this.nudgeCooldown - dt);
    if (this.ballSaveTimer > 0) this.ballSaveTimer = Math.max(0, this.ballSaveTimer - dt);
    if (this.overdriveTimer > 0) this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    for (const b of this.bumpers) {
      b.flash = Math.max(0, b.flash - dt * 4.5);
      b.recoil = Math.max(0, b.recoil - dt * 6.5);
    }
    for (const s of this.slingshots) s.flash = Math.max(0, s.flash - dt * 5.0);
    for (const d of this.dropTargets) {
      d.flash = Math.max(0, d.flash - dt * 4.5);
      d.dropAnim += ((d.down ? 1 : 0) - d.dropAnim) * Math.min(1, dt * 18);
    }
    for (const st of this.standupTargets) st.flash = Math.max(0, st.flash - dt * 4.5);
    for (const r of this.rollovers) r.flash = Math.max(0, r.flash - dt * 4.0);
    for (const o of this.orbits) o.flash = Math.max(0, o.flash - dt * 4.0);
    for (const rc of this.rampCurves) rc.flash = Math.max(0, rc.flash - dt * 2.8);
    for (const f of this.flippers) f.flash = Math.max(0, f.flash - dt * 6.0);
    for (const kb of this.kickbacks) {
      kb.flash = Math.max(0, kb.flash - dt * 4.0);
      kb.cooldown = Math.max(0, kb.cooldown - dt);
    }
    for (const mg of this.magnets) {
      mg.flash = Math.max(0, mg.flash - dt * 3.5);
      mg.cooldown = Math.max(0, mg.cooldown - dt);
    }
    for (const cb of this.captiveBalls) {
      cb.flash = Math.max(0, cb.flash - dt * 4.2);
      cb.targetFlash = Math.max(0, cb.targetFlash - dt * 3.5);
      cb.cooldown = Math.max(0, cb.cooldown - dt);
    }

    // Update Spinners (blade rotation, per-revolution scoring, +1x multiplier every 6 spins!)
    for (const sp of this.spinners) {
      sp.flash = Math.max(0, sp.flash - dt * 3.8);
      if (Math.abs(sp.omega) > 0.25) {
        const dAngle = sp.omega * dt;
        sp.angle += dAngle;
        sp.spinAccum += Math.abs(dAngle);
        sp.omega *= Math.exp(-0.92 * dt);

        while (sp.spinAccum >= Math.PI * 2) {
          sp.spinAccum -= Math.PI * 2;
          sp.spins += 1;
          this.addScore(180, true);
          const sy = this._deckY(sp.deck) + 0.9;
          this.cb.onSpinnerSpin?.(sp.x, sy, sp.z, Math.abs(sp.omega), sp.deck);
          if (sp.spins % 6 === 0) {
            this.multiplier = Math.min(12, this.multiplier + 1);
            this.addScore(1000, true);
            SFX.play('multiball', 0.78);
            this.cb.onMultiplierUp?.(this.multiplier);
          }
        }
      } else {
        sp.omega = 0;
        const targetRest = Math.round(sp.angle / Math.PI) * Math.PI;
        sp.angle += (targetRest - sp.angle) * Math.min(1, dt * 8);
      }
    }

    if (this.plungerCharging) {
      this.plungerCharge = clamp(this.plungerCharge + dt * 1.15, 0, 1);
    }

    for (let i = this.multiballQueue.length - 1; i >= 0; i--) {
      this.multiballQueue[i].delay -= dt;
      if (this.multiballQueue[i].delay <= 0) {
        const item = this.multiballQueue.splice(i, 1)[0];
        if (this.balls.length < 3) this.spawnMultiballFromTop(item.color, item.side);
      }
    }

    const subDt = dt / SUBSTEPS;
    for (let s = 0; s < SUBSTEPS; s++) {
      this._stepFlippers(subDt);
      this._stepCaptiveBalls(subDt);
      this._stepMagnets(subDt);
      this._stepBalls(subDt);
      this._solveBallToBall();
    }

    const topApexZ = cfg.topArchZ - cfg.topArchRz;
    const drained = [];
    for (const b of this.balls) {
      const spd = Math.hypot(b.vx, b.vz);
      b.speed = Math.hypot(b.vx, b.vy, b.vz);
      b.onRamp = b.rampIndex >= 0;

      if (b.onRamp || spd > 21.0) {
        b.trailAcc += dt * (b.onRamp ? 34 : (spd - 18) * 0.85);
        while (b.trailAcc >= 1) {
          b.trailAcc -= 1;
          this.cb.onBallTrail?.(
            b.x, b.y, b.z, b.vx, b.vz,
            b.color === PALETTE.paper ? PALETTE.cyan : b.color,
            b.onRamp
          );
        }
      }

      // Bulletproof Anti-Softlock Watchdog (BOTH Deck 0 AND Deck 1 — ZERO softlocks possible!)
      const heldByMagnet = this._isBallHeldByMagnet(b.id);
      if (!b.inShooter && b.rampIndex < 0 && !heldByMagnet) {
        const moved = Math.hypot(b.x - b.lastCheckX, b.z - b.lastCheckZ);
        if (moved < 0.50 && spd < 2.2) {
          b.stuckTimer += dt;
          if (b.stuckTimer > 0.90) {
            b.stuckTimer = 0;
            const kickDirX = Math.abs(b.x) > 1.1 ? -Math.sign(b.x) : (Math.random() < 0.5 ? -1 : 1);
            if (b.deck === 1 && cfg.upperDeck) {
              b.vx = kickDirX * 10.5;
              b.vz = b.z < cfg.upperDeck.zMin + 4.0 ? 12.5 : -10.5;
            } else {
              b.vx = kickDirX * 11.5;
              b.vz = -14.0;
            }
            this.cb.onUnjam?.(b.x, b.z);
          }
        } else {
          b.stuckTimer = 0;
          b.lastCheckX = b.x;
          b.lastCheckZ = b.z;
        }

        // Deck 1 bounds recovery
        if (b.deck === 1 && cfg.upperDeck) {
          const ud = cfg.upperDeck;
          if (
            !Number.isFinite(b.x) || !Number.isFinite(b.z) ||
            b.x < ud.xMin - 1.2 || b.x > ud.xMax + 1.2 || b.z < ud.zMin - 1.2
          ) {
            b.deck = 0;
            b.x = 0;
            b.z = ud.zMax + 0.6;
            b.y = ud.y + BALL_R;
            b.vy = -2.0;
            b.vx = (Math.random() - 0.5) * 6;
            b.vz = 8.0;
            this.cb.onDeckChange?.(b.x, b.y, b.z, 0, false);
          }
        }

        // Deck 0 bounds / NaN recovery
        if (
          !Number.isFinite(b.x) || !Number.isFinite(b.y) || !Number.isFinite(b.z) ||
          !Number.isFinite(b.vx) || !Number.isFinite(b.vz) ||
          b.x < cfg.leftWallX - 1.5 || b.x > cfg.shooterRightX + 1.5 || b.z < topApexZ - 1.5
        ) {
          b.deck = 0;
          b.x = 0;
          b.y = BALL_R;
          b.z = cfg.topArchZ - 1.5;
          b.vx = (Math.random() - 0.5) * 8;
          b.vy = 0;
          b.vz = 12;
        }
      } else {
        b.stuckTimer = 0;
        b.lastCheckX = b.x;
        b.lastCheckZ = b.z;
      }

      if (b.deck === 0 && b.z > cfg.drainZ) drained.push(b);
    }

    for (const b of drained) this._handleDrain(b);
  }

  _stepFlippers(dt) {
    for (const f of this.flippers) {
      const prev = f.angle;
      const target = f.pressed ? f.activeAngle : f.restAngle;
      const maxSpeed = f.pressed ? 26.5 : 16.5;
      const diff = target - f.angle;
      const maxDelta = maxSpeed * dt;
      if (Math.abs(diff) <= maxDelta) f.angle = target;
      else f.angle += Math.sign(diff) * maxDelta;
      f.omega = (f.angle - prev) / dt;
    }
  }

  _stepCaptiveBalls(dt) {
    for (const cb of this.captiveBalls) {
      cb.vz += GRAVITY_Z * dt;
      cb.vz *= 1 - 0.12 * dt;
      cb.ballZ += cb.vz * dt;

      // Rest stop at front of captive lane
      if (cb.ballZ > cb.zStart) {
        cb.ballZ = cb.zStart;
        if (cb.vz > 0) {
          cb.vz = -cb.vz * 0.25;
          if (Math.abs(cb.vz) < 0.8) cb.vz = 0;
        }
      }

      // Rear Multiplier Target slam!
      if (cb.ballZ <= cb.zEnd + cb.r) {
        cb.ballZ = cb.zEnd + cb.r;
        if (cb.vz < -2.5 && cb.cooldown <= 0) {
          cb.cooldown = 0.45;
          cb.targetFlash = 1.0;
          cb.flash = 1.0;
          this.multiplier = Math.min(12, this.multiplier + 2);
          this.addScore(1800, true);
          const y = this._deckY(cb.deck) + BALL_R;
          SFX.play('multiball', 0.9);
          this.cb.onCaptiveTarget?.(cb.laneX, y, cb.zEnd, this.multiplier, cb.deck);
          this.cb.onMultiplierUp?.(this.multiplier);
        }
        if (cb.vz < 0) cb.vz = -cb.vz * 0.56;
      }
    }
  }

  _stepMagnets(dt) {
    for (const mg of this.magnets) {
      if (mg.holdBallId !== null) {
        const b = this.balls.find((item) => item.id === mg.holdBallId);
        if (!b || b.rampIndex >= 0 || b.deck !== mg.deck) {
          mg.holdBallId = null;
          mg.holdTimer = 0;
          continue;
        }

        mg.holdTimer -= dt;
        mg.flash = 1.0;
        const elapsed = Math.max(0, 0.65 - mg.holdTimer);
        const angle = elapsed * 18.0;
        const swirlR = Math.max(0.14, (Math.max(0, mg.holdTimer) / 0.65) * 0.68);
        b.x = mg.x + Math.cos(angle) * swirlR;
        b.z = mg.z + Math.sin(angle) * swirlR;
        b.y = this._deckY(mg.deck) + BALL_R;
        b.vy = 0;
        b.vx = -Math.sin(angle) * swirlR * 18.0;
        b.vz = Math.cos(angle) * swirlR * 18.0;
        b.speed = Math.hypot(b.vx, b.vz);
        b.stuckTimer = 0;

        if (mg.holdTimer <= 0) {
          mg.holdBallId = null;
          mg.cooldown = 1.8;
          mg.lockCount += 1;
          b.magnetCooldown = 1.6;
          // Blast cleanly toward upper bumper nest!
          const aimX = clamp(-mg.x * 0.55 + (Math.random() - 0.5) * 5.0, -14.0, 14.0);
          b.vx = aimX;
          b.vz = -34.0;
          b.speed = Math.hypot(b.vx, b.vz);
          const isMultiball = mg.lockCount % 2 === 0;
          const y = this._deckY(mg.deck) + BALL_R;
          this.addScore(1200, true);
          SFX.play('slingshot', 1.0);
          this.cb.onMagnetRelease?.(mg.x, y, mg.z, isMultiball, mg.deck);
          if (isMultiball) this.triggerMultiball();
        }
      } else if (mg.cooldown <= 0) {
        for (const b of this.balls) {
          if (b.inShooter || b.rampIndex >= 0 || b.deck !== mg.deck || b.magnetCooldown > 0) continue;
          const dx = mg.x - b.x;
          const dz = mg.z - b.z;
          const dist = Math.hypot(dx, dz);
          if (dist < mg.r) {
            mg.holdBallId = b.id;
            mg.holdTimer = 0.65;
            mg.flash = 1.0;
            const y = this._deckY(mg.deck) + BALL_R;
            SFX.play('rollover', 1.0);
            this.cb.onMagnetHold?.(mg.x, y, mg.z, mg.deck);
            break;
          } else if (dist < mg.pullR && dist > 0.01) {
            const pullStrength = (1 - (dist - mg.r) / Math.max(0.1, mg.pullR - mg.r)) * 18.0;
            b.vx += (dx / dist) * pullStrength * dt;
            b.vz += (dz / dist) * pullStrength * dt;
          }
        }
      }
    }
  }

  _stepBalls(dt) {
    const cfg = this.mapConfig;
    const plungerTopZ = cfg.plungerRestZ + this.plungerCharge * 1.5;

    for (const b of this.balls) {
      if (b.rolloverCooldown > 0) b.rolloverCooldown = Math.max(0, b.rolloverCooldown - dt);
      if (b.orbitCooldown > 0) b.orbitCooldown = Math.max(0, b.orbitCooldown - dt);
      if (b.standupCooldown > 0) b.standupCooldown = Math.max(0, b.standupCooldown - dt);
      if (b.spinnerCooldown > 0) b.spinnerCooldown = Math.max(0, b.spinnerCooldown - dt);
      if (b.magnetCooldown > 0) b.magnetCooldown = Math.max(0, b.magnetCooldown - dt);

      // Held by magnet -> already stepped in _stepMagnets
      if (this._isBallHeldByMagnet(b.id)) continue;

      // 1. Elevated Wireform / Climbing Ramps
      if (b.rampIndex >= 0) {
        const rc = this.rampCurves[b.rampIndex];
        const prevX = b.x;
        const prevY = b.y;
        const prevZ = b.z;
        b.rampDist += b.rampSpeed * dt;
        const u = clamp(b.rampDist / rc.length, 0, 1);
        const pt = rc.curve.getPointAt(u);
        b.x = pt.x;
        b.y = pt.y;
        b.z = pt.z;
        if (dt > 1e-6) {
          b.vx = (b.x - prevX) / dt;
          b.vy = (b.y - prevY) / dt;
          b.vz = (b.z - prevZ) / dt;
          b.speed = Math.hypot(b.vx, b.vy, b.vz);
        }
        b.onRamp = true;

        if (u >= 1.0) {
          const prevDeck = b.deck;
          const nextDeck = rc.exitDeck ?? 0;
          b.rampIndex = -1;
          b.onRamp = false;
          b.deck = nextDeck;
          b.y = this._deckY(nextDeck) + BALL_R;
          b.vy = 0;
          b.vx = rc.exitVx;
          b.vz = rc.exitVz;
          b.speed = Math.hypot(b.vx, b.vz);
          this.cb.onRampComplete?.(b.x, b.z);
          if (nextDeck !== prevDeck) {
            this.cb.onDeckChange?.(b.x, b.y, b.z, nextDeck, false);
          }
        }
        continue;
      }

      // 2. Playfield Gravity + Light Friction + Vertical Drop Gravity
      b.vz += GRAVITY_Z * dt;
      b.vx *= 1 - 0.04 * dt;
      b.vz *= 1 - 0.04 * dt;

      const spd = Math.hypot(b.vx, b.vz);
      if (spd > MAX_SPEED) {
        const k = MAX_SPEED / spd;
        b.vx *= k;
        b.vz *= k;
      }

      const prevZ = b.z;
      b.x += b.vx * dt;
      b.z += b.vz * dt;

      const floorY = this._deckY(b.deck) + BALL_R;
      if (b.y > floorY + 0.001 || b.vy > 0.01) {
        b.vy -= 42.0 * dt;
        b.y += b.vy * dt;
        if (b.y <= floorY) {
          b.y = floorY;
          if (b.vy < -6.0) b.vy = -b.vy * 0.20;
          else b.vy = 0;
        }
      } else {
        b.y = floorY;
        b.vy = 0;
      }

      if (b.inShooter && b.x < cfg.rightWallX - 0.2) b.inShooter = false;

      if (b.inShooter && b.x > cfg.shooterLeftX - 0.1 && b.z + BALL_R > plungerTopZ) {
        b.z = plungerTopZ - BALL_R;
        if (b.vz > 0) b.vz = -b.vz * 0.14;
      }

      // 2b. Double Decker Upper-Deck Drop-Through Vortex Hole & Front Drop-Off Edge
      if (cfg.upperDeck && b.deck === 1) {
        const ud = cfg.upperDeck;
        const dh = ud.dropHole;
        if (dh && Math.hypot(b.x - dh.x, b.z - dh.z) < dh.r) {
          b.deck = 0;
          b.vy = -2.5;
          b.vx *= 0.35;
          b.vz = clamp(b.vz * 0.45, 3.5, 12.0);
          this.addScore(2000, true);
          SFX.play('multiball', 0.85);
          this.cb.onDeckChange?.(b.x, b.y, b.z, 0, true);
        } else if (b.z > ud.zMax + 0.2) {
          b.deck = 0;
          b.vy = -2.0;
          SFX.play('rollover', 0.72);
          this.cb.onDeckChange?.(b.x, b.y, b.z, 0, false);
        }
      }

      // 3. Check Ramp Entry Gates (Deck-matched!)
      if (!b.inShooter && b.vz < -8.0) {
        let entered = false;
        for (let ri = 0; ri < this.rampCurves.length; ri++) {
          const rc = this.rampCurves[ri];
          if (rc.entryDeck !== b.deck) continue;
          if (b.x > rc.entryXMin && b.x < rc.entryXMax && prevZ >= rc.entryZ && b.z < rc.entryZ) {
            b.rampIndex = ri;
            b.onRamp = true;
            b.rampDist = 0;
            b.rampSpeed = clamp(Math.abs(b.vz) * 1.12, 28.0, 38.0);
            rc.flash = 1.0;
            this.rampsCleared += 1;
            this.rampLockCount += 1;
            this.addScore(1500, true);
            SFX.play('ramp_enter', 1.0);
            this.cb.onRampEnter?.(b.x, b.z);
            if (this.rampLockCount >= 3) {
              this.rampLockCount = 0;
              this.triggerMultiball();
            }
            entered = true;
            break;
          }
        }
        if (entered) continue;
      }

      // 3b. Check Whirligig Spinners (Deck-matched!)
      if (!b.inShooter && b.spinnerCooldown <= 0) {
        for (const sp of this.spinners) {
          if (sp.deck !== b.deck) continue;
          const crossed =
            (prevZ >= sp.z && b.z < sp.z) ||
            (prevZ <= sp.z && b.z > sp.z) ||
            Math.abs(b.z - sp.z) < BALL_R * 0.55;
          if (crossed && Math.abs(b.x - sp.x) <= sp.halfW + BALL_R * 0.45) {
            const ballSpd = Math.hypot(b.vx, b.vz);
            if (ballSpd > 4.0) {
              b.spinnerCooldown = 0.22;
              const dir = b.vz <= 0 ? 1 : -1;
              const spinOmega = clamp(ballSpd * 1.15, 16, 48);
              sp.omega = dir * Math.max(Math.abs(sp.omega), spinOmega);
              sp.flash = 1.0;
              b.vz *= 0.94;
              const sy = this._deckY(sp.deck) + 0.9;
              SFX.play('rollover', 0.95);
              this.cb.onSpinnerSpin?.(sp.x, sy, sp.z, Math.abs(sp.omega), sp.deck);
              break;
            }
          }
        }
      }

      // 3c. Check Left-Outlane Kickback Savers!
      if (!b.inShooter) {
        for (const kb of this.kickbacks) {
          if (kb.deck !== b.deck || !kb.lit || kb.cooldown > 0) continue;
          if (Math.abs(b.x - kb.x) < 1.05 && Math.abs(b.z - kb.z) < 1.05 && b.vz > -5.0) {
            b.x = kb.x;
            b.z = kb.z - 0.35;
            b.vx = 1.4;
            b.vz = -46.0;
            b.stuckTimer = 0;
            kb.lit = false;
            kb.flash = 1.0;
            kb.cooldown = 1.0;
            const ky = this._deckY(kb.deck) + BALL_R;
            this.addScore(1000, true);
            SFX.play('plunger_release', 1.0);
            this.cb.onKickbackSave?.(kb.x, ky, kb.z);
          }
        }
      }

      // 4. Outer Orbit Loop Triggers (Deck-matched!)
      if (!b.inShooter && b.orbitCooldown <= 0 && b.vz < -6.0) {
        for (const o of this.orbits) {
          if (o.deck !== b.deck) continue;
          if (Math.hypot(b.x - o.x, b.z - o.z) < o.r) {
            b.orbitCooldown = 0.85;
            o.flash = 1.0;
            this.addScore(750, true);
            SFX.play('rollover', 0.9);
            this.cb.onOrbitShot?.(o.x, o.z, o.side);
            break;
          }
        }
      }

      // 5. Static Walls (Deck-matched!)
      for (const w of this.walls) {
        if (w.deck !== b.deck) continue;
        const cp = closestPointOnSegment(b.x, b.z, w.x1, w.z1, w.x2, w.z2);
        const dx = b.x - cp.x;
        const dz = b.z - cp.z;
        const distSq = dx * dx + dz * dz;
        if (distSq < BALL_R * BALL_R && distSq > 1e-10) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;

          if (w.oneWayNormal) {
            const vDot = b.vx * w.oneWayNormal.x + b.vz * w.oneWayNormal.z;
            if (vDot >= 0) continue;
            if (b.x > w.x1 + 0.15) continue;
          }

          const pen = BALL_R - dist;
          b.x += nx * pen;
          b.z += nz * pen;
          const vn = b.vx * nx + b.vz * nz;
          if (vn < 0) {
            b.vx -= (1 + w.restitution) * vn * nx;
            b.vz -= (1 + w.restitution) * vn * nz;
          }
        }
      }

      // 6. Rubber Posts (Deck-matched!)
      for (const p of this.posts) {
        if (p.deck !== b.deck) continue;
        const dx = b.x - p.x;
        const dz = b.z - p.z;
        const minD = BALL_R + p.r;
        const distSq = dx * dx + dz * dz;
        if (distSq < minD * minD && distSq > 1e-10) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;
          b.x += nx * (minD - dist);
          b.z += nz * (minD - dist);
          const vn = b.vx * nx + b.vz * nz;
          if (vn < 0) {
            b.vx -= (1 + p.restitution) * vn * nx;
            b.vz -= (1 + p.restitution) * vn * nz;
          }
        }
      }

      // 6b. Captive Ball Momentum Transfer Collisions (Deck-matched!)
      for (const cb of this.captiveBalls) {
        if (cb.deck !== b.deck) continue;
        const dx = b.x - cb.laneX;
        const dz = b.z - cb.ballZ;
        const minD = BALL_R + cb.r;
        const distSq = dx * dx + dz * dz;
        if (distSq < minD * minD && distSq > 1e-10) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;
          const pen = minD - dist;
          b.x += nx * (pen + 0.01);
          b.z += nz * (pen + 0.01);

          const rvn = b.vx * nx + (b.vz - cb.vz) * nz;
          if (rvn < 0) {
            const impact = -rvn;
            // Transfer momentum cleanly along lane Z into captive ball!
            cb.vz -= nz * impact * 1.22;
            if (nz > 0.35 && b.vz < -5.0) {
              cb.vz = Math.min(cb.vz, -Math.max(21.0, Math.abs(b.vz) * 1.15));
            }
            cb.vz = clamp(cb.vz, -46.0, 26.0);

            b.vx -= 1.38 * rvn * nx;
            b.vz -= 1.38 * rvn * nz;
            cb.flash = 1.0;

            if (impact > 3.0) {
              this.addScore(450, true);
              const cy = this._deckY(cb.deck) + BALL_R;
              SFX.play('ball_clack', 1.0);
              this.cb.onCaptiveBash?.(cb.laneX, cy, cb.ballZ, cb.deck);
            }
          }
        }
      }

      // 7. Jet Bumpers (Deck-matched!)
      for (const bm of this.bumpers) {
        if (bm.deck !== b.deck) continue;
        const dx = b.x - bm.x;
        const dz = b.z - bm.z;
        const minD = BALL_R + bm.r;
        const distSq = dx * dx + dz * dz;
        if (distSq < minD * minD && distSq > 1e-10) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;
          b.x = bm.x + nx * (minD + 0.02);
          b.z = bm.z + nz * (minD + 0.02);

          const outSpeed = Math.max(bm.kick, Math.hypot(b.vx, b.vz) * 1.05);
          b.vx = nx * outSpeed;
          b.vz = nz * outSpeed;

          bm.flash = 1.0;
          bm.recoil = 1.0;
          this.bumpersHit += 1;
          this.addScore(bm.score, true);
          SFX.play(bm.id % 2 === 0 ? 'bumper' : 'bumper_alt', 1.0);
          this.cb.onBumperHit?.(bm.x, bm.z, bm.color, 1.0, nx, nz);
        }
      }

      // 8. Slingshot Triangles (Deck-matched!)
      for (const sl of this.slingshots) {
        if (sl.deck !== b.deck) continue;
        const cp = closestPointOnSegment(b.x, b.z, sl.a.x, sl.a.z, sl.c.x, sl.c.z);
        const dx = b.x - cp.x;
        const dz = b.z - cp.z;
        const distSq = dx * dx + dz * dz;
        if (distSq < BALL_R * BALL_R && distSq > 1e-10) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;
          b.x += nx * (BALL_R - dist + 0.02);
          b.z += nz * (BALL_R - dist + 0.02);

          const inward = (sl.side < 0 && nx > 0.25) || (sl.side > 0 && nx < -0.25);
          const vn = b.vx * nx + b.vz * nz;
          if (inward && vn < -1.5) {
            b.vx = nx * sl.kick + (Math.random() - 0.5) * 2.4;
            b.vz = nz * sl.kick - 4.8;
            sl.flash = 1.0;
            this.addScore(250, true);
            SFX.play('slingshot', 1.0);
            this.cb.onSlingshotHit?.(cp.x, cp.z, nx, nz, sl.color);
          } else if (vn < 0) {
            b.vx -= 1.65 * vn * nx;
            b.vz -= 1.65 * vn * nz;
          }
        }
      }

      // 9. Drop-Target Banks (Multi-bank support! Clear any bank -> Relight Kickback + MULTIBALL!)
      for (const d of this.dropTargets) {
        if (d.down || d.deck !== b.deck) continue;
        const tx = Math.sin(d.angle);
        const tz = Math.cos(d.angle);
        const cp = closestPointOnSegment(
          b.x, b.z,
          d.x - tx * d.halfLen, d.z - tz * d.halfLen,
          d.x + tx * d.halfLen, d.z + tz * d.halfLen
        );
        const dx = b.x - cp.x;
        const dz = b.z - cp.z;
        const minD = BALL_R + 0.28;
        const distSq = dx * dx + dz * dz;
        if (distSq < minD * minD && distSq > 1e-10) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;
          b.x += nx * (minD - dist + 0.02);
          b.z += nz * (minD - dist + 0.02);
          const vn = b.vx * nx + b.vz * nz;
          if (vn < 0) {
            b.vx -= 1.78 * vn * nx;
            b.vz -= 1.78 * vn * nz;
          }
          d.down = true;
          d.flash = 1.0;
          this.addScore(750, true);
          SFX.play('drop_target', 1.0);
          this.cb.onDropTargetHit?.(d.x, d.z, nx, nz, d.color);

          const bankDrops = this.dropTargets.filter((t) => t.bank === d.bank);
          if (bankDrops.every((t) => t.down)) {
            this._relightKickbacks();
            const wasActive = this.multiballActive;
            this.triggerMultiball();
            if (wasActive) {
              for (const t of bankDrops) { t.down = false; t.flash = 1.0; }
            }
          }
        }
      }

      // 10. Side Standup Target Banks (Clear any bank -> Relight Kickback + 2X OVERDRIVE!)
      for (const st of this.standupTargets) {
        if (st.deck !== b.deck) continue;
        const tx = Math.sin(st.angle);
        const tz = Math.cos(st.angle);
        const cp = closestPointOnSegment(
          b.x, b.z,
          st.x - tx * st.halfLen, st.z - tz * st.halfLen,
          st.x + tx * st.halfLen, st.z + tz * st.halfLen
        );
        const dx = b.x - cp.x;
        const dz = b.z - cp.z;
        const minD = BALL_R + 0.28;
        const distSq = dx * dx + dz * dz;
        if (distSq < minD * minD && distSq > 1e-10) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;
          b.x += nx * (minD - dist + 0.02);
          b.z += nz * (minD - dist + 0.02);
          const vn = b.vx * nx + b.vz * nz;
          if (vn < 0) {
            b.vx -= 1.82 * vn * nx;
            b.vz -= 1.82 * vn * nz;
          }
          if (b.standupCooldown <= 0) {
            b.standupCooldown = 0.16;
            st.lit = true;
            st.flash = 1.0;
            this.addScore(550, true);
            SFX.play('drop_target', 0.85);
            this.cb.onStandupHit?.(st.x, st.z, nx, nz, st.color);

            const bankTargets = this.standupTargets.filter((g) => g.bank === st.bank);
            if (bankTargets.every((g) => g.lit)) {
              for (const g of bankTargets) { g.lit = false; g.flash = 1.0; }
              this._relightKickbacks();
              this.overdriveTimer = 15.0;
              this.addScore(1500, true);
              SFX.play('multiball', 0.8);
              this.cb.onOverdriveStart?.();
            }
          }
        }
      }

      // 11. Upper Rollover Lanes (All Lit -> Multiplier Up up to 12x!)
      if (b.rolloverCooldown <= 0) {
        for (const r of this.rollovers) {
          if (r.deck !== b.deck) continue;
          if (Math.hypot(b.x - r.x, b.z - r.z) < 0.90) {
            b.rolloverCooldown = 0.35;
            r.lit = true;
            r.flash = 1.0;
            this.addScore(300, true);
            SFX.play('rollover', 0.85);
            this.cb.onRolloverHit?.(r.x, r.z, r.color);
            if (this.rollovers.every((ro) => ro.lit)) {
              this.multiplier = Math.min(12, this.multiplier + 1);
              this.addScore(1200, true);
              for (const ro of this.rollovers) { ro.lit = false; ro.flash = 1.0; }
              SFX.play('multiball', 0.75);
              this.cb.onMultiplierUp?.(this.multiplier);
            }
            break;
          }
        }
      }

      // 12. Flippers (Swept Tapered Capsule — Supports 2 or 4 Flippers & Both Decks!)
      for (const f of this.flippers) {
        if (f.deck !== b.deck) continue;
        const tipX = f.px + Math.cos(f.angle) * f.len;
        const tipZ = f.pz + Math.sin(f.angle) * f.len;
        const cp = closestPointOnSegment(b.x, b.z, f.px, f.pz, tipX, tipZ);
        const capR = f.rBase + (f.rTip - f.rBase) * cp.t;
        const minD = BALL_R + capR;
        const dx = b.x - cp.x;
        const dz = b.z - cp.z;
        const distSq = dx * dx + dz * dz;

        if (distSq < minD * minD && distSq > 1e-10) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;
          b.x = cp.x + nx * (minD + 0.01);
          b.z = cp.z + nz * (minD + 0.01);

          const rx = cp.x - f.px;
          const rz = cp.z - f.pz;
          const fvx = -f.omega * rz;
          const fvz = f.omega * rx;
          const rvn = (b.vx - fvx) * nx + (b.vz - fvz) * nz;

          if (rvn < 0) {
            const swingingUp = (f.side < 0 && f.omega < -1.0) || (f.side > 0 && f.omega > 1.0);
            const restit = swingingUp ? 0.64 : 0.36;
            b.vx -= (1 + restit) * rvn * nx;
            b.vz -= (1 + restit) * rvn * nz;
            if (swingingUp) {
              const lever = 0.50 + 0.78 * cp.t;
              b.vx += nx * 9.5 * lever;
              b.vz += nz * 14.0 * lever;
              f.flash = 1.0;
              SFX.play('flipper_hit', 0.6 + lever * 0.45);
              this.cb.onFlipperHit?.(cp.x, cp.z, b.vx, b.vz);
            }
          }
        }
      }

      b.speed = Math.hypot(b.vx, b.vy, b.vz);
    }
  }

  _solveBallToBall() {
    const n = this.balls.length;
    if (n < 2) return;
    const minD = BALL_R * 2;
    const minDSq = minD * minD;
    for (let i = 0; i < n; i++) {
      const a = this.balls[i];
      if (a.rampIndex >= 0 || this._isBallHeldByMagnet(a.id)) continue;
      for (let j = i + 1; j < n; j++) {
        const b = this.balls[j];
        if (b.rampIndex >= 0 || this._isBallHeldByMagnet(b.id)) continue;
        if (a.deck !== b.deck || Math.abs(a.y - b.y) > BALL_R * 1.8) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDSq && distSq > 1e-10) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = (minD - dist) * 0.5;
          a.x -= nx * overlap;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.z += nz * overlap;
          const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
          if (vn < 0) {
            const imp = -0.92 * vn;
            a.vx -= imp * nx;
            a.vz -= imp * nz;
            b.vx += imp * nx;
            b.vz += imp * nz;
            SFX.play('ball_clack', 0.8);
            this.cb.onBallClack?.((a.x + b.x) * 0.5, (a.z + b.z) * 0.5);
          }
        }
      }
    }
  }

  _handleDrain(ball) {
    // Release any magnet referencing this ball just in case
    for (const mg of this.magnets) {
      if (mg.holdBallId === ball.id) {
        mg.holdBallId = null;
        mg.holdTimer = 0;
      }
    }

    const idx = this.balls.indexOf(ball);
    if (idx !== -1) this.balls.splice(idx, 1);
    this.cb.onBallRemove?.(ball);

    if (this.ballSaveTimer > 0 && this.balls.length === 0) {
      const saved = this.spawnBallInShooter(ball.color);
      saved.vz = -this._computeLaunchSpeed(0.65);
      saved.speed = Math.abs(saved.vz);
      SFX.play('plunger_release', 0.9);
      this.cb.onBallSaved?.();
      return;
    }

    if (this.multiballActive && this.balls.length <= 1 && this.multiballQueue.length === 0) {
      this.multiballActive = false;
      for (const d of this.dropTargets) { d.down = false; d.flash = 1.0; }
    }

    if (this.balls.length === 0) {
      this.ballsLeft -= 1;
      this.multiplier = 1;
      this.combo = 0;
      this.comboTimer = 0;
      this.overdriveTimer = 0;
      SFX.play('drain', 1.0);
      this.cb.onBallDrain?.(this.ballsLeft);

      if (this.ballsLeft <= 0) {
        this.gameOver = true;
        this.cb.onGameOver?.();
      } else {
        // Relight kickback on every new ball!
        this._relightKickbacks();
        this.spawnBallInShooter(PALETTE.paper);
      }
    }
  }
}
