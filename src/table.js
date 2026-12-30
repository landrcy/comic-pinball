import * as THREE from 'three';
import {
  PALETTE,
  createComicMaterial,
  createComicMesh,
  createPlayfieldTexture,
} from './shaders.js';
import { BALL_R, TABLE } from './physics.js';

/**
 * Cohesive, Uncluttered Classic Arcade Williams Fan-Layout Table in Pure-Geometric Pop-Art CMYK Comic Style.
 * Visual Hierarchy:
 *  - Calm architectural walls/guides/cabinet (Comic Paper + Deep Slate/Steel + Black Ink)
 *  - 3 Matching Jet Bumpers (Crimson caps + White skirts + Yellow rings)
 *  - 2 Matching Twin Wireform Ramps (Cyan rails + Yellow entry arches)
 *  - Matching Target Banks (Center 3-Drop Bank + Twin Side 3-Standup Banks in bold Yellow)
 *  - Twin Matching Lower Slingshots (Magenta) & Dual Flippers (Crimson)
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
    this.rampGroups = [];

    this._buildBackdrop();
    this._buildPlayfieldAndCabinet();
    this._buildWallsAndPosts();
    this._buildBumpers();
    this._buildSlingshots();
    this._buildDropTargets();
    this._buildStandupTargets();
    this._buildRollovers();
    this._buildTwinRamps();
    this._buildFlippers();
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
      bctx.fillStyle = i % 2 === 0 ? 'rgba(0, 212, 255, 0.08)' : 'rgba(255, 0, 110, 0.045)';
      bctx.fill();
    }
    bctx.restore();

    const step = 22;
    for (let y = 0; y < 1024; y += step) {
      const shift = ((y / step) % 2) * (step * 0.5);
      for (let x = 0; x < 1024; x += step) {
        const d = Math.hypot(x + shift - 512, y - 512) / 512;
        if (d > 0.25) {
          const r = Math.min(5.0, (d - 0.25) * 6.2);
          bctx.fillStyle = (x + y) % 44 === 0 ? 'rgba(255, 230, 0, 0.12)' : 'rgba(0, 212, 255, 0.14)';
          bctx.beginPath();
          bctx.arc(x + shift, y, r, 0, Math.PI * 2);
          bctx.fill();
        }
      }
    }

    const bgTex = new THREE.CanvasTexture(bgCanvas);
    bgTex.colorSpace = THREE.SRGBColorSpace;
    const bgGeo = new THREE.PlaneGeometry(170, 170);
    bgGeo.rotateX(-Math.PI / 2);
    const bg = new THREE.Mesh(bgGeo, new THREE.MeshBasicMaterial({ map: bgTex }));
    bg.position.set(1.0, -3.5, -1.5);
    this.scene.add(bg);
  }

  _buildPlayfieldAndCabinet() {
    // Playfield slab: X in [-12.0, +14.0] (w=26.0, cx=+1.0), Z in [-25.5, +22.5] (len=48.0, cz=-1.5)
    const pfTex = createPlayfieldTexture();
    const pfGeo = new THREE.BoxGeometry(26.0, 0.85, 48.0);
    const pfMat = createComicMaterial({
      color: 0xffffff,
      map: pfTex,
      halftoneScale: 5.5,
      halftoneStrength: 0.12,
      rimStrength: 0.0,
      specularStrength: 0.05,
    });
    const playfield = new THREE.Mesh(pfGeo, pfMat);
    playfield.position.set(1.0, -0.425, -1.5);
    this.root.add(playfield);

    // Classic Arcade Cabinet Frame (cohesive deep slate + crisp comic steel rails + yellow corner caps)
    const cabDepth = 2.6;
    const frameParts = [
      { x: -12.15, y: 0.15, z: -1.5, w: 1.4, h: cabDepth, d: 49.2, col: PALETTE.slate },
      { x: 14.15, y: 0.15, z: -1.5, w: 1.4, h: cabDepth, d: 49.2, col: PALETTE.slate },
      { x: 1.0, y: 0.25, z: -25.65, w: 27.7, h: cabDepth + 0.3, d: 1.5, col: PALETTE.crimson },
      { x: 1.0, y: 0.0, z: 22.5, w: 27.7, h: cabDepth - 0.3, d: 1.4, col: PALETTE.slate },
    ];
    for (const fp of frameParts) {
      const m = createComicMesh(
        new THREE.BoxGeometry(fp.w, fp.h, fp.d),
        { color: fp.col, halftoneScale: 5.8, halftoneStrength: 0.52 },
        { thickness: 0.11, boilAmp: 0.04 }
      );
      m.position.set(fp.x, fp.y, fp.z);
      this.root.add(m);
    }

    // Crisp matching Cyan/Yellow top/bottom cabinet trim rails
    const leftTrim = createComicMesh(
      new THREE.BoxGeometry(0.45, 0.35, 48.0),
      { color: PALETTE.cyan, halftoneScale: 5.5, halftoneStrength: 0.35 },
      { thickness: 0.06, boilAmp: 0.03 }
    );
    leftTrim.position.set(-12.15, 1.55, -1.5);
    const rightTrim = createComicMesh(
      new THREE.BoxGeometry(0.45, 0.35, 48.0),
      { color: PALETTE.cyan, halftoneScale: 5.5, halftoneStrength: 0.35 },
      { thickness: 0.06, boilAmp: 0.03 }
    );
    rightTrim.position.set(14.15, 1.55, -1.5);
    this.root.add(leftTrim, rightTrim);

    // Corner blocks
    const corners = [
      [-12.15, -25.65, PALETTE.yellow],
      [14.15, -25.65, PALETTE.yellow],
      [-12.15, 22.5, PALETTE.crimson],
      [14.15, 22.5, PALETTE.crimson],
    ];
    for (const [cx, cz, col] of corners) {
      const cap = createComicMesh(
        new THREE.BoxGeometry(1.95, 3.1, 1.95),
        { color: col, halftoneScale: 5.2, halftoneStrength: 0.48 },
        { thickness: 0.11, boilAmp: 0.04 }
      );
      cap.position.set(cx, 0.25, cz);
      this.root.add(cap);
    }

    // Classic Arcade Lower Apron Wedges
    const addApronWedge = (x1, z1, x2, z2, outerX) => {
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
        { color: PALETTE.slate, halftoneScale: 5.4, halftoneStrength: 0.45 },
        { thickness: 0.09, boilAmp: 0.035 }
      );
      m.position.y = 0.02;
      this.root.add(m);
    };
    addApronWedge(-11.0, 17.0, -2.7, 21.4, -11.4, PALETTE.slate);
    addApronWedge(11.0, 17.0, 2.7, 21.4, 11.0, PALETTE.slate);
  }

  _buildWallsAndPosts() {
    // Cohesive architectural steel-white comic guide rails so hero targets pop!
    const addBar = (x1, z1, x2, z2, h = 1.25, thick = 0.34, color = PALETTE.metal) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const m = createComicMesh(
        new THREE.BoxGeometry(len + thick * 0.4, h, thick),
        { color, halftoneScale: 5.5, halftoneStrength: 0.45 },
        { thickness: 0.08, boilAmp: 0.03 }
      );
      m.position.set((x1 + x2) * 0.5, h * 0.5, (z1 + z2) * 0.5);
      m.rotation.y = -Math.atan2(dz, dx);
      this.root.add(m);
      return m;
    };

    // 1. Classic Top Arch (clean cohesive steel-white + crimson accent rhythm)
    const segs = 26;
    let prevX = TABLE.topArchCx + TABLE.topArchRx;
    let prevZ = TABLE.topArchZ;
    for (let i = 1; i <= segs; i++) {
      const t = (i / segs) * Math.PI;
      const nx = TABLE.topArchCx + TABLE.topArchRx * Math.cos(t);
      const nz = TABLE.topArchZ - TABLE.topArchRz * Math.sin(t);
      addBar(prevX, prevZ, nx, nz, 1.5, 0.44, i % 2 === 0 ? PALETTE.metal : PALETTE.paper);
      prevX = nx; prevZ = nz;
    }

    // 2. Shooter Divider & Inner Playfield Liners
    addBar(11.2, -14.0, 11.2, 21.2, 1.35, 0.36, PALETTE.metal);
    addBar(TABLE.leftWallX - 0.16, -14.0, TABLE.leftWallX - 0.16, 17.0, 1.4, 0.36, PALETTE.metal);
    addBar(TABLE.shooterRightX + 0.16, -14.0, TABLE.shooterRightX + 0.16, 21.2, 1.4, 0.36, PALETTE.metal);

    // One-Way Shooter Gate
    const gate = createComicMesh(
      new THREE.BoxGeometry(0.16, 0.65, 5.8),
      { color: PALETTE.cyan, halftoneScale: 5.0, halftoneStrength: 0.35, emissiveBoost: 0.15 },
      { thickness: 0.05, boilAmp: 0.03 }
    );
    gate.position.set(11.0, 0.55, -17.1);
    this.root.add(gate);

    // 3. Upper 3 Rollover Lane Dividers (4 matching clean white fins)
    for (const dx of [-4.2, -1.4, 1.4, 4.2]) {
      addBar(dx, -22.2, dx, -19.4, 1.1, 0.34, PALETTE.paper);
    }

    // 4. Upper Fan Lane Separator Fins (clean matching metallic guides)
    addBar(-3.65, -6.8, -4.4, -10.2, 1.15, 0.34, PALETTE.slate);
    addBar(3.65, -6.8, 4.4, -10.2, 1.15, 0.34, PALETTE.slate);
    addBar(-7.45, -6.8, -7.8, -11.4, 1.15, 0.34, PALETTE.slate);
    addBar(7.45, -6.8, 7.8, -11.4, 1.15, 0.34, PALETTE.slate);

    // 5. Classic Symmetrical Italian Bottom Inlane / Outlane Rails
    addBar(-9.1, 8.6, -9.1, 13.6, 0.95, 0.28, PALETTE.metal);
    addBar(-9.1, 13.6, -4.55, 16.8, 0.95, 0.28, PALETTE.metal);
    addBar(9.1, 8.6, 9.1, 13.6, 0.95, 0.28, PALETTE.metal);
    addBar(9.1, 13.6, 4.55, 16.8, 0.95, 0.28, PALETTE.metal);

    // 6. Matching Classic Rubber Posts (consistent white rubber body + crimson nut cap!)
    for (const p of this.physics.posts) {
      const post = createComicMesh(
        new THREE.CylinderGeometry(p.r, p.r * 1.12, 1.18, 8),
        { color: PALETTE.paper, halftoneScale: 5.0, halftoneStrength: 0.42 },
        { thickness: 0.065, boilAmp: 0.026 }
      );
      post.position.set(p.x, 0.59, p.z);
      this.root.add(post);

      const cap = createComicMesh(
        new THREE.CylinderGeometry(p.r * 0.62, p.r * 0.62, 0.22, 8),
        { color: PALETTE.crimson, halftoneScale: 5.0, halftoneStrength: 0.4 },
        { thickness: 0.04, boilAmp: 0.02 }
      );
      cap.position.set(p.x, 1.26, p.z);
      this.root.add(cap);
    }
  }

  _buildBumpers() {
    // Cohesive Matching Family: All 3 Classic Arcade Jet Bumpers share identical silhouette & palette!
    for (const bm of this.physics.bumpers) {
      const group = new THREE.Group();
      group.position.set(bm.x, 0, bm.z);
      this.root.add(group);

      const baseRing = createComicMesh(
        new THREE.CylinderGeometry(bm.r * 1.12, bm.r * 1.22, 0.22, 12),
        { color: PALETTE.yellow, halftoneScale: 5.0, halftoneStrength: 0.35 },
        { thickness: 0.065, boilAmp: 0.036 }
      );
      baseRing.position.y = 0.11;
      group.add(baseRing);

      const body = createComicMesh(
        new THREE.CylinderGeometry(bm.r * 0.92, bm.r * 0.98, 1.04, 12),
        { color: PALETTE.paper, halftoneScale: 5.2, halftoneStrength: 0.52 },
        { thickness: 0.09, boilAmp: 0.04 }
      );
      body.position.y = 0.64;
      group.add(body);

      const cap = createComicMesh(
        new THREE.CylinderGeometry(bm.r * 1.08, bm.r * 0.98, 0.46, 10),
        { color: PALETTE.crimson, halftoneScale: 4.8, halftoneStrength: 0.58, specularStrength: 0.68 },
        { thickness: 0.10, boilAmp: 0.048 }
      );
      cap.position.y = 1.28;
      group.add(cap);

      const topper = createComicMesh(
        new THREE.OctahedronGeometry(0.50, 0),
        { color: PALETTE.yellow, halftoneScale: 5.0, halftoneStrength: 0.45 },
        { thickness: 0.07, boilAmp: 0.04 }
      );
      topper.position.y = 2.02;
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
        { color: PALETTE.magenta, halftoneScale: 5.2, halftoneStrength: 0.55, specularStrength: 0.5 },
        { thickness: 0.09, boilAmp: 0.036 }
      );
      mesh.position.y = 0.05;
      this.root.add(mesh);

      const dx = sl.c.x - sl.a.x;
      const dz = sl.c.z - sl.a.z;
      const len = Math.hypot(dx, dz);
      const kickerBar = createComicMesh(
        new THREE.BoxGeometry(len * 0.86, 0.42, 0.24),
        { color: PALETTE.yellow, halftoneScale: 5.0, halftoneStrength: 0.4, emissiveBoost: 0.1 },
        { thickness: 0.06, boilAmp: 0.034 }
      );
      kickerBar.position.set((sl.a.x + sl.c.x) * 0.5, 0.65, (sl.a.z + sl.c.z) * 0.5);
      kickerBar.rotation.y = -Math.atan2(dz, dx);
      this.root.add(kickerBar);

      this.slingshotViews.push({ data: sl, mesh, kickerBar });
    }
  }

  _buildDropTargets() {
    // Center 3-Drop-Target Bank (matching bold Yellow arcade drop prisms!)
    for (const d of this.physics.dropTargets) {
      const mesh = createComicMesh(
        new THREE.BoxGeometry(0.46, 1.32, d.halfLen * 1.9),
        { color: PALETTE.yellow, halftoneScale: 5.0, halftoneStrength: 0.52 },
        { thickness: 0.08, boilAmp: 0.036 }
      );
      mesh.position.set(d.x, 0.68, d.z);
      mesh.rotation.y = d.angle;
      this.root.add(mesh);

      const ind = createComicMesh(
        new THREE.BoxGeometry(1.15, 0.10, 0.42),
        { color: PALETTE.crimson, halftoneScale: 5.0, halftoneStrength: 0.35 },
        { thickness: 0.04, boilAmp: 0.02 }
      );
      ind.position.set(d.x, 0.06, d.z + 1.05);
      this.root.add(ind);

      this.dropTargetViews.push({ data: d, mesh, ind });
    }
  }

  _buildStandupTargets() {
    // Twin Side 3-Standup Target Banks (matching Yellow arcade standup prisms!)
    for (const st of this.physics.standupTargets) {
      const mesh = createComicMesh(
        new THREE.BoxGeometry(0.48, 1.25, st.halfLen * 1.85),
        { color: PALETTE.yellow, halftoneScale: 5.0, halftoneStrength: 0.5 },
        { thickness: 0.075, boilAmp: 0.034 }
      );
      mesh.position.set(st.x, 0.64, st.z);
      mesh.rotation.y = st.angle;
      this.root.add(mesh);

      const ind = createComicMesh(
        new THREE.CylinderGeometry(0.32, 0.36, 0.10, 6),
        { color: PALETTE.cyan, halftoneScale: 5.0, halftoneStrength: 0.35 },
        { thickness: 0.04, boilAmp: 0.02 }
      );
      ind.position.set(st.x + (st.bank === 'left' ? 0.95 : -0.95), 0.06, st.z);
      this.root.add(ind);

      this.standupViews.push({ data: st, mesh, ind });
    }
  }

  _buildRollovers() {
    for (const r of this.physics.rollovers) {
      const pad = createComicMesh(
        new THREE.CylinderGeometry(0.58, 0.62, 0.12, 8),
        { color: PALETTE.paper, halftoneScale: 5.0, halftoneStrength: 0.3 },
        { thickness: 0.05, boilAmp: 0.025 }
      );
      pad.position.set(r.x, 0.07, r.z);
      this.root.add(pad);

      const pip = createComicMesh(
        new THREE.OctahedronGeometry(0.34, 0),
        { color: r.color, halftoneScale: 5.0, halftoneStrength: 0.35 },
        { thickness: 0.05, boilAmp: 0.03 }
      );
      pip.position.set(r.x, 0.46, r.z);
      this.root.add(pip);

      this.rolloverViews.push({ data: r, pad, pip });
    }
  }

  _buildTwinRamps() {
    // Both Twin Habitrail Ramps share identical sleek Cyan Wireform Rail + Yellow Entry Arch styling!
    const up = new THREE.Vector3(0, 1, 0);
    const railOffset = 0.72;

    for (const rc of this.physics.rampCurves) {
      const meshes = [];
      const steps = 38;
      const pts = rc.curve.getPoints(steps);
      const leftPts = [];
      const rightPts = [];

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
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(leftPts), 48, 0.14, 6, false),
        { color: PALETTE.cyan, halftoneScale: 5.5, halftoneStrength: 0.45 },
        { thickness: 0.055, boilAmp: 0.026 }
      );
      const railR = createComicMesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rightPts), 48, 0.14, 6, false),
        { color: PALETTE.cyan, halftoneScale: 5.5, halftoneStrength: 0.45 },
        { thickness: 0.055, boilAmp: 0.026 }
      );
      this.root.add(railL, railR);
      meshes.push(railL, railR);

      // Matching cross-ties & clean dark-ink support pillars
      for (let i = 2; i < steps - 1; i += 4) {
        const mid = new THREE.Vector3().addVectors(leftPts[i], rightPts[i]).multiplyScalar(0.5);
        const tie = createComicMesh(
          new THREE.BoxGeometry(railOffset * 2.1, 0.13, 0.26),
          { color: PALETTE.paper, halftoneScale: 5.5, halftoneStrength: 0.35 },
          { thickness: 0.045, boilAmp: 0.02 }
        );
        tie.position.copy(mid).add(new THREE.Vector3(0, -0.18, 0));
        tie.lookAt(pts[Math.min(i + 1, steps)].x, tie.position.y, pts[Math.min(i + 1, steps)].z);
        this.root.add(tie);
        meshes.push(tie);

        if (i % 8 === 6 && mid.y > 1.2) {
          const pillarH = mid.y - 0.18;
          const pillar = createComicMesh(
            new THREE.CylinderGeometry(0.15, 0.20, pillarH, 6),
            { color: PALETTE.slate },
            { thickness: 0.04, boilAmp: 0.02 }
          );
          pillar.position.set(mid.x, pillarH * 0.5, mid.z);
          this.root.add(pillar);
        }
      }

      // Twin Matching Entry Arch Gate (clearly frames Left Ramp & Right Ramp!)
      const gateCenterX = (rc.entryXMin + rc.entryXMax) * 0.5;
      const gateW = rc.entryXMax - rc.entryXMin;
      const gateGroup = new THREE.Group();
      gateGroup.position.set(gateCenterX, 0, rc.entryZ);
      this.root.add(gateGroup);

      const postGeo = new THREE.BoxGeometry(0.36, 2.3, 0.36);
      const pL = createComicMesh(postGeo, { color: PALETTE.slate }, { thickness: 0.06, boilAmp: 0.028 });
      pL.position.set(-gateW * 0.56, 1.15, 0);
      const pR = createComicMesh(postGeo, { color: PALETTE.slate }, { thickness: 0.06, boilAmp: 0.028 });
      pR.position.set(gateW * 0.56, 1.15, 0);
      const lintel = createComicMesh(
        new THREE.BoxGeometry(gateW * 1.28, 0.50, 0.46),
        { color: PALETTE.cyan, halftoneScale: 4.8, halftoneStrength: 0.45 },
        { thickness: 0.08, boilAmp: 0.036 }
      );
      lintel.position.set(0, 2.42, 0);
      gateGroup.add(pL, pR, lintel);
      meshes.push(lintel);

      this.rampGroups.push({ data: rc, meshes });
    }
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

      const bladeGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.94, bevelEnabled: false });
      bladeGeo.rotateX(Math.PI / 2);
      bladeGeo.translate(0, 0.47, 0);

      const blade = createComicMesh(
        bladeGeo,
        { color: PALETTE.crimson, halftoneScale: 4.8, halftoneStrength: 0.55, specularStrength: 0.55 },
        { thickness: 0.09, boilAmp: 0.036 }
      );
      pivot.add(blade);

      const hub = createComicMesh(
        new THREE.CylinderGeometry(f.rBase * 0.66, f.rBase * 0.72, 1.10, 8),
        { color: PALETTE.yellow, halftoneScale: 5.0, halftoneStrength: 0.4 },
        { thickness: 0.055, boilAmp: 0.025 }
      );
      pivot.add(hub);

      const stripe = createComicMesh(
        new THREE.BoxGeometry(f.len * 0.72, 0.12, 0.24),
        { color: PALETTE.paper, halftoneScale: 5.0, halftoneStrength: 0.2 },
        { thickness: 0.035, boilAmp: 0.02 }
      );
      stripe.position.set(f.len * 0.48, 0.50, 0);
      pivot.add(stripe);

      this.flipperViews.push({ data: f, pivot, blade });
    }
  }

  _buildPlunger() {
    this.plungerGroup = new THREE.Group();
    this.plungerGroup.position.set(TABLE.shooterCenterX, 0.62, TABLE.plungerRestZ);
    this.root.add(this.plungerGroup);

    const head = createComicMesh(
      new THREE.CylinderGeometry(0.60, 0.60, 0.36, 8),
      { color: PALETTE.crimson, halftoneScale: 5.0, halftoneStrength: 0.5 },
      { thickness: 0.065, boilAmp: 0.03 }
    );
    head.rotation.x = Math.PI / 2;
    head.position.z = 0.20;
    this.plungerGroup.add(head);

    const rod = createComicMesh(
      new THREE.CylinderGeometry(0.17, 0.17, 2.2, 6),
      { color: PALETTE.paper, halftoneScale: 5.5, halftoneStrength: 0.4 },
      { thickness: 0.05, boilAmp: 0.02 }
    );
    rod.rotation.x = Math.PI / 2;
    rod.position.z = 1.35;
    this.plungerGroup.add(rod);

    this.plungerCoils = [];
    for (let i = 0; i < 6; i++) {
      const coil = createComicMesh(
        new THREE.TorusGeometry(0.36, 0.08, 6, 8),
        { color: i % 2 === 0 ? PALETTE.yellow : PALETTE.cyan, halftoneScale: 5.0, halftoneStrength: 0.35 },
        { thickness: 0.04, boilAmp: 0.02 }
      );
      coil.position.set(TABLE.shooterCenterX, 0.62, TABLE.plungerRestZ + 0.45 + i * 0.24);
      this.root.add(coil);
      this.plungerCoils.push(coil);
    }
  }

  _buildBallSaveIndicator() {
    this.ballSaveMesh = createComicMesh(
      new THREE.OctahedronGeometry(0.58, 0),
      { color: PALETTE.cyan, halftoneScale: 5.0, halftoneStrength: 0.35, emissiveBoost: 0.25 },
      { thickness: 0.065, boilAmp: 0.04 }
    );
    this.ballSaveMesh.scale.set(1.25, 0.22, 1.25);
    this.ballSaveMesh.position.set(0, 0.14, 18.8);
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
        specularStrength: 0.94,
      },
      { thickness: 0.09, boilAmp: 0.038 }
    );
    mesh.position.set(ball.x, ball.y, ball.z);
    this.root.add(mesh);

    const shadowGeo = new THREE.CircleGeometry(BALL_R * 0.95, 12);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadow = new THREE.Mesh(
      shadowGeo,
      new THREE.MeshBasicMaterial({ color: PALETTE.ink, transparent: true, opacity: 0.35 })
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

    for (const bv of this.bumperViews) {
      const { data, cap, body, topper } = bv;
      const r = data.recoil;
      cap.position.y = 1.28 - r * 0.28;
      const popScale = 1.0 + r * 0.24;
      cap.scale.set(popScale, 1.0 - r * 0.18, popScale);
      body.scale.set(1.0 + r * 0.14, 1.0, 1.0 + r * 0.14);
      cap.userData.comicMat.uniforms.uFlash.value = data.flash;
      cap.userData.outlineMat.uniforms.uFlash.value = data.flash;
      body.userData.comicMat.uniforms.uFlash.value = data.flash * 0.7;
      topper.rotation.y += dt * (2.2 + r * 14.0);
      topper.position.y = 2.02 + Math.sin(time * 4.0 + data.id * 2.0) * 0.10 + r * 0.52;
      topper.userData.comicMat.uniforms.uFlash.value = data.flash;
    }

    for (const sv of this.slingshotViews) {
      const fl = sv.data.flash;
      sv.mesh.userData.comicMat.uniforms.uFlash.value = fl;
      sv.mesh.userData.outlineMat.uniforms.uFlash.value = fl;
      sv.kickerBar.userData.comicMat.uniforms.uFlash.value = fl;
      sv.kickerBar.scale.set(1, 1 + fl * 0.5, 1 + fl * 0.6);
    }

    for (const dv of this.dropTargetViews) {
      const d = dv.data;
      dv.mesh.position.y = 0.68 - d.dropAnim * 0.64;
      dv.mesh.userData.comicMat.uniforms.uFlash.value = d.flash;
      dv.mesh.userData.outlineMat.uniforms.uFlash.value = d.flash;
      dv.ind.userData.comicMat.uniforms.uFlash.value = d.down ? 0.65 : 0.0;
    }

    for (const stv of this.standupViews) {
      const st = stv.data;
      stv.mesh.userData.comicMat.uniforms.uFlash.value = st.lit ? 0.45 + st.flash * 0.55 : st.flash;
      stv.ind.userData.comicMat.uniforms.uFlash.value = st.lit ? 0.75 : 0.0;
    }

    for (const rv of this.rolloverViews) {
      const r = rv.data;
      rv.pad.userData.comicMat.uniforms.uFlash.value = r.lit ? 0.45 + r.flash * 0.55 : r.flash;
      rv.pip.position.y = r.lit ? 0.86 + Math.sin(time * 7.0 + r.id) * 0.1 : 0.38;
      rv.pip.rotation.y += dt * (r.lit ? 5.0 : 1.2);
      rv.pip.scale.setScalar(r.lit ? 1.25 : 0.72);
      rv.pip.userData.comicMat.uniforms.uFlash.value = r.lit ? 0.4 + r.flash * 0.6 : 0.0;
    }

    for (const rg of this.rampGroups) {
      for (const m of rg.meshes) {
        m.userData.comicMat.uniforms.uFlash.value = rg.data.flash * 0.85;
      }
    }

    for (const fv of this.flipperViews) {
      fv.pivot.rotation.y = -fv.data.angle;
      fv.blade.userData.comicMat.uniforms.uFlash.value = fv.data.flash * 0.8;
      fv.blade.userData.outlineMat.uniforms.uFlash.value = fv.data.flash;
    }

    const charge = this.physics.plungerCharge;
    const headZ = TABLE.plungerRestZ + charge * 1.5;
    this.plungerGroup.position.z = headZ;
    const backZ = 21.15;
    for (let i = 0; i < this.plungerCoils.length; i++) {
      const t = (i + 0.5) / this.plungerCoils.length;
      this.plungerCoils[i].position.z = headZ + 0.34 + t * (backZ - (headZ + 0.34));
    }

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
