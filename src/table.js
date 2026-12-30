import * as THREE from 'three';
import {
  PALETTE,
  createComicMaterial,
  createComicMesh,
  createPlayfieldTexture,
  createUpperDeckTexture,
} from './shaders.js';
import { BALL_R, TABLE } from './physics.js';

const _Z_AXIS = new THREE.Vector3(0, 0, 1);
const _UP_AXIS = new THREE.Vector3(0, 1, 0);
const _tmpVelDir = new THREE.Vector3();
const _tmpCurDir = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();

function createCaptiveBadgeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#FFE600';
  ctx.fillRect(0, 0, 256, 256);

  // Diagonal comic accent stripes
  ctx.fillStyle = 'rgba(255, 0, 110, 0.20)';
  for (let i = -256; i < 512; i += 44) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 18, 0);
    ctx.lineTo(i - 102, 256);
    ctx.lineTo(i - 120, 256);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = '#0D0D14';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, 238, 238);

  ctx.fillStyle = '#0D0D14';
  ctx.font = '900 124px "Arial Black", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('×2', 132, 138);
  ctx.fillStyle = '#FF006E';
  ctx.fillText('×2', 126, 132);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Dynamic Multi-Map Pop-Art CMYK Comic Pinball Table Renderer.
 * Supports Classic, Double Decker (translucent upper glass playfield + drop-through vortex),
 * and Giant Mega-Board layouts, new 3D toys (spinners, captive balls, magnet saucers, kickbacks),
 * and volume-preserving velocity squash-and-stretch on every pinball!
 */
export class PinballTableView {
  constructor(scene, physics) {
    this.scene = scene;
    this.physics = physics;

    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.backdrop = null;
    this._buildBackdrop();

    this.ballMeshes = new Map();
    this.bumperViews = [];
    this.slingshotViews = [];
    this.dropTargetViews = [];
    this.standupViews = [];
    this.rolloverViews = [];
    this.flipperViews = [];
    this.rampGroups = [];
    this.spinnerViews = [];
    this.captiveViews = [];
    this.magnetViews = [];
    this.kickbackViews = [];
    this.upperDeckHoleRings = [];
    this.plungerCoils = [];
    this.plungerGroup = null;
    this.ballSaveMesh = null;

    this.rebuild();
  }

  _getConfig() {
    return this.physics.mapConfig || TABLE;
  }

  _deckY(deck = 0) {
    const cfg = this._getConfig();
    return deck === 1 && cfg.upperDeck ? cfg.upperDeck.y : 0;
  }

  _clearRoot() {
    const geometries = new Set();
    const materials = new Set();
    const textures = new Set();

    this.root.traverse((obj) => {
      if (obj.geometry) geometries.add(obj.geometry);
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          materials.add(mat);
          if (mat.map) textures.add(mat.map);
          if (mat.uniforms?.uMap?.value) textures.add(mat.uniforms.uMap.value);
        }
      }
    });

    this.root.clear();
    for (const tex of textures) tex.dispose?.();
    for (const mat of materials) mat.dispose?.();
    for (const geo of geometries) geo.dispose?.();

    this.ballMeshes.clear();
    this.bumperViews = [];
    this.slingshotViews = [];
    this.dropTargetViews = [];
    this.standupViews = [];
    this.rolloverViews = [];
    this.flipperViews = [];
    this.rampGroups = [];
    this.spinnerViews = [];
    this.captiveViews = [];
    this.magnetViews = [];
    this.kickbackViews = [];
    this.upperDeckHoleRings = [];
    this.plungerCoils = [];
    this.plungerGroup = null;
    this.ballSaveMesh = null;
  }

  rebuild() {
    this._clearRoot();
    const cfg = this._getConfig();

    if (this.backdrop) {
      this.backdrop.position.set(cfg.playfieldCx ?? 1.0, -3.5, cfg.playfieldCz ?? -1.5);
    }

    this._buildPlayfieldAndCabinet(cfg);
    this._buildWallsAndPosts(cfg);
    if (cfg.upperDeck) this._buildUpperDeck(cfg);
    this._buildBumpers(cfg);
    this._buildSlingshots(cfg);
    this._buildDropTargets(cfg);
    this._buildStandupTargets(cfg);
    this._buildRollovers(cfg);
    this._buildTwinRamps(cfg);
    this._buildSpinners(cfg);
    this._buildCaptiveBalls(cfg);
    this._buildMagnets(cfg);
    this._buildKickbacks(cfg);
    this._buildFlippers(cfg);
    this._buildPlunger(cfg);
    this._buildBallSaveIndicator(cfg);

    for (const ball of this.physics.balls) this.addBallMesh(ball);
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
    const bgGeo = new THREE.PlaneGeometry(250, 250);
    bgGeo.rotateX(-Math.PI / 2);
    const bg = new THREE.Mesh(bgGeo, new THREE.MeshBasicMaterial({ map: bgTex }));
    bg.position.set(1.0, -3.5, -1.5);
    this.scene.add(bg);
    this.backdrop = bg;
  }

  _buildPlayfieldAndCabinet(cfg) {
    const pfW = cfg.playfieldWidth ?? 26.0;
    const pfL = cfg.playfieldLength ?? 48.0;
    const pfCx = cfg.playfieldCx ?? 1.0;
    const pfCz = cfg.playfieldCz ?? -1.5;

    const pfTex = createPlayfieldTexture(cfg);
    const pfGeo = new THREE.BoxGeometry(pfW, 0.85, pfL);
    const pfMat = createComicMaterial({
      color: 0xffffff,
      map: pfTex,
      halftoneScale: 5.5,
      halftoneStrength: 0.12,
      rimStrength: 0.0,
      specularStrength: 0.05,
    });
    const playfield = new THREE.Mesh(pfGeo, pfMat);
    playfield.position.set(pfCx, -0.425, pfCz);
    this.root.add(playfield);

    const halfW = pfW * 0.5;
    const halfL = pfL * 0.5;
    const leftEdgeX = pfCx - halfW;
    const rightEdgeX = pfCx + halfW;
    const topEdgeZ = pfCz - halfL;
    const botEdgeZ = pfCz + halfL;

    const cabDepth = 2.6;
    const sideW = 1.4;
    const frameParts = [
      { x: leftEdgeX - 0.15, y: 0.15, z: pfCz, w: sideW, h: cabDepth, d: pfL + 1.2, col: PALETTE.slate },
      { x: rightEdgeX + 0.15, y: 0.15, z: pfCz, w: sideW, h: cabDepth, d: pfL + 1.2, col: PALETTE.slate },
      { x: pfCx, y: 0.25, z: topEdgeZ - 0.15, w: pfW + 1.7, h: cabDepth + 0.3, d: 1.5, col: PALETTE.crimson },
      { x: pfCx, y: 0.0, z: botEdgeZ, w: pfW + 1.7, h: cabDepth - 0.3, d: 1.4, col: PALETTE.slate },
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

    // Matching Cyan/Magenta/Yellow cabinet trim rails per map identity
    const trimCol = cfg.id === 'giant' ? PALETTE.magenta : PALETTE.cyan;
    const leftTrim = createComicMesh(
      new THREE.BoxGeometry(0.45, 0.35, pfL),
      { color: trimCol, halftoneScale: 5.5, halftoneStrength: 0.35 },
      { thickness: 0.06, boilAmp: 0.03 }
    );
    leftTrim.position.set(leftEdgeX - 0.15, 1.55, pfCz);
    const rightTrim = createComicMesh(
      new THREE.BoxGeometry(0.45, 0.35, pfL),
      { color: trimCol, halftoneScale: 5.5, halftoneStrength: 0.35 },
      { thickness: 0.06, boilAmp: 0.03 }
    );
    rightTrim.position.set(rightEdgeX + 0.15, 1.55, pfCz);
    this.root.add(leftTrim, rightTrim);

    // Corner blocks
    const corners = [
      [leftEdgeX - 0.15, topEdgeZ - 0.15, PALETTE.yellow],
      [rightEdgeX + 0.15, topEdgeZ - 0.15, PALETTE.yellow],
      [leftEdgeX - 0.15, botEdgeZ, PALETTE.crimson],
      [rightEdgeX + 0.15, botEdgeZ, PALETTE.crimson],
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

    // Dynamic Lower Apron Wedges anchored to exact physics bounds (apronStartZ & drainHalfW)
    const leftW = cfg.leftWallX ?? -11.0;
    const rightW = cfg.rightWallX ?? 11.0;
    const drainZ = cfg.drainZ ?? 21.8;
    const apronTopZ = cfg.apronStartZ ?? (drainZ - 4.8);
    const apronBotZ = drainZ - 0.4;
    const drainHalfGap = cfg.drainHalfW ?? (pfW > 30 ? 3.1 : 2.7);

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
    addApronWedge(leftW, apronTopZ, -drainHalfGap, apronBotZ, leftW - 0.4);
    addApronWedge(rightW, apronTopZ, drainHalfGap, apronBotZ, rightW);
  }

  _addWallBar(x1, z1, x2, z2, h = 1.25, thick = 0.34, color = PALETTE.metal, yBase = 0) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) return null;
    const m = createComicMesh(
      new THREE.BoxGeometry(len + thick * 0.35, h, thick),
      { color, halftoneScale: 5.5, halftoneStrength: 0.45 },
      { thickness: 0.075, boilAmp: 0.03 }
    );
    m.position.set((x1 + x2) * 0.5, yBase + h * 0.5, (z1 + z2) * 0.5);
    m.rotation.y = -Math.atan2(dz, dx);
    this.root.add(m);
    return m;
  }

  _buildWallsAndPosts(cfg) {
    const leftW = cfg.leftWallX ?? -11.0;
    const rightW = cfg.rightWallX ?? 11.0;
    const shooterLeft = cfg.shooterLeftX ?? 11.4;
    const shooterRight = cfg.shooterRightX ?? 13.2;
    const topArchZ = cfg.topArchZ ?? -14.0;
    const topArchCx = cfg.topArchCx ?? 1.1;
    const topArchRx = cfg.topArchRx ?? 12.1;
    const topArchRz = cfg.topArchRz ?? 10.6;
    const drainZ = cfg.drainZ ?? 21.8;
    const apronStartZ = cfg.apronStartZ ?? (drainZ - 4.8);

    // 1. Classic Top Arch (dynamic ellipse per map!)
    const segs = 26;
    let prevX = topArchCx + topArchRx;
    let prevZ = topArchZ;
    for (let i = 1; i <= segs; i++) {
      const t = (i / segs) * Math.PI;
      const nx = topArchCx + topArchRx * Math.cos(t);
      const nz = topArchZ - topArchRz * Math.sin(t);
      this._addWallBar(prevX, prevZ, nx, nz, 1.5, 0.44, i % 2 === 0 ? PALETTE.metal : PALETTE.paper);
      prevX = nx;
      prevZ = nz;
    }

    // 2. Shooter Divider & Outer Playfield Liners
    const divX = (rightW + shooterLeft) * 0.5;
    this._addWallBar(divX, topArchZ, divX, drainZ - 0.6, 1.35, 0.36, PALETTE.metal);
    this._addWallBar(leftW - 0.16, topArchZ, leftW - 0.16, apronStartZ, 1.4, 0.36, PALETTE.metal);
    this._addWallBar(shooterRight + 0.16, topArchZ, shooterRight + 0.16, drainZ - 0.6, 1.4, 0.36, PALETTE.metal);

    // Exact One-Way Shooter Gate matching physics.js
    const dxGate = (rightW - topArchCx) / topArchRx;
    const gateTopZ = topArchZ - topArchRz * Math.sqrt(Math.max(0.05, 1 - dxGate * dxGate)) - 0.1;
    const gateLen = Math.max(2.0, topArchZ - gateTopZ);
    const gate = createComicMesh(
      new THREE.BoxGeometry(0.16, 0.65, gateLen),
      { color: PALETTE.cyan, halftoneScale: 5.0, halftoneStrength: 0.35, emissiveBoost: 0.15 },
      { thickness: 0.05, boilAmp: 0.03 }
    );
    gate.position.set(rightW, 0.55, (topArchZ + gateTopZ) * 0.5);
    this.root.add(gate);

    // 3. Map-Specific Guide Walls (both Deck 0 and Deck 1!)
    const mapWalls = cfg.walls || [];
    if (mapWalls.length > 0) {
      for (const w of mapWalls) {
        const yBase = this._deckY(w.deck || 0);
        if (w.oneWayNormal) {
          const dx = w.x2 - w.x1;
          const dz = w.z2 - w.z1;
          const len = Math.hypot(dx, dz);
          if (len > 0.05) {
            const ow = createComicMesh(
              new THREE.BoxGeometry(len, w.h ?? 0.65, 0.16),
              { color: w.color ?? PALETTE.cyan, halftoneScale: 5.0, halftoneStrength: 0.35, emissiveBoost: 0.18 },
              { thickness: 0.05, boilAmp: 0.03 }
            );
            ow.position.set((w.x1 + w.x2) * 0.5, yBase + (w.h ?? 0.65) * 0.5, (w.z1 + w.z2) * 0.5);
            ow.rotation.y = -Math.atan2(dz, dx);
            this.root.add(ow);
          }
        } else {
          const col = w.color ?? (w.deck === 1 ? PALETTE.cyan : PALETTE.metal);
          const h = w.h ?? (w.deck === 1 ? 1.0 : 1.12);
          const isThinRolloverSide = w.color === PALETTE.paper && Math.abs(w.x1 - w.x2) < 0.02;
          const thick = isThinRolloverSide ? 0.16 : (w.deck === 1 ? 0.26 : 0.30);
          this._addWallBar(w.x1, w.z1, w.x2, w.z2, h, thick, col, yBase);
        }
      }
    } else {
      // Legacy fallback if mapConfig has no explicit walls list
      for (const dx of [-4.2, -1.4, 1.4, 4.2]) {
        this._addWallBar(dx, -22.2, dx, -19.4, 1.1, 0.34, PALETTE.paper);
      }
      this._addWallBar(-3.65, -6.8, -4.4, -10.2, 1.15, 0.34, PALETTE.slate);
      this._addWallBar(3.65, -6.8, 4.4, -10.2, 1.15, 0.34, PALETTE.slate);
      this._addWallBar(-7.45, -6.8, -7.8, -11.4, 1.15, 0.34, PALETTE.slate);
      this._addWallBar(7.45, -6.8, 7.8, -11.4, 1.15, 0.34, PALETTE.slate);
      this._addWallBar(-9.1, 8.6, -9.1, 13.6, 0.95, 0.28, PALETTE.metal);
      this._addWallBar(-9.1, 13.6, -4.55, 16.8, 0.95, 0.28, PALETTE.metal);
      this._addWallBar(9.1, 8.6, 9.1, 13.6, 0.95, 0.28, PALETTE.metal);
      this._addWallBar(9.1, 13.6, 4.55, 16.8, 0.95, 0.28, PALETTE.metal);
    }

    // 4. Matching Classic Rubber Posts (Deck 0 & Deck 1!)
    for (const p of this.physics.posts || []) {
      const yOff = this._deckY(p.deck || 0);
      const isUpper = p.deck === 1;
      const post = createComicMesh(
        new THREE.CylinderGeometry(p.r, p.r * 1.12, isUpper ? 0.96 : 1.18, 8),
        { color: PALETTE.paper, halftoneScale: 5.0, halftoneStrength: 0.42 },
        { thickness: 0.065, boilAmp: 0.026 }
      );
      post.position.set(p.x, yOff + (isUpper ? 0.48 : 0.59), p.z);
      this.root.add(post);

      const cap = createComicMesh(
        new THREE.CylinderGeometry(p.r * 0.62, p.r * 0.62, 0.22, 8),
        { color: isUpper ? PALETTE.cyan : PALETTE.crimson, halftoneScale: 5.0, halftoneStrength: 0.4 },
        { thickness: 0.04, boilAmp: 0.02 }
      );
      cap.position.set(p.x, yOff + (isUpper ? 1.04 : 1.26), p.z);
      this.root.add(cap);
    }
  }

  _buildUpperDeck(cfg) {
    const ud = cfg.upperDeck;
    if (!ud) return;

    const w = ud.xMax - ud.xMin;
    const d = ud.zMax - ud.zMin;
    const cx = (ud.xMin + ud.xMax) * 0.5;
    const cz = (ud.zMin + ud.zMax) * 0.5;

    // 1. Translucent Comic-Grid Glass Deck Plate (lets you see BOTH upper & lower playfields!)
    const upperTex = createUpperDeckTexture(ud);
    const glassGeo = new THREE.PlaneGeometry(w, d);
    glassGeo.rotateX(-Math.PI / 2);
    const glassMat = new THREE.MeshBasicMaterial({
      map: upperTex,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const glassMesh = new THREE.Mesh(glassGeo, glassMat);
    glassMesh.position.set(cx, ud.y, cz);
    glassMesh.renderOrder = 2;
    this.root.add(glassMesh);

    // 2. Crisp Comic Ink Perimeter Frame Rails (Left, Right, Top + sleek recessed front lip)
    const railH = 0.42;
    const railThick = 0.26;
    this._addWallBar(ud.xMin, ud.zMin, ud.xMin, ud.zMax, railH, railThick, PALETTE.cyan, ud.y - 0.14);
    this._addWallBar(ud.xMax, ud.zMin, ud.xMax, ud.zMax, railH, railThick, PALETTE.cyan, ud.y - 0.14);
    this._addWallBar(ud.xMin, ud.zMin, ud.xMax, ud.zMin, railH, railThick, PALETTE.cyan, ud.y - 0.14);

    // Thin front underside trim bar along zMax (under deck level so open drop-off stays clear!)
    const frontLip = createComicMesh(
      new THREE.BoxGeometry(w + 0.3, 0.18, 0.22),
      { color: PALETTE.yellow, halftoneScale: 5.0, halftoneStrength: 0.35, emissiveBoost: 0.15 },
      { thickness: 0.045, boilAmp: 0.02 }
    );
    frontLip.position.set(cx, ud.y - 0.12, ud.zMax);
    this.root.add(frontLip);

    // 3. Four Steel Support Pillars down to Deck 0
    const pillarCorners = [
      [ud.xMin + 0.3, ud.zMin + 0.3],
      [ud.xMax - 0.3, ud.zMin + 0.3],
      [ud.xMin + 0.3, ud.zMax - 0.3],
      [ud.xMax - 0.3, ud.zMax - 0.3],
    ];
    for (const [px, pz] of pillarCorners) {
      const pillar = createComicMesh(
        new THREE.CylinderGeometry(0.22, 0.28, ud.y, 8),
        { color: PALETTE.slate, halftoneScale: 5.2, halftoneStrength: 0.45 },
        { thickness: 0.055, boilAmp: 0.022 }
      );
      pillar.position.set(px, ud.y * 0.5, pz);
      this.root.add(pillar);

      const collar = createComicMesh(
        new THREE.CylinderGeometry(0.36, 0.36, 0.22, 8),
        { color: PALETTE.yellow, halftoneScale: 5.0, halftoneStrength: 0.35 },
        { thickness: 0.04, boilAmp: 0.02 }
      );
      collar.position.set(px, ud.y - 0.11, pz);
      this.root.add(collar);
    }

    // 4. Glowing Cyan Drop-Through Vortex Hole Ring
    if (ud.dropHole) {
      const dh = ud.dropHole;
      const holeGroup = new THREE.Group();
      holeGroup.position.set(dh.x, ud.y + 0.05, dh.z);
      this.root.add(holeGroup);

      const innerRing = createComicMesh(
        new THREE.TorusGeometry(dh.r * 1.04, 0.14, 8, 22),
        { color: PALETTE.cyan, halftoneScale: 4.8, halftoneStrength: 0.3, emissiveBoost: 0.38 },
        { thickness: 0.06, boilAmp: 0.032 }
      );
      innerRing.rotation.x = Math.PI / 2;
      holeGroup.add(innerRing);

      const outerRing = createComicMesh(
        new THREE.TorusGeometry(dh.r * 1.44, 0.09, 6, 8),
        { color: PALETTE.yellow, halftoneScale: 4.8, halftoneStrength: 0.3, emissiveBoost: 0.28 },
        { thickness: 0.05, boilAmp: 0.03 }
      );
      outerRing.rotation.x = Math.PI / 2;
      outerRing.position.y = 0.08;
      holeGroup.add(outerRing);

      this.upperDeckHoleRings.push({ innerRing, outerRing });
    }
  }

  _buildBumpers(cfg) {
    for (const bm of this.physics.bumpers || []) {
      const yOff = this._deckY(bm.deck || 0);
      const isUpper = bm.deck === 1;
      const group = new THREE.Group();
      group.position.set(bm.x, yOff, bm.z);
      this.root.add(group);

      const baseRing = createComicMesh(
        new THREE.CylinderGeometry(bm.r * 1.12, bm.r * 1.22, 0.22, 12),
        { color: PALETTE.yellow, halftoneScale: 5.0, halftoneStrength: 0.35 },
        { thickness: 0.065, boilAmp: 0.036 }
      );
      baseRing.position.y = 0.11;
      group.add(baseRing);

      const body = createComicMesh(
        new THREE.CylinderGeometry(bm.r * 0.92, bm.r * 0.98, isUpper ? 0.88 : 1.04, 12),
        { color: PALETTE.paper, halftoneScale: 5.2, halftoneStrength: 0.52 },
        { thickness: 0.09, boilAmp: 0.04 }
      );
      body.position.y = isUpper ? 0.56 : 0.64;
      group.add(body);

      const capColor = bm.color ?? (isUpper ? PALETTE.cyan : PALETTE.crimson);
      const capY = isUpper ? 1.12 : 1.28;
      const cap = createComicMesh(
        new THREE.CylinderGeometry(bm.r * 1.08, bm.r * 0.98, 0.44, 10),
        { color: capColor, halftoneScale: 4.8, halftoneStrength: 0.58, specularStrength: 0.68 },
        { thickness: 0.10, boilAmp: 0.048 }
      );
      cap.position.y = capY;
      group.add(cap);

      const topperY = isUpper ? 1.80 : 2.02;
      const topper = createComicMesh(
        new THREE.OctahedronGeometry(isUpper ? 0.42 : 0.50, 0),
        { color: PALETTE.yellow, halftoneScale: 5.0, halftoneStrength: 0.45 },
        { thickness: 0.07, boilAmp: 0.04 }
      );
      topper.position.y = topperY;
      group.add(topper);

      this.bumperViews.push({ data: bm, group, body, cap, topper, capY, topperY });
    }
  }

  _buildSlingshots(cfg) {
    for (const sl of this.physics.slingshots || []) {
      const yOff = this._deckY(sl.deck || 0);
      const shape = new THREE.Shape();
      shape.moveTo(sl.a.x, -sl.a.z);
      shape.lineTo(sl.b.x, -sl.b.z);
      shape.lineTo(sl.c.x, -sl.c.z);
      shape.closePath();

      const geo = new THREE.ExtrudeGeometry(shape, { depth: 1.05, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);

      const mesh = createComicMesh(
        geo,
        { color: sl.color ?? PALETTE.magenta, halftoneScale: 5.2, halftoneStrength: 0.55, specularStrength: 0.5 },
        { thickness: 0.09, boilAmp: 0.036 }
      );
      mesh.position.y = yOff + 0.05;
      this.root.add(mesh);

      const dx = sl.c.x - sl.a.x;
      const dz = sl.c.z - sl.a.z;
      const len = Math.hypot(dx, dz);
      const kickerBar = createComicMesh(
        new THREE.BoxGeometry(len * 0.86, 0.42, 0.24),
        { color: PALETTE.yellow, halftoneScale: 5.0, halftoneStrength: 0.4, emissiveBoost: 0.1 },
        { thickness: 0.06, boilAmp: 0.034 }
      );
      kickerBar.position.set((sl.a.x + sl.c.x) * 0.5, yOff + 0.65, (sl.a.z + sl.c.z) * 0.5);
      kickerBar.rotation.y = -Math.atan2(dz, dx);
      this.root.add(kickerBar);

      this.slingshotViews.push({ data: sl, mesh, kickerBar });
    }
  }

  _buildDropTargets(cfg) {
    for (const d of this.physics.dropTargets || []) {
      const yOff = this._deckY(d.deck || 0);
      const baseY = yOff + 0.68;
      const mesh = createComicMesh(
        new THREE.BoxGeometry(0.46, 1.32, d.halfLen * 1.9),
        { color: d.color ?? PALETTE.yellow, halftoneScale: 5.0, halftoneStrength: 0.52 },
        { thickness: 0.08, boilAmp: 0.036 }
      );
      mesh.position.set(d.x, baseY, d.z);
      mesh.rotation.y = d.angle;
      this.root.add(mesh);

      const ind = createComicMesh(
        new THREE.BoxGeometry(1.15, 0.10, 0.42),
        { color: PALETTE.crimson, halftoneScale: 5.0, halftoneStrength: 0.35 },
        { thickness: 0.04, boilAmp: 0.02 }
      );
      ind.position.set(d.x, yOff + 0.06, d.z + 1.05);
      this.root.add(ind);

      this.dropTargetViews.push({ data: d, mesh, ind, baseY });
    }
  }

  _buildStandupTargets(cfg) {
    for (const st of this.physics.standupTargets || []) {
      const yOff = this._deckY(st.deck || 0);
      const mesh = createComicMesh(
        new THREE.BoxGeometry(0.48, 1.25, st.halfLen * 1.85),
        { color: st.color ?? PALETTE.yellow, halftoneScale: 5.0, halftoneStrength: 0.5 },
        { thickness: 0.075, boilAmp: 0.034 }
      );
      mesh.position.set(st.x, yOff + 0.64, st.z);
      mesh.rotation.y = st.angle;
      this.root.add(mesh);

      const ind = createComicMesh(
        new THREE.CylinderGeometry(0.32, 0.36, 0.10, 6),
        { color: PALETTE.cyan, halftoneScale: 5.0, halftoneStrength: 0.35 },
        { thickness: 0.04, boilAmp: 0.02 }
      );
      ind.position.set(st.x + (st.bank === 'left' ? 0.95 : -0.95), yOff + 0.06, st.z);
      this.root.add(ind);

      this.standupViews.push({ data: st, mesh, ind });
    }
  }

  _buildRollovers(cfg) {
    for (const r of this.physics.rollovers || []) {
      const yOff = this._deckY(r.deck || 0);
      const pad = createComicMesh(
        new THREE.CylinderGeometry(0.58, 0.62, 0.12, 8),
        { color: PALETTE.paper, halftoneScale: 5.0, halftoneStrength: 0.3 },
        { thickness: 0.05, boilAmp: 0.025 }
      );
      pad.position.set(r.x, yOff + 0.07, r.z);
      this.root.add(pad);

      const pip = createComicMesh(
        new THREE.OctahedronGeometry(0.34, 0),
        { color: r.color, halftoneScale: 5.0, halftoneStrength: 0.35 },
        { thickness: 0.05, boilAmp: 0.03 }
      );
      pip.position.set(r.x, yOff + 0.46, r.z);
      this.root.add(pip);

      this.rolloverViews.push({ data: r, pad, pip, yOff });
    }
  }

  _buildTwinRamps(cfg) {
    const railOffset = 0.72;
    const ud = cfg.upperDeck;

    for (const rc of this.physics.rampCurves || []) {
      const meshes = [];
      const steps = 40;
      const pts = rc.curve.getPoints(steps);
      const leftPts = [];
      const rightPts = [];

      for (let i = 0; i <= steps; i++) {
        const p = pts[i];
        const next = pts[Math.min(i + 1, steps)];
        const prev = pts[Math.max(i - 1, 0)];
        const tan = new THREE.Vector3().subVectors(next, prev).normalize();
        const side = new THREE.Vector3().crossVectors(tan, _UP_AXIS).normalize();
        if (side.lengthSq() < 0.001) side.set(1, 0, 0);
        leftPts.push(p.clone().addScaledVector(side, -railOffset).add(new THREE.Vector3(0, -0.25, 0)));
        rightPts.push(p.clone().addScaledVector(side, railOffset).add(new THREE.Vector3(0, -0.25, 0)));
      }

      const railColor = rc.exitDeck === 1 ? PALETTE.yellow : PALETTE.cyan;
      const railL = createComicMesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(leftPts), 48, 0.14, 6, false),
        { color: railColor, halftoneScale: 5.5, halftoneStrength: 0.45 },
        { thickness: 0.055, boilAmp: 0.026 }
      );
      const railR = createComicMesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rightPts), 48, 0.14, 6, false),
        { color: railColor, halftoneScale: 5.5, halftoneStrength: 0.45 },
        { thickness: 0.055, boilAmp: 0.026 }
      );
      this.root.add(railL, railR);
      meshes.push(railL, railR);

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

        const insideUpperDeck =
          ud && mid.x > ud.xMin && mid.x < ud.xMax && mid.z > ud.zMin && mid.z < ud.zMax;
        if (i % 8 === 6 && mid.y > 1.2 && !insideUpperDeck) {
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

      // Entry Arch Gate
      const gateCenterX = (rc.entryXMin + rc.entryXMax) * 0.5;
      const gateW = rc.entryXMax - rc.entryXMin;
      const gateY = this._deckY(rc.entryDeck || 0);
      const gateGroup = new THREE.Group();
      gateGroup.position.set(gateCenterX, gateY, rc.entryZ);
      this.root.add(gateGroup);

      const postGeo = new THREE.BoxGeometry(0.36, 2.3, 0.36);
      const pL = createComicMesh(postGeo, { color: PALETTE.slate }, { thickness: 0.06, boilAmp: 0.028 });
      pL.position.set(-gateW * 0.56, 1.15, 0);
      const pR = createComicMesh(postGeo, { color: PALETTE.slate }, { thickness: 0.06, boilAmp: 0.028 });
      pR.position.set(gateW * 0.56, 1.15, 0);
      const lintel = createComicMesh(
        new THREE.BoxGeometry(gateW * 1.28, 0.50, 0.46),
        { color: rc.exitDeck === 1 ? PALETTE.yellow : PALETTE.cyan, halftoneScale: 4.8, halftoneStrength: 0.45 },
        { thickness: 0.08, boilAmp: 0.036 }
      );
      lintel.position.set(0, 2.42, 0);
      gateGroup.add(pL, pR, lintel);
      meshes.push(lintel);

      this.rampGroups.push({ data: rc, meshes });
    }
  }

  _buildSpinners(cfg) {
    for (const s of this.physics.spinners || []) {
      const yOff = this._deckY(s.deck || 0);
      const halfW = s.halfW || 1.1;
      const group = new THREE.Group();
      group.position.set(s.x, yOff, s.z);
      this.root.add(group);

      // U-Frame Arch
      const postH = 2.05;
      const postGeo = new THREE.BoxGeometry(0.24, postH, 0.24);
      const pL = createComicMesh(postGeo, { color: PALETTE.slate }, { thickness: 0.055, boilAmp: 0.024 });
      pL.position.set(-(halfW + 0.16), postH * 0.5, 0);
      const pR = createComicMesh(postGeo, { color: PALETTE.slate }, { thickness: 0.055, boilAmp: 0.024 });
      pR.position.set(halfW + 0.16, postH * 0.5, 0);
      const topBar = createComicMesh(
        new THREE.BoxGeometry((halfW + 0.28) * 2, 0.26, 0.28),
        { color: PALETTE.cyan, halftoneScale: 5.0, halftoneStrength: 0.4 },
        { thickness: 0.06, boilAmp: 0.026 }
      );
      topBar.position.set(0, postH + 0.06, 0);
      const axle = createComicMesh(
        new THREE.CylinderGeometry(0.08, 0.08, (halfW + 0.24) * 2, 6),
        { color: PALETTE.metal },
        { thickness: 0.035, boilAmp: 0.015 }
      );
      axle.rotation.z = Math.PI / 2;
      axle.position.set(0, 1.24, 0);
      group.add(pL, pR, topBar, axle);

      // Pivoting Yellow/Cyan Comic Spinner Blade
      const bladePivot = new THREE.Group();
      bladePivot.position.set(0, 1.24, 0);
      group.add(bladePivot);

      const blade = createComicMesh(
        new THREE.BoxGeometry(halfW * 1.72, 1.02, 0.12),
        { color: s.color ?? PALETTE.yellow, halftoneScale: 4.8, halftoneStrength: 0.48, specularStrength: 0.6 },
        { thickness: 0.07, boilAmp: 0.034 }
      );
      bladePivot.add(blade);

      const stripe = createComicMesh(
        new THREE.BoxGeometry(halfW * 1.76, 0.28, 0.16),
        { color: PALETTE.cyan, halftoneScale: 5.0, halftoneStrength: 0.32, emissiveBoost: 0.15 },
        { thickness: 0.04, boilAmp: 0.02 }
      );
      bladePivot.add(stripe);

      this.spinnerViews.push({ data: s, bladePivot, blade, stripe, topBar });
    }
  }

  _buildCaptiveBalls(cfg) {
    const captives = this.physics.captiveBalls || [];
    if (captives.length === 0) return;

    const badgeTex = createCaptiveBadgeTexture();

    for (const cb of captives) {
      const yOff = this._deckY(cb.deck || 0);
      const r = cb.r || BALL_R;
      const zMin = Math.min(cb.zStart, cb.zEnd);
      const zMax = Math.max(cb.zStart, cb.zEnd);
      const laneLen = (zMax - zMin) + r * 2.1;
      const zMid = (zMin + zMax) * 0.5;
      const railOff = 0.76;

      // Parallel Steel Guide Rails matching exact physics.js captive lane walls
      this._addWallBar(cb.laneX - railOff, cb.zEnd, cb.laneX - railOff, cb.zStart - 0.2, 0.85, 0.18, PALETTE.metal, yOff);
      this._addWallBar(cb.laneX + railOff, cb.zEnd, cb.laneX + railOff, cb.zStart - 0.2, 0.85, 0.18, PALETTE.metal, yOff);

      // Rear Glowing Yellow ×2 Multiplier Target Block
      const targetZ = cb.zEnd - r * 0.85;
      const targetBlock = createComicMesh(
        new THREE.BoxGeometry(r * 2.4, 1.36, 0.46),
        { color: 0xffffff, map: badgeTex, halftoneScale: 5.0, halftoneStrength: 0.28, emissiveBoost: 0.12 },
        { thickness: 0.08, boilAmp: 0.036 }
      );
      targetBlock.position.set(cb.laneX, yOff + 0.72, targetZ);
      this.root.add(targetBlock);

      const topper = createComicMesh(
        new THREE.OctahedronGeometry(0.36, 0),
        { color: PALETTE.yellow, halftoneScale: 5.0, halftoneStrength: 0.35, emissiveBoost: 0.2 },
        { thickness: 0.055, boilAmp: 0.03 }
      );
      topper.position.set(cb.laneX, yOff + 1.82, targetZ);
      this.root.add(topper);

      // Movable Shiny Comic Captive Steel Ball
      const ballMesh = createComicMesh(
        new THREE.IcosahedronGeometry(r, 2),
        {
          color: cb.color ?? PALETTE.yellow,
          halftoneScale: 4.4,
          halftoneStrength: 0.52,
          rimStrength: 0.95,
          specularStrength: 0.96,
        },
        { thickness: 0.085, boilAmp: 0.036 }
      );
      ballMesh.position.set(cb.laneX, yOff + r, cb.ballZ);
      this.root.add(ballMesh);

      const shadowGeo = new THREE.CircleGeometry(r * 0.92, 12);
      shadowGeo.rotateX(-Math.PI / 2);
      const shadow = new THREE.Mesh(
        shadowGeo,
        new THREE.MeshBasicMaterial({ color: PALETTE.ink, transparent: true, opacity: 0.35 })
      );
      shadow.position.set(cb.laneX, yOff + 0.04, cb.ballZ);
      this.root.add(shadow);

      this.captiveViews.push({
        data: cb,
        ballMesh,
        shadow,
        targetBlock,
        topper,
        yOff,
        r,
        targetZ,
        laneLen,
        zMid,
      });
    }
  }

  _buildMagnets(cfg) {
    for (const m of this.physics.magnets || []) {
      const yOff = this._deckY(m.deck || 0);
      const rad = m.r || 1.55;
      const group = new THREE.Group();
      group.position.set(m.x, yOff, m.z);
      this.root.add(group);

      // Recessed Glowing Cyan/Magenta Comic Saucer Dish
      const saucer = createComicMesh(
        new THREE.CylinderGeometry(rad * 1.04, rad * 1.15, 0.14, 16),
        { color: m.color ?? PALETTE.cyan, halftoneScale: 5.0, halftoneStrength: 0.38, emissiveBoost: 0.22 },
        { thickness: 0.065, boilAmp: 0.032 }
      );
      saucer.position.y = 0.07;
      group.add(saucer);

      const well = createComicMesh(
        new THREE.CylinderGeometry(rad * 0.72, rad * 0.76, 0.16, 16),
        { color: PALETTE.slate, halftoneScale: 5.2, halftoneStrength: 0.42 },
        { thickness: 0.04, boilAmp: 0.02 }
      );
      well.position.y = 0.09;
      group.add(well);

      const core = createComicMesh(
        new THREE.CylinderGeometry(rad * 0.34, rad * 0.40, 0.22, 12),
        { color: PALETTE.magenta, halftoneScale: 4.8, halftoneStrength: 0.35, emissiveBoost: 0.35 },
        { thickness: 0.05, boilAmp: 0.03 }
      );
      core.position.y = 0.12;
      group.add(core);

      // Counter-Rotating Magnetic Rings
      const outerRing = createComicMesh(
        new THREE.TorusGeometry(rad * 0.94, 0.10, 6, 16),
        { color: PALETTE.cyan, halftoneScale: 4.8, halftoneStrength: 0.3, emissiveBoost: 0.28 },
        { thickness: 0.055, boilAmp: 0.03 }
      );
      outerRing.rotation.x = Math.PI / 2;
      outerRing.position.y = 0.22;
      group.add(outerRing);

      const innerRing = createComicMesh(
        new THREE.TorusGeometry(rad * 0.58, 0.08, 6, 8),
        { color: PALETTE.yellow, halftoneScale: 4.8, halftoneStrength: 0.3, emissiveBoost: 0.25 },
        { thickness: 0.045, boilAmp: 0.028 }
      );
      innerRing.rotation.x = Math.PI / 2;
      innerRing.position.y = 0.28;
      group.add(innerRing);

      this.magnetViews.push({ data: m, saucer, core, outerRing, innerRing });
    }
  }

  _buildKickbacks(cfg) {
    for (const kb of this.physics.kickbacks || []) {
      const yOff = this._deckY(kb.deck || 0);
      const group = new THREE.Group();
      group.position.set(kb.x, yOff, kb.z);
      this.root.add(group);

      const basePad = createComicMesh(
        new THREE.BoxGeometry(1.16, 0.12, 1.85),
        { color: PALETTE.yellow, halftoneScale: 5.0, halftoneStrength: 0.35, emissiveBoost: 0.18 },
        { thickness: 0.05, boilAmp: 0.024 }
      );
      basePad.position.set(0, 0.06, -0.3);
      group.add(basePad);

      const kickerPivot = new THREE.Group();
      kickerPivot.position.set(0, 0.34, 0.0);
      group.add(kickerPivot);

      const bar = createComicMesh(
        new THREE.BoxGeometry(0.98, 0.42, 0.44),
        { color: PALETTE.cyan, halftoneScale: 4.8, halftoneStrength: 0.4, emissiveBoost: 0.22 },
        { thickness: 0.065, boilAmp: 0.032 }
      );
      kickerPivot.add(bar);

      const chevronNose = createComicMesh(
        new THREE.ConeGeometry(0.46, 0.62, 4),
        { color: PALETTE.yellow, halftoneScale: 4.8, halftoneStrength: 0.35, emissiveBoost: 0.24 },
        { thickness: 0.055, boilAmp: 0.03 }
      );
      chevronNose.rotation.x = -Math.PI / 2;
      chevronNose.rotation.z = Math.PI / 4;
      chevronNose.position.set(0, 0.04, -0.46);
      kickerPivot.add(chevronNose);

      this.kickbackViews.push({ data: kb, basePad, kickerPivot, bar, chevronNose });
    }
  }

  _buildFlippers(cfg) {
    for (const f of this.physics.flippers || []) {
      const yOff = this._deckY(f.deck || 0);
      const isUpper = f.deck === 1;
      const pivot = new THREE.Group();
      pivot.position.set(f.px, yOff + 0.62, f.pz);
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
        {
          color: isUpper ? PALETTE.magenta : PALETTE.crimson,
          halftoneScale: 4.8,
          halftoneStrength: 0.55,
          specularStrength: 0.55,
        },
        { thickness: 0.09, boilAmp: 0.036 }
      );
      pivot.add(blade);

      const hub = createComicMesh(
        new THREE.CylinderGeometry(f.rBase * 0.66, f.rBase * 0.72, 1.10, 8),
        { color: isUpper ? PALETTE.cyan : PALETTE.yellow, halftoneScale: 5.0, halftoneStrength: 0.4 },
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

  _buildPlunger(cfg) {
    const scx = cfg.shooterCenterX ?? TABLE.shooterCenterX;
    const prz = cfg.plungerRestZ ?? TABLE.plungerRestZ;

    this.plungerGroup = new THREE.Group();
    this.plungerGroup.position.set(scx, 0.62, prz);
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
      coil.position.set(scx, 0.62, prz + 0.45 + i * 0.24);
      this.root.add(coil);
      this.plungerCoils.push(coil);
    }
  }

  _buildBallSaveIndicator(cfg) {
    const cx = ((cfg.leftWallX ?? -11) + (cfg.rightWallX ?? 11)) * 0.5;
    const drainZ = cfg.drainZ ?? 21.8;
    this.ballSaveMesh = createComicMesh(
      new THREE.OctahedronGeometry(0.58, 0),
      { color: PALETTE.cyan, halftoneScale: 5.0, halftoneStrength: 0.35, emissiveBoost: 0.25 },
      { thickness: 0.065, boilAmp: 0.04 }
    );
    this.ballSaveMesh.scale.set(1.25, 0.22, 1.25);
    this.ballSaveMesh.position.set(cx, 0.14, drainZ - 3.0);
    this.root.add(this.ballSaveMesh);
  }

  addBallMesh(ball) {
    const pivot = new THREE.Group();
    pivot.position.set(ball.x, ball.y, ball.z);
    this.root.add(pivot);

    const geo = new THREE.IcosahedronGeometry(BALL_R, 2);
    const innerMesh = createComicMesh(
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
    pivot.add(innerMesh);

    const shadowGeo = new THREE.CircleGeometry(BALL_R * 0.95, 12);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadow = new THREE.Mesh(
      shadowGeo,
      new THREE.MeshBasicMaterial({ color: PALETTE.ink, transparent: true, opacity: 0.35 })
    );
    const cfg = this._getConfig();
    const shadowY = ball.deck === 1 && cfg.upperDeck ? cfg.upperDeck.y + 0.04 : 0.03;
    shadow.position.set(ball.x, shadowY, ball.z);
    this.root.add(shadow);

    this.ballMeshes.set(ball.id, {
      pivot,
      innerMesh,
      shadow,
      curStretch: 1.0,
      curQuat: new THREE.Quaternion(),
    });
  }

  removeBallMesh(ball) {
    const entry = this.ballMeshes.get(ball.id);
    if (!entry) return;
    this.root.remove(entry.pivot);
    this.root.remove(entry.shadow);
    this.ballMeshes.delete(ball.id);
  }

  syncAllBalls() {
    const activeIds = new Set(this.physics.balls.map((b) => b.id));
    for (const [id, entry] of this.ballMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.root.remove(entry.pivot);
        this.root.remove(entry.shadow);
        this.ballMeshes.delete(id);
      }
    }
    for (const b of this.physics.balls) {
      if (!this.ballMeshes.has(b.id)) this.addBallMesh(b);
    }
  }

  update(dt, time) {
    const cfg = this._getConfig();
    const upperDeck = cfg.upperDeck || null;
    const quatDamp = 1 - Math.exp(-18.0 * dt);
    const stretchDamp = 1 - Math.exp(-20.0 * dt);

    // 1. Balls with Volume-Preserving Velocity Squash-and-Stretch!
    for (const b of this.physics.balls) {
      let entry = this.ballMeshes.get(b.id);
      if (!entry) {
        this.addBallMesh(b);
        entry = this.ballMeshes.get(b.id);
      }

      entry.pivot.position.set(b.x, b.y, b.z);
      entry.innerMesh.rotation.x += (b.vz / BALL_R) * dt;
      entry.innerMesh.rotation.z -= (b.vx / BALL_R) * dt;

      const vy = b.vy || 0;
      const speed = Math.hypot(b.vx, vy, b.vz);
      let targetStretch = 1.0;

      if (speed > 10.0) {
        targetStretch = 1.0 + Math.min(0.62, ((speed - 10.0) / 46.0) * 0.62);
        _tmpVelDir.set(b.vx, vy, b.vz).divideScalar(speed);

        // Keep stretch axis in same hemisphere to avoid sideways sweep on direct rebound
        if (entry.curStretch > 1.04) {
          _tmpCurDir.copy(_Z_AXIS).applyQuaternion(entry.curQuat);
          if (_tmpVelDir.dot(_tmpCurDir) < -0.15) {
            _tmpVelDir.negate();
          }
        }

        _tmpQuat.setFromUnitVectors(_Z_AXIS, _tmpVelDir);
        if (entry.curStretch <= 1.03) {
          entry.curQuat.copy(_tmpQuat);
        } else {
          entry.curQuat.slerp(_tmpQuat, quatDamp);
        }
        entry.pivot.quaternion.copy(entry.curQuat);
      }

      entry.curStretch += (targetStretch - entry.curStretch) * stretchDamp;
      const invSq = 1.0 / Math.sqrt(Math.max(1.0, entry.curStretch));
      entry.pivot.scale.set(invSq, invSq, entry.curStretch);

      const deckBaseY = b.deck === 1 && upperDeck ? upperDeck.y : 0;
      const shadowY = b.deck === 1 && upperDeck ? upperDeck.y + 0.04 : 0.03;
      const heightAboveDeck = Math.max(0, b.y - deckBaseY - BALL_R);
      const heightRatio = Math.max(0.35, 1.0 - heightAboveDeck * 0.14);
      entry.shadow.position.set(b.x, shadowY, b.z);
      entry.shadow.scale.setScalar(heightRatio);
    }

    // 2. Bumpers
    for (const bv of this.bumperViews) {
      const { data, cap, body, topper, capY, topperY } = bv;
      const r = data.recoil || 0;
      cap.position.y = capY - r * 0.28;
      const popScale = 1.0 + r * 0.24;
      cap.scale.set(popScale, 1.0 - r * 0.18, popScale);
      body.scale.set(1.0 + r * 0.14, 1.0, 1.0 + r * 0.14);
      cap.userData.comicMat.uniforms.uFlash.value = data.flash;
      cap.userData.outlineMat.uniforms.uFlash.value = data.flash;
      body.userData.comicMat.uniforms.uFlash.value = data.flash * 0.7;
      topper.rotation.y += dt * (2.2 + r * 14.0);
      topper.position.y = topperY + Math.sin(time * 4.0 + data.id * 2.0) * 0.10 + r * 0.52;
      topper.userData.comicMat.uniforms.uFlash.value = data.flash;
    }

    // 3. Slingshots
    for (const sv of this.slingshotViews) {
      const fl = sv.data.flash;
      sv.mesh.userData.comicMat.uniforms.uFlash.value = fl;
      sv.mesh.userData.outlineMat.uniforms.uFlash.value = fl;
      sv.kickerBar.userData.comicMat.uniforms.uFlash.value = fl;
      sv.kickerBar.scale.set(1, 1 + fl * 0.5, 1 + fl * 0.6);
    }

    // 4. Drop Targets
    for (const dv of this.dropTargetViews) {
      const d = dv.data;
      dv.mesh.position.y = dv.baseY - d.dropAnim * 0.64;
      dv.mesh.userData.comicMat.uniforms.uFlash.value = d.flash;
      dv.mesh.userData.outlineMat.uniforms.uFlash.value = d.flash;
      dv.ind.userData.comicMat.uniforms.uFlash.value = d.down ? 0.65 : 0.0;
    }

    // 5. Standup Targets
    for (const stv of this.standupViews) {
      const st = stv.data;
      stv.mesh.userData.comicMat.uniforms.uFlash.value = st.lit ? 0.45 + st.flash * 0.55 : st.flash;
      stv.ind.userData.comicMat.uniforms.uFlash.value = st.lit ? 0.75 : 0.0;
    }

    // 6. Rollovers
    for (const rv of this.rolloverViews) {
      const r = rv.data;
      rv.pad.userData.comicMat.uniforms.uFlash.value = r.lit ? 0.45 + r.flash * 0.55 : r.flash;
      rv.pip.position.y = rv.yOff + (r.lit ? 0.86 + Math.sin(time * 7.0 + r.id) * 0.1 : 0.38);
      rv.pip.rotation.y += dt * (r.lit ? 5.0 : 1.2);
      rv.pip.scale.setScalar(r.lit ? 1.25 : 0.72);
      rv.pip.userData.comicMat.uniforms.uFlash.value = r.lit ? 0.4 + r.flash * 0.6 : 0.0;
    }

    // 7. Ramps
    for (const rg of this.rampGroups) {
      for (const m of rg.meshes) {
        m.userData.comicMat.uniforms.uFlash.value = rg.data.flash * 0.85;
      }
    }

    // 8. Spinners
    for (const sv of this.spinnerViews) {
      const s = sv.data;
      sv.bladePivot.rotation.x = s.angle || 0;
      const fl = s.flash || 0;
      sv.blade.userData.comicMat.uniforms.uFlash.value = fl * 0.85;
      sv.blade.userData.outlineMat.uniforms.uFlash.value = fl;
      sv.stripe.userData.comicMat.uniforms.uFlash.value = fl;
      sv.topBar.userData.comicMat.uniforms.uFlash.value = fl * 0.65;
    }

    // 9. Captive Ball Lanes
    for (const cv of this.captiveViews) {
      const cb = cv.data;
      cv.ballMesh.position.set(cb.laneX, cv.yOff + cv.r, cb.ballZ);
      cv.ballMesh.rotation.x += ((cb.vz || 0) / cv.r) * dt;
      cv.shadow.position.set(cb.laneX, cv.yOff + 0.04, cb.ballZ);

      const bFl = cb.flash || 0;
      const tFl = cb.targetFlash || 0;
      cv.ballMesh.userData.comicMat.uniforms.uFlash.value = bFl * 0.85;
      cv.ballMesh.userData.outlineMat.uniforms.uFlash.value = bFl;

      cv.targetBlock.userData.comicMat.uniforms.uFlash.value = tFl;
      cv.targetBlock.userData.outlineMat.uniforms.uFlash.value = tFl;
      cv.targetBlock.scale.set(1 + tFl * 0.16, 1 + tFl * 0.18, 1 + tFl * 0.25);

      cv.topper.rotation.y += dt * (2.6 + tFl * 16.0);
      cv.topper.position.y = cv.yOff + 1.82 + Math.sin(time * 5.0) * 0.08 + tFl * 0.45;
      cv.topper.userData.comicMat.uniforms.uFlash.value = tFl;
    }

    // 10. Gravity Magnet Saucers
    for (const mv of this.magnetViews) {
      const m = mv.data;
      const holding = m.holdBallId !== null && m.holdBallId !== undefined;
      const fl = m.flash || 0;
      const pulse = holding ? 0.55 + 0.35 * Math.sin(time * 22.0) : 0.10 + 0.10 * Math.sin(time * 4.5);
      const totalFlash = Math.min(1.0, fl + (holding ? pulse : 0));

      mv.outerRing.rotation.z += dt * (holding ? 10.5 : 2.2);
      mv.innerRing.rotation.z -= dt * (holding ? 14.0 : 3.2);
      const ringScale = 1.0 + (holding ? 0.10 * Math.sin(time * 24.0) : 0) + fl * 0.16;
      mv.outerRing.scale.setScalar(ringScale);
      mv.innerRing.scale.setScalar(1.0 + (holding ? 0.14 : 0) + fl * 0.2);

      mv.saucer.userData.comicMat.uniforms.uFlash.value = totalFlash * 0.7;
      mv.core.userData.comicMat.uniforms.uFlash.value = Math.min(1.0, pulse + fl);
      mv.outerRing.userData.comicMat.uniforms.uFlash.value = totalFlash;
      mv.innerRing.userData.comicMat.uniforms.uFlash.value = totalFlash;
    }

    // 11. Kickback Savers
    for (const kv of this.kickbackViews) {
      const kb = kv.data;
      const fl = kb.flash || 0;
      const readyGlow = kb.lit ? 0.32 + 0.20 * Math.sin(time * 8.5) : 0.0;
      kv.kickerPivot.position.y = kb.lit ? 0.36 : 0.18;
      kv.kickerPivot.position.z = kb.lit ? -fl * 1.15 : 0.24;
      const glow = Math.min(1.0, readyGlow + fl);
      kv.bar.userData.comicMat.uniforms.uFlash.value = glow;
      kv.bar.userData.outlineMat.uniforms.uFlash.value = fl;
      kv.chevronNose.userData.comicMat.uniforms.uFlash.value = glow;
      kv.basePad.userData.comicMat.uniforms.uFlash.value = kb.lit ? 0.25 + 0.2 * Math.sin(time * 8.5) : 0.0;
      kv.bar.userData.comicMat.uniforms.uColor.value.setHex(kb.lit ? PALETTE.cyan : PALETTE.slate);
      kv.chevronNose.userData.comicMat.uniforms.uColor.value.setHex(kb.lit ? PALETTE.yellow : PALETTE.slate);
    }

    // 12. Upper Deck Drop-Through Vortex Hole Rings
    for (const hr of this.upperDeckHoleRings) {
      hr.innerRing.rotation.z += dt * 2.8;
      hr.outerRing.rotation.z -= dt * 4.2;
      const s = 1.0 + 0.06 * Math.sin(time * 7.0);
      hr.outerRing.scale.setScalar(s);
    }

    // 13. Flippers
    for (const fv of this.flipperViews) {
      fv.pivot.rotation.y = -fv.data.angle;
      fv.blade.userData.comicMat.uniforms.uFlash.value = fv.data.flash * 0.8;
      fv.blade.userData.outlineMat.uniforms.uFlash.value = fv.data.flash;
    }

    // 14. Plunger
    if (this.plungerGroup) {
      const prz = cfg.plungerRestZ ?? TABLE.plungerRestZ;
      const drainZ = cfg.drainZ ?? TABLE.drainZ;
      const charge = this.physics.plungerCharge;
      const headZ = prz + charge * 1.5;
      this.plungerGroup.position.z = headZ;
      const backZ = drainZ - 0.65;
      for (let i = 0; i < this.plungerCoils.length; i++) {
        const t = (i + 0.5) / this.plungerCoils.length;
        this.plungerCoils[i].position.z = headZ + 0.34 + t * (backZ - (headZ + 0.34));
      }
    }

    // 15. Ball Save Indicator
    if (this.ballSaveMesh) {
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
}
