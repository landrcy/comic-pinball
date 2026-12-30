import * as THREE from 'three';
import { PALETTE } from './shaders.js';

export const BALL_R = 0.62;
export const GRAVITY_Z = 22.5;
export const MAX_SPEED = 78.0;
export const SUBSTEPS = 12;

// Placeholder audio hook — ready for real recorded SFX samples later
export const SFX = {
  play(_name, _intensity = 1.0) {},
};

// Expanded, Spacious Geometric Arcade Table Single Source of Truth
export const TABLE = {
  leftWallX: -12.5,
  rightWallX: 12.5,
  shooterLeftX: 12.9,
  shooterRightX: 14.7,
  shooterCenterX: 13.8,
  topArchZ: -15.0,
  topArchCx: 1.1,
  topArchRx: 13.6, // spans -12.5 to +14.7
  topArchRz: 12.2, // top apex at z = -27.2
  drainZ: 24.8,
  plungerRestZ: 22.0,

  // 4 Spaced-Out Pop-Bumper Cylinders (wide diamond layout)
  bumpers: [
    { id: 0, x: -4.6, z: -12.6, r: 1.5, color: PALETTE.cyan, score: 350, kick: 29.0, flash: 0, recoil: 0 },
    { id: 1, x: 4.6, z: -12.6, r: 1.5, color: PALETTE.magenta, score: 350, kick: 29.0, flash: 0, recoil: 0 },
    { id: 2, x: 0.0, z: -7.2, r: 1.55, color: PALETTE.yellow, score: 500, kick: 30.5, flash: 0, recoil: 0 },
    { id: 3, x: 0.0, z: -17.0, r: 1.48, color: PALETTE.crimson, score: 650, kick: 31.5, flash: 0, recoil: 0 },
  ],

  // Rotating Center Geometric Whirl-Prism Kinetic Bumper
  whirlBumper: {
    x: 0.0,
    z: 1.8,
    r: 1.62,
    angle: 0,
    spinSpeed: 1.9,
    kick: 25.5,
    flash: 0,
    recoil: 0,
  },

  // Upper-Left Captive Kickback Saucer (timed hold + guaranteed high-speed eject, ZERO soft-locks!)
  saucer: {
    x: -8.4,
    z: -15.5,
    r: 1.32,
    flash: 0,
  },

  // Left Orbit Kinetic Spinner Gate
  spinner: {
    x: -9.6,
    z: -7.2,
    halfW: 1.35,
    angle: 0,
    spinVel: 0,
    turnAcc: 0,
    flash: 0,
  },

  // Wide Lower Slingshot Triangles
  slingshots: [
    {
      id: 0,
      side: -1,
      color: PALETTE.cyan,
      a: { x: -8.2, z: 9.2 },
      b: { x: -8.2, z: 14.6 },
      c: { x: -4.8, z: 16.4 },
      kick: 26.5,
      flash: 0,
    },
    {
      id: 1,
      side: 1,
      color: PALETTE.magenta,
      a: { x: 8.2, z: 9.2 },
      b: { x: 8.2, z: 14.6 },
      c: { x: 4.8, z: 16.4 },
      kick: 26.5,
      flash: 0,
    },
  ],

  // Left 4-Target Geometric Drop Bank (100% unobstructed, clear all 4 -> MULTIBALL!)
  dropTargets: [
    { id: 0, x: -10.95, z: 0.5, angle: 0.16, halfLen: 0.85, color: PALETTE.cyan, down: false, dropAnim: 0, flash: 0 },
    { id: 1, x: -10.62, z: 2.6, angle: 0.16, halfLen: 0.85, color: PALETTE.magenta, down: false, dropAnim: 0, flash: 0 },
    { id: 2, x: -10.29, z: 4.7, angle: 0.16, halfLen: 0.85, color: PALETTE.yellow, down: false, dropAnim: 0, flash: 0 },
    { id: 3, x: -9.96, z: 6.8, angle: 0.16, halfLen: 0.85, color: PALETTE.crimson, down: false, dropAnim: 0, flash: 0 },
  ],

  // Right 3-Target Standup Geometric Gem Bank (hit all 3 -> 2X OVERDRIVE + re-arm Kickback!)
  standupTargets: [
    { id: 0, x: 10.75, z: 1.4, angle: -0.16, halfLen: 0.88, color: PALETTE.cyan, lit: false, flash: 0 },
    { id: 1, x: 10.42, z: 3.7, angle: -0.16, halfLen: 0.88, color: PALETTE.yellow, lit: false, flash: 0 },
    { id: 2, x: 10.09, z: 6.0, angle: -0.16, halfLen: 0.88, color: PALETTE.magenta, lit: false, flash: 0 },
  ],

  // 4 Upper Rollover Lanes (C, M, Y, K)
  rollovers: [
    { id: 0, x: -4.2, z: -22.0, color: PALETTE.cyan, lit: false, flash: 0 },
    { id: 1, x: -1.4, z: -22.0, color: PALETTE.magenta, lit: false, flash: 0 },
    { id: 2, x: 1.4, z: -22.0, color: PALETTE.yellow, lit: false, flash: 0 },
    { id: 3, x: 4.2, z: -22.0, color: PALETTE.crimson, lit: false, flash: 0 },
  ],

  // Dual Main Flippers + 3rd Upper-Right Mini-Flipper!
  flippers: [
    {
      id: 'left',
      side: -1,
      px: -5.15,
      pz: 19.2,
      len: 3.95,
      rBase: 0.60,
      rTip: 0.36,
      restAngle: 0.44,
      activeAngle: -0.50,
      angle: 0.44,
      omega: 0,
      pressed: false,
      flash: 0,
    },
    {
      id: 'right',
      side: 1,
      px: 5.15,
      pz: 19.2,
      len: 3.95,
      rBase: 0.60,
      rTip: 0.36,
      restAngle: Math.PI - 0.44,
      activeAngle: Math.PI + 0.50,
      angle: Math.PI - 0.44,
      omega: 0,
      pressed: false,
      flash: 0,
    },
    {
      id: 'upper_right',
      side: 1,
      isUpper: true,
      px: 10.65,
      pz: -2.4,
      len: 2.85,
      rBase: 0.48,
      rTip: 0.30,
      restAngle: Math.PI - 0.55,
      activeAngle: Math.PI + 0.48,
      angle: Math.PI - 0.55,
      omega: 0,
      pressed: false,
      flash: 0,
    },
  ],

  // Left Outlane Kickback Save Piston
  kickback: {
    x: -11.35,
    z: 16.5,
    armed: true,
    flash: 0,
  },

  // Elevated 3D Geometric Cross-Ramp (Right Upper Entry -> High Top Bridge -> Far Left Return -> Left Inlane!)
  rampPoints: [
    new THREE.Vector3(8.2, 0.62, -8.6),
    new THREE.Vector3(9.6, 2.55, -14.8),
    new THREE.Vector3(7.4, 3.75, -22.2),
    new THREE.Vector3(0.0, 3.95, -24.8),
    new THREE.Vector3(-9.2, 3.55, -21.5),
    new THREE.Vector3(-12.1, 2.65, -10.5),
    new THREE.Vector3(-12.0, 1.75, 4.5),
    new THREE.Vector3(-9.35, 0.62, 12.6),
  ],
};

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

export class PinballPhysics {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.rampCurve = new THREE.CatmullRomCurve3(TABLE.rampPoints, false, 'catmullrom', 0.35);
    this.rampLength = this.rampCurve.getLength();

    this.walls = [];
    this.posts = [];
    this._buildStaticGeometry();

    this.balls = [];
    this.nextBallId = 1;
    this.score = 0;
    this.bestScore = Number(localStorage.getItem('comic_pinball_best') || 0);
    this.ballsLeft = 3;
    this.multiplier = 1;
    this.overdriveTimer = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.rampsCleared = 0;
    this.bumpersHit = 0;
    this.rampLockCount = 0;
    this.multiballActive = false;
    this.multiballQueue = [];
    this.ballSaveTimer = 0;
    this.gameOver = false;
    this.started = false;

    this.plungerCharging = false;
    this.plungerCharge = 0;
    this.nudgeCooldown = 0;

    this.bumpers = TABLE.bumpers.map((b) => ({ ...b }));
    this.whirlBumper = { ...TABLE.whirlBumper };
    this.saucer = { ...TABLE.saucer };
    this.spinner = { ...TABLE.spinner };
    this.slingshots = TABLE.slingshots.map((s) => ({ ...s, a: { ...s.a }, b: { ...s.b }, c: { ...s.c } }));
    this.dropTargets = TABLE.dropTargets.map((d) => ({ ...d }));
    this.standupTargets = TABLE.standupTargets.map((s) => ({ ...s }));
    this.rollovers = TABLE.rollovers.map((r) => ({ ...r }));
    this.flippers = TABLE.flippers.map((f) => ({ ...f }));
    this.kickback = { ...TABLE.kickback };
    this.rampFlash = 0;

    this.spawnBallInShooter(PALETTE.paper);
  }

  _addWall(x1, z1, x2, z2, restitution = 0.56, oneWayNormal = null) {
    this.walls.push({ x1, z1, x2, z2, restitution, oneWayNormal });
  }

  _addPost(x, z, r = 0.34, restitution = 0.76) {
    this.posts.push({ x, z, r, restitution });
  }

  _buildStaticGeometry() {
    // 1. Smooth 26-segment Top Arch from right shooter wall to left outer wall
    const segs = 26;
    let prevX = TABLE.topArchCx + TABLE.topArchRx;
    let prevZ = TABLE.topArchZ;
    for (let i = 1; i <= segs; i++) {
      const t = (i / segs) * Math.PI;
      const nx = TABLE.topArchCx + TABLE.topArchRx * Math.cos(t);
      const nz = TABLE.topArchZ - TABLE.topArchRz * Math.sin(t);
      this._addWall(prevX, prevZ, nx, nz, 0.58);
      prevX = nx;
      prevZ = nz;
    }

    // 2. Outer Playfield Walls & Sloped Lower Drain Apron (steep angle -> ZERO resting stalls!)
    this._addWall(TABLE.leftWallX, TABLE.topArchZ, TABLE.leftWallX, 19.6, 0.56);
    this._addWall(TABLE.leftWallX, 19.6, -2.95, 24.4, 0.48);

    this._addWall(TABLE.shooterRightX, TABLE.topArchZ, TABLE.shooterRightX, 23.8, 0.52);
    this._addWall(TABLE.shooterLeftX, 23.8, TABLE.shooterRightX, 23.8, 0.32);

    // Shooter divider wall (playfield rightWallX = 12.5, shooterLeftX = 12.9)
    this._addWall(TABLE.rightWallX, -15.0, TABLE.rightWallX, 19.6, 0.56);
    this._addWall(TABLE.shooterLeftX, -15.0, TABLE.shooterLeftX, 23.8, 0.50);
    this._addPost(12.7, -15.0, 0.28, 0.68);

    this._addWall(TABLE.rightWallX, 19.6, 2.95, 24.4, 0.48);

    // One-way gate at top of shooter lane (blocks playfield balls from falling back into shooter lane)
    this._addWall(12.5, -15.0, 12.5, -21.8, 0.62, { x: -1, z: 0 });

    // 3. 4 Upper Rollover Lane Dividers (5 rounded-cap fins creating 4 spacious 2.44-wide lanes)
    for (const dx of [-5.6, -2.8, 0.0, 2.8, 5.6]) {
      this._addWall(dx - 0.18, -23.5, dx - 0.18, -20.5, 0.6);
      this._addWall(dx + 0.18, -23.5, dx + 0.18, -20.5, 0.6);
      this._addPost(dx, -23.5, 0.22, 0.74);
      this._addPost(dx, -20.5, 0.22, 0.74);
    }

    // 4. Spacious Left & Right Inlane / Outlane Guide Rails (at X = +-10.2)
    this._addWall(-10.2, 9.6, -10.2, 15.8, 0.52);
    this._addWall(-10.2, 15.8, -5.15, 19.2, 0.42);
    this._addPost(-10.2, 9.6, 0.30, 0.85);
    this._addPost(-11.65, 9.0, 0.26, 0.90);

    this._addWall(10.2, 9.6, 10.2, 15.8, 0.52);
    this._addWall(10.2, 15.8, 5.15, 19.2, 0.42);
    this._addPost(10.2, 9.6, 0.30, 0.85);
    this._addPost(11.65, 9.0, 0.26, 0.90);

    // 5. Backing wall behind Left 4-Target Drop Bank (keeps balls cleanly on playfield)
    this._addWall(-11.7, -0.8, -10.6, 8.2, 0.62);
    this._addPost(-11.7, -0.8, 0.28, 0.78);
    this._addPost(-10.6, 8.2, 0.28, 0.78);

    // 6. Backing wall behind Right 3-Target Standup Gem Bank
    this._addWall(11.55, 0.2, 10.8, 7.4, 0.62);
    this._addPost(11.55, 0.2, 0.28, 0.78);
    this._addPost(10.8, 7.4, 0.28, 0.78);

    // 7. Upper-Right 3rd Flipper Support Guide (feeds right-orbit balls cleanly onto upper mini-flipper!)
    this._addWall(12.5, -5.2, 10.65, -2.4, 0.52);
    this._addPost(10.65, -2.4, 0.32, 0.65);

    // 8. Right Ramp Entry Guide Posts (wide 3.4-unit inviting gate at x in [6.5, 9.9], z = -8.6)
    this._addPost(6.35, -8.6, 0.36, 0.80);
    this._addPost(10.15, -8.6, 0.36, 0.80);

    // 9. Left Spinner Orbit Guide Posts (frames spinner gate at x=-9.6, z=-7.2 cleanly)
    this._addPost(-11.15, -7.2, 0.32, 0.80);
    this._addPost(-8.05, -7.2, 0.32, 0.80);

    // 10. Upper Side Deflector Wedges (keeps side walls lively, zero stalling)
    this._addWall(-12.5, -13.8, -11.4, -11.4, 0.70);
    this._addWall(-11.4, -11.4, -12.5, -9.6, 0.70);

    this._addWall(12.5, -13.8, 11.4, -11.4, 0.70);
    this._addWall(11.4, -11.4, 12.5, -9.6, 0.70);

    // 11. Slingshot non-kicker edges (A->B and B->C) + corner rubber posts
    for (const s of TABLE.slingshots) {
      this._addWall(s.a.x, s.a.z, s.b.x, s.b.z, 0.58);
      this._addWall(s.b.x, s.b.z, s.c.x, s.c.z, 0.52);
      this._addPost(s.a.x, s.a.z, 0.28, 0.84);
      this._addPost(s.b.x, s.b.z, 0.25, 0.74);
      this._addPost(s.c.x, s.c.z, 0.28, 0.84);
    }
  }

  resetGame() {
    this.balls = [];
    this.score = 0;
    this.ballsLeft = 3;
    this.multiplier = 1;
    this.overdriveTimer = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.rampsCleared = 0;
    this.bumpersHit = 0;
    this.rampLockCount = 0;
    this.multiballActive = false;
    this.multiballQueue = [];
    this.ballSaveTimer = 0;
    this.gameOver = false;
    this.started = false;
    this.plungerCharging = false;
    this.plungerCharge = 0;

    for (const b of this.bumpers) { b.flash = 0; b.recoil = 0; }
    this.whirlBumper.flash = 0; this.whirlBumper.recoil = 0;
    this.saucer.flash = 0;
    this.spinner.spinVel = 0; this.spinner.flash = 0;
    for (const s of this.slingshots) { s.flash = 0; }
    for (const d of this.dropTargets) { d.down = false; d.dropAnim = 0; d.flash = 0; }
    for (const st of this.standupTargets) { st.lit = false; st.flash = 0; }
    for (const r of this.rollovers) { r.lit = false; r.flash = 0; }
    this.kickback.armed = true; this.kickback.flash = 0;
    this.rampFlash = 0;

    this.spawnBallInShooter(PALETTE.paper);
    this.cb.onReset?.();
  }

  spawnBallInShooter(color = PALETTE.paper) {
    const ball = {
      id: this.nextBallId++,
      x: TABLE.shooterCenterX,
      y: BALL_R,
      z: TABLE.plungerRestZ - BALL_R - 0.05,
      vx: 0, vy: 0, vz: 0,
      inShooter: true,
      onRamp: false, rampDist: 0, rampSpeed: 0,
      inSaucer: false, saucerTimer: 0, saucerCooldown: 0,
      rolloverCooldown: 0,
      spinnerCooldown: 0,
      standupCooldown: 0,
      trailAcc: 0,
      // Anti-Softlock Watchdog tracking
      stuckTimer: 0,
      lastCheckX: TABLE.shooterCenterX,
      lastCheckZ: TABLE.plungerRestZ - BALL_R - 0.05,
      color,
    };
    this.balls.push(ball);
    this.cb.onBallSpawn?.(ball);
    return ball;
  }

  spawnMultiballFromLock(color) {
    const ball = {
      id: this.nextBallId++,
      x: this.saucer.x,
      y: BALL_R,
      z: this.saucer.z,
      vx: 19.0 + (Math.random() - 0.5) * 5.0,
      vy: 0,
      vz: 14.5 + Math.random() * 4.5,
      inShooter: false,
      onRamp: false, rampDist: 0, rampSpeed: 0,
      inSaucer: false, saucerTimer: 0, saucerCooldown: 1.2,
      rolloverCooldown: 0.4,
      spinnerCooldown: 0.2,
      standupCooldown: 0,
      trailAcc: 0,
      stuckTimer: 0,
      lastCheckX: this.saucer.x,
      lastCheckZ: this.saucer.z,
      color,
    };
    this.balls.push(ball);
    this.cb.onBallSpawn?.(ball);
    this.cb.onSaucerEject?.(ball.x, ball.z, 0.8, 0.6);
    return ball;
  }

  hasBallInShooter() {
    return this.balls.some((b) => b.inShooter && b.z > 15.0);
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

  releasePlunger() {
    if (!this.plungerCharging) return;
    const power = clamp(this.plungerCharge, 0.18, 1.0);
    this.plungerCharging = false;
    this.plungerCharge = 0;

    let launched = false;
    for (const ball of this.balls) {
      if (ball.inShooter && ball.z > 15.0) {
        // Guaranteed strong enough to clear the larger top arch cleanly (v_min ~ 47 -> launch 54..75)
        ball.vz = -(54.5 + power * 20.5 + (Math.random() - 0.5) * 1.4);
        ball.vx = (Math.random() - 0.5) * 0.35;
        ball.stuckTimer = 0;
        launched = true;
      }
    }
    if (launched) {
      this.started = true;
      if (this.ballSaveTimer <= 0) this.ballSaveTimer = 9.0;
      SFX.play('plunger_release', power);
      this.cb.onPlungerRelease?.(TABLE.shooterCenterX, TABLE.plungerRestZ - 0.4, power);
    }
  }

  nudge(dirX = 0) {
    if (this.nudgeCooldown > 0 || this.gameOver) return;
    this.nudgeCooldown = 0.5;
    const nx = dirX !== 0 ? dirX : (Math.random() < 0.5 ? -1 : 1);
    for (const b of this.balls) {
      if (!b.inShooter && !b.onRamp && !b.inSaucer) {
        b.vx += nx * 6.0;
        b.vz -= 4.4;
        b.stuckTimer = 0;
      }
    }
    SFX.play('nudge', 0.8);
    this.cb.onNudge?.(nx);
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
      try { localStorage.setItem('comic_pinball_best', String(this.bestScore)); } catch {}
    }
    return gained;
  }

  triggerMultiball() {
    if (this.multiballActive) {
      this.addScore(3500, true);
      this.cb.onMultiball?.(true);
      return;
    }
    this.multiballActive = true;
    this.ballSaveTimer = Math.max(this.ballSaveTimer, 11.0);
    this.addScore(2500, true);
    this.multiballQueue.push(
      { delay: 0.14, color: PALETTE.cyan },
      { delay: 0.65, color: PALETTE.magenta }
    );
    SFX.play('multiball', 1.0);
    this.cb.onMultiball?.(false);
  }

  step(dt) {
    if (this.gameOver) return;

    // Defensive recovery: never allow zero balls without Game Over
    if (this.balls.length === 0 && this.multiballQueue.length === 0) {
      this.spawnBallInShooter(PALETTE.paper);
    }

    // Timers & visual decay
    if (this.nudgeCooldown > 0) this.nudgeCooldown = Math.max(0, this.nudgeCooldown - dt);
    if (this.ballSaveTimer > 0) this.ballSaveTimer = Math.max(0, this.ballSaveTimer - dt);
    if (this.overdriveTimer > 0) this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.rampFlash > 0) this.rampFlash = Math.max(0, this.rampFlash - dt * 2.8);

    for (const b of this.bumpers) {
      b.flash = Math.max(0, b.flash - dt * 4.5);
      b.recoil = Math.max(0, b.recoil - dt * 6.5);
    }
    this.whirlBumper.angle += this.whirlBumper.spinSpeed * dt;
    this.whirlBumper.flash = Math.max(0, this.whirlBumper.flash - dt * 4.5);
    this.whirlBumper.recoil = Math.max(0, this.whirlBumper.recoil - dt * 6.5);
    this.saucer.flash = Math.max(0, this.saucer.flash - dt * 3.5);
    this.kickback.flash = Math.max(0, this.kickback.flash - dt * 4.0);

    // Spinner kinetic rotation & ticking score + chevron sparks!
    if (Math.abs(this.spinner.spinVel) > 0.4) {
      const deltaAngle = this.spinner.spinVel * dt;
      this.spinner.angle += deltaAngle;
      this.spinner.turnAcc += Math.abs(deltaAngle);
      this.spinner.spinVel *= Math.exp(-1.55 * dt);
      while (this.spinner.turnAcc >= Math.PI) {
        this.spinner.turnAcc -= Math.PI;
        this.spinner.flash = 1.0;
        this.addScore(150, true);
        this.cb.onSpinnerTick?.(this.spinner.x, this.spinner.z, Math.sign(this.spinner.spinVel) < 0 ? -1 : 1);
      }
    } else {
      this.spinner.spinVel = 0;
      // Gently settle vertical
      this.spinner.angle *= Math.exp(-4.0 * dt);
    }
    this.spinner.flash = Math.max(0, this.spinner.flash - dt * 5.0);

    for (const s of this.slingshots) s.flash = Math.max(0, s.flash - dt * 5.0);
    for (const d of this.dropTargets) {
      d.flash = Math.max(0, d.flash - dt * 4.5);
      d.dropAnim += ((d.down ? 1 : 0) - d.dropAnim) * Math.min(1, dt * 18);
    }
    for (const st of this.standupTargets) st.flash = Math.max(0, st.flash - dt * 4.5);
    for (const r of this.rollovers) r.flash = Math.max(0, r.flash - dt * 4.0);
    for (const f of this.flippers) f.flash = Math.max(0, f.flash - dt * 6.0);

    if (this.plungerCharging) {
      this.plungerCharge = clamp(this.plungerCharge + dt * 1.15, 0, 1);
    }

    // Staggered Multiball spawns
    for (let i = this.multiballQueue.length - 1; i >= 0; i--) {
      this.multiballQueue[i].delay -= dt;
      if (this.multiballQueue[i].delay <= 0) {
        const item = this.multiballQueue.splice(i, 1)[0];
        if (this.balls.length < 3) this.spawnMultiballFromLock(item.color);
      }
    }

    // Sub-stepped physics loop (12x substeps -> ZERO tunneling!)
    const subDt = dt / SUBSTEPS;
    for (let s = 0; s < SUBSTEPS; s++) {
      this._stepFlippers(subDt);
      this._stepBalls(subDt);
      this._solveBallToBall();
    }

    // Active Anti-Softlock Watchdog + High-Speed Trail + Drain Handling
    const drained = [];
    for (const b of this.balls) {
      // Trail ONLY when moving fast or riding ramp (causal, never idle!)
      const spd = Math.hypot(b.vx, b.vz);
      if (b.onRamp || (!b.inSaucer && spd > 22.0)) {
        b.trailAcc += dt * (b.onRamp ? 34 : (spd - 19) * 0.85);
        while (b.trailAcc >= 1) {
          b.trailAcc -= 1;
          this.cb.onBallTrail?.(
            b.x, b.y, b.z, b.vx, b.vz,
            b.color === PALETTE.paper ? PALETTE.cyan : b.color,
            b.onRamp
          );
        }
      }

      // Bulletproof Anti-Softlock Watchdog:
      // Any ball NOT sitting in the shooter lane, NOT on the ramp, and NOT in the timed saucer
      // that fails to move > 0.5 units for > 1.05s gets an automatic clean unjam kick!
      if (!b.inShooter && !b.onRamp && !b.inSaucer) {
        const moved = Math.hypot(b.x - b.lastCheckX, b.z - b.lastCheckZ);
        if (moved < 0.52 && spd < 2.2) {
          b.stuckTimer += dt;
          if (b.stuckTimer > 1.05) {
            b.stuckTimer = 0;
            const kickDirX = Math.abs(b.x) > 1.5 ? -Math.sign(b.x) : (Math.random() < 0.5 ? -1 : 1);
            b.vx = kickDirX * 11.5;
            b.vz = -14.0;
            this.cb.onUnjam?.(b.x, b.z);
          }
        } else {
          b.stuckTimer = 0;
          b.lastCheckX = b.x;
          b.lastCheckZ = b.z;
        }

        // Defensive out-of-bounds clamp (never let a ball leave the cabinet!)
        if (b.x < TABLE.leftWallX - 1.5 || b.x > TABLE.shooterRightX + 1.5 || b.z < -28.5) {
          b.x = 0;
          b.z = -19.5;
          b.vx = (Math.random() - 0.5) * 8;
          b.vz = 12;
        }
      } else {
        b.stuckTimer = 0;
        b.lastCheckX = b.x;
        b.lastCheckZ = b.z;
      }

      if (b.z > TABLE.drainZ) drained.push(b);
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

  _stepBalls(dt) {
    const plungerTopZ = TABLE.plungerRestZ + this.plungerCharge * 1.55;

    for (const b of this.balls) {
      if (b.rolloverCooldown > 0) b.rolloverCooldown = Math.max(0, b.rolloverCooldown - dt);
      if (b.spinnerCooldown > 0) b.spinnerCooldown = Math.max(0, b.spinnerCooldown - dt);
      if (b.standupCooldown > 0) b.standupCooldown = Math.max(0, b.standupCooldown - dt);
      if (b.saucerCooldown > 0) b.saucerCooldown = Math.max(0, b.saucerCooldown - dt);

      // 1. Timed Captive Kickback Saucer (guaranteed eject after 0.42s!)
      if (b.inSaucer) {
        b.saucerTimer -= dt;
        b.x += (this.saucer.x - b.x) * Math.min(1, dt * 16);
        b.z += (this.saucer.z - b.z) * Math.min(1, dt * 16);
        b.y = BALL_R * 0.72;
        this.saucer.flash = 0.7;
        if (Math.random() < dt * 16) {
          this.cb.onSaucerCharge?.(this.saucer.x, this.saucer.z);
        }
        if (b.saucerTimer <= 0) {
          b.inSaucer = false;
          b.saucerCooldown = 1.15;
          b.y = BALL_R;
          const ang = 0.42 + (Math.random() - 0.5) * 0.35; // Fires cleanly toward center pop bumpers!
          const ejectSpd = 35.0;
          b.vx = Math.cos(ang) * ejectSpd;
          b.vz = Math.sin(ang) * ejectSpd;
          this.saucer.flash = 1.0;
          this.addScore(1200, true);
          this.cb.onSaucerEject?.(this.saucer.x, this.saucer.z, Math.cos(ang), Math.sin(ang));
        }
        continue;
      }

      // 2. Elevated 3D Geometric Cross-Ramp traversal
      if (b.onRamp) {
        b.rampDist += b.rampSpeed * dt;
        const u = clamp(b.rampDist / this.rampLength, 0, 1);
        const pt = this.rampCurve.getPointAt(u);
        b.x = pt.x; b.y = pt.y; b.z = pt.z;
        if (u >= 1.0) {
          b.onRamp = false;
          b.y = BALL_R;
          b.vx = 0.2;
          b.vz = 15.5;
          this.cb.onRampComplete?.(b.x, b.z);
        }
        continue;
      }

      // 3. Normal 2D table gravity + light rolling drag
      b.vz += GRAVITY_Z * dt;
      b.vx *= 1 - 0.04 * dt;
      b.vz *= 1 - 0.04 * dt;

      const spd = Math.hypot(b.vx, b.vz);
      if (spd > MAX_SPEED) {
        const k = MAX_SPEED / spd;
        b.vx *= k; b.vz *= k;
      }

      const prevZ = b.z;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.y = BALL_R;

      if (b.inShooter && b.x < TABLE.rightWallX - 0.2) b.inShooter = false;

      // Plunger floor support in shooter lane
      if (b.inShooter && b.x > TABLE.shooterLeftX - 0.1 && b.z + BALL_R > plungerTopZ) {
        b.z = plungerTopZ - BALL_R;
        if (b.vz > 0) b.vz = -b.vz * 0.14;
      }

      // 4. Elevated Ramp Entry Gate (x in [6.5, 9.9], crossing z = -8.6 upward)
      if (!b.inShooter && b.x > 6.55 && b.x < 9.95 && prevZ >= -8.6 && b.z < -8.6 && b.vz < -9.5) {
        b.onRamp = true;
        b.rampDist = 0;
        b.rampSpeed = clamp(Math.abs(b.vz) * 1.12, 29.0, 38.0);
        this.rampsCleared += 1;
        this.rampLockCount += 1;
        this.rampFlash = 1.0;
        this.addScore(1500, true);
        SFX.play('ramp_enter', 1.0);
        this.cb.onRampEnter?.(b.x, b.z);
        if (this.rampLockCount >= 2) {
          this.rampLockCount = 0;
          this.triggerMultiball();
        }
        continue;
      }

      // 5. Left Orbit Spinner Gate (x in [-10.95, -8.25], crossing z = -7.2)
      if (
        !b.inShooter &&
        b.spinnerCooldown <= 0 &&
        b.x > this.spinner.x - this.spinner.halfW &&
        b.x < this.spinner.x + this.spinner.halfW &&
        ((prevZ >= this.spinner.z && b.z < this.spinner.z) || (prevZ <= this.spinner.z && b.z > this.spinner.z))
      ) {
        b.spinnerCooldown = 0.22;
        const spinImpulse = clamp(Math.abs(b.vz) * 1.45, 16, 48);
        this.spinner.spinVel = (b.vz < 0 ? -1 : 1) * spinImpulse;
        this.spinner.flash = 1.0;
        this.cb.onSpinnerTick?.(this.spinner.x, this.spinner.z, b.vz < 0 ? -1 : 1);
      }

      // 6. Upper-Left Kickback Saucer Capture
      if (!b.inShooter && b.saucerCooldown <= 0) {
        const dSaucer = Math.hypot(b.x - this.saucer.x, b.z - this.saucer.z);
        if (dSaucer < this.saucer.r * 0.85) {
          b.inSaucer = true;
          b.saucerTimer = 0.42;
          b.vx = 0; b.vz = 0;
          this.saucer.flash = 1.0;
          this.cb.onSaucerCharge?.(this.saucer.x, this.saucer.z);
          continue;
        }
      }

      // 7. Left Outlane Kickback Save Piston!
      if (this.kickback.armed && !b.inShooter && b.x < -10.25 && b.z > this.kickback.z - 0.6 && b.z < this.kickback.z + 1.2 && b.vz > 0) {
        this.kickback.armed = false;
        this.kickback.flash = 1.0;
        b.vz = -38.0;
        b.vx = 2.0;
        this.addScore(500, true);
        this.cb.onKickback?.(this.kickback.x, this.kickback.z);
      }

      // 8. Static Walls
      for (const w of this.walls) {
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

      // 9. Circular Rubber Posts
      for (const p of this.posts) {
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

      // 10. 4 Pop-Bumper Cylinders
      for (const bm of this.bumpers) {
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
          SFX.play('bumper', 1.0);
          this.cb.onBumperHit?.(bm.x, bm.z, bm.color, 1.0, nx, nz);
        }
      }

      // 11. Center Rotating Whirl-Prism Kinetic Bumper!
      {
        const wb = this.whirlBumper;
        const dx = b.x - wb.x;
        const dz = b.z - wb.z;
        const minD = BALL_R + wb.r;
        const distSq = dx * dx + dz * dz;
        if (distSq < minD * minD && distSq > 1e-10) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;
          b.x = wb.x + nx * (minD + 0.02);
          b.z = wb.z + nz * (minD + 0.02);

          // Radial kick + tangential whirl deflection from rotating prism!
          const tx = -nz;
          const tz = nx;
          b.vx = nx * wb.kick + tx * 8.5;
          b.vz = nz * wb.kick + tz * 8.5;

          wb.flash = 1.0;
          wb.recoil = 1.0;
          this.bumpersHit += 1;
          this.addScore(450, true);
          this.cb.onWhirlHit?.(wb.x, wb.z, nx, nz);
        }
      }

      // 12. Slingshot Triangles (Active Hypotenuse Kickers A->C)
      for (const sl of this.slingshots) {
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
            b.vx = nx * sl.kick + (Math.random() - 0.5) * 2.5;
            b.vz = nz * sl.kick - 5.0;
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

      // 13. Left 4-Target Geometric Drop Bank
      for (const d of this.dropTargets) {
        if (d.down) continue;
        const tx = Math.sin(d.angle);
        const tz = Math.cos(d.angle);
        const cp = closestPointOnSegment(b.x, b.z, d.x - tx * d.halfLen, d.z - tz * d.halfLen, d.x + tx * d.halfLen, d.z + tz * d.halfLen);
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
          d.down = true;
          d.flash = 1.0;
          this.addScore(750, true);
          this.cb.onDropTargetHit?.(d.x, d.z, nx, nz, d.color);
          if (this.dropTargets.every((t) => t.down)) {
            this.triggerMultiball();
          }
        }
      }

      // 14. Right 3-Target Standup Geometric Gem Bank
      for (const st of this.standupTargets) {
        const tx = Math.sin(st.angle);
        const tz = Math.cos(st.angle);
        const cp = closestPointOnSegment(b.x, b.z, st.x - tx * st.halfLen, st.z - tz * st.halfLen, st.x + tx * st.halfLen, st.z + tz * st.halfLen);
        const dx = b.x - cp.x;
        const dz = b.z - cp.z;
        const minD = BALL_R + 0.30;
        const distSq = dx * dx + dz * dz;
        if (distSq < minD * minD && distSq > 1e-10) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;
          b.x += nx * (minD - dist + 0.02);
          b.z += nz * (minD - dist + 0.02);
          const vn = b.vx * nx + b.vz * nz;
          if (vn < 0) {
            b.vx -= 1.85 * vn * nx;
            b.vz -= 1.85 * vn * nz;
          }
          if (b.standupCooldown <= 0) {
            b.standupCooldown = 0.16;
            st.lit = true;
            st.flash = 1.0;
            this.addScore(600, true);
            this.cb.onStandupHit?.(st.x, st.z, nx, nz, st.color);
            if (this.standupTargets.every((g) => g.lit)) {
              for (const g of this.standupTargets) { g.lit = false; g.flash = 1.0; }
              this.overdriveTimer = 15.0;
              this.kickback.armed = true;
              this.kickback.flash = 1.0;
              this.addScore(1500, true);
              this.cb.onOverdriveStart?.();
            }
          }
        }
      }

      // 15. 4 Upper Rollover Sensors (C, M, Y, K -> Multiplier Up!)
      if (b.rolloverCooldown <= 0) {
        for (const r of this.rollovers) {
          if (Math.hypot(b.x - r.x, b.z - r.z) < 0.92) {
            b.rolloverCooldown = 0.35;
            r.lit = true;
            r.flash = 1.0;
            this.addScore(300, true);
            this.cb.onRolloverHit?.(r.x, r.z, r.color);
            if (this.rollovers.every((ro) => ro.lit)) {
              this.multiplier = Math.min(8, this.multiplier + 1);
              this.addScore(1200, true);
              for (const ro of this.rollovers) { ro.lit = false; ro.flash = 1.0; }
              this.cb.onMultiplierUp?.(this.multiplier);
            }
            break;
          }
        }
      }

      // 16. 3 Flippers (Dual Main + Upper-Right Mini-Flipper — Tapered Swept Capsule!)
      for (const f of this.flippers) {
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
          const rvx = b.vx - fvx;
          const rvz = b.vz - fvz;
          const rvn = rvx * nx + rvz * nz;

          if (rvn < 0) {
            const swingingUp = (f.side < 0 && f.omega < -1.0) || (f.side > 0 && f.omega > 1.0);
            const restit = swingingUp ? 0.64 : 0.36;
            b.vx -= (1 + restit) * rvn * nx;
            b.vz -= (1 + restit) * rvn * nz;
            if (swingingUp) {
              const lever = 0.50 + 0.78 * cp.t;
              const boost = f.isUpper ? 0.85 : 1.0;
              b.vx += nx * 10.0 * lever * boost;
              b.vz += nz * 14.5 * lever * boost;
              f.flash = 1.0;
              SFX.play('flipper_hit', lever);
              this.cb.onFlipperHit?.(cp.x, cp.z, b.vx, b.vz);
            }
          }
        }
      }
    }
  }

  _solveBallToBall() {
    const n = this.balls.length;
    if (n < 2) return;
    const minD = BALL_R * 2;
    const minDSq = minD * minD;
    for (let i = 0; i < n; i++) {
      const a = this.balls[i];
      if (a.onRamp || a.inSaucer) continue;
      for (let j = i + 1; j < n; j++) {
        const b = this.balls[j];
        if (b.onRamp || b.inSaucer) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDSq && distSq > 1e-10) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = (minD - dist) * 0.5;
          a.x -= nx * overlap; a.z -= nz * overlap;
          b.x += nx * overlap; b.z += nz * overlap;
          const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
          if (vn < 0) {
            const imp = -0.92 * vn;
            a.vx -= imp * nx; a.vz -= imp * nz;
            b.vx += imp * nx; b.vz += imp * nz;
            this.cb.onBallClack?.((a.x + b.x) * 0.5, (a.z + b.z) * 0.5);
          }
        }
      }
    }
  }

  _handleDrain(ball) {
    const idx = this.balls.indexOf(ball);
    if (idx !== -1) this.balls.splice(idx, 1);
    this.cb.onBallRemove?.(ball);

    if (this.ballSaveTimer > 0 && this.balls.length === 0) {
      const saved = this.spawnBallInShooter(ball.color);
      saved.vz = -62.0;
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
      this.kickback.armed = true;
      this.cb.onBallDrain?.(this.ballsLeft);

      if (this.ballsLeft <= 0) {
        this.gameOver = true;
        this.cb.onGameOver?.();
      } else {
        this.spawnBallInShooter(PALETTE.paper);
      }
    }
  }
}
