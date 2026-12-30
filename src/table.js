import * as THREE from 'three';
import {
  PALETTE,
  createComicMaterial,
  createComicMesh,
  createPlayfieldTexture,
} from './shaders.js';
import { BALL_R, TABLE } from './physics.js';

/**
 * Expanded Multi-Part 100% Pure-Geometric Pop-Art CMYK Comic Pinball Table Renderer.
 */
export class PinballTableView {
  constructor(scene, physics) {
    this.scene = scene;
    this.physics = physics;

    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.ballMeshes = new Map();
    this.bumperViews = [];
    this.slingshotViews = [];
    this.dropTargetViews = [];
    this.standupViews = [];
    this.rolloverViews = [];
    this.flipperViews = [];
    this.rampTrackMeshes = [];

    this._buildBackdrop();
    this._buildPlayfieldAndCabinet();
    this._buildWallsAndPosts();
    this._buildBumpers();
    this._buildWhirlBumper();
    this._buildSaucer();
    this._buildSpinner();
    this._buildSlingshots();
    this._buildDropTargets();
    this._buildStandupTargets();
    this._buildRollovers();
    this._buildElevatedRamp();
    this._buildFlippers();
    this._buildKickback();
    this._buildPlunger();
    this._buildBallSaveIndicator();

    for (const ball of physics.balls) this.addBallMesh(ball);
  }

  _buildBackdrop() {
    const bgCanvas = document.createElement('canvas');
    bgCanvas.width = 1024;
    bgCanvas.height = 1024;
    const bctx = bgCanvas.getContext('2d');

    bctx.fillStyle = '#182036';
    bctx.fillRect(0, 0, 1024, 1024);

    bctx.save();
    bctx.translate(512, 512);
    for (let i = 0; i < 24; i++) {
      const a0 = (i / 24) * Math.PI * 2;
      const a1 = ((i + 0.45) / 24) * Math.PI * 2;
      bctx.beginPath();
      bctx.moveTo(0, 0);
      bctx.arc(0, 0, 740, a0, a1);
      bctx.closePath();
      bctx.fillStyle = i % 2 === 0 ? 'rgba(0, 212, 255, 0.085)' : 'rgba(255, 0, 110, 0.055)';
      bctx.fill();
    }
    bctx.restore();

    const step = 22;
    for (let y = 0; y < 1024; y += step) {
      const shift = ((y / step) % 2) * (step * 0.5);
      for (let x = 0; x < 1024; x += step) {
        const d = Math.hypot(x + shift - 512, y - 512) / 512;
        if (d > 0.25) {
          const r = Math.min(5.2, (d - 0.25) * 6.5);
          bctx.fillStyle = (x + y) % 44 === 0 ? 'rgba(255, 230, 0, 0.14)' : 'rgba(0, 212, 255, 0.16)';
          bctx.beginPath();
          bctx.arc(x + shift, y, r, 0, Math.PI * 2);
          bctx.fill();
        }
      }
    }

    const bgTex = new THREE.CanvasTexture(bgCanvas);
    bgTex.colorSpace = THREE.SRGBColorSpace;
    const bgGeo = new THREE.PlaneGeometry(180, 180);
    bgGeo.rotateX(-Math.PI / 2);
    const bg = new THREE.Mesh(bgGeo, new THREE.MeshBasicMaterial({ map: bgTex }));
    bg.position.set(1.1, -3.5, -1.5);
    this.scene.add(bg);
  }

  _buildPlayfieldAndCabinet() {
    // Playfield Surface Slab: X in [-13.5, +15.5] (w=29.0, cx=+1.0), Z in [-28.5, +25.5] (d=54.0, cz=-1.5)
    const pfTex = createPlayfieldTexture();
    const pfGeo = new THREE.BoxGeometry(29.0, 0.85, 54.0);
    const pfMat = createComicMaterial({
      color: 0xffffff,
      map: pfTex,
      halftoneScale: 5.5,
      halftoneStrength: 0.14,
      rimStrength: 0.0,
      specularStrength: 0.06,
    });
    const playfield = new THREE.Mesh(pfGeo, pfMat);
    playfield.position.set(1.0, -0.425, -1.5);
    this.root.add(playfield);

    // Bold Pop-Art Comic Outer Cabinet Frame
    const cabDepth = 2.6;
    const frameParts = [
      { x: -13.65, y: 0.1, z: -1.5, w: 1.5, h: cabDepth, d: 55.2, col: PALETTE.cyan },
      { x: 15.65, y: 0.1, z: -1.5, w: 1.5, h: cabDepth, d: 55.2, col: PALETTE.magenta },
      { x: 1.0, y: 0.2, z: -28.65, w: 30.8, h: cabDepth + 0.3, d: 1.6, col: PALETTE.yellow },
      { x: 1.0, y: -0.05, z: 25.5, w: 30.8, h: cabDepth - 0.3, d: 1.4, col: PALETTE.crimson },
    ];
    for (const fp of frameParts) {
      const m = createComicMesh(
        new THREE.BoxGeometry(fp.w, fp.h, fp.d),
        { color: fp.col, halftoneScale: 5.8, halftoneStrength: 0.55 },
        { thickness: 0.11, boilAmp: 0.042 }
      );
      m.position.set(fp.x, fp.y, fp.z);
      this.root.add(m);
    }

    // Corner blocks
    const corners = [
      [-13.65, -28.65, PALETTE.crimson],
      [15.65, -28.65, PALETTE.cyan],
      [-13.65, 25.5, PALETTE.yellow],
      [15.65, 25.5, PALETTE.paper],
    ];
    for (const [cx, cz, col] of corners) {
      const cap = createComicMesh(
        new THREE.BoxGeometry(2.1, 3.2, 2.1),
        { color: col, halftoneScale: 5.2, halftoneStrength: 0.5 },
        { thickness: 0.12, boilAmp: 0.045 }
      );
      cap.position.set(cx, 0.25, cz);
      this.root.add(cap);
    }

    // Lower Angled Drain Aprons
    const addApronWedge = (x1, z1, x2, z2, outerX, col) => {
      const shape = new THREE.Shape();
      shape.moveTo(x1, -z1);
      shape.lineTo(x2, -z2);
      shape.lineTo(outerX, -z2);
      shape.lineTo(outerX, -z1);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 1.2, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);
      const m = createComicMesh(
        geo,
        { color: col, halftoneScale: 5.4, halftoneStrength: 0.52 },
        { thickness: 0.09, boilAmp: 0.036 }
      );
      m.position.y = 0.02;
      this.root.add(m);
    };
    addApronWedge(-12.5, 19.6, -2.95, 24.4, -12.9, PALETTE.ink);
    addApronWedge(12.5, 19.6, 2.95, 24.4, 12.5, PALETTE.ink);
  }

  _buildWallsAndPosts() {
    const addBar = (x1, z1, x2, z2, h = 1.3, thick = 0.36, color = PALETTE.paper) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const m = createComicMesh(
        new THREE.BoxGeometry(len + thick * 0.4, h, thick),
        { color, halftoneScale: 5.5, halftoneStrength: 0.48 },
        { thickness: 0.08, boilAmp: 0.032 }
      );
      m.position.set((x1 + x2) * 0.5, h * 0.5, (z1 + z2) * 0.5);
      m.rotation.y = -Math.atan2(dz, dx);
      this.root.add(m);
      return m;
    };

    // 1. Top Arch (26 faceted comic segments)
    const segs = 26;
    let prevX = TABLE.topArchCx + TABLE.topArchRx;
    let prevZ = TABLE.topArchZ;
    for (let i = 1; i <= segs; i++) {
      const t = (i / segs) * Math.PI;
      const nx = TABLE.topArchCx + TABLE.topArchRx * Math.cos(t);
      const nz = TABLE.topArchZ - TABLE.topArchRz * Math.sin(t);
      const col = i % 3 === 0 ? PALETTE.yellow : (i % 3 === 1 ? PALETTE.cyan : PALETTE.magenta);
      addBar(prevX, prevZ, nx, nz, 1.55, 0.48, col);
      prevX = nx; prevZ = nz;
    }

    // 2. Shooter Lane Divider & Outer Liners
    addBar(12.7, -15.0, 12.7, 23.8, 1.4, 0.38, PALETTE.yellow);
    addBar(TABLE.leftWallX - 0.16, -15.0, TABLE.leftWallX - 0.16, 19.6, 1.45, 0.38, PALETTE.paper);
    addBar(TABLE.shooterRightX + 0.16, -15.0, TABLE.shooterRightX + 0.16, 23.8, 1.45, 0.38, PALETTE.paper);

    // One-way shooter gate laser prism
    const gate = createComicMesh(
      new THREE.BoxGeometry(0.16, 0.7, 6.2),
      { color: PALETTE.cyan, halftoneScale: 5.0, halftoneStrength: 0.35, emissiveBoost: 0.18 },
      { thickness: 0.055, boilAmp: 0.032 }
    );
    gate.position.set(12.5, 0.55, -18.4);
    this.root.add(gate);

    // 3. Upper Rollover Dividers (5 fins)
    for (const dx of [-5.6, -2.8, 0.0, 2.8, 5.6]) {
      addBar(dx, -23.5, dx, -20.5, 1.15, 0.38, PALETTE.paper);
    }

    // 4. Inlane / Outlane Guide Rails
    addBar(-10.2, 9.6, -10.2, 15.8, 1.0, 0.30, PALETTE.cyan);
    addBar(-10.2, 15.8, -5.15, 19.2, 1.0, 0.30, PALETTE.cyan);
    addBar(10.2, 9.6, 10.2, 15.8, 1.0, 0.30, PALETTE.magenta);
    addBar(10.2, 15.8, 5.15, 19.2, 1.0, 0.30, PALETTE.magenta);

    // 5. Target Backing Walls + Upper-Right Flipper Feed Guide
    addBar(-11.7, -0.8, -10.6, 8.2, 1.2, 0.32, PALETTE.slate);
    addBar(11.55, 0.2, 10.8, 7.4, 1.2, 0.32, PALETTE.slate);
    addBar(12.5, -5.2, 10.65, -2.4, 1.1, 0.32, PALETTE.yellow);

    // 6. Side Deflector Wedges
    addBar(-12.5, -13.8, -11.4, -11.4, 1.15, 0.32, PALETTE.crimson);
    addBar(-11.4, -11.4, -12.5, -9.6, 1.15, 0.32, PALETTE.crimson);
    addBar(12.5, -13.8, 11.4, -11.4, 1.15, 0.32, PALETTE.crimson);
    addBar(11.4, -11.4, 12.5, -9.6, 1.15, 0.32, PALETTE.crimson);

    // 7. Geometric Rubber Posts
    for (const p of this.physics.posts) {
      const post = createComicMesh(
        new THREE.CylinderGeometry(p.r, p.r * 1.12, 1.25, 8),
        { color: PALETTE.yellow, halftoneScale: 5.0, halftoneStrength: 0.45 },
        { thickness: 0.065, boilAmp: 0.028 }
      );
      post.position.set(p.x, 0.625, p.z);
      this.root.add(post);

      const cap = createComicMesh(
        new THREE.CylinderGeometry(p.r * 0.65, p.r * 0.65, 0.22, 8),
        { color: PALETTE.crimson, halftoneScale: 5.0, halftoneStrength: 0.4 },
        { thickness: 0.045, boilAmp: 0.02 }
      );
      cap.position.set(p.x, 1.32, p.z);
      this.root.add(cap);
    }
  }

  _buildBumpers() {
    for (const bm of this.physics.bumpers) {
      const group = new THREE.Group();
      group.position.set(bm.x, 0, bm.z);
      this.root.add(group);

      const baseRing = createComicMesh(
        new THREE.CylinderGeometry(bm.r * 1.15, bm.r * 1.24, 0.22, 12),
        { color: PALETTE.ink, halftoneScale: 5.5, halftoneStrength: 0.2 },
        { thickness: 0.065, boilAmp: 0.038 }
      );
      baseRing.position.y = 0.11;
      group.add(baseRing);

      const body = createComicMesh(
        new THREE.CylinderGeometry(bm.r * 0.94, bm.r * 1.0, 1.08, 12),
        { color: PALETTE.paper, halftoneScale: 5.2, halftoneStrength: 0.55 },
        { thickness: 0.09, boilAmp: 0.04 }
      );
      body.position.y = 0.64;
      group.add(body);

      const cap = createComicMesh(
        new THREE.CylinderGeometry(bm.r * 1.08, bm.r * 0.98, 0.46, 8),
        { color: bm.color, halftoneScale: 4.8, halftoneStrength: 0.6, specularStrength: 0.65 },
        { thickness: 0.10, boilAmp: 0.048 }
      );
      cap.position.y = 1.30;
      group.add(cap);

      const topperGeos = [
        new THREE.OctahedronGeometry(0.58, 0),
        new THREE.TetrahedronGeometry(0.70, 0),
        new THREE.BoxGeometry(0.76, 0.76, 0.76),
        new THREE.IcosahedronGeometry(0.55, 0),
      ];
      const topper = createComicMesh(
        topperGeos[bm.id % topperGeos.length],
        { color: bm.id === 2 ? PALETTE.crimson : PALETTE.yellow, halftoneScale: 5.0, halftoneStrength: 0.48 },
        { thickness: 0.075, boilAmp: 0.042 }
      );
      topper.position.y = 2.15;
      group.add(topper);

      this.bumperViews.push({ data: bm, group, body, cap, topper });
    }
  }

  _buildWhirlBumper() {
    // Rotating Center Kinetic Diamond-Prism Bumper!
    const wb = this.physics.whirlBumper;
    this.whirlGroup = new THREE.Group();
    this.whirlGroup.position.set(wb.x, 0, wb.z);
    this.root.add(this.whirlGroup);

    const base = createComicMesh(
      new THREE.CylinderGeometry(wb.r * 1.05, wb.r * 1.15, 0.25, 8),
      { color: PALETTE.ink },
      { thickness: 0.06, boilAmp: 0.03 }
    );
    base.position.y = 0.125;
    this.whirlGroup.add(base);

    // Rotating beveled geometric square/star kinetic prism
    this.whirlRotor = new THREE.Group();
    this.whirlRotor.position.y = 0.82;
    this.whirlGroup.add(this.whirlRotor);

    this.whirlCore = createComicMesh(
      new THREE.BoxGeometry(wb.r * 1.38, 0.92, wb.r * 1.38),
      { color: PALETTE.yellow, halftoneScale: 4.8, halftoneStrength: 0.58 },
      { thickness: 0.095, boilAmp: 0.048 }
    );
    this.whirlRotor.add(this.whirlCore);

    this.whirlCross = createComicMesh(
      new THREE.BoxGeometry(wb.r * 1.38, 0.72, wb.r * 1.38),
      { color: PALETTE.cyan, halftoneScale: 4.8, halftoneStrength: 0.55 },
      { thickness: 0.085, boilAmp: 0.044 }
    );
    this.whirlCross.rotation.y = Math.PI / 4;
    this.whirlCross.position.y = 0.22;
    this.whirlRotor.add(this.whirlCross);

    this.whirlGem = createComicMesh(
      new THREE.OctahedronGeometry(0.62, 0),
      { color: PALETTE.magenta, halftoneScale: 5.0, halftoneStrength: 0.5 },
      { thickness: 0.075, boilAmp: 0.04 }
    );
    this.whirlGem.position.y = 1.05;
    this.whirlRotor.add(this.whirlGem);
  }

  _buildSaucer() {
    // Upper-Left Hexagonal Captive Kickback Saucer!
    const sc = this.physics.saucer;
    this.saucerGroup = new THREE.Group();
    this.saucerGroup.position.set(sc.x, 0, sc.z);
    this.root.add(this.saucerGroup);

    this.saucerRim = createComicMesh(
      new THREE.TorusGeometry(sc.r * 0.96, 0.26, 6, 6),
      { color: PALETTE.cyan, halftoneScale: 4.8, halftoneStrength: 0.5, emissiveBoost: 0.12 },
      { thickness: 0.085, boilAmp: 0.045 }
    );
    this.saucerRim.rotation.x = Math.PI / 2;
    this.saucerRim.position.y = 0.24;
    this.saucerGroup.add(this.saucerRim);

    const pit = new THREE.Mesh(
      new THREE.CircleGeometry(sc.r * 0.85, 6),
      new THREE.MeshBasicMaterial({ color: PALETTE.ink })
    );
    pit.rotation.x = -Math.PI / 2;
    pit.position.y = 0.04;
    this.saucerGroup.add(pit);
  }

  _buildSpinner() {
    // Left Orbit Kinetic Geometric Spinner Gate!
    const sp = this.physics.spinner;
    const g = new THREE.Group();
    g.position.set(sp.x, 0, sp.z);
    this.root.add(g);

    // Gate arch legs
    const legGeo = new THREE.BoxGeometry(0.24, 1.9, 0.24);
    const l1 = createComicMesh(legGeo, { color: PALETTE.ink }, { thickness: 0.05, boilAmp: 0.025 });
    l1.position.set(-sp.halfW - 0.12, 0.95, 0);
    const l2 = createComicMesh(legGeo, { color: PALETTE.ink }, { thickness: 0.05, boilAmp: 0.025 });
    l2.position.set(sp.halfW + 0.12, 0.95, 0);
    const axle = createComicMesh(
      new THREE.CylinderGeometry(0.10, 0.10, sp.halfW * 2 + 0.4, 6),
      { color: PALETTE.yellow },
      { thickness: 0.04, boilAmp: 0.02 }
    );
    axle.rotation.z = Math.PI / 2;
    axle.position.y = 1.68;
    g.add(l1, l2, axle);

    // Spinning Geometric Blade (rotates around local X axle!)
    this.spinnerPivot = new THREE.Group();
    this.spinnerPivot.position.y = 1.68;
    g.add(this.spinnerPivot);

    this.spinnerBlade = createComicMesh(
      new THREE.BoxGeometry(sp.halfW * 1.78, 1.15, 0.16),
      { color: PALETTE.magenta, halftoneScale: 4.8, halftoneStrength: 0.5 },
      { thickness: 0.065, boilAmp: 0.035 }
    );
    this.spinnerBlade.position.y = -0.62;
    this.spinnerPivot.add(this.spinnerBlade);
  }

  _buildSlingshots() {
    for (const sl of this.physics.slingshots) {
      const shape = new THREE.Shape();
      shape.moveTo(sl.a.x, -sl.a.z);
      shape.lineTo(sl.b.x, -sl.b.z);
      shape.lineTo(sl.c.x, -sl.c.z);
      shape.closePath();

      const geo = new THREE.ExtrudeGeometry(shape, { depth: 1.1, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);

      const mesh = createComicMesh(
        geo,
        { color: sl.color, halftoneScale: 5.2, halftoneStrength: 0.58, specularStrength: 0.5 },
        { thickness: 0.09, boilAmp: 0.038 }
      );
      mesh.position.y = 0.05;
      this.root.add(mesh);

      const dx = sl.c.x - sl.a.x;
      const dz = sl.c.z - sl.a.z;
      const len = Math.hypot(dx, dz);
      const kickerBar = createComicMesh(
        new THREE.BoxGeometry(len * 0.86, 0.44, 0.26),
        { color: PALETTE.yellow, halftoneScale: 5.0, halftoneStrength: 0.4, emissiveBoost: 0.1 },
        { thickness: 0.065, boilAmp: 0.036 }
      );
      kickerBar.position.set((sl.a.x + sl.c.x) * 0.5, 0.68, (sl.a.z + sl.c.z) * 0.5);
      kickerBar.rotation.y = -Math.atan2(dz, dx);
      this.root.add(kickerBar);

      this.slingshotViews.push({ data: sl, mesh, kickerBar });
    }
  }

  _buildDropTargets() {
    for (const d of this.physics.dropTargets) {
      const mesh = createComicMesh(
        new THREE.BoxGeometry(0.48, 1.32, d.halfLen * 1.92),
        { color: d.color, halftoneScale: 5.0, halftoneStrength: 0.55 },
        { thickness: 0.08, boilAmp: 0.036 }
      );
      mesh.position.set(d.x, 0.68, d.z);
      mesh.rotation.y = d.angle;
      this.root.add(mesh);

      const ind = createComicMesh(
        new THREE.ConeGeometry(0.48, 0.14, 3),
        { color: d.color, halftoneScale: 5.0, halftoneStrength: 0.35 },
        { thickness: 0.045, boilAmp: 0.025 }
      );
      ind.position.set(d.x + 1.25, 0.08, d.z + 0.18);
      ind.rotation.y = -Math.PI / 2 + d.angle;
      this.root.add(ind);

      this.dropTargetViews.push({ data: d, mesh, ind });
    }
  }

  _buildStandupTargets() {
    // Right 3-Target Standup Geometric Gem Bank!
    for (const st of this.physics.standupTargets) {
      const mesh = createComicMesh(
        new THREE.BoxGeometry(0.52, 1.38, st.halfLen * 1.85),
        { color: st.color, halftoneScale: 4.8, halftoneStrength: 0.52 },
        { thickness: 0.08, boilAmp: 0.038 }
      );
      mesh.position.set(st.x, 0.70, st.z);
      mesh.rotation.y = st.angle;
      this.root.add(mesh);

      // Floating geometric gem crystal above each standup target
      const gem = createComicMesh(
        new THREE.OctahedronGeometry(0.42, 0),
        { color: st.color, halftoneScale: 5.0, halftoneStrength: 0.4 },
        { thickness: 0.06, boilAmp: 0.035 }
      );
      gem.position.set(st.x, 1.82, st.z);
      this.root.add(gem);

      this.standupViews.push({ data: st, mesh, gem });
    }
  }

  _buildRollovers() {
    for (const r of this.physics.rollovers) {
      const pad = createComicMesh(
        new THREE.CylinderGeometry(0.62, 0.66, 0.12, 8),
        { color: PALETTE.paper, halftoneScale: 5.0, halftoneStrength: 0.3 },
        { thickness: 0.05, boilAmp: 0.025 }
      );
      pad.position.set(r.x, 0.07, r.z);
      this.root.add(pad);

      const pip = createComicMesh(
        new THREE.OctahedronGeometry(0.36, 0),
        { color: r.color, halftoneScale: 5.0, halftoneStrength: 0.35 },
        { thickness: 0.055, boilAmp: 0.032 }
      );
      pip.position.set(r.x, 0.48, r.z);
      this.root.add(pip);

      this.rolloverViews.push({ data: r, pad, pip });
    }
  }

  _buildElevatedRamp() {
    const curve = this.physics.rampCurve;
    const steps = 48;
    const pts = curve.getPoints(steps);
    const railOffset = 0.76;
    const leftPts = [];
    const rightPts = [];
    const up = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i <= steps; i++) {
      const p = pts[i];
      const next = pts[Math.min(i + 1, steps)];
      const prev = pts[Math.max(i - 1, 0)];
      const tan = new THREE.Vector3().subVectors(next, prev).normalize();
      const side = new THREE.Vector3().crossVectors(tan, up).normalize();
      leftPts.push(p.clone().addScaledVector(side, -railOffset).add(new THREE.Vector3(0, -0.25, 0)));
      rightPts.push(p.clone().addScaledVector(side, railOffset).add(new THREE.Vector3(0, -0.25, 0)));
    }

    const railL = createComicMesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(leftPts), 64, 0.15, 6, false),
      { color: PALETTE.yellow, halftoneScale: 5.5, halftoneStrength: 0.45 },
      { thickness: 0.06, boilAmp: 0.028 }
    );
    const railR = createComicMesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rightPts), 64, 0.15, 6, false),
      { color: PALETTE.cyan, halftoneScale: 5.5, halftoneStrength: 0.45 },
      { thickness: 0.06, boilAmp: 0.028 }
    );
    this.root.add(railL, railR);
    this.rampTrackMeshes.push(railL, railR);

    for (let i = 2; i < steps - 1; i += 3) {
      const mid = new THREE.Vector3().addVectors(leftPts[i], rightPts[i]).multiplyScalar(0.5);
      const tie = createComicMesh(
        new THREE.BoxGeometry(railOffset * 2.1, 0.14, 0.30),
        { color: i % 6 === 2 ? PALETTE.magenta : PALETTE.paper, halftoneScale: 5.5, halftoneStrength: 0.4 },
        { thickness: 0.048, boilAmp: 0.022 }
      );
      tie.position.copy(mid).add(new THREE.Vector3(0, -0.18, 0));
      tie.lookAt(pts[Math.min(i + 1, steps)].x, tie.position.y, pts[Math.min(i + 1, steps)].z);
      this.root.add(tie);
      this.rampTrackMeshes.push(tie);

      if (i % 9 === 5 && mid.y > 1.3) {
        const pillarH = mid.y - 0.18;
        const pillar = createComicMesh(
          new THREE.CylinderGeometry(0.18, 0.24, pillarH, 6),
          { color: PALETTE.ink, halftoneScale: 6.0, halftoneStrength: 0.25 },
          { thickness: 0.045, boilAmp: 0.02 }
        );
        pillar.position.set(mid.x, pillarH * 0.5, mid.z);
        this.root.add(pillar);
      }
    }

    // Ramp Entry Gate Arch at (8.25, -8.6)
    const gateGroup = new THREE.Group();
    gateGroup.position.set(8.25, 0, -8.6);
    this.root.add(gateGroup);

    const postGeo = new THREE.BoxGeometry(0.42, 2.5, 0.42);
    const pL = createComicMesh(postGeo, { color: PALETTE.crimson }, { thickness: 0.065, boilAmp: 0.03 });
    pL.position.set(-1.9, 1.25, 0);
    const pR = createComicMesh(postGeo, { color: PALETTE.crimson }, { thickness: 0.065, boilAmp: 0.03 });
    pR.position.set(1.9, 1.25, 0);
    const lintel = createComicMesh(
      new THREE.BoxGeometry(4.35, 0.56, 0.52),
      { color: PALETTE.yellow, halftoneScale: 4.8, halftoneStrength: 0.45 },
      { thickness: 0.085, boilAmp: 0.04 }
    );
    lintel.position.set(0, 2.58, 0);
    gateGroup.add(pL, pR, lintel);
    this.rampTrackMeshes.push(lintel);
  }

  _buildFlippers() {
    for (const f of this.physics.flippers) {
      const pivot = new THREE.Group();
      pivot.position.set(f.px, 0.62, f.pz);
      this.root.add(pivot);

      const shape = new THREE.Shape();
      shape.absarc(0, 0, f.rBase, Math.PI * 0.5, Math.PI * 1.5, false);
      shape.absarc(f.len, 0, f.rTip, -Math.PI * 0.5, Math.PI * 0.5, false);
      shape.closePath();

      const bladeGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.96, bevelEnabled: false });
      bladeGeo.rotateX(Math.PI / 2);
      bladeGeo.translate(0, 0.48, 0);

      const blade = createComicMesh(
        bladeGeo,
        {
          color: f.isUpper ? PALETTE.yellow : PALETTE.crimson,
          halftoneScale: 4.8,
          halftoneStrength: 0.55,
          specularStrength: 0.55,
        },
        { thickness: 0.09, boilAmp: 0.038 }
      );
      pivot.add(blade);

      const hub = createComicMesh(
        new THREE.CylinderGeometry(f.rBase * 0.66, f.rBase * 0.72, 1.12, 8),
        { color: f.isUpper ? PALETTE.crimson : PALETTE.yellow, halftoneScale: 5.0, halftoneStrength: 0.4 },
        { thickness: 0.06, boilAmp: 0.025 }
      );
      pivot.add(hub);

      const stripe = createComicMesh(
        new THREE.BoxGeometry(f.len * 0.72, 0.12, 0.24),
        { color: PALETTE.paper, halftoneScale: 5.0, halftoneStrength: 0.2 },
        { thickness: 0.035, boilAmp: 0.02 }
      );
      stripe.position.set(f.len * 0.48, 0.52, 0);
      pivot.add(stripe);

      this.flipperViews.push({ data: f, pivot, blade });
    }
  }

  _buildKickback() {
    const kb = this.physics.kickback;
    this.kickbackMesh = createComicMesh(
      new THREE.CylinderGeometry(0.55, 0.65, 0.52, 6),
      { color: PALETTE.cyan, halftoneScale: 4.8, halftoneStrength: 0.45, emissiveBoost: 0.15 },
      { thickness: 0.07, boilAmp: 0.036 }
    );
    this.kickbackMesh.position.set(kb.x, 0.30, kb.z);
    this.root.add(this.kickbackMesh);
  }

  _buildPlunger() {
    this.plungerGroup = new THREE.Group();
    this.plungerGroup.position.set(TABLE.shooterCenterX, 0.62, TABLE.plungerRestZ);
    this.root.add(this.plungerGroup);

    const head = createComicMesh(
      new THREE.CylinderGeometry(0.62, 0.62, 0.36, 8),
      { color: PALETTE.crimson, halftoneScale: 5.0, halftoneStrength: 0.5 },
      { thickness: 0.07, boilAmp: 0.032 }
    );
    head.rotation.x = Math.PI / 2;
    head.position.z = 0.20;
    this.plungerGroup.add(head);

    const rod = createComicMesh(
      new THREE.CylinderGeometry(0.18, 0.18, 2.3, 6),
      { color: PALETTE.paper, halftoneScale: 5.5, halftoneStrength: 0.4 },
      { thickness: 0.05, boilAmp: 0.02 }
    );
    rod.rotation.x = Math.PI / 2;
    rod.position.z = 1.4;
    this.plungerGroup.add(rod);

    this.plungerCoils = [];
    for (let i = 0; i < 6; i++) {
      const coil = createComicMesh(
        new THREE.TorusGeometry(0.38, 0.085, 6, 8),
        { color: i % 2 === 0 ? PALETTE.yellow : PALETTE.cyan, halftoneScale: 5.0, halftoneStrength: 0.35 },
        { thickness: 0.042, boilAmp: 0.02 }
      );
      coil.position.set(TABLE.shooterCenterX, 0.62, TABLE.plungerRestZ + 0.45 + i * 0.25);
      this.root.add(coil);
      this.plungerCoils.push(coil);
    }
  }

  _buildBallSaveIndicator() {
    this.ballSaveMesh = createComicMesh(
      new THREE.OctahedronGeometry(0.62, 0),
      { color: PALETTE.cyan, halftoneScale: 5.0, halftoneStrength: 0.35, emissiveBoost: 0.25 },
      { thickness: 0.07, boilAmp: 0.04 }
    );
    this.ballSaveMesh.scale.set(1.25, 0.22, 1.25);
    this.ballSaveMesh.position.set(0, 0.14, 21.4);
    this.root.add(this.ballSaveMesh);
  }

  addBallMesh(ball) {
    const geo = new THREE.IcosahedronGeometry(BALL_R, 2);
    const mesh = createComicMesh(
      geo,
      {
        color: ball.color,
        halftoneScale: 4.4,
        halftoneStrength: 0.58,
        rimStrength: 0.95,
        specularStrength: 0.92,
      },
      { thickness: 0.09, boilAmp: 0.04 }
    );
    mesh.position.set(ball.x, ball.y, ball.z);
    this.root.add(mesh);

    const shadowGeo = new THREE.CircleGeometry(BALL_R * 0.95, 12);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadow = new THREE.Mesh(
      shadowGeo,
      new THREE.MeshBasicMaterial({ color: PALETTE.ink, transparent: true, opacity: 0.36 })
    );
    shadow.position.set(ball.x, 0.03, ball.z);
    this.root.add(shadow);

    this.ballMeshes.set(ball.id, { mesh, shadow });
  }

  removeBallMesh(ball) {
    const entry = this.ballMeshes.get(ball.id);
    if (!entry) return;
    this.root.remove(entry.mesh);
    this.root.remove(entry.shadow);
    this.ballMeshes.delete(ball.id);
  }

  syncAllBalls() {
    const activeIds = new Set(this.physics.balls.map((b) => b.id));
    for (const [id, entry] of this.ballMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.root.remove(entry.mesh);
        this.root.remove(entry.shadow);
        this.ballMeshes.delete(id);
      }
    }
    for (const b of this.physics.balls) {
      if (!this.ballMeshes.has(b.id)) this.addBallMesh(b);
    }
  }

  update(dt, time) {
    // 1. Balls
    for (const b of this.physics.balls) {
      let entry = this.ballMeshes.get(b.id);
      if (!entry) { this.addBallMesh(b); entry = this.ballMeshes.get(b.id); }
      entry.mesh.position.set(b.x, b.y, b.z);
      entry.mesh.rotation.x += (b.vz / BALL_R) * dt;
      entry.mesh.rotation.z -= (b.vx / BALL_R) * dt;
      const heightRatio = Math.max(0.35, 1.0 - (b.y - BALL_R) * 0.14);
      entry.shadow.position.set(b.x, 0.03, b.z);
      entry.shadow.scale.setScalar(heightRatio);
    }

    // 2. Pop Bumpers
    for (const bv of this.bumperViews) {
      const { data, cap, body, topper } = bv;
      const r = data.recoil;
      cap.position.y = 1.30 - r * 0.28;
      const popScale = 1.0 + r * 0.24;
      cap.scale.set(popScale, 1.0 - r * 0.18, popScale);
      body.scale.set(1.0 + r * 0.14, 1.0, 1.0 + r * 0.14);
      cap.userData.comicMat.uniforms.uFlash.value = data.flash;
      cap.userData.outlineMat.uniforms.uFlash.value = data.flash;
      body.userData.comicMat.uniforms.uFlash.value = data.flash * 0.7;
      topper.rotation.y += dt * (2.2 + r * 14.0);
      topper.rotation.x += dt * (1.2 + r * 8.0);
      topper.position.y = 2.15 + Math.sin(time * 4.0 + data.id * 2.0) * 0.12 + r * 0.55;
      topper.userData.comicMat.uniforms.uFlash.value = data.flash;
    }

    // 3. Rotating Center Whirl-Prism
    const wb = this.physics.whirlBumper;
    this.whirlRotor.rotation.y = wb.angle;
    const ws = 1.0 + wb.recoil * 0.24;
    this.whirlRotor.scale.set(ws, 1.0 - wb.recoil * 0.15, ws);
    this.whirlCore.userData.comicMat.uniforms.uFlash.value = wb.flash;
    this.whirlCross.userData.comicMat.uniforms.uFlash.value = wb.flash;
    this.whirlGem.rotation.y -= dt * 3.2;
    this.whirlGem.userData.comicMat.uniforms.uFlash.value = wb.flash;

    // 4. Saucer
    this.saucerRim.rotation.z = time * 1.4;
    this.saucerRim.userData.comicMat.uniforms.uFlash.value = this.physics.saucer.flash;
    this.saucerRim.userData.outlineMat.uniforms.uFlash.value = this.physics.saucer.flash;

    // 5. Kinetic Spinner
    this.spinnerPivot.rotation.x = this.physics.spinner.angle;
    this.spinnerBlade.userData.comicMat.uniforms.uFlash.value = this.physics.spinner.flash;

    // 6. Slingshots
    for (const sv of this.slingshotViews) {
      const fl = sv.data.flash;
      sv.mesh.userData.comicMat.uniforms.uFlash.value = fl;
      sv.mesh.userData.outlineMat.uniforms.uFlash.value = fl;
      sv.kickerBar.userData.comicMat.uniforms.uFlash.value = fl;
      sv.kickerBar.scale.set(1, 1 + fl * 0.5, 1 + fl * 0.6);
    }

    // 7. Drop Targets
    for (const dv of this.dropTargetViews) {
      const d = dv.data;
      dv.mesh.position.y = 0.68 - d.dropAnim * 0.64;
      dv.mesh.userData.comicMat.uniforms.uFlash.value = d.flash;
      dv.mesh.userData.outlineMat.uniforms.uFlash.value = d.flash;
      dv.ind.userData.comicMat.uniforms.uFlash.value = d.down ? 0.55 : 0.0;
    }

    // 8. Standup Gems
    for (const stv of this.standupViews) {
      const st = stv.data;
      stv.mesh.userData.comicMat.uniforms.uFlash.value = st.lit ? 0.45 + st.flash * 0.55 : st.flash;
      stv.gem.rotation.y += dt * (st.lit ? 5.5 : 1.6);
      stv.gem.position.y = 1.82 + (st.lit ? 0.32 + Math.sin(time * 7 + st.id) * 0.1 : 0);
      stv.gem.scale.setScalar(st.lit ? 1.28 : 0.85);
      stv.gem.userData.comicMat.uniforms.uFlash.value = st.lit ? 0.5 + st.flash * 0.5 : st.flash;
    }

    // 9. Rollovers
    for (const rv of this.rolloverViews) {
      const r = rv.data;
      rv.pad.userData.comicMat.uniforms.uFlash.value = r.lit ? 0.45 + r.flash * 0.55 : r.flash;
      rv.pip.position.y = r.lit ? 0.88 + Math.sin(time * 7.0 + r.id) * 0.1 : 0.38;
      rv.pip.rotation.y += dt * (r.lit ? 5.0 : 1.2);
      rv.pip.scale.setScalar(r.lit ? 1.28 : 0.72);
      rv.pip.userData.comicMat.uniforms.uFlash.value = r.lit ? 0.4 + r.flash * 0.6 : 0.0;
    }

    // 10. Ramp Flash
    for (const rm of this.rampTrackMeshes) {
      rm.userData.comicMat.uniforms.uFlash.value = this.physics.rampFlash * 0.85;
    }

    // 11. Flippers
    for (const fv of this.flipperViews) {
      fv.pivot.rotation.y = -fv.data.angle;
      fv.blade.userData.comicMat.uniforms.uFlash.value = fv.data.flash * 0.8;
      fv.blade.userData.outlineMat.uniforms.uFlash.value = fv.data.flash;
    }

    // 12. Left Outlane Kickback Indicator
    const kb = this.physics.kickback;
    this.kickbackMesh.position.y = kb.armed ? 0.32 + Math.sin(time * 5.0) * 0.06 : 0.08;
    this.kickbackMesh.scale.setScalar(kb.armed ? 1.0 : 0.65);
    this.kickbackMesh.userData.comicMat.uniforms.uFlash.value = kb.armed ? 0.25 + kb.flash * 0.75 : kb.flash;

    // 13. Plunger
    const charge = this.physics.plungerCharge;
    const headZ = TABLE.plungerRestZ + charge * 1.55;
    this.plungerGroup.position.z = headZ;
    const backZ = 23.75;
    for (let i = 0; i < this.plungerCoils.length; i++) {
      const t = (i + 0.5) / this.plungerCoils.length;
      this.plungerCoils[i].position.z = headZ + 0.34 + t * (backZ - (headZ + 0.34));
    }

    // 14. Ball Save Diamond
    const bs = this.physics.ballSaveTimer;
    if (bs > 0) {
      this.ballSaveMesh.visible = bs > 2.5 || Math.floor(time * 12) % 2 === 0;
      this.ballSaveMesh.rotation.y += dt * 4.5;
      this.ballSaveMesh.userData.comicMat.uniforms.uFlash.value = 0.25 + 0.35 * Math.sin(time * 14);
    } else {
      this.ballSaveMesh.visible = false;
    }
  }
}
