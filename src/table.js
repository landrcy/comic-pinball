import * as THREE from 'three';
import {
  PALETTE,
  createComicMaterial,
  createBoilOutlineMaterial,
  createComicMesh,
  createPlayfieldTexture,
} from './shaders.js';
import { BALL_R, TABLE } from './physics.js';

/**
 * Builds the entire 100% geometric Classic Pop-Art CMYK Comic Pinball Table in Three.js.
 * Every structural shape uses our custom halftone cel shader + 11fps boiling ink outline!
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
    this.rolloverViews = [];
    this.flipperViews = [];
    this.rampTrackMeshes = [];

    this._buildBackdrop();
    this._buildPlayfieldAndCabinet();
    this._buildWallsAndPosts();
    this._buildBumpers();
    this._buildSlingshots();
    this._buildDropTargets();
    this._buildRollovers();
    this._buildElevatedRamp();
    this._buildFlippers();
    this._buildPlunger();
    this._buildBallSaveIndicator();

    // Sync initial balls
    for (const ball of physics.balls) {
      this.addBallMesh(ball);
    }
  }

  _buildBackdrop() {
    // Rich Pop-Art Comic Page Ben-Day Halftone Backdrop behind the pinball cabinet!
    const bgCanvas = document.createElement('canvas');
    bgCanvas.width = 1024;
    bgCanvas.height = 1024;
    const bctx = bgCanvas.getContext('2d');

    bctx.fillStyle = '#182036';
    bctx.fillRect(0, 0, 1024, 1024);

    // Comic burst radial speed beams from table center
    bctx.save();
    bctx.translate(512, 512);
    const beams = 24;
    for (let i = 0; i < beams; i++) {
      const a0 = (i / beams) * Math.PI * 2;
      const a1 = ((i + 0.45) / beams) * Math.PI * 2;
      bctx.beginPath();
      bctx.moveTo(0, 0);
      bctx.arc(0, 0, 740, a0, a1);
      bctx.closePath();
      bctx.fillStyle = i % 2 === 0 ? 'rgba(0, 212, 255, 0.085)' : 'rgba(255, 0, 110, 0.055)';
      bctx.fill();
    }
    bctx.restore();

    // Subtle Ben-Day comic dots across outer periphery
    const step = 22;
    for (let y = 0; y < 1024; y += step) {
      const shift = ((y / step) % 2) * (step * 0.5);
      for (let x = 0; x < 1024; x += step) {
        const d = Math.hypot(x + shift - 512, y - 512) / 512;
        if (d > 0.28) {
          const r = Math.min(5.2, (d - 0.28) * 6.8);
          bctx.fillStyle = (x + y) % 44 === 0 ? 'rgba(255, 230, 0, 0.14)' : 'rgba(0, 212, 255, 0.16)';
          bctx.beginPath();
          bctx.arc(x + shift, y, r, 0, Math.PI * 2);
          bctx.fill();
        }
      }
    }

    const bgTex = new THREE.CanvasTexture(bgCanvas);
    bgTex.colorSpace = THREE.SRGBColorSpace;
    const bgGeo = new THREE.PlaneGeometry(130, 130);
    bgGeo.rotateX(-Math.PI / 2);
    const bgMat = new THREE.MeshBasicMaterial({ map: bgTex });
    const bg = new THREE.Mesh(bgGeo, bgMat);
    bg.position.set(0.88, -3.2, 0);
    this.scene.add(bg);

    // Floating geometric comic accent shapes framing the table in the periphery
    const accentSpecs = [
      { pos: [-16.2, -0.8, -12.5], geo: new THREE.OctahedronGeometry(1.55, 0), col: PALETTE.cyan },
      { pos: [17.4, -0.7, -9.5], geo: new THREE.TetrahedronGeometry(1.75, 0), col: PALETTE.magenta },
      { pos: [-15.8, -1.0, 6.8], geo: new THREE.BoxGeometry(1.85, 1.85, 1.85), col: PALETTE.yellow },
      { pos: [17.0, -0.8, 9.2], geo: new THREE.IcosahedronGeometry(1.45, 0), col: PALETTE.crimson },
    ];
    this.floatingAccents = accentSpecs.map((sp, i) => {
      const m = createComicMesh(
        sp.geo,
        { color: sp.col, halftoneScale: 5.5, halftoneStrength: 0.6 },
        { thickness: 0.11, boilAmp: 0.05 }
      );
      m.position.set(...sp.pos);
      m.userData.baseY = sp.pos[1];
      m.userData.phase = i * 1.6;
      this.scene.add(m);
      return m;
    });
  }

  _buildPlayfieldAndCabinet() {
    // 1. Main Playfield Surface Slab (exact match to playfield texture mapping X in [-10, +11.4], Z in [-20, +20])
    const pfTex = createPlayfieldTexture();
    const pfGeo = new THREE.BoxGeometry(21.4, 0.8, 40.0);
    const pfMat = createComicMaterial({
      color: 0xffffff,
      map: pfTex,
      halftoneScale: 5.5,
      halftoneStrength: 0.16,
      rimStrength: 0.0,
      specularStrength: 0.08,
    });
    const playfield = new THREE.Mesh(pfGeo, pfMat);
    playfield.position.set(0.7, -0.4, 0.0);
    this.root.add(playfield);

    // 2. Bold Pop-Art Comic Outer Cabinet Frame (pure geometric bevel blocks with boiling ink outlines!)
    const cabDepth = 2.6;
    const frameParts = [
      // Left cabinet rail (Cyan)
      { x: -10.35, y: 0.1, z: 0.0, w: 1.5, h: cabDepth, d: 41.2, col: PALETTE.cyan },
      // Right cabinet rail (Magenta)
      { x: 12.1, y: 0.1, z: 0.0, w: 1.5, h: cabDepth, d: 41.2, col: PALETTE.magenta },
      // Top cabinet head rail (Yellow)
      { x: 0.88, y: 0.2, z: -20.15, w: 23.9, h: cabDepth + 0.3, d: 1.6, col: PALETTE.yellow },
      // Bottom apron cabinet bar (Crimson)
      { x: 0.88, y: -0.05, z: 20.4, w: 23.9, h: cabDepth - 0.3, d: 1.4, col: PALETTE.crimson },
    ];
    for (const fp of frameParts) {
      const m = createComicMesh(
        new THREE.BoxGeometry(fp.w, fp.h, fp.d),
        { color: fp.col, halftoneScale: 5.8, halftoneStrength: 0.55 },
        { thickness: 0.1, boilAmp: 0.035 }
      );
      m.position.set(fp.x, fp.y, fp.z);
      this.root.add(m);
    }

    // Corner geometric comic studs/blocks
    const corners = [
      [-10.35, -20.15, PALETTE.crimson],
      [12.1, -20.15, PALETTE.cyan],
      [-10.35, 20.4, PALETTE.yellow],
      [12.1, 20.4, PALETTE.paper],
    ];
    for (const [cx, cz, col] of corners) {
      const cap = createComicMesh(
        new THREE.BoxGeometry(2.05, 3.15, 2.05),
        { color: col, halftoneScale: 5.2, halftoneStrength: 0.5 },
        { thickness: 0.11, boilAmp: 0.04 }
      );
      cap.position.set(cx, 0.22, cz);
      this.root.add(cap);
    }

    // Lower angled geometric comic apron panels (left & right drain guards)
    const addApronWedge = (x1, z1, x2, z2, outerX, col) => {
      const shape = new THREE.Shape();
      shape.moveTo(x1, -z1);
      shape.lineTo(x2, -z2);
      shape.lineTo(outerX, -z2);
      shape.lineTo(outerX, -z1);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 1.15, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);
      const m = createComicMesh(
        geo,
        { color: col, halftoneScale: 5.4, halftoneStrength: 0.52 },
        { thickness: 0.08, boilAmp: 0.03 }
      );
      m.position.y = 0.02;
      this.root.add(m);
    };
    addApronWedge(-9.2, 15.6, -2.55, 19.6, -9.6, PALETTE.ink);
    addApronWedge(9.2, 15.6, 2.55, 19.6, 9.2, PALETTE.ink);
  }

  _buildWallsAndPosts() {
    const wallHeight = 1.25;
    const wallThick = 0.34;

    const addBar = (x1, z1, x2, z2, h = wallHeight, thick = wallThick, color = PALETTE.paper) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const geo = new THREE.BoxGeometry(len + thick * 0.4, h, thick);
      const m = createComicMesh(
        geo,
        { color, halftoneScale: 5.5, halftoneStrength: 0.48 },
        { thickness: 0.075, boilAmp: 0.028 }
      );
      m.position.set((x1 + x2) * 0.5, h * 0.5, (z1 + z2) * 0.5);
      m.rotation.y = -Math.atan2(dz, dx);
      this.root.add(m);
      return m;
    };

    // 1. Top Arch geometric faceted wall segments
    const segs = 22;
    let prevX = TABLE.topArchCx + TABLE.topArchRx;
    let prevZ = TABLE.topArchZ;
    for (let i = 1; i <= segs; i++) {
      const t = (i / segs) * Math.PI;
      const nx = TABLE.topArchCx + TABLE.topArchRx * Math.cos(t);
      const nz = TABLE.topArchZ - TABLE.topArchRz * Math.sin(t);
      const col = i % 3 === 0 ? PALETTE.yellow : (i % 3 === 1 ? PALETTE.cyan : PALETTE.magenta);
      addBar(prevX, prevZ, nx, nz, 1.5, 0.45, col);
      prevX = nx;
      prevZ = nz;
    }

    // 2. Shooter lane divider wall (crisp black/yellow geometric divider)
    addBar(9.35, -11.2, 9.35, 18.8, 1.35, 0.34, PALETTE.yellow);

    // Inner playfield left & right liners
    addBar(TABLE.leftWallX - 0.15, -11.0, TABLE.leftWallX - 0.15, 15.6, 1.4, 0.35, PALETTE.paper);
    addBar(TABLE.shooterRightX + 0.15, -11.0, TABLE.shooterRightX + 0.15, 18.8, 1.4, 0.35, PALETTE.paper);

    // One-way shooter gate (thin translucent-feel geometric cyan laser/bar at top of shooter lane)
    const gate = createComicMesh(
      new THREE.BoxGeometry(0.14, 0.65, 4.4),
      { color: PALETTE.cyan, halftoneScale: 5.0, halftoneStrength: 0.35, emissiveBoost: 0.15 },
      { thickness: 0.05, boilAmp: 0.03 }
    );
    gate.position.set(9.2, 0.55, -13.5);
    this.root.add(gate);

    // 3. Upper Rollover Lane Dividers (4 crisp yellow/white fins)
    for (const dx of [-3.9, -1.3, 1.3, 3.9]) {
      addBar(dx, -16.1, dx, -13.5, 1.1, 0.38, PALETTE.paper);
    }

    // 4. Inlane / Outlane Guide Rails (Cyan left, Magenta right)
    addBar(-7.5, 7.0, -7.5, 12.15, 0.95, 0.28, PALETTE.cyan);
    addBar(-7.5, 12.15, -4.45, 14.6, 0.95, 0.28, PALETTE.cyan);
    addBar(7.5, 7.0, 7.5, 12.15, 0.95, 0.28, PALETTE.magenta);
    addBar(7.5, 12.15, 4.45, 14.6, 0.95, 0.28, PALETTE.magenta);

    // 5. Drop Target Backing Wall
    addBar(-8.5, -5.8, -7.5, 1.4, 1.15, 0.32, PALETTE.slate);

    // 6. Side Deflector Wedges
    addBar(-9.2, -9.8, -8.3, -7.6, 1.1, 0.32, PALETTE.crimson);
    addBar(-8.3, -7.6, -9.2, -6.2, 1.1, 0.32, PALETTE.crimson);
    addBar(9.2, -9.6, 8.2, -7.6, 1.1, 0.32, PALETTE.crimson);
    addBar(8.2, -7.6, 9.2, -6.0, 1.1, 0.32, PALETTE.crimson);

    // 7. All Geometric Rubber Posts (Octagonal cylinders with caps!)
    for (const p of this.physics.posts) {
      const post = createComicMesh(
        new THREE.CylinderGeometry(p.r, p.r * 1.12, 1.25, 8),
        { color: PALETTE.yellow, halftoneScale: 5.0, halftoneStrength: 0.45 },
        { thickness: 0.065, boilAmp: 0.025 }
      );
      post.position.set(p.x, 0.625, p.z);
      this.root.add(post);

      const cap = createComicMesh(
        new THREE.CylinderGeometry(p.r * 0.65, p.r * 0.65, 0.22, 8),
        { color: PALETTE.crimson, halftoneScale: 5.0, halftoneStrength: 0.4 },
        { thickness: 0.04, boilAmp: 0.02 }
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

      // Boiling energy crater base ring
      const baseRing = createComicMesh(
        new THREE.CylinderGeometry(bm.r * 1.16, bm.r * 1.24, 0.22, 12),
        { color: PALETTE.ink, halftoneScale: 5.5, halftoneStrength: 0.2 },
        { thickness: 0.06, boilAmp: 0.035 }
      );
      baseRing.position.y = 0.11;
      group.add(baseRing);

      // Main cylindrical bumper body (white core with thick boiling outline)
      const body = createComicMesh(
        new THREE.CylinderGeometry(bm.r * 0.94, bm.r * 1.0, 1.05, 12),
        { color: PALETTE.paper, halftoneScale: 5.2, halftoneStrength: 0.55 },
        { thickness: 0.085, boilAmp: 0.038 }
      );
      body.position.y = 0.62;
      group.add(body);

      // Pop-Art CMYK wide octagonal cap (recoils down & expands on hit!)
      const cap = createComicMesh(
        new THREE.CylinderGeometry(bm.r * 1.08, bm.r * 0.98, 0.44, 8),
        { color: bm.color, halftoneScale: 4.8, halftoneStrength: 0.6, specularStrength: 0.65 },
        { thickness: 0.095, boilAmp: 0.045 }
      );
      cap.position.y = 1.28;
      group.add(cap);

      // Floating rotating geometric crystal topper (pure geometric centerpiece!)
      const topperGeo =
        bm.id === 0
          ? new THREE.OctahedronGeometry(0.56, 0)
          : bm.id === 1
          ? new THREE.TetrahedronGeometry(0.68, 0)
          : new THREE.BoxGeometry(0.74, 0.74, 0.74);
      const topper = createComicMesh(
        topperGeo,
        { color: bm.id === 2 ? PALETTE.crimson : PALETTE.yellow, halftoneScale: 5.0, halftoneStrength: 0.48 },
        { thickness: 0.07, boilAmp: 0.04 }
      );
      topper.position.y = 2.12;
      group.add(topper);

      this.bumperViews.push({ data: bm, group, body, cap, topper });
    }
  }

  _buildSlingshots() {
    for (const sl of this.physics.slingshots) {
      const shape = new THREE.Shape();
      shape.moveTo(sl.a.x, -sl.a.z);
      shape.lineTo(sl.b.x, -sl.b.z);
      shape.lineTo(sl.c.x, -sl.c.z);
      shape.closePath();

      const geo = new THREE.ExtrudeGeometry(shape, { depth: 1.05, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);

      const mesh = createComicMesh(
        geo,
        { color: sl.color, halftoneScale: 5.2, halftoneStrength: 0.58, specularStrength: 0.5 },
        { thickness: 0.085, boilAmp: 0.036 }
      );
      mesh.position.y = 0.05;
      this.root.add(mesh);

      // Glowing yellow kicker bar along hypotenuse A->C
      const dx = sl.c.x - sl.a.x;
      const dz = sl.c.z - sl.a.z;
      const len = Math.hypot(dx, dz);
      const kickerBar = createComicMesh(
        new THREE.BoxGeometry(len * 0.86, 0.42, 0.24),
        { color: PALETTE.yellow, halftoneScale: 5.0, halftoneStrength: 0.4, emissiveBoost: 0.1 },
        { thickness: 0.06, boilAmp: 0.035 }
      );
      kickerBar.position.set((sl.a.x + sl.c.x) * 0.5, 0.65, (sl.a.z + sl.c.z) * 0.5);
      kickerBar.rotation.y = -Math.atan2(dz, dx);
      this.root.add(kickerBar);

      this.slingshotViews.push({ data: sl, mesh, kickerBar });
    }
  }

  _buildDropTargets() {
    for (const d of this.physics.dropTargets) {
      const mesh = createComicMesh(
        new THREE.BoxGeometry(0.46, 1.25, d.halfLen * 1.92),
        { color: d.color, halftoneScale: 5.0, halftoneStrength: 0.55 },
        { thickness: 0.075, boilAmp: 0.034 }
      );
      mesh.position.set(d.x, 0.66, d.z);
      mesh.rotation.y = d.angle;
      this.root.add(mesh);

      // Floor indicator triangle in front of each drop target
      const ind = createComicMesh(
        new THREE.ConeGeometry(0.46, 0.12, 3),
        { color: d.color, halftoneScale: 5.0, halftoneStrength: 0.35 },
        { thickness: 0.04, boilAmp: 0.02 }
      );
      ind.position.set(d.x + 1.15, 0.08, d.z + 0.22);
      ind.rotation.y = -Math.PI / 2 + d.angle;
      this.root.add(ind);

      this.dropTargetViews.push({ data: d, mesh, ind });
    }
  }

  _buildRollovers() {
    for (const r of this.physics.rollovers) {
      // Flat octagonal glowing lane pad on the playfield
      const pad = createComicMesh(
        new THREE.CylinderGeometry(0.58, 0.62, 0.12, 8),
        { color: PALETTE.paper, halftoneScale: 5.0, halftoneStrength: 0.3 },
        { thickness: 0.05, boilAmp: 0.025 }
      );
      pad.position.set(r.x, 0.07, r.z);
      this.root.add(pad);

      // Floating diamond pip above lane that pops up & glows when lit!
      const pip = createComicMesh(
        new THREE.OctahedronGeometry(0.32, 0),
        { color: r.color, halftoneScale: 5.0, halftoneStrength: 0.35 },
        { thickness: 0.05, boilAmp: 0.03 }
      );
      pip.position.set(r.x, 0.45, r.z);
      this.root.add(pip);

      this.rolloverViews.push({ data: r, pad, pip });
    }
  }

  _buildElevatedRamp() {
    // Sleek elevated geometric 3D rail track following physics.rampCurve!
    const curve = this.physics.rampCurve;
    const steps = 42;
    const pts = curve.getPoints(steps);

    // Build two crisp parallel geometric rails + periodic geometric cross-ties + ramp entry arch!
    const railOffset = 0.72;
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

    const leftCurve = new THREE.CatmullRomCurve3(leftPts);
    const rightCurve = new THREE.CatmullRomCurve3(rightPts);

    const railL = createComicMesh(
      new THREE.TubeGeometry(leftCurve, 56, 0.14, 6, false),
      { color: PALETTE.yellow, halftoneScale: 5.5, halftoneStrength: 0.45 },
      { thickness: 0.055, boilAmp: 0.025 }
    );
    const railR = createComicMesh(
      new THREE.TubeGeometry(rightCurve, 56, 0.14, 6, false),
      { color: PALETTE.cyan, halftoneScale: 5.5, halftoneStrength: 0.45 },
      { thickness: 0.055, boilAmp: 0.025 }
    );
    this.root.add(railL, railR);
    this.rampTrackMeshes.push(railL, railR);

    // Geometric cross-ties & support pillars so the ramp feels solidly architectural in 3D!
    for (let i = 2; i < steps - 1; i += 3) {
      const a = leftPts[i];
      const b = rightPts[i];
      const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
      const tie = createComicMesh(
        new THREE.BoxGeometry(railOffset * 2.1, 0.14, 0.28),
        { color: i % 6 === 2 ? PALETTE.magenta : PALETTE.paper, halftoneScale: 5.5, halftoneStrength: 0.4 },
        { thickness: 0.045, boilAmp: 0.02 }
      );
      tie.position.copy(mid).add(new THREE.Vector3(0, -0.18, 0));
      tie.lookAt(pts[Math.min(i + 1, steps)].x, tie.position.y, pts[Math.min(i + 1, steps)].z);
      this.root.add(tie);
      this.rampTrackMeshes.push(tie);

      // Add crisp geometric support stilts on elevated outer sections
      if (i % 9 === 5 && mid.y > 1.2) {
        const pillarH = mid.y - 0.18;
        const pillar = createComicMesh(
          new THREE.CylinderGeometry(0.16, 0.22, pillarH, 6),
          { color: PALETTE.ink, halftoneScale: 6.0, halftoneStrength: 0.25 },
          { thickness: 0.045, boilAmp: 0.02 }
        );
        pillar.position.set(mid.x, pillarH * 0.5, mid.z);
        this.root.add(pillar);
      }
    }

    // Bold Pop-Art Geometric Ramp Entry Gate Arch (clearly signals "SHOOT HERE!")
    const gateGroup = new THREE.Group();
    gateGroup.position.set(6.25, 0, -5.1);
    this.root.add(gateGroup);

    const postGeo = new THREE.BoxGeometry(0.38, 2.35, 0.38);
    const pL = createComicMesh(postGeo, { color: PALETTE.crimson }, { thickness: 0.06, boilAmp: 0.03 });
    pL.position.set(-1.55, 1.18, 0);
    const pR = createComicMesh(postGeo, { color: PALETTE.crimson }, { thickness: 0.06, boilAmp: 0.03 });
    pR.position.set(1.55, 1.18, 0);
    const lintel = createComicMesh(
      new THREE.BoxGeometry(3.65, 0.52, 0.48),
      { color: PALETTE.yellow, halftoneScale: 4.8, halftoneStrength: 0.45 },
      { thickness: 0.08, boilAmp: 0.038 }
    );
    lintel.position.set(0, 2.42, 0);
    gateGroup.add(pL, pR, lintel);
    this.rampTrackMeshes.push(lintel);
  }

  _buildFlippers() {
    for (const f of this.physics.flippers) {
      const pivot = new THREE.Group();
      pivot.position.set(f.px, 0.62, f.pz);
      this.root.add(pivot);

      // Tapered geometric trapezoid flipper blade along local +X!
      const shape = new THREE.Shape();
      shape.absarc(0, 0, f.rBase, Math.PI * 0.5, Math.PI * 1.5, false);
      shape.absarc(f.len, 0, f.rTip, -Math.PI * 0.5, Math.PI * 0.5, false);
      shape.closePath();

      const bladeGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.92, bevelEnabled: false });
      bladeGeo.rotateX(Math.PI / 2); // Shape XY -> XZ, extruded downward from 0 to -0.92
      bladeGeo.translate(0, 0.46, 0);

      const blade = createComicMesh(
        bladeGeo,
        {
          color: f.side < 0 ? PALETTE.crimson : PALETTE.crimson,
          halftoneScale: 4.8,
          halftoneStrength: 0.55,
          specularStrength: 0.55,
        },
        { thickness: 0.085, boilAmp: 0.034 }
      );
      pivot.add(blade);

      // Crisp yellow geometric pivot hub cap
      const hub = createComicMesh(
        new THREE.CylinderGeometry(0.38, 0.42, 1.08, 8),
        { color: PALETTE.yellow, halftoneScale: 5.0, halftoneStrength: 0.4 },
        { thickness: 0.055, boilAmp: 0.025 }
      );
      pivot.add(hub);

      // Accent stripe on top of flipper
      const stripe = createComicMesh(
        new THREE.BoxGeometry(f.len * 0.72, 0.12, 0.24),
        { color: PALETTE.paper, halftoneScale: 5.0, halftoneStrength: 0.2 },
        { thickness: 0.035, boilAmp: 0.02 }
      );
      stripe.position.set(f.len * 0.48, 0.5, 0);
      pivot.add(stripe);

      this.flipperViews.push({ data: f, pivot, blade });
    }
  }

  _buildPlunger() {
    this.plungerGroup = new THREE.Group();
    this.plungerGroup.position.set(TABLE.shooterCenterX, 0.62, TABLE.plungerRestZ);
    this.root.add(this.plungerGroup);

    // Flat octagonal striker plate
    const head = createComicMesh(
      new THREE.CylinderGeometry(0.58, 0.58, 0.34, 8),
      { color: PALETTE.crimson, halftoneScale: 5.0, halftoneStrength: 0.5 },
      { thickness: 0.065, boilAmp: 0.03 }
    );
    head.rotation.x = Math.PI / 2;
    head.position.z = 0.18;
    this.plungerGroup.add(head);

    // Geometric rod
    const rod = createComicMesh(
      new THREE.CylinderGeometry(0.16, 0.16, 2.2, 6),
      { color: PALETTE.paper, halftoneScale: 5.5, halftoneStrength: 0.4 },
      { thickness: 0.05, boilAmp: 0.02 }
    );
    rod.rotation.x = Math.PI / 2;
    rod.position.z = 1.35;
    this.plungerGroup.add(rod);

    // Stacked geometric spring coils that visibly squash when charging!
    this.plungerCoils = [];
    for (let i = 0; i < 6; i++) {
      const coil = createComicMesh(
        new THREE.TorusGeometry(0.36, 0.08, 6, 8),
        { color: i % 2 === 0 ? PALETTE.yellow : PALETTE.cyan, halftoneScale: 5.0, halftoneStrength: 0.35 },
        { thickness: 0.04, boilAmp: 0.02 }
      );
      coil.position.set(TABLE.shooterCenterX, 0.62, TABLE.plungerRestZ + 0.45 + i * 0.25);
      this.root.add(coil);
      this.plungerCoils.push(coil);
    }
  }

  _buildBallSaveIndicator() {
    // Crisp pulsing geometric diamond between the flippers indicating BALL SAVE shield
    this.ballSaveMesh = createComicMesh(
      new THREE.OctahedronGeometry(0.52, 0),
      { color: PALETTE.cyan, halftoneScale: 5.0, halftoneStrength: 0.35, emissiveBoost: 0.25 },
      { thickness: 0.065, boilAmp: 0.04 }
    );
    this.ballSaveMesh.scale.set(1.2, 0.22, 1.2);
    this.ballSaveMesh.position.set(0, 0.14, 16.5);
    this.root.add(this.ballSaveMesh);
  }

  addBallMesh(ball) {
    // Chrome-comic geometric pinball (high-contrast cel + hard white shine + thick boiling ink outline!)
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
      { thickness: 0.085, boilAmp: 0.036 }
    );
    mesh.position.set(ball.x, ball.y, ball.z);
    this.root.add(mesh);

    // Subtle crisp dark ink contact shadow disc under the ball on the playfield!
    const shadowGeo = new THREE.CircleGeometry(BALL_R * 0.95, 12);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({ color: PALETTE.ink, transparent: true, opacity: 0.36 });
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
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
    // Clear stale meshes and ensure every active ball has a mesh
    const activeIds = new Set(this.physics.balls.map((b) => b.id));
    for (const [id, entry] of this.ballMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.root.remove(entry.mesh);
        this.root.remove(entry.shadow);
        this.ballMeshes.delete(id);
      }
    }
    for (const b of this.physics.balls) {
      if (!this.ballMeshes.has(b.id)) {
        this.addBallMesh(b);
      }
    }
  }

  update(dt, time) {
    // 1. Floating peripheral comic prisms
    for (const acc of this.floatingAccents) {
      acc.rotation.x += dt * 0.35;
      acc.rotation.y += dt * 0.48;
      acc.position.y = acc.userData.baseY + Math.sin(time * 1.6 + acc.userData.phase) * 0.45;
    }

    // 2. Sync Pinballs + rolling rotation + contact shadow scaling with elevation!
    for (const b of this.physics.balls) {
      let entry = this.ballMeshes.get(b.id);
      if (!entry) {
        this.addBallMesh(b);
        entry = this.ballMeshes.get(b.id);
      }
      entry.mesh.position.set(b.x, b.y, b.z);
      // Roll visually with velocity
      entry.mesh.rotation.x += (b.vz / BALL_R) * dt;
      entry.mesh.rotation.z -= (b.vx / BALL_R) * dt;

      // Ground contact shadow shrinks slightly as ball climbs the elevated 3D ramp
      const heightRatio = Math.max(0.35, 1.0 - (b.y - BALL_R) * 0.16);
      entry.shadow.position.set(b.x, 0.03, b.z);
      entry.shadow.scale.setScalar(heightRatio);
    }

    // 3. Sync Pop Bumpers (squash/recoil + flash + floating spinning crystal!)
    for (const bv of this.bumperViews) {
      const { data, cap, body, topper } = bv;
      const r = data.recoil;
      cap.position.y = 1.28 - r * 0.28;
      const popScale = 1.0 + r * 0.22;
      cap.scale.set(popScale, 1.0 - r * 0.18, popScale);
      body.scale.set(1.0 + r * 0.14, 1.0, 1.0 + r * 0.14);

      cap.userData.comicMat.uniforms.uFlash.value = data.flash;
      cap.userData.outlineMat.uniforms.uFlash.value = data.flash;
      body.userData.comicMat.uniforms.uFlash.value = data.flash * 0.7;

      topper.rotation.y += dt * (2.2 + r * 14.0);
      topper.rotation.x += dt * (1.2 + r * 8.0);
      topper.position.y = 2.12 + Math.sin(time * 4.0 + data.id * 2.0) * 0.12 + r * 0.55;
      topper.userData.comicMat.uniforms.uFlash.value = data.flash;
    }

    // 4. Sync Slingshots
    for (const sv of this.slingshotViews) {
      const fl = sv.data.flash;
      sv.mesh.userData.comicMat.uniforms.uFlash.value = fl;
      sv.mesh.userData.outlineMat.uniforms.uFlash.value = fl;
      sv.kickerBar.userData.comicMat.uniforms.uFlash.value = fl;
      sv.kickerBar.scale.set(1, 1 + fl * 0.5, 1 + fl * 0.6);
    }

    // 5. Sync Drop Targets
    for (const dv of this.dropTargetViews) {
      const d = dv.data;
      dv.mesh.position.y = 0.66 - d.dropAnim * 0.62;
      dv.mesh.userData.comicMat.uniforms.uFlash.value = d.flash;
      dv.mesh.userData.outlineMat.uniforms.uFlash.value = d.flash;
      dv.ind.userData.comicMat.uniforms.uFlash.value = d.down ? 0.55 : 0.0;
    }

    // 6. Sync Upper Rollovers
    for (const rv of this.rolloverViews) {
      const r = rv.data;
      rv.pad.userData.comicMat.uniforms.uFlash.value = r.lit ? 0.45 + r.flash * 0.55 : r.flash;
      rv.pip.position.y = r.lit ? 0.85 + Math.sin(time * 7.0 + r.id) * 0.1 : 0.35;
      rv.pip.rotation.y += dt * (r.lit ? 5.0 : 1.2);
      const s = r.lit ? 1.28 : 0.72;
      rv.pip.scale.setScalar(s);
      rv.pip.userData.comicMat.uniforms.uFlash.value = r.lit ? 0.4 + r.flash * 0.6 : 0.0;
    }

    // 7. Sync Ramp Track Flash
    for (const rm of this.rampTrackMeshes) {
      rm.userData.comicMat.uniforms.uFlash.value = this.physics.rampFlash * 0.85;
    }

    // 8. Sync Flippers (Three.js rotation.y = -physics.angle because +Z is down!)
    for (const fv of this.flipperViews) {
      fv.pivot.rotation.y = -fv.data.angle;
      fv.blade.userData.comicMat.uniforms.uFlash.value = fv.data.flash * 0.8;
      fv.blade.userData.outlineMat.uniforms.uFlash.value = fv.data.flash;
    }

    // 9. Sync Plunger Spring Compression
    const charge = this.physics.plungerCharge;
    const headZ = TABLE.plungerRestZ + charge * 1.45;
    this.plungerGroup.position.z = headZ;
    const backZ = 18.75;
    for (let i = 0; i < this.plungerCoils.length; i++) {
      const t = (i + 0.5) / this.plungerCoils.length;
      this.plungerCoils[i].position.z = headZ + 0.32 + t * (backZ - (headZ + 0.32));
    }

    // 10. Ball Save Diamond Pulse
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
