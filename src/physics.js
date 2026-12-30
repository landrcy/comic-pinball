import * as THREE from 'three';
import { PALETTE } from './shaders.js';
import { SFX } from './audio.js';

export const BALL_R = 0.62;
export const GRAVITY_Z = 22.0;
export const MAX_SPEED = 74.0;
export const SUBSTEPS = 12;

// Classic Williams WPC "Fan Layout" Pinball Table (1 : 2.08 authentic arcade proportions)
export const TABLE = {
  leftWallX: -11.0,
  rightWallX: 11.0,
  shooterLeftX: 11.4,
  shooterRightX: 13.2,
  shooterCenterX: 12.3,
  topArchZ: -14.0,
  topArchCx: 1.1,
  topArchRx: 12.1, // spans -11.0 to +13.2
  topArchRz: 10.6, // apex at z = -24.6
  drainZ: 21.8,
  plungerRestZ: 19.2,

  // Cohesive Upper-Center 3-Jet-Bumper Nest (matching classic crimson/white/yellow family!)
  bumpers: [
    { id: 0, x: -3.1, z: -13.6, r: 1.38, color: PALETTE.crimson, score: 400, kick: 28.5, flash: 0, recoil: 0 },
    { id: 1, x: 3.1, z: -13.6, r: 1.38, color: PALETTE.crimson, score: 400, kick: 28.5, flash: 0, recoil: 0 },
    { id: 2, x: 0.0, z: -17.4, r: 1.38, color: PALETTE.crimson, score: 500, kick: 29.5, flash: 0, recoil: 0 },
  ],

  // Twin Symmetrical Slingshot Triangles (Italian bottom!)
  slingshots: [
    {
      id: 0,
      side: -1,
      color: PALETTE.magenta,
      a: { x: -7.2, z: 8.2 },
      b: { x: -7.2, z: 12.8 },
      c: { x: -4.2, z: 14.4 },
      kick: 25.5,
      flash: 0,
    },
    {
      id: 1,
      side: 1,
      color: PALETTE.magenta,
      a: { x: 7.2, z: 8.2 },
      b: { x: 7.2, z: 12.8 },
      c: { x: 4.2, z: 14.4 },
      kick: 25.5,
      flash: 0,
    },
  ],

  // Classic Attack-From-Mars Center 3-Drop-Target Bank (guards jet bumpers -> clear all 3 = MULTIBALL!)
  dropTargets: [
    { id: 0, x: -2.0, z: -8.2, angle: Math.PI / 2, halfLen: 0.80, color: PALETTE.yellow, down: false, dropAnim: 0, flash: 0 },
    { id: 1, x: 0.0, z: -8.2, angle: Math.PI / 2, halfLen: 0.80, color: PALETTE.yellow, down: false, dropAnim: 0, flash: 0 },
    { id: 2, x: 2.0, z: -8.2, angle: Math.PI / 2, halfLen: 0.80, color: PALETTE.yellow, down: false, dropAnim: 0, flash: 0 },
  ],

  // Twin Matching Side 3-Standup Target Banks (tucked cleanly against outer left & right walls)
  standupTargets: [
    { id: 0, bank: 'left', x: -10.52, z: 1.0, angle: 0.0, halfLen: 0.78, color: PALETTE.yellow, lit: false, flash: 0 },
    { id: 1, bank: 'left', x: -10.52, z: 3.1, angle: 0.0, halfLen: 0.78, color: PALETTE.yellow, lit: false, flash: 0 },
    { id: 2, bank: 'left', x: -10.52, z: 5.2, angle: 0.0, halfLen: 0.78, color: PALETTE.yellow, lit: false, flash: 0 },
    { id: 3, bank: 'right', x: 10.52, z: 1.0, angle: 0.0, halfLen: 0.78, color: PALETTE.yellow, lit: false, flash: 0 },
    { id: 4, bank: 'right', x: 10.52, z: 3.1, angle: 0.0, halfLen: 0.78, color: PALETTE.yellow, lit: false, flash: 0 },
    { id: 5, bank: 'right', x: 10.52, z: 5.2, angle: 0.0, halfLen: 0.78, color: PALETTE.yellow, lit: false, flash: 0 },
  ],

  // Upper 3 Rollover Lanes (C, M, Y) feeding directly into the 3 Jet Bumpers
  rollovers: [
    { id: 0, x: -2.8, z: -20.8, color: PALETTE.cyan, lit: false, flash: 0 },
    { id: 1, x: 0.0, z: -20.8, color: PALETTE.yellow, lit: false, flash: 0 },
    { id: 2, x: 2.8, z: -20.8, color: PALETTE.magenta, lit: false, flash: 0 },
  ],

  // Twin Outer Orbit Loop Sensors (Left Orbit & Right Orbit)
  orbits: [
    { id: 0, side: -1, x: -9.3, z: -9.5, r: 1.45, flash: 0 },
    { id: 1, side: 1, x: 9.3, z: -9.5, r: 1.45, flash: 0 },
  ],

  // Iconic Symmetrical Dual Bottom Flippers (clean, generous, wide-open sightlines!)
  flippers: [
    {
      id: 'left',
      side: -1,
      px: -4.55,
      pz: 16.8,
      len: 3.65,
      rBase: 0.58,
      rTip: 0.34,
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
      px: 4.55,
      pz: 16.8,
      len: 3.65,
      rBase: 0.58,
      rTip: 0.34,
      restAngle: Math.PI - 0.44,
      activeAngle: Math.PI + 0.50,
      angle: Math.PI - 0.44,
      omega: 0,
      pressed: false,
      flash: 0,
    },
  ],

  // Twin Symmetrical Elevated Cyan Wireform Habitrail Ramps!
  // Left Ramp: mid-left entry -> curves high over upper-left -> feeds Left Inlane!
  // Right Ramp: mid-right entry -> curves high over upper-right -> feeds Right Inlane!
  ramps: [
    {
      id: 'left',
      side: -1,
      entryXMin: -7.1,
      entryXMax: -4.0,
      entryZ: -6.8,
      exitVx: 0.15,
      exitVz: 15.0,
      points: [
        new THREE.Vector3(-5.55, 0.62, -6.8),
        new THREE.Vector3(-6.4, 2.35, -12.6),
        new THREE.Vector3(-8.4, 3.25, -17.6),
        new THREE.Vector3(-10.2, 2.85, -12.2),
        new THREE.Vector3(-10.25, 2.0, -2.5),
        new THREE.Vector3(-9.6, 1.25, 5.2),
        new THREE.Vector3(-8.2, 0.62, 10.4),
      ],
    },
    {
      id: 'right',
      side: 1,
      entryXMin: 4.0,
      entryXMax: 7.1,
      entryZ: -6.8,
      exitVx: -0.15,
      exitVz: 15.0,
      points: [
        new THREE.Vector3(5.55, 0.62, -6.8),
        new THREE.Vector3(6.4, 2.35, -12.6),
        new THREE.Vector3(8.4, 3.25, -17.6),
        new THREE.Vector3(10.2, 2.85, -12.2),
        new THREE.Vector3(10.25, 2.0, -2.5),
        new THREE.Vector3(9.6, 1.25, 5.2),
        new THREE.Vector3(8.2, 0.62, 10.4),
      ],
    },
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
    this.rampCurves = TABLE.ramps.map((r) => {
      const curve = new THREE.CatmullRomCurve3(r.points, false, 'catmullrom', 0.35);
      return { ...r, curve, length: curve.getLength(), flash: 0 };
    });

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
    this.slingshots = TABLE.slingshots.map((s) => ({ ...s, a: { ...s.a }, b: { ...s.b }, c: { ...s.c } }));
    this.dropTargets = TABLE.dropTargets.map((d) => ({ ...d }));
    this.standupTargets = TABLE.standupTargets.map((s) => ({ ...s }));
    this.rollovers = TABLE.rollovers.map((r) => ({ ...r }));
    this.orbits = TABLE.orbits.map((o) => ({ ...o }));
    this.flippers = TABLE.flippers.map((f) => ({ ...f }));

    this.spawnBallInShooter(PALETTE.paper);
  }

  _addWall(x1, z1, x2, z2, restitution = 0.56, oneWayNormal = null) {
    this.walls.push({ x1, z1, x2, z2, restitution, oneWayNormal });
  }

  _addPost(x, z, r = 0.34, restitution = 0.78) {
    this.posts.push({ x, z, r, restitution });
  }

  _buildStaticGeometry() {
    // 1. Smooth 26-segment Classic Top Arch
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

    // 2. Outer Walls & Steep Sloped Lower Aprons (ZERO stalling ledges!)
    this._addWall(TABLE.leftWallX, TABLE.topArchZ, TABLE.leftWallX, 17.0, 0.56);
    this._addWall(TABLE.leftWallX, 17.0, -2.7, 21.4, 0.48);

    this._addWall(TABLE.shooterRightX, TABLE.topArchZ, TABLE.shooterRightX, 21.2, 0.52);
    this._addWall(TABLE.shooterLeftX, 21.2, TABLE.shooterRightX, 21.2, 0.30);

    // Shooter Lane Divider (playfield rightWallX = 11.0, shooterLeftX = 11.4)
    this._addWall(TABLE.rightWallX, -14.0, TABLE.rightWallX, 17.0, 0.56);
    this._addWall(TABLE.shooterLeftX, -14.0, TABLE.shooterLeftX, 21.2, 0.50);
    this._addPost(11.2, -14.0, 0.26, 0.68);

    this._addWall(TABLE.rightWallX, 17.0, 2.7, 21.4, 0.48);

    // One-Way Shooter Gate (blocks balls from re-entering shooter lane)
    this._addWall(11.0, -14.0, 11.0, -20.2, 0.62, { x: -1, z: 0 });

    // 3. Upper 3 Rollover Lane Dividers (4 rounded-cap fins forming 3 wide 2.4-unit lanes)
    for (const dx of [-4.2, -1.4, 1.4, 4.2]) {
      this._addWall(dx - 0.16, -22.2, dx - 0.16, -19.4, 0.60);
      this._addWall(dx + 0.16, -22.2, dx + 0.16, -19.4, 0.60);
      this._addPost(dx, -22.2, 0.22, 0.74);
      this._addPost(dx, -19.4, 0.22, 0.74);
    }

    // 4. Symmetrical Twin Ramp Entrance Rubber Guide Posts (clean fan dividers!)
    this._addPost(-7.45, -6.8, 0.36, 0.80);
    this._addPost(-3.65, -6.8, 0.36, 0.80);
    this._addPost(3.65, -6.8, 0.36, 0.80);
    this._addPost(7.45, -6.8, 0.36, 0.80);

    // Clean short tapered lane-separator fins behind the ramp posts (separating Center Bank from Twin Ramps)
    this._addWall(-3.65, -6.8, -4.4, -10.2, 0.62);
    this._addPost(-4.4, -10.2, 0.28, 0.78);
    this._addWall(3.65, -6.8, 4.4, -10.2, 0.62);
    this._addPost(4.4, -10.2, 0.28, 0.78);

    // Outer Orbit Inner Guide Fins (guides crisp Left & Right Orbit loops!)
    this._addWall(-7.45, -6.8, -7.8, -11.4, 0.62);
    this._addPost(-7.8, -11.4, 0.28, 0.78);
    this._addWall(7.45, -6.8, 7.8, -11.4, 0.62);
    this._addPost(7.8, -11.4, 0.28, 0.78);

    // 5. Classic Symmetrical Italian Bottom Inlane / Outlane Rails (X = +-9.1)
    this._addWall(-9.1, 8.6, -9.1, 13.6, 0.52);
    this._addWall(-9.1, 13.6, -4.55, 16.8, 0.42);
    this._addPost(-9.1, 8.6, 0.28, 0.85);
    this._addPost(-10.35, 8.0, 0.24, 0.88);

    this._addWall(9.1, 8.6, 9.1, 13.6, 0.52);
    this._addWall(9.1, 13.6, 4.55, 16.8, 0.42);
    this._addPost(9.1, 8.6, 0.28, 0.85);
    this._addPost(10.35, 8.0, 0.24, 0.88);

    // 6. Slingshot Non-Kicker Walls (A->B and B->C) + Corner Rubber Posts
    for (const s of TABLE.slingshots) {
      this._addWall(s.a.x, s.a.z, s.b.x, s.b.z, 0.58);
      this._addWall(s.b.x, s.b.z, s.c.x, s.c.z, 0.52);
      this._addPost(s.a.x, s.a.z, 0.28, 0.84);
      this._addPost(s.b.x, s.b.z, 0.24, 0.74);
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
    for (const s of this.slingshots) { s.flash = 0; }
    for (const d of this.dropTargets) { d.down = false; d.dropAnim = 0; d.flash = 0; }
    for (const st of this.standupTargets) { st.lit = false; st.flash = 0; }
    for (const r of this.rollovers) { r.lit = false; r.flash = 0; }
    for (const o of this.orbits) { o.flash = 0; }
    for (const rc of this.rampCurves) { rc.flash = 0; }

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
      rampIndex: -1,
      rampDist: 0,
      rampSpeed: 0,
      rolloverCooldown: 0,
      orbitCooldown: 0,
      standupCooldown: 0,
      trailAcc: 0,
      stuckTimer: 0,
      lastCheckX: TABLE.shooterCenterX,
      lastCheckZ: TABLE.plungerRestZ - BALL_R - 0.05,
      color,
    };
    this.balls.push(ball);
    this.cb.onBallSpawn?.(ball);
    return ball;
  }

  spawnMultiballFromTop(color, side = -1) {
    // Launch smoothly from upper orbit exit into playfield!
    const x = side < 0 ? -9.2 : 9.2;
    const z = -12.5;
    const ball = {
      id: this.nextBallId++,
      x,
      y: BALL_R,
      z,
      vx: -side * (8.5 + Math.random() * 4.0),
      vy: 0,
      vz: 14.0 + Math.random() * 4.0,
      inShooter: false,
      rampIndex: -1,
      rampDist: 0,
      rampSpeed: 0,
      rolloverCooldown: 0.4,
      orbitCooldown: 0.6,
      standupCooldown: 0,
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
    return this.balls.some((b) => b.inShooter && b.z > 13.5);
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
    const power = clamp(this.plungerCharge, 0.2, 1.0);
    this.plungerCharging = false;
    this.plungerCharge = 0;

    let launched = false;
    for (const ball of this.balls) {
      if (ball.inShooter && ball.z > 13.5) {
        ball.vz = -(51.0 + power * 19.0 + (Math.random() - 0.5) * 1.4);
        ball.vx = (Math.random() - 0.5) * 0.35;
        ball.stuckTimer = 0;
        launched = true;
      }
    }
    if (launched) {
      this.started = true;
      if (this.ballSaveTimer <= 0) this.ballSaveTimer = 9.0;
      SFX.play('plunger_release', 0.7 + power * 0.4);
      this.cb.onPlungerRelease?.(TABLE.shooterCenterX, TABLE.plungerRestZ - 0.4, power);
    }
  }

  nudge(dirX = 0) {
    if (this.nudgeCooldown > 0 || this.gameOver) return;
    this.nudgeCooldown = 0.5;
    const nx = dirX !== 0 ? dirX : (Math.random() < 0.5 ? -1 : 1);
    for (const b of this.balls) {
      if (!b.inShooter && b.rampIndex < 0) {
        b.vx += nx * 5.8;
        b.vz -= 4.2;
        b.stuckTimer = 0;
      }
    }
    SFX.play('nudge', 0.9);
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
      this._stepBalls(subDt);
      this._solveBallToBall();
    }

    const drained = [];
    for (const b of this.balls) {
      const spd = Math.hypot(b.vx, b.vz);
      const onRamp = b.rampIndex >= 0;
      if (onRamp || spd > 21.0) {
        b.trailAcc += dt * (onRamp ? 34 : (spd - 18) * 0.85);
        while (b.trailAcc >= 1) {
          b.trailAcc -= 1;
          this.cb.onBallTrail?.(
            b.x, b.y, b.z, b.vx, b.vz,
            b.color === PALETTE.paper ? PALETTE.cyan : b.color,
            onRamp
          );
        }
      }

      // Bulletproof Anti-Softlock Watchdog (ZERO softlocks possible!)
      if (!b.inShooter && b.rampIndex < 0) {
        const moved = Math.hypot(b.x - b.lastCheckX, b.z - b.lastCheckZ);
        if (moved < 0.50 && spd < 2.2) {
          b.stuckTimer += dt;
          if (b.stuckTimer > 0.95) {
            b.stuckTimer = 0;
            const kickDirX = Math.abs(b.x) > 1.2 ? -Math.sign(b.x) : (Math.random() < 0.5 ? -1 : 1);
            b.vx = kickDirX * 11.5;
            b.vz = -14.0;
            this.cb.onUnjam?.(b.x, b.z);
          }
        } else {
          b.stuckTimer = 0;
          b.lastCheckX = b.x;
          b.lastCheckZ = b.z;
        }

        if (b.x < TABLE.leftWallX - 1.5 || b.x > TABLE.shooterRightX + 1.5 || b.z < -26.0) {
          b.x = 0; b.z = -15.5; b.vx = (Math.random() - 0.5) * 8; b.vz = 12;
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
    const plungerTopZ = TABLE.plungerRestZ + this.plungerCharge * 1.5;

    for (const b of this.balls) {
      if (b.rolloverCooldown > 0) b.rolloverCooldown = Math.max(0, b.rolloverCooldown - dt);
      if (b.orbitCooldown > 0) b.orbitCooldown = Math.max(0, b.orbitCooldown - dt);
      if (b.standupCooldown > 0) b.standupCooldown = Math.max(0, b.standupCooldown - dt);

      // 1. Twin Elevated Cyan Wireform Habitrail Ramps!
      if (b.rampIndex >= 0) {
        const rc = this.rampCurves[b.rampIndex];
        b.rampDist += b.rampSpeed * dt;
        const u = clamp(b.rampDist / rc.length, 0, 1);
        const pt = rc.curve.getPointAt(u);
        b.x = pt.x; b.y = pt.y; b.z = pt.z;
        if (u >= 1.0) {
          b.rampIndex = -1;
          b.y = BALL_R;
          b.vx = rc.exitVx;
          b.vz = rc.exitVz;
          this.cb.onRampComplete?.(b.x, b.z);
        }
        continue;
      }

      // 2. Gravity + Light Friction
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

      if (b.inShooter && b.x > TABLE.shooterLeftX - 0.1 && b.z + BALL_R > plungerTopZ) {
        b.z = plungerTopZ - BALL_R;
        if (b.vz > 0) b.vz = -b.vz * 0.14;
      }

      // 3. Check Twin Ramp Entry Gates (Left Ramp & Right Ramp!)
      if (!b.inShooter && b.vz < -8.5) {
        let entered = false;
        for (let ri = 0; ri < this.rampCurves.length; ri++) {
          const rc = this.rampCurves[ri];
          if (b.x > rc.entryXMin && b.x < rc.entryXMax && prevZ >= rc.entryZ && b.z < rc.entryZ) {
            b.rampIndex = ri;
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

      // 4. Twin Outer Orbit Loop Triggers (Left & Right Orbits!)
      if (!b.inShooter && b.orbitCooldown <= 0 && b.vz < -6.0) {
        for (const o of this.orbits) {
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

      // 5. Static Walls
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

      // 6. Rubber Posts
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

      // 7. Upper-Center 3 Jet Bumpers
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
          SFX.play(bm.id === 2 ? 'bumper' : 'bumper_alt', 1.0);
          this.cb.onBumperHit?.(bm.x, bm.z, bm.color, 1.0, nx, nz);
        }
      }

      // 8. Twin Slingshot Triangles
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

      // 9. Center 3-Drop-Target Bank (clearing all 3 opens Jet Bumper highway + launches MULTIBALL!)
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
            b.vx -= 1.78 * vn * nx;
            b.vz -= 1.78 * vn * nz;
          }
          d.down = true;
          d.flash = 1.0;
          this.addScore(750, true);
          SFX.play('drop_target', 1.0);
          this.cb.onDropTargetHit?.(d.x, d.z, nx, nz, d.color);
          if (this.dropTargets.every((t) => t.down)) {
            this.triggerMultiball();
          }
        }
      }

      // 10. Twin Side 3-Standup Target Banks (clear either bank -> 2X OVERDRIVE!)
      for (const st of this.standupTargets) {
        const tx = Math.sin(st.angle);
        const tz = Math.cos(st.angle);
        const cp = closestPointOnSegment(b.x, b.z, st.x - tx * st.halfLen, st.z - tz * st.halfLen, st.x + tx * st.halfLen, st.z + tz * st.halfLen);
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
              this.overdriveTimer = 15.0;
              this.addScore(1500, true);
              SFX.play('multiball', 0.8);
              this.cb.onOverdriveStart?.();
            }
          }
        }
      }

      // 11. Upper 3 Rollovers (C, M, Y -> Multiplier Up!)
      if (b.rolloverCooldown <= 0) {
        for (const r of this.rollovers) {
          if (Math.hypot(b.x - r.x, b.z - r.z) < 0.90) {
            b.rolloverCooldown = 0.35;
            r.lit = true;
            r.flash = 1.0;
            this.addScore(300, true);
            SFX.play('rollover', 0.85);
            this.cb.onRolloverHit?.(r.x, r.z, r.color);
            if (this.rollovers.every((ro) => ro.lit)) {
              this.multiplier = Math.min(8, this.multiplier + 1);
              this.addScore(1200, true);
              for (const ro of this.rollovers) { ro.lit = false; ro.flash = 1.0; }
              SFX.play('multiball', 0.75);
              this.cb.onMultiplierUp?.(this.multiplier);
            }
            break;
          }
        }
      }

      // 12. Dual Symmetrical Bottom Flippers (Swept Tapered Capsule)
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
    }
  }

  _solveBallToBall() {
    const n = this.balls.length;
    if (n < 2) return;
    const minD = BALL_R * 2;
    const minDSq = minD * minD;
    for (let i = 0; i < n; i++) {
      const a = this.balls[i];
      if (a.rampIndex >= 0) continue;
      for (let j = i + 1; j < n; j++) {
        const b = this.balls[j];
        if (b.rampIndex >= 0) continue;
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
            SFX.play('ball_clack', 0.8);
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
      saved.vz = -58.0;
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
        this.spawnBallInShooter(PALETTE.paper);
      }
    }
  }
}
