import * as THREE from 'three';
import { PALETTE } from './shaders.js';

export const BALL_R = 0.62;
export const GRAVITY_Z = 22.0;
export const MAX_SPEED = 66.0;
export const SUBSTEPS = 10;

// Placeholder audio hook — ready for real recorded SFX samples later
export const SFX = {
  play(_name, _intensity = 1.0) {
    // Intentionally silent for now per user request (real audio clips to be added later)
  },
};

// Shared Table Layout Constants (exact single source of truth for physics + 3D table meshes)
export const TABLE = {
  leftWallX: -9.2,
  rightWallX: 9.2,
  shooterLeftX: 9.5,
  shooterRightX: 11.1,
  shooterCenterX: 10.3,
  topArchZ: -11.0,
  topArchRx: 10.15, // spans from -9.2 to +11.1 -> center x = +0.95, rx = 10.15
  topArchCx: 0.95,
  topArchRz: 8.2,
  drainZ: 20.1,
  plungerRestZ: 17.0,

  bumpers: [
    { id: 0, x: -3.1, z: -8.2, r: 1.48, color: PALETTE.cyan, score: 350, kick: 27.5, flash: 0, recoil: 0 },
    { id: 1, x: 2.9, z: -8.4, r: 1.48, color: PALETTE.magenta, score: 350, kick: 27.5, flash: 0, recoil: 0 },
    { id: 2, x: 0.0, z: -3.2, r: 1.54, color: PALETTE.yellow, score: 500, kick: 29.0, flash: 0, recoil: 0 },
  ],

  slingshots: [
    {
      id: 0,
      side: -1,
      color: PALETTE.cyan,
      // Triangle vertices: A (top), B (bottom-outer), C (bottom-inner)
      a: { x: -5.85, z: 6.5 },
      b: { x: -5.85, z: 10.9 },
      c: { x: -3.45, z: 12.15 },
      kick: 24.5,
      flash: 0,
    },
    {
      id: 1,
      side: 1,
      color: PALETTE.magenta,
      a: { x: 5.85, z: 6.5 },
      b: { x: 5.85, z: 10.9 },
      c: { x: 3.45, z: 12.15 },
      kick: 24.5,
      flash: 0,
    },
  ],

  // 3 geometric drop targets along the left-mid bank
  dropTargets: [
    { id: 0, x: -7.85, z: -4.5, angle: 0.22, halfLen: 0.85, color: PALETTE.cyan, down: false, dropAnim: 0, flash: 0 },
    { id: 1, x: -7.45, z: -2.2, angle: 0.22, halfLen: 0.85, color: PALETTE.magenta, down: false, dropAnim: 0, flash: 0 },
    { id: 2, x: -7.05, z: 0.1, angle: 0.22, halfLen: 0.85, color: PALETTE.yellow, down: false, dropAnim: 0, flash: 0 },
  ],

  // 3 upper rollover lanes (C, M, Y)
  rollovers: [
    { id: 0, x: -2.6, z: -14.8, color: PALETTE.cyan, lit: false, flash: 0 },
    { id: 1, x: 0.0, z: -14.8, color: PALETTE.magenta, lit: false, flash: 0 },
    { id: 2, x: 2.6, z: -14.8, color: PALETTE.yellow, lit: false, flash: 0 },
  ],

  flippers: [
    {
      side: -1,
      px: -4.45,
      pz: 14.6,
      len: 3.25,
      rBase: 0.56,
      rTip: 0.34,
      restAngle: 0.45,
      activeAngle: -0.50,
      angle: 0.45,
      omega: 0,
      pressed: false,
      flash: 0,
    },
    {
      side: 1,
      px: 4.45,
      pz: 14.6,
      len: 3.25,
      rBase: 0.56,
      rTip: 0.34,
      restAngle: Math.PI - 0.45,
      activeAngle: Math.PI + 0.50,
      angle: Math.PI - 0.45,
      omega: 0,
      pressed: false,
      flash: 0,
    },
  ],

  // Elevated 3D geometric ramp path: right entry -> sweeping upper bridge -> outer left return -> left inlane
  rampPoints: [
    new THREE.Vector3(6.2, 0.62, -5.1),
    new THREE.Vector3(7.1, 2.25, -10.0),
    new THREE.Vector3(5.6, 3.35, -15.4),
    new THREE.Vector3(0.0, 3.45, -17.1),
    new THREE.Vector3(-7.0, 3.15, -14.8),
    new THREE.Vector3(-8.95, 2.35, -6.5),
    new THREE.Vector3(-8.65, 1.5, 2.6),
    new THREE.Vector3(-6.68, 0.62, 9.2),
  ],
};

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Closest point on segment AB to point P, plus parameter t in [0, 1]
 */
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

    // Build static wall segments + circular posts
    this.walls = [];
    this.posts = [];
    this._buildStaticGeometry();

    // Game state
    this.balls = [];
    this.nextBallId = 1;
    this.score = 0;
    this.bestScore = Number(localStorage.getItem('comic_pinball_best') || 0);
    this.ballsLeft = 3;
    this.multiplier = 1;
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

    // Plunger state
    this.plungerCharging = false;
    this.plungerCharge = 0; // 0..1

    // Nudge state
    this.nudgeCooldown = 0;

    // Deep-clone dynamic table items so resets are clean
    this.bumpers = TABLE.bumpers.map((b) => ({ ...b }));
    this.slingshots = TABLE.slingshots.map((s) => ({ ...s, a: { ...s.a }, b: { ...s.b }, c: { ...s.c } }));
    this.dropTargets = TABLE.dropTargets.map((d) => ({ ...d }));
    this.rollovers = TABLE.rollovers.map((r) => ({ ...r }));
    this.flippers = TABLE.flippers.map((f) => ({ ...f }));
    this.rampFlash = 0;

    this.spawnBallInShooter(PALETTE.paper);
  }

  _addWall(x1, z1, x2, z2, restitution = 0.55, oneWayNormal = null) {
    this.walls.push({ x1, z1, x2, z2, restitution, oneWayNormal });
  }

  _addPost(x, z, r = 0.34, restitution = 0.72) {
    this.posts.push({ x, z, r, restitution });
  }

  _buildStaticGeometry() {
    // 1. Top Arch (20 segments from right shooter outer wall to left outer wall)
    const segs = 22;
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

    // 2. Outer Playfield Walls
    // Left wall + angled lower apron to drain
    this._addWall(TABLE.leftWallX, TABLE.topArchZ, TABLE.leftWallX, 15.6, 0.55);
    this._addWall(TABLE.leftWallX, 15.6, -2.55, 19.6, 0.48);

    // Shooter lane outer right wall + floor
    this._addWall(TABLE.shooterRightX, TABLE.topArchZ, TABLE.shooterRightX, 18.8, 0.52);
    this._addWall(TABLE.shooterLeftX, 18.8, TABLE.shooterRightX, 18.8, 0.35);

    // Shooter lane divider wall (separates playfield rightWallX=9.2 from shooterLeftX=9.5)
    this._addWall(TABLE.rightWallX, -11.2, TABLE.rightWallX, 15.6, 0.55);
    this._addWall(TABLE.shooterLeftX, -11.2, TABLE.shooterLeftX, 18.8, 0.50);
    this._addPost(9.35, -11.2, 0.24, 0.65);

    // Right angled lower apron to drain
    this._addWall(TABLE.rightWallX, 15.6, 2.55, 19.6, 0.48);

    // One-way gate at top of shooter lane: blocks balls from re-entering shooter lane (normal points -X)
    this._addWall(9.2, -11.2, 9.2, -15.9, 0.62, { x: -1, z: 0 });

    // 3. Upper Rollover Lane Dividers (4 short geometric dividers creating 3 lanes at x=-2.6, 0, +2.6)
    const divXs = [-3.9, -1.3, 1.3, 3.9];
    for (const dx of divXs) {
      this._addWall(dx - 0.18, -16.1, dx - 0.18, -13.5, 0.6);
      this._addWall(dx + 0.18, -16.1, dx + 0.18, -13.5, 0.6);
      this._addPost(dx, -16.1, 0.22, 0.72);
      this._addPost(dx, -13.5, 0.22, 0.72);
    }

    // 4. Left & Right Inlane / Outlane Guide Rails (symmetric at X = +-7.5)
    // Left rail
    this._addWall(-7.5, 7.0, -7.5, 12.15, 0.52);
    this._addWall(-7.5, 12.15, -4.45, 14.6, 0.42);
    this._addPost(-7.5, 7.0, 0.28, 0.85);
    this._addPost(-8.55, 6.4, 0.24, 0.88); // Outlane saver rubber post

    // Right rail
    this._addWall(7.5, 7.0, 7.5, 12.15, 0.52);
    this._addWall(7.5, 12.15, 4.45, 14.6, 0.42);
    this._addPost(7.5, 7.0, 0.28, 0.85);
    this._addPost(8.55, 6.4, 0.24, 0.88); // Outlane saver rubber post

    // 5. Backing wall behind Left Drop Targets (keeps ball cleanly on playfield when targets drop)
    this._addWall(-8.5, -5.8, -7.5, 1.4, 0.6);
    this._addPost(-8.5, -5.8, 0.28, 0.75);
    this._addPost(-7.5, 1.4, 0.28, 0.75);

    // 6. Right Ramp Entry Guide Posts (funnels clean shots into x in [4.9, 7.5], z = -5.1)
    this._addPost(4.65, -5.1, 0.34, 0.78);
    this._addPost(7.85, -5.1, 0.34, 0.78);

    // 7. Mid-upper side deflector wedges (prevents slow wall hugs, adds lively rebounds)
    this._addWall(-9.2, -9.8, -8.3, -7.6, 0.68);
    this._addWall(-8.3, -7.6, -9.2, -6.2, 0.68);

    this._addWall(9.2, -9.6, 8.2, -7.6, 0.68);
    this._addWall(8.2, -7.6, 9.2, -6.0, 0.68);

    // 8. Non-kicker back/outer walls of the Slingshot Triangles (A->B and B->C)
    for (const s of TABLE.slingshots) {
      this._addWall(s.a.x, s.a.z, s.b.x, s.b.z, 0.58);
      this._addWall(s.b.x, s.b.z, s.c.x, s.c.z, 0.52);
      this._addPost(s.a.x, s.a.z, 0.26, 0.82);
      this._addPost(s.b.x, s.b.z, 0.24, 0.72);
      this._addPost(s.c.x, s.c.z, 0.26, 0.82);
    }
  }

  resetGame() {
    this.balls = [];
    this.score = 0;
    this.ballsLeft = 3;
    this.multiplier = 1;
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
    for (const r of this.rollovers) { r.lit = false; r.flash = 0; }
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
      vx: 0,
      vy: 0,
      vz: 0,
      inShooter: true,
      onRamp: false,
      rampDist: 0,
      rampSpeed: 0,
      rolloverCooldown: 0,
      trailAcc: 0,
      color,
    };
    this.balls.push(ball);
    this.cb.onBallSpawn?.(ball);
    return ball;
  }

  spawnMultiballFromLock(color) {
    // Launch cleanly from upper-left lock chute into the playfield!
    const ball = {
      id: this.nextBallId++,
      x: -5.4,
      y: BALL_R,
      z: -12.6,
      vx: 7.5 + (Math.random() - 0.5) * 4.0,
      vy: 0,
      vz: 11.5 + Math.random() * 4.0,
      inShooter: false,
      onRamp: false,
      rampDist: 0,
      rampSpeed: 0,
      rolloverCooldown: 0.4,
      trailAcc: 0,
      color,
    };
    this.balls.push(ball);
    this.cb.onBallSpawn?.(ball);
    this.cb.onBumperHit?.(ball.x, ball.z, color, 0.9);
    return ball;
  }

  hasBallInShooter() {
    return this.balls.some((b) => b.inShooter && b.z > 13.0);
  }

  setFlipper(side, pressed) {
    const f = this.flippers[side < 0 ? 0 : 1];
    if (!f) return;
    if (pressed && !f.pressed) {
      SFX.play('flipper_up', 1.0);
      // Classic pinball lane-change: rotate lit upper rollovers in direction of flipper!
      this._cycleRollovers(side);
    }
    f.pressed = pressed;
  }

  _cycleRollovers(dir) {
    const lits = this.rollovers.map((r) => r.lit);
    if (!lits.some(Boolean) || lits.every(Boolean)) return;
    if (dir > 0) {
      this.rollovers[0].lit = lits[2];
      this.rollovers[1].lit = lits[0];
      this.rollovers[2].lit = lits[1];
    } else {
      this.rollovers[0].lit = lits[1];
      this.rollovers[1].lit = lits[2];
      this.rollovers[2].lit = lits[0];
    }
  }

  setPlunger(charging) {
    if (this.gameOver) return;
    if (charging) {
      if (this.hasBallInShooter()) {
        this.plungerCharging = true;
      }
    } else if (this.plungerCharging) {
      this.releasePlunger();
    }
  }

  releasePlunger() {
    if (!this.plungerCharging) return;
    const power = clamp(this.plungerCharge, 0.15, 1.0);
    this.plungerCharging = false;
    this.plungerCharge = 0;

    let launched = false;
    for (const ball of this.balls) {
      if (ball.inShooter && ball.z > 12.5) {
        // Guaranteed strong enough to clear top arch (gZ=22, dz=36 -> v_min ~ 39.8)
        ball.vz = -(45.5 + power * 17.5 + (Math.random() - 0.5) * 1.4);
        ball.vx = (Math.random() - 0.5) * 0.4;
        launched = true;
      }
    }
    if (launched) {
      this.started = true;
      if (this.ballSaveTimer <= 0) {
        this.ballSaveTimer = 8.5; // Generous arcade ball-save on launch!
      }
      SFX.play('plunger_release', power);
      this.cb.onPlungerRelease?.(TABLE.shooterCenterX, TABLE.plungerRestZ - 0.4, power);
    }
  }

  nudge(dirX = 0) {
    if (this.nudgeCooldown > 0 || this.gameOver) return;
    this.nudgeCooldown = 0.55;
    const nx = dirX !== 0 ? dirX : (Math.random() < 0.5 ? -1 : 1);
    for (const b of this.balls) {
      if (!b.inShooter && !b.onRamp) {
        b.vx += nx * 5.2;
        b.vz -= 3.8;
      }
    }
    SFX.play('nudge', 0.8);
    this.cb.onNudge?.(nx);
  }

  addScore(points, incrementCombo = true) {
    if (incrementCombo) {
      this.combo += 1;
      this.comboTimer = 2.8;
    }
    const comboMult = 1 + Math.min(Math.floor(this.combo / 4), 4) * 0.25;
    const gained = Math.round(points * this.multiplier * comboMult);
    this.score += gained;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      try {
        localStorage.setItem('comic_pinball_best', String(this.bestScore));
      } catch {
        // Ignore storage errors in sandboxed frames
      }
    }
    return gained;
  }

  triggerMultiball() {
    if (this.multiballActive) {
      // Bonus jackpot during active multiball!
      this.addScore(3000, true);
      this.cb.onMultiball?.(true);
      return;
    }
    this.multiballActive = true;
    this.ballSaveTimer = Math.max(this.ballSaveTimer, 10.0);
    this.addScore(2500, true);
    // Queue 2 extra CMYK comic pinballs staggered nicely
    this.multiballQueue.push(
      { delay: 0.12, color: PALETTE.cyan },
      { delay: 0.62, color: PALETTE.magenta }
    );
    SFX.play('multiball', 1.0);
    this.cb.onMultiball?.(false);
  }

  step(dt) {
    if (this.gameOver) return;

    // Decay visual timers
    if (this.nudgeCooldown > 0) this.nudgeCooldown = Math.max(0, this.nudgeCooldown - dt);
    if (this.ballSaveTimer > 0) this.ballSaveTimer = Math.max(0, this.ballSaveTimer - dt);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.rampFlash > 0) this.rampFlash = Math.max(0, this.rampFlash - dt * 2.8);

    for (const b of this.bumpers) {
      b.flash = Math.max(0, b.flash - dt * 4.5);
      b.recoil = Math.max(0, b.recoil - dt * 6.5);
    }
    for (const s of this.slingshots) {
      s.flash = Math.max(0, s.flash - dt * 5.0);
    }
    for (const d of this.dropTargets) {
      d.flash = Math.max(0, d.flash - dt * 4.5);
      const targetAnim = d.down ? 1 : 0;
      d.dropAnim += (targetAnim - d.dropAnim) * Math.min(1, dt * 18);
    }
    for (const r of this.rollovers) {
      r.flash = Math.max(0, r.flash - dt * 4.0);
    }
    for (const f of this.flippers) {
      f.flash = Math.max(0, f.flash - dt * 6.0);
    }

    // Charge plunger spring
    if (this.plungerCharging) {
      this.plungerCharge = clamp(this.plungerCharge + dt * 1.15, 0, 1);
    }

    // Staggered Multiball spawns
    for (let i = this.multiballQueue.length - 1; i >= 0; i--) {
      this.multiballQueue[i].delay -= dt;
      if (this.multiballQueue[i].delay <= 0) {
        const item = this.multiballQueue.splice(i, 1)[0];
        if (this.balls.length < 3) {
          this.spawnMultiballFromLock(item.color);
        }
      }
    }

    // Sub-stepped physics loop (ZERO tunneling!)
    const subDt = dt / SUBSTEPS;
    for (let s = 0; s < SUBSTEPS; s++) {
      this._stepFlippers(subDt);
      this._stepBalls(subDt);
      this._solveBallToBall();
    }

    // Emit boiling fizzy trail on fast balls & handle drains
    const drained = [];
    for (const b of this.balls) {
      const spd = Math.hypot(b.vx, b.vz);
      if (b.onRamp || spd > 18.0) {
        b.trailAcc += dt * (b.onRamp ? 34 : (spd - 15) * 0.9);
        while (b.trailAcc >= 1) {
          b.trailAcc -= 1;
          this.cb.onBallTrail?.(b.x, b.y, b.z, b.color === PALETTE.paper ? PALETTE.cyan : b.color);
        }
      }
      if (b.z > TABLE.drainZ) {
        drained.push(b);
      }
    }

    for (const b of drained) {
      this._handleDrain(b);
    }
  }

  _stepFlippers(dt) {
    for (const f of this.flippers) {
      const prev = f.angle;
      const target = f.pressed ? f.activeAngle : f.restAngle;
      const maxSpeed = f.pressed ? 25.0 : 15.5;
      const diff = target - f.angle;
      const maxDelta = maxSpeed * dt;
      if (Math.abs(diff) <= maxDelta) {
        f.angle = target;
      } else {
        f.angle += Math.sign(diff) * maxDelta;
      }
      f.omega = (f.angle - prev) / dt;
    }
  }

  _stepBalls(dt) {
    const plungerTopZ = TABLE.plungerRestZ + this.plungerCharge * 1.45;

    for (const b of this.balls) {
      if (b.rolloverCooldown > 0) b.rolloverCooldown = Math.max(0, b.rolloverCooldown - dt);

      // 1. Elevated 3D Geometric Ramp traversal
      if (b.onRamp) {
        b.rampDist += b.rampSpeed * dt;
        const u = clamp(b.rampDist / this.rampLength, 0, 1);
        const pt = this.rampCurve.getPointAt(u);
        b.x = pt.x;
        b.y = pt.y;
        b.z = pt.z;

        if (u >= 1.0) {
          // Exit smoothly down the left inlane onto the left flipper!
          b.onRamp = false;
          b.y = BALL_R;
          b.vx = 0.25;
          b.vz = 14.0;
          this.cb.onRampComplete?.(b.x, b.z);
        }
        continue;
      }

      // 2. Normal 2D table gravity + subtle rolling friction
      b.vz += GRAVITY_Z * dt;
      b.vx *= 1 - 0.045 * dt;
      b.vz *= 1 - 0.045 * dt;

      // Clamp max velocity
      const spd = Math.hypot(b.vx, b.vz);
      if (spd > MAX_SPEED) {
        const k = MAX_SPEED / spd;
        b.vx *= k;
        b.vz *= k;
      }

      const prevZ = b.z;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.y = BALL_R;

      // Track whether ball has exited shooter lane
      if (b.inShooter && b.x < TABLE.rightWallX - 0.1) {
        b.inShooter = false;
      }

      // Plunger floor support in shooter lane
      if (b.inShooter && b.x > TABLE.shooterLeftX - 0.1 && b.z + BALL_R > plungerTopZ) {
        b.z = plungerTopZ - BALL_R;
        if (b.vz > 0) b.vz = -b.vz * 0.15;
      }

      // 3. Check Elevated Ramp Entry Gate (right upper shot: x in [4.85, 7.65], crossing z = -5.1 upward)
      if (
        !b.inShooter &&
        b.x > 4.85 &&
        b.x < 7.65 &&
        prevZ >= -5.1 &&
        b.z < -5.1 &&
        b.vz < -9.5
      ) {
        b.onRamp = true;
        b.rampDist = 0;
        b.rampSpeed = clamp(Math.abs(b.vz) * 1.1, 25.0, 34.0);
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

      // 4. Static Walls
      for (const w of this.walls) {
        const cp = closestPointOnSegment(b.x, b.z, w.x1, w.z1, w.x2, w.z2);
        const dx = b.x - cp.x;
        const dz = b.z - cp.z;
        const distSq = dx * dx + dz * dz;
        if (distSq < BALL_R * BALL_R && distSq > 1e-10) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;

          // One-way gate check
          if (w.oneWayNormal) {
            const vDot = b.vx * w.oneWayNormal.x + b.vz * w.oneWayNormal.z;
            // Only block when moving against the allowed direction (i.e. trying to re-enter shooter lane)
            if (vDot >= 0) continue;
            // Also only block if ball is on the playfield side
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

      // 5. Circular Rubber Posts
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

      // 6. Pop-Bumper Cylinders (HIGH ENERGY + BOILING ERUPTION + HITSTOP!)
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

          // Crisp radial pinball solenoid kick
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

      // 7. Slingshot Triangles (Active Hypotenuse Kickers A->C)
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

          // Check if hitting the active inner face (normal pointing toward playfield center)
          const inward = (sl.side < 0 && nx > 0.25) || (sl.side > 0 && nx < -0.25);
          const vn = b.vx * nx + b.vz * nz;
          if (inward && vn < -1.5) {
            b.vx = nx * sl.kick + (Math.random() - 0.5) * 2.5;
            b.vz = nz * sl.kick - 4.5;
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

      // 8. Geometric Drop Targets (Left-Mid Bank)
      for (const d of this.dropTargets) {
        if (d.down) continue;
        // Target segment along its local tangent
        const tx = Math.sin(d.angle);
        const tz = Math.cos(d.angle);
        const ax = d.x - tx * d.halfLen;
        const az = d.z - tz * d.halfLen;
        const bx = d.x + tx * d.halfLen;
        const bz = d.z + tz * d.halfLen;

        const cp = closestPointOnSegment(b.x, b.z, ax, az, bx, bz);
        const dx = b.x - cp.x;
        const dz = b.z - cp.z;
        const minD = BALL_R + 0.26;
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

          // Check if entire drop target bank is cleared -> MULTIBALL!
          if (this.dropTargets.every((t) => t.down)) {
            this.triggerMultiball();
          }
        }
      }

      // 9. Upper Rollover Sensors (C, M, Y -> Multiplier Up!)
      if (b.rolloverCooldown <= 0) {
        for (const r of this.rollovers) {
          const d = Math.hypot(b.x - r.x, b.z - r.z);
          if (d < 0.85) {
            b.rolloverCooldown = 0.35;
            r.lit = true;
            r.flash = 1.0;
            this.addScore(300, true);
            SFX.play('rollover', 0.8);
            this.cb.onRolloverHit?.(r.x, r.z, r.color);

            if (this.rollovers.every((ro) => ro.lit)) {
              this.multiplier = Math.min(8, this.multiplier + 1);
              this.addScore(1000, true);
              for (const ro of this.rollovers) {
                ro.lit = false;
                ro.flash = 1.0;
              }
              this.cb.onMultiplierUp?.(this.multiplier);
            }
            break;
          }
        }
      }

      // 10. Dual Flippers (Tapered Swept Capsule Collision with Exact Tangential Velocity Transfer!)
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

          // Push ball cleanly outside capsule
          b.x = cp.x + nx * (minD + 0.01);
          b.z = cp.z + nz * (minD + 0.01);

          // Flipper surface velocity at contact point: v = omega x r
          const rx = cp.x - f.px;
          const rz = cp.z - f.pz;
          const fvx = -f.omega * rz;
          const fvz = f.omega * rx;

          // Relative velocity along normal
          const rvx = b.vx - fvx;
          const rvz = b.vz - fvz;
          const rvn = rvx * nx + rvz * nz;

          if (rvn < 0) {
            const swingingUp = (f.side < 0 && f.omega < -1.0) || (f.side > 0 && f.omega > 1.0);
            const restit = swingingUp ? 0.62 : 0.36;
            b.vx -= (1 + restit) * rvn * nx;
            b.vz -= (1 + restit) * rvn * nz;

            // Extra crisp arcade snap when actively striking the ball on the upswing
            if (swingingUp) {
              const lever = 0.45 + 0.72 * cp.t;
              b.vx += nx * 8.5 * lever;
              b.vz += nz * 12.5 * lever;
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
      if (a.onRamp) continue;
      for (let j = i + 1; j < n; j++) {
        const b = this.balls[j];
        if (b.onRamp) continue;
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

          const rvx = b.vx - a.vx;
          const rvz = b.vz - a.vz;
          const vn = rvx * nx + rvz * nz;
          if (vn < 0) {
            const imp = -0.92 * vn;
            a.vx -= imp * nx;
            a.vz -= imp * nz;
            b.vx += imp * nx;
            b.vz += imp * nz;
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

    // Ball Save! Instantly pop a fresh ball back into play from the shooter lane!
    if (this.ballSaveTimer > 0 && this.balls.length === 0) {
      const saved = this.spawnBallInShooter(ball.color);
      saved.vz = -52.0;
      this.cb.onBallSaved?.();
      return;
    }

    // Check if Multiball just ended (back down to 1 ball)
    if (this.multiballActive && this.balls.length <= 1 && this.multiballQueue.length === 0) {
      this.multiballActive = false;
      // Pop drop targets back up for the next multiball run!
      for (const d of this.dropTargets) {
        d.down = false;
        d.flash = 1.0;
      }
    }

    // Last active ball drained
    if (this.balls.length === 0) {
      this.ballsLeft -= 1;
      this.multiplier = 1;
      this.combo = 0;
      this.comboTimer = 0;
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
