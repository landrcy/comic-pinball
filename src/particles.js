import * as THREE from 'three';
import { PALETTE, SHARED_UNIFORMS } from './shaders.js';

const CMYK_HEX = [
  PALETTE.cyan,
  PALETTE.magenta,
  PALETTE.yellow,
  PALETTE.crimson,
  PALETTE.paper,
];

const Z_AXIS = new THREE.Vector3(0, 0, 1);
const X_AXIS = new THREE.Vector3(1, 0, 0);

/**
 * Build a 3D crossed-ribbon jagged comic lightning arc geometry along +Z (0..1)
 * with a secondary forked prong so electric bolts read razor-sharp from any angle.
 */
function createLightningGeometry() {
  const positions = [];
  const uvs = [];
  const indices = [];

  const pushRibbon = (pts, baseHalfW) => {
    const segCount = pts.length - 1;
    // Build two perpendicular ribbons (X-wide and Y-wide) for full 3D visibility
    for (let plane = 0; plane < 2; plane++) {
      for (let i = 0; i < segCount; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const t0 = i / segCount;
        const t1 = (i + 1) / segCount;
        const w0 = baseHalfW * (1.0 - t0 * 0.45);
        const w1 = baseHalfW * (1.0 - t1 * 0.45);
        const ox0 = plane === 0 ? w0 : 0;
        const oy0 = plane === 1 ? w0 : 0;
        const ox1 = plane === 0 ? w1 : 0;
        const oy1 = plane === 1 ? w1 : 0;

        const base = positions.length / 3;
        positions.push(
          a[0] - ox0, a[1] - oy0, a[2],
          a[0] + ox0, a[1] + oy0, a[2],
          b[0] + ox1, b[1] + oy1, b[2],
          b[0] - ox1, b[1] - oy1, b[2]
        );
        uvs.push(
          0, t0,
          1, t0,
          1, t1,
          0, t1
        );
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
  };

  // Main jagged comic lightning spine along +Z
  pushRibbon(
    [
      [0.0, 0.0, 0.0],
      [0.14, 0.05, 0.18],
      [-0.17, -0.05, 0.36],
      [0.20, 0.06, 0.56],
      [-0.13, -0.04, 0.77],
      [0.0, 0.0, 1.0],
    ],
    0.13
  );

  // Secondary electric fork branching off segment 2
  pushRibbon(
    [
      [-0.17, -0.05, 0.36],
      [-0.32, 0.08, 0.55],
      [-0.24, 0.05, 0.74],
    ],
    0.075
  );

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 100% Event-Driven, 15-Type GPU-Instanced Pop-Art Comic & Boiling Particle System!
 * ZERO random ambient particles — every single effect is directly triggered by physical hits & shots:
 *  1. Boiling 3D Bubbles (12fps vertex-boiling CMYK spheres that grow, wobble, swell & POP for points!)
 *  2. Boiling Ink Pop-Rings & Concentric Shockwaves (sharp 10-sided inked rings)
 *  3. Geometric 10-Point Comic Starburst Flashes (inked burst plates under impacts)
 *  4. Bouncing Octahedron Shards (spinning geometric crystal confetti with gravity + floor bounce)
 *  5. Ben-Day Halftone Comic Smoke Puffs (billowing halftone dodecahedrons with stepped decay)
 *  6. Radial Impact Speed Lines (crisp tapered comic motion spikes)
 *  7. Comic Electric Zig-Zag Bolts (flat boiling lightning bolts on slingshots & bumpers)
 *  8. Playfield Comic Ink Splats (flat boiling polygonal ink splatters stamped on heavy impacts)
 *  9. Kinetic Velocity Chevrons (V-shaped extruded comic ribbons bursting from spinners, ramps & plunger)
 * 10. 3D Boiling Vortex Torus Rings (rising spiraling geometric rings on saucers, gems & multiball)
 * 11. 3D Electric Lightning Arcs (forked zig-zag comic bolts in blazing cyan/yellow/white)
 * 12. Spiral Comic Confetti Ribbons (fluttering CMYK inked ribbons tumbling down with air drag)
 * 13. Metallic Chrome Spark Streaks (high-speed white & gold needle-sparks off steel collisions)
 * 14. Mach Velocity Shock Rings (sonic-boom rings aligned perpendicular to ball velocity > 36)
 * 15. Giant Boiling Mega-Bubbles (oversized 11fps glossy comic bubbles that burst into double rings & sparks!)
 */
export class BoilingParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.dummy = new THREE.Object3D();
    this.tmpColor = new THREE.Color();
    this.tmpDir = new THREE.Vector3();
    this.tmpQuat = new THREE.Quaternion();
    this.tmpRollQuat = new THREE.Quaternion();
    this.zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
    this.onBubblePop = null;

    this._initBubbles();
    this._initRings();
    this._initStarbursts();
    this._initShards();
    this._initPuffs();
    this._initLines();
    this._initBolts();
    this._initSplats();
    this._initChevrons();
    this._initVortices();
    this._initLightnings();
    this._initConfettis();
    this._initChromeSparks();
    this._initMachRings();
    this._initMegaBubbles();
  }

  _hidePool(mesh, count, defaultHex) {
    for (let i = 0; i < count; i++) {
      mesh.setMatrixAt(i, this.zeroMatrix);
      mesh.setColorAt(i, this.tmpColor.setHex(defaultHex));
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  }

  _orientDummyAlong(dx, dy, dz, roll = 0) {
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-5) {
      this.tmpDir.set(0, 0, -1);
    } else {
      this.tmpDir.set(dx / len, dy / len, dz / len);
    }
    if (this.tmpDir.z < -0.9999) {
      this.tmpQuat.setFromAxisAngle(X_AXIS, Math.PI);
    } else {
      this.tmpQuat.setFromUnitVectors(Z_AXIS, this.tmpDir);
    }
    if (roll !== 0) {
      this.tmpRollQuat.setFromAxisAngle(Z_AXIS, roll);
      this.tmpQuat.multiply(this.tmpRollQuat);
    }
    this.dummy.quaternion.copy(this.tmpQuat);
  }

  // 1. Boiling 3D Inked Bubbles
  _initBubbles() {
    this.maxBubbles = 380;
    const geo = new THREE.IcosahedronGeometry(1.0, 1);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: SHARED_UNIFORMS.uTime,
        uBoilFps: SHARED_UNIFORMS.uBoilFps,
        uLightDir: SHARED_UNIFORMS.uLightDir,
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uBoilFps;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        varying vec3 vColor;

        float hash31(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }

        void main() {
          #ifdef USE_INSTANCING_COLOR
            vColor = instanceColor;
          #else
            vColor = vec3(1.0);
          #endif
          float frame = floor(uTime * (uBoilFps + 1.0));
          vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float seed = hash31(floor(instOrigin * 3.0) + vec3(frame * 1.13));
          float h = hash31(floor(position * 5.0) + vec3(frame * 1.91 + seed * 17.0, frame * 0.77, seed * 9.3));
          vec3 pos = position + normal * ((h * 2.0 - 1.0) * 0.18);
          vec4 worldPos = modelMatrix * instanceMatrix * vec4(pos, 1.0);
          vWorldPos = worldPos.xyz;
          vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uLightDir;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        varying vec3 vColor;
        void main() {
          vec3 N = normalize(vNormalW);
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uLightDir);
          float NdotL = dot(N, L);
          vec3 col = mix(vColor * 0.72, min(vColor * 1.14 + 0.08, vec3(1.0)), step(0.05, NdotL));
          vec3 H = normalize(L + V);
          float spec = pow(max(dot(N, H), 0.0), 18.0);
          col = mix(col, vec3(1.0, 0.995, 0.96), step(0.52, spec));
          float fresnel = 1.0 - max(dot(N, V), 0.0);
          col = mix(col, vec3(0.05, 0.05, 0.08), smoothstep(0.46, 0.55, fresnel));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.bubbleMesh = new THREE.InstancedMesh(geo, mat, this.maxBubbles);
    this.bubbleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bubbleMesh.frustumCulled = false;
    this.scene.add(this.bubbleMesh);
    this.bubbles = Array.from({ length: this.maxBubbles }, () => ({
      active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
      age: 0, life: 1, maxScale: 0.3, wobblePhase: 0, popRing: true,
      color: PALETTE.cyan, isMega: false,
    }));
    this.bubbleCursor = 0;
    this._hidePool(this.bubbleMesh, this.maxBubbles, PALETTE.cyan);
  }

  // 2. Boiling Ink Pop-Rings
  _initRings() {
    this.maxRings = 220;
    const geo = new THREE.RingGeometry(0.76, 1.0, 10);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: SHARED_UNIFORMS.uTime, uBoilFps: SHARED_UNIFORMS.uBoilFps },
      side: THREE.DoubleSide, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uBoilFps;
        varying vec3 vColor;
        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        void main() {
          #ifdef USE_INSTANCING_COLOR
            vColor = instanceColor;
          #else
            vColor = vec3(0.05);
          #endif
          float frame = floor(uTime * (uBoilFps + 1.0));
          float h = hash21(position.xz * 7.0 + vec2(frame * 1.7, frame * 2.3)) * 2.0 - 1.0;
          vec3 pos = position;
          pos.xz *= (1.0 + h * 0.16);
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `varying vec3 vColor; void main() { gl_FragColor = vec4(vColor, 0.96); }`,
    });
    this.ringMesh = new THREE.InstancedMesh(geo, mat, this.maxRings);
    this.ringMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.ringMesh.frustumCulled = false;
    this.scene.add(this.ringMesh);
    this.rings = Array.from({ length: this.maxRings }, () => ({
      active: false, x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0,
      age: 0, life: 0.25, startScale: 0.2, endScale: 1.5, color: PALETTE.ink,
    }));
    this.ringCursor = 0;
    this._hidePool(this.ringMesh, this.maxRings, PALETTE.ink);
  }

  // 3. Geometric 10-Point Comic Starbursts
  _initStarbursts() {
    this.maxStars = 48;
    const shape = new THREE.Shape();
    for (let i = 0; i < 20; i++) {
      const r = i % 2 === 0 ? 1.0 : 0.44;
      const a = (i / 20) * Math.PI * 2;
      if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    shape.closePath();
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: SHARED_UNIFORMS.uTime, uBoilFps: SHARED_UNIFORMS.uBoilFps },
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uBoilFps;
        varying vec3 vColor;
        varying vec2 vLocal;
        float hash21(vec2 p) {
          p = fract(p * vec2(234.34, 435.345));
          p += dot(p, p + 34.23);
          return fract(p.x * p.y);
        }
        void main() {
          vLocal = position.xz;
          #ifdef USE_INSTANCING_COLOR
            vColor = instanceColor;
          #else
            vColor = vec3(1.0, 0.9, 0.0);
          #endif
          float frame = floor(uTime * (uBoilFps + 1.0));
          float h = hash21(floor(position.xz * 4.0) + vec2(frame * 1.9, frame * 0.8)) * 2.0 - 1.0;
          vec3 pos = position;
          pos.xz *= (1.0 + h * 0.14);
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying vec2 vLocal;
        void main() {
          vec3 col = length(vLocal) > 0.78 ? vec3(0.05, 0.05, 0.08) : vColor;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.starMesh = new THREE.InstancedMesh(geo, mat, this.maxStars);
    this.starMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.starMesh.frustumCulled = false;
    this.scene.add(this.starMesh);
    this.stars = Array.from({ length: this.maxStars }, () => ({
      active: false, x: 0, y: 0, z: 0, rot: 0, age: 0, life: 0.16, maxScale: 3.0,
    }));
    this.starCursor = 0;
    this._hidePool(this.starMesh, this.maxStars, PALETTE.yellow);
  }

  // 4. Bouncing Octahedron Shards
  _initShards() {
    this.maxShards = 300;
    const geo = new THREE.OctahedronGeometry(0.3, 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uLightDir: SHARED_UNIFORMS.uLightDir },
      vertexShader: /* glsl */ `
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        varying vec3 vColor;
        void main() {
          #ifdef USE_INSTANCING_COLOR
            vColor = instanceColor;
          #else
            vColor = vec3(1.0);
          #endif
          vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uLightDir;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        varying vec3 vColor;
        void main() {
          vec3 N = normalize(vNormalW);
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 col = mix(vColor * 0.72, min(vColor * 1.15 + 0.1, vec3(1.0)), step(0.1, dot(N, normalize(uLightDir))));
          col = mix(col, vec3(0.05, 0.05, 0.08), smoothstep(0.55, 0.65, 1.0 - max(dot(N, V), 0.0)));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.shardMesh = new THREE.InstancedMesh(geo, mat, this.maxShards);
    this.shardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.shardMesh.frustumCulled = false;
    this.scene.add(this.shardMesh);
    this.shards = Array.from({ length: this.maxShards }, () => ({
      active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
      rx: 0, ry: 0, rz: 0, vrx: 0, vry: 0, vrz: 0,
      age: 0, life: 0.6, scale: 1, stretch: 1, color: PALETTE.yellow,
    }));
    this.shardCursor = 0;
    this._hidePool(this.shardMesh, this.maxShards, PALETTE.yellow);
  }

  // 5. Ben-Day Halftone Comic Smoke Puffs
  _initPuffs() {
    this.maxPuffs = 120;
    const geo = new THREE.DodecahedronGeometry(0.7, 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: SHARED_UNIFORMS.uTime,
        uBoilFps: SHARED_UNIFORMS.uBoilFps,
        uLightDir: SHARED_UNIFORMS.uLightDir,
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uBoilFps;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        varying vec3 vColor;
        float hash31(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }
        void main() {
          #ifdef USE_INSTANCING_COLOR
            vColor = instanceColor;
          #else
            vColor = vec3(1.0);
          #endif
          float frame = floor(uTime * uBoilFps);
          float h = hash31(floor(position * 4.0) + vec3(frame * 1.37)) * 2.0 - 1.0;
          vec3 pos = position + normal * (h * 0.13);
          vec4 wp = modelMatrix * instanceMatrix * vec4(pos, 1.0);
          vWorldPos = wp.xyz;
          vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uLightDir;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        varying vec3 vColor;
        void main() {
          vec3 N = normalize(vNormalW);
          vec3 V = normalize(cameraPosition - vWorldPos);
          float NdotL = dot(N, normalize(uLightDir));
          vec2 cell = fract(gl_FragCoord.xy / 5.5) - 0.5;
          float dotMask = 1.0 - smoothstep(0.24, 0.30, length(cell));
          vec3 col = mix(vColor, vec3(0.06, 0.06, 0.09), (1.0 - step(0.15, NdotL)) * dotMask * 0.8);
          col = mix(col, vec3(0.05, 0.05, 0.08), smoothstep(0.45, 0.55, 1.0 - max(dot(N, V), 0.0)));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.puffMesh = new THREE.InstancedMesh(geo, mat, this.maxPuffs);
    this.puffMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.puffMesh.frustumCulled = false;
    this.scene.add(this.puffMesh);
    this.puffs = Array.from({ length: this.maxPuffs }, () => ({
      active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
      rx: 0, ry: 0, age: 0, life: 0.55, maxScale: 0.9, color: PALETTE.paper,
    }));
    this.puffCursor = 0;
    this._hidePool(this.puffMesh, this.maxPuffs, PALETTE.paper);
  }

  // 6. Radial Impact Speed Lines
  _initLines() {
    this.maxLines = 160;
    const geo = new THREE.ConeGeometry(0.13, 1.0, 4);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.lineMesh = new THREE.InstancedMesh(geo, mat, this.maxLines);
    this.lineMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.lineMesh.frustumCulled = false;
    this.scene.add(this.lineMesh);
    this.lines = Array.from({ length: this.maxLines }, () => ({
      active: false, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 1,
      speed: 22, length: 1.8, age: 0, life: 0.14, color: PALETTE.ink,
    }));
    this.lineCursor = 0;
    this._hidePool(this.lineMesh, this.maxLines, PALETTE.ink);
  }

  // 7. Comic Electric Zig-Zag Bolts (flat boiling bolts)
  _initBolts() {
    this.maxBolts = 80;
    const boltShape = new THREE.Shape();
    boltShape.moveTo(0.0, 0.0);
    boltShape.lineTo(0.24, 0.42);
    boltShape.lineTo(-0.18, 0.48);
    boltShape.lineTo(0.28, 1.0);
    boltShape.lineTo(-0.12, 1.02);
    boltShape.lineTo(-0.34, 0.42);
    boltShape.lineTo(0.04, 0.36);
    boltShape.lineTo(-0.16, 0.0);
    boltShape.closePath();
    const geo = new THREE.ShapeGeometry(boltShape);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: SHARED_UNIFORMS.uTime, uBoilFps: SHARED_UNIFORMS.uBoilFps },
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uBoilFps;
        varying vec3 vColor;
        varying float vEdge;
        float hash21(vec2 p) {
          p = fract(p * vec2(317.1, 149.7));
          p += dot(p, p + 29.4);
          return fract(p.x * p.y);
        }
        void main() {
          #ifdef USE_INSTANCING_COLOR
            vColor = instanceColor;
          #else
            vColor = vec3(1.0, 0.9, 0.0);
          #endif
          float frame = floor(uTime * (uBoilFps + 2.0));
          float j = (hash21(position.xz * 6.0 + vec2(frame * 2.1, frame * 1.3)) * 2.0 - 1.0) * 0.12;
          vec3 pos = position;
          pos.x += j;
          vEdge = abs(position.x);
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vEdge;
        void main() {
          vec3 col = vEdge > 0.24 ? vec3(0.05, 0.05, 0.08) : vColor;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.boltMesh = new THREE.InstancedMesh(geo, mat, this.maxBolts);
    this.boltMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.boltMesh.frustumCulled = false;
    this.scene.add(this.boltMesh);
    this.bolts = Array.from({ length: this.maxBolts }, () => ({
      active: false, x: 0, y: 0, z: 0, dx: 0, dz: 1,
      speed: 14, length: 2.2, width: 1.0, age: 0, life: 0.22,
    }));
    this.boltCursor = 0;
    this._hidePool(this.boltMesh, this.maxBolts, PALETTE.yellow);
  }

  // 8. Playfield Comic Ink Splats
  _initSplats() {
    this.maxSplats = 64;
    const shape = new THREE.Shape();
    const pts = 14;
    const radii = [1.0, 0.52, 0.88, 0.45, 1.05, 0.55, 0.78, 0.48, 0.96, 0.5, 0.82, 0.46, 0.92, 0.54];
    for (let i = 0; i < pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const r = radii[i];
      if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    shape.closePath();
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: SHARED_UNIFORMS.uTime, uBoilFps: SHARED_UNIFORMS.uBoilFps },
      side: THREE.DoubleSide, depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uBoilFps;
        varying vec3 vColor;
        varying vec2 vLocal;
        float hash21(vec2 p) {
          p = fract(p * vec2(191.3, 389.7));
          p += dot(p, p + 51.2);
          return fract(p.x * p.y);
        }
        void main() {
          vLocal = position.xz;
          #ifdef USE_INSTANCING_COLOR
            vColor = instanceColor;
          #else
            vColor = vec3(0.05);
          #endif
          float frame = floor(uTime * uBoilFps);
          float h = hash21(floor(position.xz * 5.0) + vec2(frame * 1.4, frame * 2.7)) * 2.0 - 1.0;
          vec3 pos = position;
          pos.xz *= (1.0 + h * 0.14);
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying vec2 vLocal;
        void main() {
          float r = length(vLocal);
          vec3 col = r > 0.78 ? vec3(0.05, 0.05, 0.08) : vColor;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.splatMesh = new THREE.InstancedMesh(geo, mat, this.maxSplats);
    this.splatMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.splatMesh.frustumCulled = false;
    this.scene.add(this.splatMesh);
    this.splats = Array.from({ length: this.maxSplats }, () => ({
      active: false, x: 0, y: 0.08, z: 0, rot: 0, age: 0, life: 0.85, maxScale: 1.4,
    }));
    this.splatCursor = 0;
    this._hidePool(this.splatMesh, this.maxSplats, PALETTE.cyan);
  }

  // 9. Kinetic Velocity Chevrons
  _initChevrons() {
    this.maxChevrons = 110;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.65);
    shape.lineTo(0.55, -0.35);
    shape.lineTo(0.28, -0.35);
    shape.lineTo(0, 0.18);
    shape.lineTo(-0.28, -0.35);
    shape.lineTo(-0.55, -0.35);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.chevronMesh = new THREE.InstancedMesh(geo, mat, this.maxChevrons);
    this.chevronMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.chevronMesh.frustumCulled = false;
    this.scene.add(this.chevronMesh);
    this.chevrons = Array.from({ length: this.maxChevrons }, () => ({
      active: false, x: 0, y: 0.7, z: 0, vx: 0, vy: 0, vz: 0,
      angle: 0, age: 0, life: 0.35, scale: 0.85,
    }));
    this.chevronCursor = 0;
    this._hidePool(this.chevronMesh, this.maxChevrons, PALETTE.cyan);
  }

  // 10. 3D Rising Boiling Vortex Torus Rings
  _initVortices() {
    this.maxVortices = 56;
    const geo = new THREE.TorusGeometry(1.0, 0.12, 6, 8);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: SHARED_UNIFORMS.uTime, uBoilFps: SHARED_UNIFORMS.uBoilFps },
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uBoilFps;
        varying vec3 vColor;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        float hash31(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }
        void main() {
          #ifdef USE_INSTANCING_COLOR
            vColor = instanceColor;
          #else
            vColor = vec3(0.0, 0.85, 1.0);
          #endif
          float frame = floor(uTime * uBoilFps);
          float h = hash31(floor(position * 4.0) + vec3(frame * 1.5)) * 2.0 - 1.0;
          vec3 pos = position + normal * (h * 0.08);
          vec4 wp = modelMatrix * instanceMatrix * vec4(pos, 1.0);
          vWorldPos = wp.xyz;
          vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main() {
          vec3 N = normalize(vNormalW);
          vec3 V = normalize(cameraPosition - vWorldPos);
          float rim = smoothstep(0.45, 0.56, 1.0 - max(dot(N, V), 0.0));
          vec3 col = mix(vColor, vec3(0.05, 0.05, 0.08), rim);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.vortexMesh = new THREE.InstancedMesh(geo, mat, this.maxVortices);
    this.vortexMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.vortexMesh.frustumCulled = false;
    this.scene.add(this.vortexMesh);
    this.vortices = Array.from({ length: this.maxVortices }, () => ({
      active: false, x: 0, y: 0.4, z: 0, vy: 5.5,
      startScale: 0.5, endScale: 2.6, rotY: 0, vRotY: 8.0, tilt: 0,
      age: 0, life: 0.45,
    }));
    this.vortexCursor = 0;
    this._hidePool(this.vortexMesh, this.maxVortices, PALETTE.cyan);
  }

  // 11. NEW — 3D Forked Electric Lightning Arcs (blazing cyan/yellow/white + crisp ink edge!)
  _initLightnings() {
    this.maxLightnings = 96;
    const geo = createLightningGeometry();
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: SHARED_UNIFORMS.uTime, uBoilFps: SHARED_UNIFORMS.uBoilFps },
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uBoilFps;
        varying vec3 vColor;
        varying vec2 vUv;
        float hash31(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING_COLOR
            vColor = instanceColor;
          #else
            vColor = vec3(0.0, 0.85, 1.0);
          #endif
          float frame = floor(uTime * (uBoilFps + 3.0));
          vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float seed = hash31(floor(instOrigin * 2.0) + vec3(frame * 1.9));
          float jx = (hash31(vec3(floor(position.z * 7.0), frame * 2.3, seed * 13.0)) * 2.0 - 1.0) * 0.16;
          float jy = (hash31(vec3(floor(position.z * 7.0) + 5.1, frame * 1.7, seed * 9.0)) * 2.0 - 1.0) * 0.14;
          vec3 pos = position;
          float midMask = sin(clamp(uv.y, 0.0, 1.0) * 3.14159);
          pos.x += jx * midMask;
          pos.y += jy * midMask;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying vec2 vUv;
        void main() {
          float edge = abs(vUv.x - 0.5) * 2.0;
          vec3 core = mix(vec3(1.0, 0.995, 0.95), vColor, smoothstep(0.18, 0.48, edge));
          vec3 col = edge > 0.72 ? vec3(0.05, 0.05, 0.08) : core;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.lightningMesh = new THREE.InstancedMesh(geo, mat, this.maxLightnings);
    this.lightningMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.lightningMesh.frustumCulled = false;
    this.scene.add(this.lightningMesh);
    this.lightnings = Array.from({ length: this.maxLightnings }, () => ({
      active: false, x: 0, y: 1.0, z: 0, dx: 0, dy: 1, dz: 0,
      speed: 4, length: 3.0, width: 1.0, roll: 0, age: 0, life: 0.24,
    }));
    this.lightningCursor = 0;
    this._hidePool(this.lightningMesh, this.maxLightnings, PALETTE.cyan);
  }

  // 12. NEW — Spiral Comic Confetti Ribbons (fluttering CMYK ribbons with crisp ink border!)
  _initConfettis() {
    this.maxConfettis = 180;
    const geo = new THREE.PlaneGeometry(0.42, 0.92, 2, 5);
    const posAttr = geo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const py = posAttr.getY(i);
      const t = (py / 0.92) + 0.5;
      posAttr.setZ(i, Math.sin(t * Math.PI * 1.65) * 0.095);
    }
    geo.computeVertexNormals();
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: SHARED_UNIFORMS.uTime,
        uBoilFps: SHARED_UNIFORMS.uBoilFps,
        uLightDir: SHARED_UNIFORMS.uLightDir,
      },
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uBoilFps;
        varying vec3 vColor;
        varying vec2 vUv;
        varying vec3 vNormalW;
        float hash21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.5);
          return fract(p.x * p.y);
        }
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING_COLOR
            vColor = instanceColor;
          #else
            vColor = vec3(1.0, 0.9, 0.0);
          #endif
          float frame = floor(uTime * uBoilFps);
          float h = (hash21(floor(uv * 5.0) + vec2(frame * 1.7, frame * 2.3)) * 2.0 - 1.0) * 0.04;
          vec3 pos = position + vec3(h, 0.0, h * 1.3);
          vec4 wp = modelMatrix * instanceMatrix * vec4(pos, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uLightDir;
        varying vec3 vColor;
        varying vec2 vUv;
        varying vec3 vNormalW;
        void main() {
          float border = max(abs(vUv.x - 0.5) * 2.0, abs(vUv.y - 0.5) * 2.0);
          vec3 N = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0);
          float lit = step(0.1, dot(N, normalize(uLightDir)));
          vec3 base = gl_FrontFacing ? vColor : vColor * 0.80;
          vec3 shaded = mix(base * 0.84, min(base * 1.15 + 0.08, vec3(1.0)), lit);
          vec3 col = border > 0.78 ? vec3(0.05, 0.05, 0.08) : shaded;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.confettiMesh = new THREE.InstancedMesh(geo, mat, this.maxConfettis);
    this.confettiMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.confettiMesh.frustumCulled = false;
    this.scene.add(this.confettiMesh);
    this.confettis = Array.from({ length: this.maxConfettis }, () => ({
      active: false, x: 0, y: 1.5, z: 0, vx: 0, vy: 0, vz: 0,
      rx: 0, ry: 0, rz: 0, vrx: 0, vry: 0, vrz: 0,
      flutterPhase: 0, flutterFreq: 9.0, flutterAmp: 2.2,
      age: 0, life: 1.35, scale: 1.0,
    }));
    this.confettiCursor = 0;
    this._hidePool(this.confettiMesh, this.maxConfettis, PALETTE.yellow);
  }

  // 13. NEW — Metallic Chrome Spark Streaks (elongated blazing white/gold needles + ink rim!)
  _initChromeSparks() {
    this.maxChromeSparks = 220;
    const geo = new THREE.OctahedronGeometry(0.13, 0);
    geo.scale(0.85, 0.85, 5.4);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uLightDir: SHARED_UNIFORMS.uLightDir },
      vertexShader: /* glsl */ `
        varying vec3 vColor;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main() {
          #ifdef USE_INSTANCING_COLOR
            vColor = instanceColor;
          #else
            vColor = vec3(1.0, 0.96, 0.72);
          #endif
          vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uLightDir;
        varying vec3 vColor;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main() {
          vec3 N = normalize(vNormalW);
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uLightDir);
          float spec = step(0.35, dot(N, normalize(L + V)));
          vec3 col = mix(vColor, vec3(1.0, 0.995, 0.96), spec * 0.82);
          float fresnel = 1.0 - max(dot(N, V), 0.0);
          col = mix(col, vec3(0.05, 0.05, 0.08), smoothstep(0.58, 0.68, fresnel));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.chromeSparkMesh = new THREE.InstancedMesh(geo, mat, this.maxChromeSparks);
    this.chromeSparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.chromeSparkMesh.frustumCulled = false;
    this.scene.add(this.chromeSparkMesh);
    this.chromeSparks = Array.from({ length: this.maxChromeSparks }, () => ({
      active: false, x: 0, y: 0.7, z: 0, vx: 0, vy: 0, vz: 0,
      scale: 1.0, length: 1.2, age: 0, life: 0.34,
    }));
    this.chromeSparkCursor = 0;
    this._hidePool(this.chromeSparkMesh, this.maxChromeSparks, 0xfff8cc);
  }

  // 14. NEW — Mach Velocity Shock Rings (perpendicular sonic-boom rings with double ink contour!)
  _initMachRings() {
    this.maxMachRings = 72;
    const geo = new THREE.RingGeometry(0.62, 1.0, 12);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: SHARED_UNIFORMS.uTime, uBoilFps: SHARED_UNIFORMS.uBoilFps },
      side: THREE.DoubleSide, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uBoilFps;
        varying vec3 vColor;
        varying float vRadial;
        float hash21(vec2 p) {
          p = fract(p * vec2(173.4, 349.1));
          p += dot(p, p + 41.2);
          return fract(p.x * p.y);
        }
        void main() {
          vRadial = length(position.xy);
          #ifdef USE_INSTANCING_COLOR
            vColor = instanceColor;
          #else
            vColor = vec3(0.0, 0.85, 1.0);
          #endif
          float frame = floor(uTime * (uBoilFps + 1.0));
          float h = (hash21(position.xy * 6.0 + vec2(frame * 1.9, frame * 1.3)) * 2.0 - 1.0) * 0.13;
          vec3 pos = position;
          pos.xy *= (1.0 + h);
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vRadial;
        void main() {
          bool isInk = (vRadial > 0.91 || vRadial < 0.69);
          float hotCore = smoothstep(0.74, 0.81, vRadial) * (1.0 - smoothstep(0.81, 0.87, vRadial));
          vec3 fill = mix(vColor, vec3(1.0, 0.995, 0.96), hotCore * 0.65);
          vec3 col = isInk ? vec3(0.05, 0.05, 0.08) : fill;
          gl_FragColor = vec4(col, 0.95);
        }
      `,
    });
    this.machRingMesh = new THREE.InstancedMesh(geo, mat, this.maxMachRings);
    this.machRingMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.machRingMesh.frustumCulled = false;
    this.scene.add(this.machRingMesh);
    this.machRings = Array.from({ length: this.maxMachRings }, () => ({
      active: false, x: 0, y: 0.65, z: 0, dx: 0, dy: 0, dz: -1,
      startScale: 0.5, endScale: 2.5, spin: 0, vSpin: 6.0,
      age: 0, life: 0.24,
    }));
    this.machRingCursor = 0;
    this._hidePool(this.machRingMesh, this.maxMachRings, PALETTE.cyan);
  }

  // 15. NEW — Giant Boiling Mega-Bubbles (11fps dramatic boil + halftone shadow + dual glossy catchlights!)
  _initMegaBubbles() {
    this.maxMegaBubbles = 48;
    const geo = new THREE.IcosahedronGeometry(1.0, 2);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: SHARED_UNIFORMS.uTime,
        uBoilFps: SHARED_UNIFORMS.uBoilFps,
        uLightDir: SHARED_UNIFORMS.uLightDir,
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uBoilFps;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        varying vec3 vColor;

        float hash31(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }

        void main() {
          #ifdef USE_INSTANCING_COLOR
            vColor = instanceColor;
          #else
            vColor = vec3(1.0, 0.0, 0.45);
          #endif
          float frame = floor(uTime * uBoilFps);
          vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float seed = hash31(floor(instOrigin * 2.0) + vec3(frame * 1.37));
          float h1 = hash31(floor(position * 4.5) + vec3(frame * 2.13 + seed * 19.0, frame * 0.91, seed * 7.7));
          float h2 = sin(position.y * 5.0 + frame * 1.7 + seed * 6.2831) * 0.5 + 0.5;
          float disp = ((h1 * 2.0 - 1.0) * 0.17) + ((h2 * 2.0 - 1.0) * 0.07);
          vec3 pos = position + normal * disp;
          vec4 worldPos = modelMatrix * instanceMatrix * vec4(pos, 1.0);
          vWorldPos = worldPos.xyz;
          vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uLightDir;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        varying vec3 vColor;
        void main() {
          vec3 N = normalize(vNormalW);
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uLightDir);
          float NdotL = dot(N, L);

          // 2-tone pop-art comic cel fill + rotated Ben-Day shadow dots
          vec3 litCol = min(vColor * 1.18 + 0.10, vec3(1.0));
          vec3 shadCol = vColor * 0.68;
          vec3 col = mix(shadCol, litCol, step(0.08, NdotL));

          float ang = 0.61;
          mat2 rot = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
          vec2 cell = fract((rot * gl_FragCoord.xy) / 6.0) - 0.5;
          float dotMask = 1.0 - smoothstep(0.22, 0.28, length(cell));
          col = mix(col, vec3(0.06, 0.06, 0.10), (1.0 - step(0.08, NdotL)) * dotMask * 0.45);

          // Dual crisp glossy comic catchlights
          vec3 H1 = normalize(L + V);
          float spec1 = pow(max(dot(N, H1), 0.0), 22.0);
          vec3 L2 = normalize(vec3(-0.6, 0.55, -0.5));
          float spec2 = pow(max(dot(N, normalize(L2 + V)), 0.0), 36.0);
          col = mix(col, vec3(1.0, 0.995, 0.96), max(step(0.46, spec1), step(0.68, spec2)));

          // Thick comic ink Fresnel outline
          float fresnel = 1.0 - max(dot(N, V), 0.0);
          col = mix(col, vec3(0.05, 0.05, 0.08), smoothstep(0.41, 0.51, fresnel));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.megaBubbleMesh = new THREE.InstancedMesh(geo, mat, this.maxMegaBubbles);
    this.megaBubbleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.megaBubbleMesh.frustumCulled = false;
    this.scene.add(this.megaBubbleMesh);
    this.megaBubbles = Array.from({ length: this.maxMegaBubbles }, () => ({
      active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
      age: 0, life: 0.9, maxScale: 1.65, wobblePhase: 0, popRing: true,
      color: PALETTE.magenta, isMega: true,
    }));
    this.megaBubbleCursor = 0;
    this._hidePool(this.megaBubbleMesh, this.maxMegaBubbles, PALETTE.magenta);
  }

  // --- Low-level Spawners (15 GPU-Instanced Types + Compatibility Aliases) ---

  spawnBubble({
    x, y = 0.35, z, vx = 0, vy = 3.0, vz = 0,
    maxScale = 0.34, life = 0.6, color = PALETTE.cyan,
    popRing = true, isMega = false,
  }) {
    if (isMega) {
      return this.spawnMegaBubble({
        x, y, z, vx, vy, vz,
        maxScale: Math.max(1.35, maxScale),
        life: Math.max(0.55, life),
        color, popRing,
      });
    }
    const idx = this.bubbleCursor;
    const b = this.bubbles[idx];
    this.bubbleCursor = (this.bubbleCursor + 1) % this.maxBubbles;
    b.active = true;
    b.x = x; b.y = y; b.z = z;
    b.vx = vx; b.vy = vy; b.vz = vz;
    b.age = 0; b.life = Math.max(0.05, life);
    b.maxScale = maxScale; b.wobblePhase = Math.random() * Math.PI * 2;
    b.popRing = popRing; b.color = color; b.isMega = false;
    this.bubbleMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.bubbleMesh.instanceColor.needsUpdate = true;
  }

  spawnMegaBubble({
    x, y = 0.72, z, vx = 0, vy = 3.2, vz = 0,
    maxScale = null, life = 0.88, color = PALETTE.magenta, popRing = true,
  }) {
    const idx = this.megaBubbleCursor;
    const b = this.megaBubbles[idx];
    this.megaBubbleCursor = (this.megaBubbleCursor + 1) % this.maxMegaBubbles;
    b.active = true;
    b.x = x; b.y = y; b.z = z;
    b.vx = vx; b.vy = vy; b.vz = vz;
    b.age = 0; b.life = Math.max(0.1, life);
    b.maxScale = maxScale != null ? maxScale : (1.35 + Math.random() * 0.8);
    b.wobblePhase = Math.random() * Math.PI * 2;
    b.popRing = popRing; b.color = color; b.isMega = true;
    this.megaBubbleMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.megaBubbleMesh.instanceColor.needsUpdate = true;
  }

  spawnRing({ x, y = 0.55, z, startScale = 0.25, endScale = 2.2, life = 0.24, color = PALETTE.ink, tiltX = 0, tiltZ = 0 }) {
    const idx = this.ringCursor;
    const r = this.rings[idx];
    this.ringCursor = (this.ringCursor + 1) % this.maxRings;
    r.active = true;
    r.x = x; r.y = y; r.z = z;
    r.rx = tiltX; r.ry = Math.random() * Math.PI; r.rz = tiltZ;
    r.age = 0; r.life = Math.max(0.04, life); r.startScale = startScale; r.endScale = endScale; r.color = color;
    this.ringMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.ringMesh.instanceColor.needsUpdate = true;
  }

  spawnStarburst({ x, y = 0.52, z, maxScale = 3.2, life = 0.16, color = PALETTE.yellow }) {
    const idx = this.starCursor;
    const st = this.stars[idx];
    this.starCursor = (this.starCursor + 1) % this.maxStars;
    st.active = true;
    st.x = x; st.y = y; st.z = z; st.rot = Math.random() * Math.PI * 2;
    st.age = 0; st.life = Math.max(0.04, life); st.maxScale = maxScale;
    this.starMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.starMesh.instanceColor.needsUpdate = true;
  }

  spawnShard({ x, y = 0.65, z, vx = 0, vy = 4.0, vz = 0, scale = 1.0, stretch = 1.35, life = 0.55, color = PALETTE.yellow }) {
    const idx = this.shardCursor;
    const s = this.shards[idx];
    this.shardCursor = (this.shardCursor + 1) % this.maxShards;
    s.active = true;
    s.x = x; s.y = y; s.z = z; s.vx = vx; s.vy = vy; s.vz = vz;
    s.rx = Math.random() * 6; s.ry = Math.random() * 6; s.rz = Math.random() * 6;
    s.vrx = (Math.random() - 0.5) * 16; s.vry = (Math.random() - 0.5) * 16; s.vrz = (Math.random() - 0.5) * 16;
    s.age = 0; s.life = Math.max(0.04, life); s.scale = scale; s.stretch = stretch; s.color = color;
    this.shardMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.shardMesh.instanceColor.needsUpdate = true;
  }

  spawnPuff({ x, y = 0.45, z, vx = 0, vy = 2.0, vz = 0, maxScale = 0.9, life = 0.5, color = PALETTE.paper }) {
    const idx = this.puffCursor;
    const p = this.puffs[idx];
    this.puffCursor = (this.puffCursor + 1) % this.maxPuffs;
    p.active = true;
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
    p.rx = Math.random() * 6; p.ry = Math.random() * 6;
    p.age = 0; p.life = Math.max(0.04, life); p.maxScale = maxScale; p.color = color;
    this.puffMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.puffMesh.instanceColor.needsUpdate = true;
  }

  spawnImpactLine({ x, y = 0.85, z, dx = 0, dy = 0.2, dz = 1, speed = 22, length = 1.7, life = 0.13, color = PALETTE.ink }) {
    const idx = this.lineCursor;
    const l = this.lines[idx];
    this.lineCursor = (this.lineCursor + 1) % this.maxLines;
    const len = Math.hypot(dx, dy, dz) || 1;
    l.active = true;
    l.x = x; l.y = y; l.z = z; l.dx = dx / len; l.dy = dy / len; l.dz = dz / len;
    l.speed = speed; l.length = length; l.age = 0; l.life = Math.max(0.04, life); l.color = color;
    this.lineMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.lineMesh.instanceColor.needsUpdate = true;
  }

  spawnSpeedLine(opts) {
    return this.spawnImpactLine(opts);
  }

  spawnBolt({ x, y = 0.95, z, dx = 0, dz = 1, speed = 13, length = 2.4, width = 1.0, life = 0.2, color = PALETTE.yellow }) {
    const idx = this.boltCursor;
    const b = this.bolts[idx];
    this.boltCursor = (this.boltCursor + 1) % this.maxBolts;
    const len = Math.hypot(dx, dz) || 1;
    b.active = true;
    b.x = x; b.y = y; b.z = z; b.dx = dx / len; b.dz = dz / len;
    b.speed = speed; b.length = length; b.width = width; b.age = 0; b.life = Math.max(0.04, life);
    this.boltMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.boltMesh.instanceColor.needsUpdate = true;
  }

  spawnLiquidDrop({ x, y = 0.6, z, vx = 0, vy = 5.0, vz = 0, scale = 0.65, life = 0.36, color = PALETTE.cyan }) {
    return this.spawnShard({ x, y, z, vx, vy, vz, scale, stretch: 1.85, life, color });
  }

  spawnSplat({ x, y = null, z, maxScale = 1.45, life = 0.95, color = PALETTE.cyan }) {
    const idx = this.splatCursor;
    const s = this.splats[idx];
    this.splatCursor = (this.splatCursor + 1) % this.maxSplats;
    s.active = true;
    s.x = x; s.y = y != null ? y : (0.08 + Math.random() * 0.03); s.z = z;
    s.rot = Math.random() * Math.PI * 2;
    s.age = 0; s.life = Math.max(0.05, life); s.maxScale = maxScale;
    this.splatMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.splatMesh.instanceColor.needsUpdate = true;
  }

  spawnInkSplat(opts) {
    return this.spawnSplat(opts);
  }

  spawnChevron({ x, y = 0.75, z, vx = 0, vy = 1.2, vz = -10, scale = 0.85, life = 0.34, color = PALETTE.cyan }) {
    const idx = this.chevronCursor;
    const c = this.chevrons[idx];
    this.chevronCursor = (this.chevronCursor + 1) % this.maxChevrons;
    c.active = true;
    c.x = x; c.y = y; c.z = z; c.vx = vx; c.vy = vy; c.vz = vz;
    c.angle = Math.atan2(vx, -vz);
    c.age = 0; c.life = Math.max(0.04, life); c.scale = scale;
    this.chevronMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.chevronMesh.instanceColor.needsUpdate = true;
  }

  spawnVortex({ x, y = 0.45, z, vy = 6.2, startScale = 0.6, endScale = 2.8, life = 0.42, color = PALETTE.cyan, tilt = 0.18 }) {
    const idx = this.vortexCursor;
    const v = this.vortices[idx];
    this.vortexCursor = (this.vortexCursor + 1) % this.maxVortices;
    v.active = true;
    v.x = x; v.y = y; v.z = z; v.vy = vy;
    v.startScale = startScale; v.endScale = endScale;
    v.rotY = Math.random() * Math.PI * 2; v.vRotY = 9.0 + Math.random() * 6.0;
    v.tilt = (Math.random() - 0.5) * tilt * 2;
    v.age = 0; v.life = Math.max(0.04, life);
    this.vortexMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.vortexMesh.instanceColor.needsUpdate = true;
  }

  spawnLightning({
    x, y = 1.0, z, dx = 0, dy = 1.0, dz = 0,
    x2 = undefined, y2 = undefined, z2 = undefined,
    length = 3.2, width = 1.0, speed = 3.5, life = 0.24, color = PALETTE.cyan, roll = null,
  }) {
    const idx = this.lightningCursor;
    const lt = this.lightnings[idx];
    this.lightningCursor = (this.lightningCursor + 1) % this.maxLightnings;
    let dirX = dx;
    let dirY = dy;
    let dirZ = dz;
    let arcLen = length;
    let arcSpeed = speed;
    if (x2 !== undefined && z2 !== undefined) {
      dirX = x2 - x;
      dirY = (y2 !== undefined ? y2 : y) - y;
      dirZ = z2 - z;
      arcLen = Math.max(0.4, Math.hypot(dirX, dirY, dirZ));
      arcSpeed = 0;
    }
    const norm = Math.hypot(dirX, dirY, dirZ);
    if (norm < 1e-5) {
      dirX = 0; dirY = 1; dirZ = 0;
    } else {
      dirX /= norm; dirY /= norm; dirZ /= norm;
    }
    lt.active = true;
    lt.x = x; lt.y = y; lt.z = z;
    lt.dx = dirX; lt.dy = dirY; lt.dz = dirZ;
    lt.length = arcLen; lt.width = width; lt.speed = arcSpeed;
    lt.roll = roll != null ? roll : Math.random() * Math.PI * 2;
    lt.age = 0; lt.life = Math.max(0.05, life);
    this.lightningMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.lightningMesh.instanceColor.needsUpdate = true;
  }

  spawnConfetti({
    x, y = 1.4, z, vx = 0, vy = 8.5, vz = 0,
    scale = 1.0, life = 1.35, color = null,
  }) {
    const idx = this.confettiCursor;
    const cf = this.confettis[idx];
    this.confettiCursor = (this.confettiCursor + 1) % this.maxConfettis;
    const hex = color != null ? color : CMYK_HEX[idx % CMYK_HEX.length];
    cf.active = true;
    cf.x = x; cf.y = y; cf.z = z;
    cf.vx = vx; cf.vy = vy; cf.vz = vz;
    cf.rx = Math.random() * 6.28; cf.ry = Math.random() * 6.28; cf.rz = Math.random() * 6.28;
    cf.vrx = (Math.random() - 0.5) * 14; cf.vry = (Math.random() - 0.5) * 16; cf.vrz = (Math.random() - 0.5) * 12;
    cf.flutterPhase = Math.random() * Math.PI * 2;
    cf.flutterFreq = 7.0 + Math.random() * 6.0;
    cf.flutterAmp = 1.6 + Math.random() * 2.2;
    cf.scale = scale;
    cf.age = 0; cf.life = Math.max(0.08, life);
    this.confettiMesh.setColorAt(idx, this.tmpColor.setHex(hex));
    this.confettiMesh.instanceColor.needsUpdate = true;
  }

  spawnChromeSpark({
    x, y = 0.75, z, vx = 0, vy = 6.0, vz = 0,
    scale = 1.0, length = 1.3, life = 0.34, color = 0xfff8cc,
  }) {
    const idx = this.chromeSparkCursor;
    const cs = this.chromeSparks[idx];
    this.chromeSparkCursor = (this.chromeSparkCursor + 1) % this.maxChromeSparks;
    cs.active = true;
    cs.x = x; cs.y = y; cs.z = z;
    cs.vx = vx; cs.vy = vy; cs.vz = vz;
    cs.scale = scale; cs.length = length;
    cs.age = 0; cs.life = Math.max(0.04, life);
    this.chromeSparkMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.chromeSparkMesh.instanceColor.needsUpdate = true;
  }

  spawnMachRing({
    x, y = 0.65, z, vx = 0, vy = 0, vz = -1,
    startScale = 0.5, endScale = 2.5, life = 0.24, color = PALETTE.cyan,
  }) {
    const idx = this.machRingCursor;
    const mr = this.machRings[idx];
    this.machRingCursor = (this.machRingCursor + 1) % this.maxMachRings;
    const len = Math.hypot(vx, vy, vz);
    mr.active = true;
    mr.x = x; mr.y = y; mr.z = z;
    if (len < 1e-5) {
      mr.dx = 0; mr.dy = 0; mr.dz = -1;
    } else {
      mr.dx = vx / len; mr.dy = vy / len; mr.dz = vz / len;
    }
    mr.startScale = startScale; mr.endScale = endScale;
    mr.spin = Math.random() * Math.PI * 2;
    mr.vSpin = 5.0 + Math.random() * 5.0;
    mr.age = 0; mr.life = Math.max(0.04, life);
    this.machRingMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.machRingMesh.instanceColor.needsUpdate = true;
  }

  // --- Event-Specific High-Craft Emitters ---

  emitBumperBurst(x, z, mainColor = PALETTE.cyan, intensity = 1.0, y = 0.65) {
    // 1. Starburst + Ink Splats + Concentric Rings
    this.spawnStarburst({ x, y: Math.max(0.48, y - 0.15), z, maxScale: 3.5 * intensity, life: 0.17, color: PALETTE.yellow });
    this.spawnRing({ x, y: y + 0.08, z, startScale: 1.0, endScale: 4.8 * intensity, life: 0.28, color: PALETTE.ink });
    this.spawnRing({ x, y: y + 0.24, z, startScale: 0.8, endScale: 3.7 * intensity, life: 0.23, color: mainColor });

    // Boiling ink splats slapped onto the playfield around the impact
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * Math.PI * 2;
      const dist = 1.6 + Math.random() * 1.4;
      this.spawnSplat({
        x: x + Math.cos(a) * dist,
        y: y > 1.2 ? y - 0.55 : null,
        z: z + Math.sin(a) * dist,
        maxScale: (0.85 + Math.random() * 0.75) * intensity,
        life: 0.85 + Math.random() * 0.45,
        color: i === 0 ? mainColor : PALETTE.ink,
      });
    }

    // Varied small / medium / big boiling bubble cauldron splash
    const bubCount = Math.round(16 * intensity);
    for (let i = 0; i < bubCount; i++) {
      const ang = (i / bubCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const spd = (3.8 + Math.random() * 9.0) * intensity;
      const col = i % 3 === 0 ? PALETTE.paper : (i % 4 === 0 ? PALETTE.yellow : mainColor);
      let maxScale;
      if (i % 6 === 0) maxScale = (0.72 + Math.random() * 0.34) * Math.min(intensity, 1.25);
      else if (i % 2 === 0) maxScale = (0.42 + Math.random() * 0.24) * Math.min(intensity, 1.25);
      else maxScale = (0.22 + Math.random() * 0.16) * Math.min(intensity, 1.25);

      this.spawnBubble({
        x: x + Math.cos(ang) * 0.8,
        y: y + Math.random() * 0.5,
        z: z + Math.sin(ang) * 0.8,
        vx: Math.cos(ang) * spd,
        vy: 3.8 + Math.random() * 5.2,
        vz: Math.sin(ang) * spd,
        maxScale,
        life: 0.42 + Math.random() * 0.48,
        color: col,
        popRing: true,
      });
    }

    // Occasional Giant Boiling Mega-Bubble on strong bumper hits!
    if (intensity >= 1.1 || Math.random() < 0.28) {
      const ang = Math.random() * Math.PI * 2;
      this.spawnMegaBubble({
        x: x + Math.cos(ang) * 0.6,
        y: y + 0.45,
        z: z + Math.sin(ang) * 0.6,
        vx: Math.cos(ang) * 2.4,
        vy: 3.2 + Math.random() * 2.2,
        vz: Math.sin(ang) * 2.4,
        maxScale: 1.4 + Math.random() * 0.55,
        life: 0.78 + Math.random() * 0.32,
        color: mainColor === PALETTE.paper ? PALETTE.magenta : mainColor,
      });
    }

    // Octahedron sparks + chrome sparks + halftone puffs + speed lines
    for (let i = 0; i < Math.round(10 * intensity); i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 9 + Math.random() * 14;
      this.spawnShard({
        x, y: y + 0.25, z,
        vx: Math.cos(ang) * spd, vy: 6.5 + Math.random() * 8, vz: Math.sin(ang) * spd,
        scale: 0.8 + Math.random() * 0.7, stretch: 1.5, life: 0.4 + Math.random() * 0.35,
        color: CMYK_HEX[i % CMYK_HEX.length],
      });
    }
    for (let i = 0; i < Math.round(5 * intensity); i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 14 + Math.random() * 12;
      this.spawnChromeSpark({
        x, y: y + 0.25, z,
        vx: Math.cos(ang) * spd, vy: 6 + Math.random() * 7, vz: Math.sin(ang) * spd,
        scale: 0.85, length: 1.25, life: 0.26 + Math.random() * 0.14,
        color: i % 2 === 0 ? 0xffffff : PALETTE.yellow,
      });
    }
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.random() * 0.5;
      this.spawnPuff({
        x: x + Math.cos(ang) * 1.0, y, z: z + Math.sin(ang) * 1.0,
        vx: Math.cos(ang) * 4.2, vy: 2.4 + Math.random() * 2.0, vz: Math.sin(ang) * 4.2,
        maxScale: 0.85 + Math.random() * 0.45, life: 0.44 + Math.random() * 0.16,
        color: i % 2 === 0 ? PALETTE.paper : mainColor,
      });
    }
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + Math.random() * 0.25;
      this.spawnImpactLine({
        x: x + Math.cos(ang) * 1.1, y: y + 0.3, z: z + Math.sin(ang) * 1.1,
        dx: Math.cos(ang), dy: 0.28, dz: Math.sin(ang),
        speed: 24 + Math.random() * 8, length: 2.0, life: 0.13,
        color: i % 2 === 0 ? PALETTE.ink : PALETTE.yellow,
      });
    }
  }

  emitElectricBurst(x, z, nx, nz, color = PALETTE.magenta, intensity = 1.0, y = 0.85) {
    // Slingshot & Center Whirl-Prism signature: Zig-Zag Comic Lightning Bolts + Boiling Sparks!
    this.spawnStarburst({ x, y: Math.max(0.5, y - 0.35), z, maxScale: 2.6 * intensity, life: 0.14, color });
    this.spawnRing({ x, y: y - 0.1, z, startScale: 0.45, endScale: 3.1 * intensity, life: 0.22, color: PALETTE.ink });

    const baseAng = Math.atan2(nz, nx);
    for (let i = 0; i < 5; i++) {
      const ang = baseAng + (Math.random() - 0.5) * 2.1;
      this.spawnBolt({
        x, y: y + 0.1 + Math.random() * 0.3, z,
        dx: Math.cos(ang), dz: Math.sin(ang),
        speed: 12 + Math.random() * 8,
        length: 2.2 + Math.random() * 1.4,
        width: 0.9 + Math.random() * 0.45,
        life: 0.2 + Math.random() * 0.08,
        color: i % 2 === 0 ? PALETTE.yellow : color,
      });
    }

    // 3D forked electric lightning arcs crackling off the hit
    for (let i = 0; i < 3; i++) {
      const ang = baseAng + (Math.random() - 0.5) * 2.0;
      this.spawnLightning({
        x, y: y + 0.15, z,
        dx: Math.cos(ang), dy: 0.35 + Math.random() * 0.65, dz: Math.sin(ang),
        length: (2.0 + Math.random() * 1.4) * intensity,
        width: 0.85, speed: 5.5, life: 0.22,
        color: i === 0 ? PALETTE.yellow : (i === 1 ? PALETTE.cyan : color),
      });
    }

    for (let i = 0; i < Math.round(11 * intensity); i++) {
      const ang = baseAng + (Math.random() - 0.5) * 1.6;
      const spd = 4.5 + Math.random() * 11;
      const maxScale = i % 4 === 0 ? (0.58 + Math.random() * 0.28) : (0.24 + Math.random() * 0.24);
      this.spawnBubble({
        x, y: y - 0.25, z,
        vx: Math.cos(ang) * spd, vy: 3.6 + Math.random() * 4.5, vz: Math.sin(ang) * spd,
        maxScale, life: 0.38 + Math.random() * 0.38,
        color: i % 3 === 0 ? PALETTE.yellow : color,
      });
    }

    for (let i = 0; i < 7; i++) {
      const ang = baseAng + (Math.random() - 0.5) * 1.5;
      const spd = 10 + Math.random() * 12;
      this.spawnShard({
        x, y, z,
        vx: Math.cos(ang) * spd, vy: 5 + Math.random() * 6, vz: Math.sin(ang) * spd,
        scale: 0.75 + Math.random() * 0.6, life: 0.36 + Math.random() * 0.25,
        color: i % 2 === 0 ? color : PALETTE.paper,
      });
    }
  }

  emitTargetShatter(x, z, nx, nz, color = PALETTE.cyan, isGem = false, y = 0.65) {
    // Drop Targets & Standup Gems: Halftone smoke + Ink Splat + Vortex Ring + Varied Bubbles + Mega-Bubble!
    this.spawnSplat({ x: x + nx * 0.7, y: y > 1.2 ? y - 0.55 : null, z: z + nz * 0.7, maxScale: 1.55, life: 1.0, color });
    this.spawnVortex({ x, y: y - 0.1, z, vy: 7.5, startScale: 0.5, endScale: 2.8, life: 0.44, color });
    if (isGem) {
      this.spawnVortex({ x, y: y + 0.3, z, vy: 9.2, startScale: 0.35, endScale: 2.2, life: 0.38, color: PALETTE.yellow });
    }
    this.emitElectricBurst(x, z, nx, nz, color, isGem ? 1.25 : 1.15, y + 0.2);

    // Extra varied medium & big bubbles + occasional mega-bubble (guaranteed on gem!)
    const baseAng = Math.atan2(nz, nx);
    for (let i = 0; i < 6; i++) {
      const ang = baseAng + (Math.random() - 0.5) * 2.2;
      const spd = 3.5 + Math.random() * 7.5;
      this.spawnBubble({
        x, y: y + 0.15, z,
        vx: Math.cos(ang) * spd, vy: 4.0 + Math.random() * 4.5, vz: Math.sin(ang) * spd,
        maxScale: i < 2 ? (0.72 + Math.random() * 0.28) : (0.34 + Math.random() * 0.28),
        life: 0.48 + Math.random() * 0.36,
        color: i % 2 === 0 ? color : PALETTE.yellow,
        popRing: true,
      });
    }
    if (isGem || Math.random() < 0.35) {
      this.spawnMegaBubble({
        x, y: y + 0.45, z,
        vx: nx * 2.5, vy: 3.6 + Math.random() * 1.8, vz: nz * 2.5,
        maxScale: isGem ? (1.55 + Math.random() * 0.5) : (1.38 + Math.random() * 0.35),
        life: 0.85,
        color: isGem ? PALETTE.yellow : color,
      });
    }

    for (let i = 0; i < 4; i++) {
      this.spawnPuff({
        x, y, z,
        vx: nx * (3 + Math.random() * 5) + (Math.random() - 0.5) * 4,
        vy: 2.8 + Math.random() * 2.5,
        vz: nz * (3 + Math.random() * 5) + (Math.random() - 0.5) * 4,
        maxScale: 0.8 + Math.random() * 0.4, life: 0.46, color: i % 2 === 0 ? PALETTE.paper : color,
      });
    }
    for (let i = 0; i < 6; i++) {
      const ang = baseAng + (Math.random() - 0.5) * 1.9;
      const spd = 13 + Math.random() * 11;
      this.spawnChromeSpark({
        x, y: y + 0.2, z,
        vx: Math.cos(ang) * spd, vy: 5 + Math.random() * 6, vz: Math.sin(ang) * spd,
        scale: 0.85, length: 1.2, life: 0.28, color: i % 2 === 0 ? 0xffffff : PALETTE.yellow,
      });
    }
  }

  emitSpinnerTick(x, z, dirZ = -1) {
    // Crisp Kinetic Chevrons + chrome spark + boiling bubble fired on spinner half-turn!
    const col = Math.random() < 0.5 ? PALETTE.cyan : PALETTE.yellow;
    this.spawnChevron({
      x: x + (Math.random() - 0.5) * 0.9,
      y: 0.95,
      z,
      vx: (Math.random() - 0.5) * 4.5,
      vy: 2.5 + Math.random() * 2.2,
      vz: dirZ * (9 + Math.random() * 6),
      scale: 0.8 + Math.random() * 0.35,
      life: 0.32,
      color: col,
    });
    this.spawnChromeSpark({
      x: x + (Math.random() - 0.5) * 0.7, y: 0.9, z,
      vx: (Math.random() - 0.5) * 10, vy: 7 + Math.random() * 5, vz: dirZ * (8 + Math.random() * 6),
      scale: 0.75, length: 1.15, life: 0.24, color: 0xffffff,
    });
    this.spawnBubble({
      x: x + (Math.random() - 0.5) * 0.7, y: 0.7, z,
      vx: (Math.random() - 0.5) * 5, vy: 3.5 + Math.random() * 3, vz: dirZ * 5,
      maxScale: 0.26, life: 0.32, color: PALETTE.magenta, popRing: true,
    });
  }

  emitSaucerCharge(x, z) {
    this.spawnVortex({ x, y: 0.35, z, vy: 6.5, startScale: 1.8, endScale: 0.45, life: 0.32, color: PALETTE.cyan });
    this.spawnBubble({
      x: x + (Math.random() - 0.5) * 1.1, y: 0.35, z: z + (Math.random() - 0.5) * 1.1,
      vx: 0, vy: 4.5, vz: 0, maxScale: 0.34, life: 0.35, color: PALETTE.yellow, popRing: true,
    });
  }

  emitSaucerEject(x, z, dx, dz) {
    this.emitBumperBurst(x, z, PALETTE.cyan, 1.35);
    for (let i = 0; i < 3; i++) {
      this.spawnVortex({
        x, y: 0.4 + i * 0.55, z,
        vy: 7.5 + i * 2.2, startScale: 0.65, endScale: 3.4, life: 0.48,
        color: CMYK_HEX[i % 3],
      });
    }
    for (let i = 0; i < 5; i++) {
      this.spawnChevron({
        x, y: 0.85, z,
        vx: dx * (14 + i * 3) + (Math.random() - 0.5) * 3,
        vy: 2.0 + i * 0.8,
        vz: dz * (14 + i * 3) + (Math.random() - 0.5) * 3,
        scale: 1.0, life: 0.38, color: i % 2 === 0 ? PALETTE.yellow : PALETTE.cyan,
      });
    }
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2;
      this.spawnConfetti({
        x, y: 1.1, z,
        vx: Math.cos(a) * (4 + Math.random() * 6),
        vy: 8 + Math.random() * 5,
        vz: Math.sin(a) * (4 + Math.random() * 6),
        scale: 0.85, life: 1.1, color: CMYK_HEX[i % CMYK_HEX.length],
      });
    }
  }

  emitFlipperHit(x, z, vx, vz, y = 0.65) {
    this.spawnRing({ x, y, z, startScale: 0.28, endScale: 1.95, life: 0.16, color: PALETTE.yellow });
    this.spawnChevron({
      x, y: y + 0.08, z,
      vx: vx * 0.45, vy: 2.0, vz: vz * 0.45,
      scale: 0.78, life: 0.24, color: PALETTE.cyan,
    });
    // Crisp Ben-Day halftone dust puffs on flipper slap
    for (let i = 0; i < 2; i++) {
      this.spawnPuff({
        x: x + (Math.random() - 0.5) * 0.5,
        y: y - 0.08,
        z: z + (Math.random() - 0.5) * 0.5,
        vx: vx * 0.12 + (Math.random() - 0.5) * 3.5,
        vy: 2.0 + Math.random() * 1.8,
        vz: vz * 0.12 + (Math.random() - 0.5) * 3.5,
        maxScale: 0.62 + Math.random() * 0.28,
        life: 0.34 + Math.random() * 0.12,
        color: i === 0 ? PALETTE.paper : PALETTE.yellow,
      });
    }
    // Blazing metallic chrome spark streaks shooting off the flipper contact
    const baseAng = Math.atan2(vz || -1, vx || 0);
    for (let i = 0; i < 5; i++) {
      const ang = baseAng + (Math.random() - 0.5) * 1.25;
      const spd = 14 + Math.random() * 14;
      this.spawnChromeSpark({
        x, y: y + 0.1, z,
        vx: Math.cos(ang) * spd,
        vy: 4.5 + Math.random() * 5.5,
        vz: Math.sin(ang) * spd,
        scale: 0.8 + Math.random() * 0.35,
        length: 1.25,
        life: 0.24 + Math.random() * 0.12,
        color: i % 2 === 0 ? 0xffffff : PALETTE.yellow,
      });
    }
    for (let i = 0; i < 6; i++) {
      this.spawnBubble({
        x: x + (Math.random() - 0.5) * 0.45, y: y - 0.1, z: z + (Math.random() - 0.5) * 0.45,
        vx: vx * 0.22 + (Math.random() - 0.5) * 5,
        vy: 3.2 + Math.random() * 3.5,
        vz: vz * 0.22 + (Math.random() - 0.5) * 5,
        maxScale: 0.22 + Math.random() * 0.24, life: 0.32 + Math.random() * 0.25,
        color: i % 2 === 0 ? PALETTE.cyan : PALETTE.yellow,
        popRing: i < 4,
      });
    }
  }

  emitBallTrail(x, y, z, vx, vz, color = PALETTE.cyan, onRamp = false, vy = 0) {
    this.spawnBubble({
      x: x + (Math.random() - 0.5) * 0.35,
      y: y + (Math.random() - 0.5) * 0.2,
      z: z + (Math.random() - 0.5) * 0.35,
      vx: (Math.random() - 0.5) * 1.4,
      vy: 1.8 + Math.random() * 2.2,
      vz: (Math.random() - 0.5) * 1.4,
      maxScale: onRamp ? 0.26 : 0.17 + Math.random() * 0.14,
      life: 0.3 + Math.random() * 0.22,
      color,
      popRing: Math.random() < 0.45,
    });
    if (onRamp && Math.random() < 0.45) {
      this.spawnChevron({
        x, y: y + 0.15, z,
        vx: vx * 0.2, vy: 1.5, vz: vz * 0.2,
        scale: 0.65, life: 0.26, color: PALETTE.yellow,
      });
    }
    const speed = Math.hypot(vx || 0, vy || 0, vz || 0);
    if (speed > 36) {
      this.spawnMachRing({
        x, y: y + 0.06, z,
        vx, vy, vz,
        startScale: 0.48,
        endScale: 1.85 + Math.min(1.15, (speed - 36) * 0.045),
        life: 0.22,
        color: speed > 48 ? PALETTE.yellow : color,
      });
      if (speed > 44) {
        this.spawnChromeSpark({
          x, y: y + 0.05, z,
          vx: -vx * 0.2 + (Math.random() - 0.5) * 4,
          vy: 2.0 + Math.random() * 3.0,
          vz: -vz * 0.2 + (Math.random() - 0.5) * 4,
          scale: 0.72, length: 1.3, life: 0.2, color: 0xffffff,
        });
      }
    }
  }

  emitPlungerLaunch(x, z, power01) {
    for (let i = 0; i < 6; i++) {
      this.spawnPuff({
        x: x + (Math.random() - 0.5) * 0.85, y: 0.5, z: z + (Math.random() - 0.5) * 0.5,
        vx: (Math.random() - 0.5) * 3.5, vy: 2.2 + Math.random() * 3.0, vz: 1.8 + Math.random() * 3.0,
        maxScale: 0.7 + power01 * 0.55, life: 0.42 + Math.random() * 0.18,
        color: i % 2 === 0 ? PALETTE.paper : PALETTE.yellow,
      });
    }
    for (let i = 0; i < 4; i++) {
      this.spawnChevron({
        x, y: 0.85, z: z - i * 0.6,
        vx: (Math.random() - 0.5) * 1.2, vy: 1.5, vz: -(14 + power01 * 12),
        scale: 0.9, life: 0.32, color: i % 2 === 0 ? PALETTE.cyan : PALETTE.yellow,
      });
    }
    for (let i = 0; i < 6; i++) {
      this.spawnChromeSpark({
        x: x + (Math.random() - 0.5) * 0.6, y: 0.75, z,
        vx: (Math.random() - 0.5) * 6, vy: 5 + Math.random() * 5, vz: -(12 + power01 * 14),
        scale: 0.8, length: 1.4, life: 0.28, color: i % 2 === 0 ? 0xffffff : PALETTE.yellow,
      });
    }
    if (power01 > 0.72) {
      this.spawnMachRing({
        x, y: 0.7, z: z - 1.1,
        vx: 0, vy: 0, vz: -1,
        startScale: 0.55, endScale: 2.6, life: 0.24, color: PALETTE.yellow,
      });
    }
    this.emitElectricBurst(x, z, 0, -1, PALETTE.yellow, 0.8 + power01 * 0.5);
  }

  emitMultiballEruption() {
    const spots = [
      { x: -4.6, z: -12.6, col: PALETTE.cyan },
      { x: 4.6, z: -12.6, col: PALETTE.magenta },
      { x: 0.0, z: -7.2, col: PALETTE.yellow },
      { x: 0.0, z: 1.8, col: PALETTE.crimson },
    ];
    for (const s of spots) {
      this.emitBumperBurst(s.x, s.z, s.col, 1.25);
      this.spawnVortex({ x: s.x, y: 0.5, z: s.z, vy: 8.5, startScale: 0.7, endScale: 4.0, life: 0.55, color: s.col });
      this.spawnMegaBubble({
        x: s.x, y: 1.0, z: s.z,
        vx: (Math.random() - 0.5) * 3.0, vy: 3.8 + Math.random() * 2.0, vz: (Math.random() - 0.5) * 3.0,
        maxScale: 1.55 + Math.random() * 0.55, life: 0.95, color: s.col,
      });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.random() * 0.4;
        this.spawnConfetti({
          x: s.x, y: 1.6, z: s.z,
          vx: Math.cos(a) * (4 + Math.random() * 7),
          vy: 9 + Math.random() * 6,
          vz: Math.sin(a) * (4 + Math.random() * 7),
          scale: 0.95 + Math.random() * 0.3,
          life: 1.35 + Math.random() * 0.45,
          color: CMYK_HEX[i % CMYK_HEX.length],
        });
      }
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * Math.PI * 2;
        this.spawnLightning({
          x: s.x, y: 1.1, z: s.z,
          dx: Math.cos(a) * 0.7, dy: 0.8 + Math.random() * 0.5, dz: Math.sin(a) * 0.7,
          length: 3.6, width: 1.1, speed: 4.5, life: 0.28,
          color: i % 2 === 0 ? PALETTE.yellow : s.col,
        });
      }
    }
  }

  // --- Brand-New Pinball Toy & Scoring Emitters ---

  emitSpinnerBurst(x, y = 0.85, z = 0, intensity = 1) {
    const k = Math.max(0.5, intensity);
    this.spawnRing({ x, y: y + 0.1, z, startScale: 0.35, endScale: 2.6 * k, life: 0.2, color: PALETTE.yellow });

    // Metallic chrome spark fountain
    const sparkCount = Math.min(18, Math.round(8 * k));
    for (let i = 0; i < sparkCount; i++) {
      const ang = (i / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const spd = (10 + Math.random() * 14) * Math.min(k, 1.6);
      this.spawnChromeSpark({
        x: x + (Math.random() - 0.5) * 0.7,
        y: y + 0.15,
        z: z + (Math.random() - 0.5) * 0.4,
        vx: Math.cos(ang) * spd * 0.7,
        vy: 8.5 + Math.random() * 8.5,
        vz: Math.sin(ang) * spd,
        scale: 0.85 + Math.random() * 0.35,
        length: 1.35,
        life: 0.28 + Math.random() * 0.14,
        color: i % 2 === 0 ? 0xffffff : PALETTE.yellow,
      });
    }

    // Rising big score-bubbles
    const bubCount = Math.min(12, Math.round(5 * k));
    for (let i = 0; i < bubCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      this.spawnBubble({
        x: x + Math.cos(ang) * 0.6,
        y: y + 0.1,
        z: z + Math.sin(ang) * 0.5,
        vx: Math.cos(ang) * (2.0 + Math.random() * 3.5),
        vy: 4.8 + Math.random() * 4.5,
        vz: Math.sin(ang) * (2.0 + Math.random() * 3.5),
        maxScale: 0.46 + Math.random() * 0.46,
        life: 0.48 + Math.random() * 0.32,
        color: CMYK_HEX[i % 4],
        popRing: true,
      });
    }
    if (k >= 1.45) {
      this.spawnMegaBubble({
        x, y: y + 0.4, z,
        vx: (Math.random() - 0.5) * 2.0, vy: 4.2, vz: (Math.random() - 0.5) * 2.0,
        maxScale: 1.42 + Math.random() * 0.45, life: 0.82, color: PALETTE.cyan,
      });
    }

    // Comic speed lines + kinetic chevrons
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + Math.random() * 0.3;
      this.spawnImpactLine({
        x: x + Math.cos(ang) * 0.6, y: y + 0.25, z: z + Math.sin(ang) * 0.6,
        dx: Math.cos(ang), dy: 0.45, dz: Math.sin(ang),
        speed: 22 + Math.random() * 8, length: 1.85, life: 0.14,
        color: i % 2 === 0 ? PALETTE.ink : PALETTE.cyan,
      });
    }
    for (let i = 0; i < 2; i++) {
      this.spawnChevron({
        x: x + (Math.random() - 0.5) * 0.8, y: y + 0.25, z,
        vx: (Math.random() - 0.5) * 3.5, vy: 3.5 + i * 1.2, vz: -(10 + Math.random() * 6),
        scale: 0.9, life: 0.3, color: i === 0 ? PALETTE.yellow : PALETTE.cyan,
      });
    }
  }

  emitCaptiveBash(x, y = 0.75, z = 0, isTargetHit = false) {
    // Blazing starburst + concentric rings
    this.spawnStarburst({
      x, y: y - 0.05, z,
      maxScale: isTargetHit ? 4.4 : 2.9,
      life: isTargetHit ? 0.2 : 0.15,
      color: isTargetHit ? PALETTE.yellow : PALETTE.paper,
    });
    this.spawnRing({ x, y: y + 0.08, z, startScale: 0.45, endScale: isTargetHit ? 4.5 : 3.0, life: 0.24, color: PALETTE.ink });
    this.spawnRing({ x, y: y + 0.18, z, startScale: 0.35, endScale: isTargetHit ? 3.5 : 2.3, life: 0.2, color: PALETTE.yellow });

    // Chrome spark shower from steel-on-steel captive collision
    const sparkCount = isTargetHit ? 16 : 10;
    for (let i = 0; i < sparkCount; i++) {
      const ang = (i / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const spd = 13 + Math.random() * 16;
      this.spawnChromeSpark({
        x, y: y + 0.15, z,
        vx: Math.cos(ang) * spd,
        vy: 6.0 + Math.random() * 9.0,
        vz: Math.sin(ang) * spd,
        scale: 0.9 + Math.random() * 0.4,
        length: 1.45,
        life: 0.3 + Math.random() * 0.16,
        color: i % 3 === 0 ? 0xffffff : PALETTE.yellow,
      });
    }

    // Score-bubbles + Giant Mega-Bubbles
    for (let i = 0; i < (isTargetHit ? 10 : 6); i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 3.5 + Math.random() * 7.5;
      this.spawnBubble({
        x: x + Math.cos(ang) * 0.5, y: y + 0.15, z: z + Math.sin(ang) * 0.5,
        vx: Math.cos(ang) * spd, vy: 4.0 + Math.random() * 4.5, vz: Math.sin(ang) * spd,
        maxScale: 0.34 + Math.random() * 0.48, life: 0.45 + Math.random() * 0.35,
        color: i % 2 === 0 ? PALETTE.yellow : PALETTE.cyan, popRing: true,
      });
    }
    const megaCount = isTargetHit ? 2 : 1;
    for (let i = 0; i < megaCount; i++) {
      const ang = i * Math.PI + Math.random() * 0.8;
      this.spawnMegaBubble({
        x: x + Math.cos(ang) * 0.6, y: y + 0.45, z: z + Math.sin(ang) * 0.6,
        vx: Math.cos(ang) * 2.4, vy: 3.4 + i * 1.1, vz: Math.sin(ang) * 2.4,
        maxScale: isTargetHit ? (1.6 + Math.random() * 0.5) : (1.38 + Math.random() * 0.35),
        life: 0.86 + Math.random() * 0.2,
        color: i === 0 ? PALETTE.yellow : PALETTE.magenta,
      });
    }

    // Rear multiplier target hit: electric lightning arcs + vortex + confetti burst!
    if (isTargetHit) {
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + Math.random() * 0.3;
        this.spawnLightning({
          x, y: y + 0.25, z,
          dx: Math.cos(ang) * 0.8, dy: 0.65 + Math.random() * 0.5, dz: Math.sin(ang) * 0.8,
          length: 3.4 + Math.random() * 1.2, width: 1.05, speed: 4.5, life: 0.28,
          color: i % 2 === 0 ? PALETTE.yellow : PALETTE.cyan,
        });
      }
      this.spawnVortex({ x, y: y + 0.1, z, vy: 8.2, startScale: 0.6, endScale: 3.6, life: 0.48, color: PALETTE.yellow });
      for (let i = 0; i < 10; i++) {
        const ang = Math.random() * Math.PI * 2;
        this.spawnConfetti({
          x, y: y + 0.7, z,
          vx: Math.cos(ang) * (4 + Math.random() * 6),
          vy: 8 + Math.random() * 5,
          vz: Math.sin(ang) * (4 + Math.random() * 6),
          scale: 0.9, life: 1.25, color: CMYK_HEX[i % CMYK_HEX.length],
        });
      }
    }
  }

  emitMagnetZap(x, y = 0.75, z = 0) {
    // Swirling electric cyan/yellow lightning arcs
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + Math.random() * 0.25;
      const sx = x + Math.cos(ang) * 1.25;
      const sz = z + Math.sin(ang) * 1.25;
      // Tangent-swirling arc curving around & upward from the magnet ring
      this.spawnLightning({
        x: sx, y: y + 0.15 + (i % 2) * 0.2, z: sz,
        dx: -Math.sin(ang) * 0.85 - Math.cos(ang) * 0.3,
        dy: 0.55 + Math.random() * 0.45,
        dz: Math.cos(ang) * 0.85 - Math.sin(ang) * 0.3,
        length: 2.6 + Math.random() * 1.1,
        width: 0.95, speed: 3.5, life: 0.25,
        color: i % 3 === 0 ? PALETTE.yellow : (i % 3 === 1 ? PALETTE.cyan : PALETTE.paper),
      });
    }

    // Vortex rings + shock ring
    this.spawnVortex({ x, y: y + 0.05, z, vy: 7.2, startScale: 1.9, endScale: 0.55, life: 0.38, color: PALETTE.cyan });
    this.spawnVortex({ x, y: y + 0.35, z, vy: 8.6, startScale: 0.65, endScale: 2.8, life: 0.42, color: PALETTE.magenta });
    this.spawnRing({ x, y: y + 0.1, z, startScale: 0.4, endScale: 3.0, life: 0.22, color: PALETTE.cyan });

    // Rising swirling bubbles
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      this.spawnBubble({
        x: x + Math.cos(ang) * 0.85,
        y: y + 0.1,
        z: z + Math.sin(ang) * 0.85,
        vx: -Math.sin(ang) * 3.5,
        vy: 4.5 + Math.random() * 4.0,
        vz: Math.cos(ang) * 3.5,
        maxScale: 0.32 + Math.random() * 0.4,
        life: 0.44 + Math.random() * 0.32,
        color: i % 2 === 0 ? PALETTE.cyan : PALETTE.yellow,
        popRing: true,
      });
    }
  }

  emitKickbackBlast(x, y = 0.7, z = 0) {
    this.spawnStarburst({ x, y: y - 0.05, z, maxScale: 3.4, life: 0.18, color: PALETTE.yellow });
    this.spawnRing({ x, y: y + 0.08, z, startScale: 0.5, endScale: 3.8, life: 0.24, color: PALETTE.ink });
    this.spawnMachRing({
      x, y: y + 0.15, z: z - 0.8,
      vx: 0, vy: 0.08, vz: -1,
      startScale: 0.55, endScale: 2.8, life: 0.24, color: PALETTE.yellow,
    });

    // Dramatic upward lightning bolts firing up the left outlane (-Z) and skyward (+Y)
    for (let i = 0; i < 6; i++) {
      this.spawnLightning({
        x: x + (Math.random() - 0.5) * 0.9,
        y: y + 0.15,
        z: z + (Math.random() - 0.5) * 0.5,
        dx: (Math.random() - 0.5) * 0.35,
        dy: 0.35 + Math.random() * 0.55,
        dz: -0.95,
        length: 3.4 + Math.random() * 1.4,
        width: 1.05, speed: 9.0, life: 0.26,
        color: i % 2 === 0 ? PALETTE.yellow : (i % 3 === 0 ? PALETTE.paper : PALETTE.cyan),
      });
    }

    // Chevron boost arrows shooting up the lane
    for (let i = 0; i < 5; i++) {
      this.spawnChevron({
        x: x + (Math.random() - 0.5) * 0.65,
        y: y + 0.2 + i * 0.1,
        z: z - i * 0.65,
        vx: (Math.random() - 0.5) * 1.8,
        vy: 1.8 + i * 0.4,
        vz: -(18 + i * 2.5),
        scale: 0.98, life: 0.34,
        color: i % 2 === 0 ? PALETTE.yellow : PALETTE.cyan,
      });
    }

    // Halftone dust puffs
    for (let i = 0; i < 5; i++) {
      this.spawnPuff({
        x: x + (Math.random() - 0.5) * 1.1,
        y, z: z + (Math.random() - 0.5) * 0.8,
        vx: (Math.random() - 0.5) * 4.2,
        vy: 2.5 + Math.random() * 2.4,
        vz: -(2.0 + Math.random() * 4.0),
        maxScale: 0.85 + Math.random() * 0.4,
        life: 0.46 + Math.random() * 0.16,
        color: i % 2 === 0 ? PALETTE.paper : PALETTE.yellow,
      });
    }

    // Big yellow bubbles + 1 giant yellow Mega-Bubble + chrome sparks
    for (let i = 0; i < 8; i++) {
      this.spawnBubble({
        x: x + (Math.random() - 0.5) * 1.0,
        y: y + 0.1,
        z: z + (Math.random() - 0.5) * 0.8,
        vx: (Math.random() - 0.5) * 5.0,
        vy: 4.5 + Math.random() * 4.5,
        vz: -(4.0 + Math.random() * 8.0),
        maxScale: 0.48 + Math.random() * 0.45,
        life: 0.48 + Math.random() * 0.32,
        color: i % 3 === 0 ? PALETTE.paper : PALETTE.yellow,
        popRing: true,
      });
    }
    this.spawnMegaBubble({
      x, y: y + 0.45, z: z - 0.4,
      vx: 0, vy: 4.2, vz: -3.2,
      maxScale: 1.55 + Math.random() * 0.4, life: 0.84, color: PALETTE.yellow,
    });
    for (let i = 0; i < 6; i++) {
      this.spawnChromeSpark({
        x, y: y + 0.2, z,
        vx: (Math.random() - 0.5) * 8, vy: 6 + Math.random() * 6, vz: -(14 + Math.random() * 10),
        scale: 0.85, length: 1.4, life: 0.28, color: 0xffffff,
      });
    }
  }

  emitDeckDrop(x, y = 0.7, z = 0, viaHole = false) {
    // Starburst + concentric ink/cyan landing rings + splat
    this.spawnStarburst({ x, y: Math.max(0.45, y - 0.08), z, maxScale: viaHole ? 3.8 : 3.0, life: 0.18, color: viaHole ? PALETTE.cyan : PALETTE.yellow });
    this.spawnRing({ x, y: y + 0.08, z, startScale: 0.55, endScale: viaHole ? 4.6 : 3.6, life: 0.26, color: PALETTE.ink });
    this.spawnRing({ x, y: y + 0.18, z, startScale: 0.4, endScale: viaHole ? 3.6 : 2.8, life: 0.22, color: PALETTE.cyan });
    this.spawnSplat({ x, y: y > 1.2 ? y - 0.55 : null, z, maxScale: 1.6, life: 0.9, color: viaHole ? PALETTE.cyan : PALETTE.magenta });

    // Comic cloud puff ring expanding 360 degrees
    const puffCount = viaHole ? 8 : 6;
    for (let i = 0; i < puffCount; i++) {
      const ang = (i / puffCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
      const spd = 4.5 + Math.random() * 2.8;
      this.spawnPuff({
        x: x + Math.cos(ang) * 0.8,
        y: y + 0.05,
        z: z + Math.sin(ang) * 0.8,
        vx: Math.cos(ang) * spd,
        vy: 2.2 + Math.random() * 1.8,
        vz: Math.sin(ang) * spd,
        maxScale: 0.82 + Math.random() * 0.38,
        life: 0.48 + Math.random() * 0.16,
        color: i % 2 === 0 ? PALETTE.paper : PALETTE.cyan,
      });
    }

    // Bubbling splash fountain
    const bubCount = viaHole ? 14 : 10;
    for (let i = 0; i < bubCount; i++) {
      const ang = (i / bubCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const spd = 3.2 + Math.random() * 6.5;
      this.spawnBubble({
        x: x + Math.cos(ang) * 0.55,
        y: y + 0.1,
        z: z + Math.sin(ang) * 0.55,
        vx: Math.cos(ang) * spd,
        vy: 5.0 + Math.random() * 5.2,
        vz: Math.sin(ang) * spd,
        maxScale: 0.3 + Math.random() * 0.52,
        life: 0.45 + Math.random() * 0.38,
        color: CMYK_HEX[i % 4],
        popRing: true,
      });
    }

    if (viaHole) {
      this.spawnVortex({ x, y: y + 0.1, z, vy: 8.5, startScale: 0.7, endScale: 3.6, life: 0.46, color: PALETTE.cyan });
      this.spawnMegaBubble({
        x, y: y + 0.45, z,
        vx: 0, vy: 4.5, vz: 0,
        maxScale: 1.55 + Math.random() * 0.45, life: 0.85, color: PALETTE.cyan,
      });
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        this.spawnChromeSpark({
          x, y: y + 0.2, z,
          vx: Math.cos(ang) * 12, vy: 7 + Math.random() * 5, vz: Math.sin(ang) * 12,
          scale: 0.85, length: 1.3, life: 0.28, color: 0xffffff,
        });
      }
    }
  }

  emitMultiplierCelebration(x, y = 1.0, z = 0, mult = 2) {
    const multScale = Math.min(1.5, 0.9 + (Math.max(2, mult) - 2) * 0.08);

    // Big golden starburst + stacked golden vortex rings
    this.spawnStarburst({ x, y: Math.max(0.5, y - 0.1), z, maxScale: 4.6 * multScale, life: 0.22, color: PALETTE.yellow });
    for (let i = 0; i < 3; i++) {
      this.spawnVortex({
        x, y: y + i * 0.45, z,
        vy: 7.5 + i * 2.2,
        startScale: 0.65 + i * 0.2,
        endScale: (3.6 + i * 0.6) * multScale,
        life: 0.52 + i * 0.06,
        color: i === 1 ? PALETTE.paper : PALETTE.yellow,
      });
    }

    // Huge spiral CMYK confetti burst!
    const confettiCount = Math.min(40, Math.round(28 * multScale));
    for (let i = 0; i < confettiCount; i++) {
      const ang = (i / confettiCount) * Math.PI * 4 + (Math.random() - 0.5) * 0.4;
      const spd = 4.5 + Math.random() * 9.5;
      this.spawnConfetti({
        x: x + Math.cos(ang) * 0.6,
        y: y + 0.5 + Math.random() * 0.8,
        z: z + Math.sin(ang) * 0.6,
        vx: Math.cos(ang) * spd,
        vy: 9.5 + Math.random() * 7.5,
        vz: Math.sin(ang) * spd,
        scale: 0.9 + Math.random() * 0.45,
        life: 1.35 + Math.random() * 0.55,
        color: CMYK_HEX[i % CMYK_HEX.length],
      });
    }

    // Crackling electric lightning arcs
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + Math.random() * 0.2;
      this.spawnLightning({
        x, y: y + 0.3, z,
        dx: Math.cos(ang) * 0.75, dy: 0.75 + Math.random() * 0.55, dz: Math.sin(ang) * 0.75,
        length: 3.6 + Math.random() * 1.4, width: 1.1, speed: 5.0, life: 0.3,
        color: i % 3 === 0 ? PALETTE.yellow : (i % 3 === 1 ? PALETTE.cyan : PALETTE.paper),
      });
    }

    // 4 Giant Boiling Mega-Bubbles rising in a CMYK crown!
    const crownColors = [PALETTE.cyan, PALETTE.magenta, PALETTE.yellow, PALETTE.crimson];
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + 0.35;
      this.spawnMegaBubble({
        x: x + Math.cos(ang) * 1.1,
        y: y + 0.5 + i * 0.15,
        z: z + Math.sin(ang) * 1.1,
        vx: Math.cos(ang) * 2.8,
        vy: 3.6 + Math.random() * 2.0,
        vz: Math.sin(ang) * 2.8,
        maxScale: 1.45 + Math.random() * 0.65,
        life: 0.85 + i * 0.08,
        color: crownColors[i],
      });
    }

    // Blazing chrome spark halo
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      this.spawnChromeSpark({
        x, y: y + 0.35, z,
        vx: Math.cos(ang) * (12 + Math.random() * 8),
        vy: 7 + Math.random() * 6,
        vz: Math.sin(ang) * (12 + Math.random() * 8),
        scale: 0.95, length: 1.5, life: 0.32,
        color: i % 2 === 0 ? 0xffffff : PALETTE.yellow,
      });
    }
  }

  emitBubblePopSparkle(x, y = 0.9, z = 0, color = PALETTE.yellow, isMega = false) {
    // Crisp spark/confetti burst when a big/mega bubble pops for points (spawns NO new bubbles!)
    const sparkCount = isMega ? 6 : 3;
    for (let i = 0; i < sparkCount; i++) {
      const ang = (i / sparkCount) * Math.PI * 2 + Math.random() * 0.4;
      const spd = (isMega ? 10 : 6.5) + Math.random() * 6.5;
      this.spawnChromeSpark({
        x, y, z,
        vx: Math.cos(ang) * spd,
        vy: (isMega ? 6.5 : 4.2) + Math.random() * 4.0,
        vz: Math.sin(ang) * spd,
        scale: isMega ? 0.9 : 0.62,
        length: isMega ? 1.35 : 0.95,
        life: isMega ? 0.28 : 0.2,
        color: i % 2 === 0 ? 0xffffff : PALETTE.yellow,
      });
    }

    const confCount = isMega ? 8 : 3;
    for (let i = 0; i < confCount; i++) {
      const ang = (i / confCount) * Math.PI * 2 + Math.random() * 0.5;
      const spd = (isMega ? 5.0 : 3.0) + Math.random() * 4.5;
      this.spawnConfetti({
        x, y, z,
        vx: Math.cos(ang) * spd,
        vy: (isMega ? 7.5 : 4.8) + Math.random() * 4.0,
        vz: Math.sin(ang) * spd,
        scale: isMega ? 0.82 : 0.52,
        life: isMega ? 1.05 : 0.65,
        color: i % 2 === 0 ? color : CMYK_HEX[i % CMYK_HEX.length],
      });
    }

    if (isMega) {
      this.spawnStarburst({ x, y, z, maxScale: 2.6, life: 0.14, color: PALETTE.yellow });
    }
    const lineCount = isMega ? 4 : 2;
    for (let i = 0; i < lineCount; i++) {
      const ang = (i / lineCount) * Math.PI * 2 + Math.random() * 0.4;
      this.spawnImpactLine({
        x, y, z,
        dx: Math.cos(ang), dy: 0.35, dz: Math.sin(ang),
        speed: isMega ? 20 : 14, length: isMega ? 1.5 : 1.0, life: 0.12,
        color: i % 2 === 0 ? PALETTE.ink : color,
      });
    }
  }

  // --- Diagnostics & State Helpers ---

  getActiveCount() {
    let total = 0;
    const pools = [
      this.bubbles,
      this.rings,
      this.stars,
      this.shards,
      this.puffs,
      this.lines,
      this.bolts,
      this.splats,
      this.chevrons,
      this.vortices,
      this.lightnings,
      this.confettis,
      this.chromeSparks,
      this.machRings,
      this.megaBubbles,
    ];
    for (let p = 0; p < pools.length; p++) {
      const arr = pools[p];
      for (let i = 0; i < arr.length; i++) {
        if (arr[i].active) total++;
      }
    }
    return total;
  }

  clear() {
    const entries = [
      [this.bubbles, this.bubbleMesh],
      [this.rings, this.ringMesh],
      [this.stars, this.starMesh],
      [this.shards, this.shardMesh],
      [this.puffs, this.puffMesh],
      [this.lines, this.lineMesh],
      [this.bolts, this.boltMesh],
      [this.splats, this.splatMesh],
      [this.chevrons, this.chevronMesh],
      [this.vortices, this.vortexMesh],
      [this.lightnings, this.lightningMesh],
      [this.confettis, this.confettiMesh],
      [this.chromeSparks, this.chromeSparkMesh],
      [this.machRings, this.machRingMesh],
      [this.megaBubbles, this.megaBubbleMesh],
    ];
    for (const [arr, mesh] of entries) {
      for (let i = 0; i < arr.length; i++) {
        arr[i].active = false;
        mesh.setMatrixAt(i, this.zeroMatrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  // --- Main Simulation Tick ---

  update(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;

    // ZERO random ambient emitters! Only active event-driven particles update here!

    // 1. Standard Boiling Bubbles (grow -> simmer & boil -> swell -> POP for points!)
    let bubblesDirty = false;
    for (let i = 0; i < this.maxBubbles; i++) {
      const b = this.bubbles[i];
      if (!b.active) continue;
      bubblesDirty = true;
      b.age += dt;
      if (b.age >= b.life) {
        b.active = false;
        this.bubbleMesh.setMatrixAt(i, this.zeroMatrix);
        if (b.popRing) {
          this.spawnRing({
            x: b.x, y: b.y, z: b.z,
            startScale: b.maxScale * 0.75, endScale: b.maxScale * 2.55, life: 0.16,
            color: b.color === PALETTE.paper ? PALETTE.ink : b.color,
            tiltX: (Math.random() - 0.5) * 0.6, tiltZ: (Math.random() - 0.5) * 0.6,
          });
        }
        if (b.maxScale > 0.25) {
          for (let d = 0; d < 2; d++) {
            const a = Math.random() * Math.PI * 2;
            this.spawnShard({
              x: b.x, y: b.y, z: b.z,
              vx: Math.cos(a) * 4.8, vy: 2.6 + Math.random() * 3.0, vz: Math.sin(a) * 4.8,
              scale: 0.36, stretch: 1.0, life: 0.22, color: b.color,
            });
          }
        }
        if (this.onBubblePop) {
          this.onBubblePop({ x: b.x, y: b.y, z: b.z, scale: b.maxScale, color: b.color, isMega: Boolean(b.isMega) });
        }
        continue;
      }
      const t = b.age / b.life;
      const damp = Math.exp(-2.8 * dt);
      b.vx *= damp;
      b.vz *= damp;
      b.vy += 2.6 * dt;
      b.x += (b.vx + Math.sin(b.age * 18.0 + b.wobblePhase) * 1.4) * dt;
      b.y += b.vy * dt;
      b.z += (b.vz + Math.cos(b.age * 15.0 + b.wobblePhase) * 1.2) * dt;

      let sc;
      if (t < 0.16) sc = b.maxScale * (0.2 + 0.92 * Math.sin((t / 0.16) * Math.PI * 0.5));
      else if (t > 0.84) sc = b.maxScale * (1.0 + 0.34 * ((t - 0.84) / 0.16));
      else sc = b.maxScale * (0.96 + 0.08 * Math.sin(b.age * 24.0 + b.wobblePhase));

      const sq = 1.0 + Math.sin(Math.floor(b.age * 12) * 1.9 + b.wobblePhase) * 0.13;
      this.dummy.position.set(b.x, b.y, b.z);
      this.dummy.rotation.set(0, b.wobblePhase, 0);
      this.dummy.scale.set(sc * sq, sc / sq, sc * sq);
      this.dummy.updateMatrix();
      this.bubbleMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (bubblesDirty) this.bubbleMesh.instanceMatrix.needsUpdate = true;

    // 15. Giant Boiling Mega-Bubbles (extra-dramatic 11fps wobble -> double pop-ring + mini-bubble/spark shower!)
    let megaDirty = false;
    for (let i = 0; i < this.maxMegaBubbles; i++) {
      const b = this.megaBubbles[i];
      if (!b.active) continue;
      megaDirty = true;
      b.age += dt;
      if (b.age >= b.life) {
        b.active = false;
        this.megaBubbleMesh.setMatrixAt(i, this.zeroMatrix);
        // Dramatic double pop-ring
        this.spawnRing({
          x: b.x, y: b.y, z: b.z,
          startScale: b.maxScale * 0.85, endScale: b.maxScale * 3.15, life: 0.24,
          color: PALETTE.ink,
          tiltX: (Math.random() - 0.5) * 0.45, tiltZ: (Math.random() - 0.5) * 0.45,
        });
        this.spawnRing({
          x: b.x, y: b.y + 0.08, z: b.z,
          startScale: b.maxScale * 0.65, endScale: b.maxScale * 2.4, life: 0.2,
          color: b.color === PALETTE.paper ? PALETTE.yellow : b.color,
          tiltX: (Math.random() - 0.5) * 0.55, tiltZ: (Math.random() - 0.5) * 0.55,
        });
        // Mini-bubble shower (standard bubbles only -> finite decay!)
        for (let m = 0; m < 4; m++) {
          const a = (m / 4) * Math.PI * 2 + Math.random() * 0.4;
          const spd = 4.2 + Math.random() * 3.5;
          this.spawnBubble({
            x: b.x + Math.cos(a) * (b.maxScale * 0.45),
            y: b.y + (Math.random() - 0.3) * 0.4,
            z: b.z + Math.sin(a) * (b.maxScale * 0.45),
            vx: Math.cos(a) * spd,
            vy: 2.8 + Math.random() * 3.2,
            vz: Math.sin(a) * spd,
            maxScale: 0.22 + Math.random() * 0.14,
            life: 0.24 + Math.random() * 0.14,
            color: m % 2 === 0 ? b.color : PALETTE.yellow,
            popRing: true,
            isMega: false,
          });
        }
        // Chrome spark + shard burst
        for (let s = 0; s < 5; s++) {
          const a = (s / 5) * Math.PI * 2 + Math.random() * 0.3;
          this.spawnChromeSpark({
            x: b.x, y: b.y, z: b.z,
            vx: Math.cos(a) * (9 + Math.random() * 7),
            vy: 5.5 + Math.random() * 5.0,
            vz: Math.sin(a) * (9 + Math.random() * 7),
            scale: 0.85, length: 1.25, life: 0.26,
            color: s % 2 === 0 ? 0xffffff : PALETTE.yellow,
          });
        }
        for (let d = 0; d < 4; d++) {
          const a = Math.random() * Math.PI * 2;
          this.spawnShard({
            x: b.x, y: b.y, z: b.z,
            vx: Math.cos(a) * 6.5, vy: 3.5 + Math.random() * 4.0, vz: Math.sin(a) * 6.5,
            scale: 0.55, stretch: 1.2, life: 0.28, color: b.color,
          });
        }
        if (this.onBubblePop) {
          this.onBubblePop({ x: b.x, y: b.y, z: b.z, scale: b.maxScale, color: b.color, isMega: true });
        }
        continue;
      }
      const t = b.age / b.life;
      const damp = Math.exp(-2.2 * dt);
      b.vx *= damp;
      b.vz *= damp;
      b.vy += 2.2 * dt;
      b.x += (b.vx + Math.sin(b.age * 13.0 + b.wobblePhase) * 1.9) * dt;
      b.y += b.vy * dt;
      b.z += (b.vz + Math.cos(b.age * 11.0 + b.wobblePhase) * 1.6) * dt;

      let sc;
      if (t < 0.2) sc = b.maxScale * (0.18 + 0.94 * Math.sin((t / 0.2) * Math.PI * 0.5));
      else if (t > 0.78) sc = b.maxScale * (1.0 + 0.42 * ((t - 0.78) / 0.22));
      else sc = b.maxScale * (0.94 + 0.12 * Math.sin(b.age * 18.0 + b.wobblePhase));

      // Extra-dramatic 11fps stepped comic squash-and-stretch wobble!
      const stepFrame = Math.floor(b.age * 11.0);
      const sq = 1.0 + Math.sin(stepFrame * 2.1 + b.wobblePhase) * 0.22;
      const tilt = Math.cos(stepFrame * 1.7 + b.wobblePhase) * 0.2;
      this.dummy.position.set(b.x, b.y, b.z);
      this.dummy.rotation.set(tilt, b.wobblePhase + stepFrame * 0.15, -tilt * 0.8);
      this.dummy.scale.set(sc * sq, sc / sq, sc * sq);
      this.dummy.updateMatrix();
      this.megaBubbleMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (megaDirty) this.megaBubbleMesh.instanceMatrix.needsUpdate = true;

    // 2. Pop-Rings
    let ringsDirty = false;
    for (let i = 0; i < this.maxRings; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      ringsDirty = true;
      r.age += dt;
      if (r.age >= r.life) {
        r.active = false;
        this.ringMesh.setMatrixAt(i, this.zeroMatrix);
        continue;
      }
      const t = r.age / r.life;
      const sc = r.startScale + (r.endScale - r.startScale) * (1 - Math.pow(1 - t, 3));
      this.dummy.position.set(r.x, r.y, r.z);
      this.dummy.rotation.set(r.rx, r.ry + t * 0.5, r.rz);
      this.dummy.scale.set(sc, 1, sc);
      this.dummy.updateMatrix();
      this.ringMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (ringsDirty) this.ringMesh.instanceMatrix.needsUpdate = true;

    // 3. Geometric Starbursts
    let starsDirty = false;
    for (let i = 0; i < this.maxStars; i++) {
      const st = this.stars[i];
      if (!st.active) continue;
      starsDirty = true;
      st.age += dt;
      if (st.age >= st.life) {
        st.active = false;
        this.starMesh.setMatrixAt(i, this.zeroMatrix);
        continue;
      }
      const t = st.age / st.life;
      const sc = t < 0.3 ? st.maxScale * (0.4 + t * 2.2) : st.maxScale * (1.06 - (t - 0.3) * 0.7);
      this.dummy.position.set(st.x, st.y, st.z);
      this.dummy.rotation.set(0, st.rot + Math.floor(t * 4) * 0.25, 0);
      this.dummy.scale.set(sc, 1, sc);
      this.dummy.updateMatrix();
      this.starMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (starsDirty) this.starMesh.instanceMatrix.needsUpdate = true;

    // 4. Bouncing Shards
    let shardsDirty = false;
    for (let i = 0; i < this.maxShards; i++) {
      const s = this.shards[i];
      if (!s.active) continue;
      shardsDirty = true;
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        this.shardMesh.setMatrixAt(i, this.zeroMatrix);
        continue;
      }
      s.vy -= 26.0 * dt;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      if (s.y < 0.2) { s.y = 0.2; s.vy = Math.abs(s.vy) * 0.45; s.vx *= 0.72; s.vz *= 0.72; }
      s.rx += s.vrx * dt; s.ry += s.vry * dt; s.rz += s.vrz * dt;
      const sc = s.scale * (1 - (s.age / s.life) ** 2);
      this.dummy.position.set(s.x, s.y, s.z);
      this.dummy.rotation.set(s.rx, s.ry, s.rz);
      this.dummy.scale.set(sc, sc * s.stretch, sc);
      this.dummy.updateMatrix();
      this.shardMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (shardsDirty) this.shardMesh.instanceMatrix.needsUpdate = true;

    // 5. Halftone Smoke Puffs
    let puffsDirty = false;
    for (let i = 0; i < this.maxPuffs; i++) {
      const p = this.puffs[i];
      if (!p.active) continue;
      puffsDirty = true;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        this.puffMesh.setMatrixAt(i, this.zeroMatrix);
        continue;
      }
      const t = p.age / p.life;
      const damp = Math.exp(-3.5 * dt);
      p.vx *= damp; p.vz *= damp;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const steppedT = Math.floor(t * 6) / 6;
      const sc = p.maxScale * (t < 0.2 ? (0.4 + t * 3.0) : Math.max(0.05, 1.0 - steppedT));
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.rx + steppedT * 1.4, p.ry + steppedT * 2.1, 0);
      this.dummy.scale.setScalar(sc);
      this.dummy.updateMatrix();
      this.puffMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (puffsDirty) this.puffMesh.instanceMatrix.needsUpdate = true;

    // 6. Radial Speed Lines
    let linesDirty = false;
    for (let i = 0; i < this.maxLines; i++) {
      const l = this.lines[i];
      if (!l.active) continue;
      linesDirty = true;
      l.age += dt;
      if (l.age >= l.life) {
        l.active = false;
        this.lineMesh.setMatrixAt(i, this.zeroMatrix);
        continue;
      }
      const t = l.age / l.life;
      l.x += l.dx * l.speed * dt; l.y += l.dy * l.speed * dt; l.z += l.dz * l.speed * dt;
      this.dummy.position.set(l.x, l.y, l.z);
      this._orientDummyAlong(l.dx, l.dy, l.dz);
      const thick = Math.max(0.05, 1.0 - t);
      this.dummy.scale.set(thick, thick, l.length * (1.0 - t * 0.45));
      this.dummy.updateMatrix();
      this.lineMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (linesDirty) this.lineMesh.instanceMatrix.needsUpdate = true;

    // 7. Flat Electric Zig-Zag Bolts
    let boltsDirty = false;
    for (let i = 0; i < this.maxBolts; i++) {
      const b = this.bolts[i];
      if (!b.active) continue;
      boltsDirty = true;
      b.age += dt;
      if (b.age >= b.life) {
        b.active = false;
        this.boltMesh.setMatrixAt(i, this.zeroMatrix);
        continue;
      }
      const t = b.age / b.life;
      b.x += b.dx * b.speed * dt;
      b.z += b.dz * b.speed * dt;
      const yaw = Math.atan2(b.dx, -b.dz);
      const stepFade = 1.0 - Math.floor(t * 4) / 4;
      this.dummy.position.set(b.x, b.y, b.z);
      this.dummy.rotation.set(0, -yaw, 0);
      this.dummy.scale.set(b.width * stepFade, 1, b.length * (0.65 + 0.55 * t));
      this.dummy.updateMatrix();
      this.boltMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (boltsDirty) this.boltMesh.instanceMatrix.needsUpdate = true;

    // 8. Playfield Comic Ink Splats
    let splatsDirty = false;
    for (let i = 0; i < this.maxSplats; i++) {
      const s = this.splats[i];
      if (!s.active) continue;
      splatsDirty = true;
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        this.splatMesh.setMatrixAt(i, this.zeroMatrix);
        continue;
      }
      const t = s.age / s.life;
      let sc;
      if (t < 0.12) sc = s.maxScale * (0.25 + (t / 0.12) * 0.85);
      else if (t > 0.65) sc = s.maxScale * (1.0 - Math.floor(((t - 0.65) / 0.35) * 5) / 5);
      else sc = s.maxScale;
      this.dummy.position.set(s.x, s.y, s.z);
      this.dummy.rotation.set(0, s.rot, 0);
      this.dummy.scale.set(sc, 1, sc);
      this.dummy.updateMatrix();
      this.splatMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (splatsDirty) this.splatMesh.instanceMatrix.needsUpdate = true;

    // 9. Kinetic Velocity Chevrons
    let chevronsDirty = false;
    for (let i = 0; i < this.maxChevrons; i++) {
      const c = this.chevrons[i];
      if (!c.active) continue;
      chevronsDirty = true;
      c.age += dt;
      if (c.age >= c.life) {
        c.active = false;
        this.chevronMesh.setMatrixAt(i, this.zeroMatrix);
        continue;
      }
      const t = c.age / c.life;
      c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
      const sc = c.scale * (1.0 - t * 0.8);
      this.dummy.position.set(c.x, c.y, c.z);
      this.dummy.rotation.set(0, -c.angle, 0);
      this.dummy.scale.set(sc, sc, sc * 1.2);
      this.dummy.updateMatrix();
      this.chevronMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (chevronsDirty) this.chevronMesh.instanceMatrix.needsUpdate = true;

    // 10. Rising 3D Boiling Vortex Torus Rings
    let vorticesDirty = false;
    for (let i = 0; i < this.maxVortices; i++) {
      const v = this.vortices[i];
      if (!v.active) continue;
      vorticesDirty = true;
      v.age += dt;
      if (v.age >= v.life) {
        v.active = false;
        this.vortexMesh.setMatrixAt(i, this.zeroMatrix);
        continue;
      }
      const t = v.age / v.life;
      v.y += v.vy * dt;
      v.rotY += v.vRotY * dt;
      const sc = v.startScale + (v.endScale - v.startScale) * (1 - Math.pow(1 - t, 2));
      const thicknessScale = Math.max(0.15, 1.0 - t * 0.85);
      this.dummy.position.set(v.x, v.y, v.z);
      this.dummy.rotation.set(v.tilt, v.rotY, v.tilt * 0.7);
      this.dummy.scale.set(sc, thicknessScale, sc);
      this.dummy.updateMatrix();
      this.vortexMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (vorticesDirty) this.vortexMesh.instanceMatrix.needsUpdate = true;

    // 11. 3D Forked Electric Lightning Arcs
    let lightningsDirty = false;
    for (let i = 0; i < this.maxLightnings; i++) {
      const lt = this.lightnings[i];
      if (!lt.active) continue;
      lightningsDirty = true;
      lt.age += dt;
      if (lt.age >= lt.life) {
        lt.active = false;
        this.lightningMesh.setMatrixAt(i, this.zeroMatrix);
        continue;
      }
      const t = lt.age / lt.life;
      lt.x += lt.dx * lt.speed * dt;
      lt.y += lt.dy * lt.speed * dt;
      lt.z += lt.dz * lt.speed * dt;
      const snapWidth = lt.width * (1.0 - Math.floor(t * 4) / 4.5);
      const snapLen = lt.length * (0.55 + Math.min(1.0, t * 4.0) * 0.55);
      const rollStep = lt.roll + Math.floor(lt.age * 14) * 0.55;
      this.dummy.position.set(lt.x, lt.y, lt.z);
      this._orientDummyAlong(lt.dx, lt.dy, lt.dz, rollStep);
      this.dummy.scale.set(snapWidth, snapWidth, snapLen);
      this.dummy.updateMatrix();
      this.lightningMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (lightningsDirty) this.lightningMesh.instanceMatrix.needsUpdate = true;

    // 12. Spiral Comic Confetti Ribbons
    let confettisDirty = false;
    for (let i = 0; i < this.maxConfettis; i++) {
      const cf = this.confettis[i];
      if (!cf.active) continue;
      confettisDirty = true;
      cf.age += dt;
      if (cf.age >= cf.life) {
        cf.active = false;
        this.confettiMesh.setMatrixAt(i, this.zeroMatrix);
        continue;
      }
      const t = cf.age / cf.life;
      const drag = Math.exp(-3.2 * dt);
      cf.vx *= drag;
      cf.vz *= drag;
      cf.vy = Math.max(-4.8, cf.vy - 11.5 * dt);
      const flutterX = Math.cos(cf.age * cf.flutterFreq + cf.flutterPhase) * cf.flutterAmp;
      const flutterZ = Math.sin(cf.age * cf.flutterFreq * 0.85 + cf.flutterPhase) * cf.flutterAmp;
      cf.x += (cf.vx + flutterX) * dt;
      cf.y += cf.vy * dt;
      cf.z += (cf.vz + flutterZ) * dt;
      if (cf.y < 0.16) {
        cf.y = 0.16;
        cf.vy = 0;
        cf.vx *= 0.65;
        cf.vz *= 0.65;
      }
      cf.rx += cf.vrx * dt;
      cf.ry += cf.vry * dt;
      cf.rz += cf.vrz * dt;
      const sc = t > 0.72 ? cf.scale * Math.max(0.05, 1.0 - Math.floor(((t - 0.72) / 0.28) * 5) / 5) : cf.scale;
      this.dummy.position.set(cf.x, cf.y, cf.z);
      this.dummy.rotation.set(cf.rx, cf.ry, cf.rz);
      this.dummy.scale.setScalar(sc);
      this.dummy.updateMatrix();
      this.confettiMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (confettisDirty) this.confettiMesh.instanceMatrix.needsUpdate = true;

    // 13. Metallic Chrome Spark Streaks
    let chromeDirty = false;
    for (let i = 0; i < this.maxChromeSparks; i++) {
      const cs = this.chromeSparks[i];
      if (!cs.active) continue;
      chromeDirty = true;
      cs.age += dt;
      if (cs.age >= cs.life) {
        cs.active = false;
        this.chromeSparkMesh.setMatrixAt(i, this.zeroMatrix);
        continue;
      }
      const t = cs.age / cs.life;
      cs.vy -= 28.0 * dt;
      cs.x += cs.vx * dt;
      cs.y += cs.vy * dt;
      cs.z += cs.vz * dt;
      if (cs.y < 0.16) {
        cs.y = 0.16;
        cs.vy = Math.abs(cs.vy) * 0.48;
        cs.vx *= 0.78;
        cs.vz *= 0.78;
      }
      const spd = Math.hypot(cs.vx, cs.vy, cs.vz);
      const fade = Math.max(0.06, 1.0 - t * t);
      const lenScale = cs.length * fade * (0.55 + Math.min(1.6, spd * 0.05));
      this.dummy.position.set(cs.x, cs.y, cs.z);
      this._orientDummyAlong(cs.vx, cs.vy, cs.vz);
      this.dummy.scale.set(cs.scale * fade, cs.scale * fade, lenScale);
      this.dummy.updateMatrix();
      this.chromeSparkMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (chromeDirty) this.chromeSparkMesh.instanceMatrix.needsUpdate = true;

    // 14. Mach Velocity Shock Rings (perpendicular to ball velocity!)
    let machDirty = false;
    for (let i = 0; i < this.maxMachRings; i++) {
      const mr = this.machRings[i];
      if (!mr.active) continue;
      machDirty = true;
      mr.age += dt;
      if (mr.age >= mr.life) {
        mr.active = false;
        this.machRingMesh.setMatrixAt(i, this.zeroMatrix);
        continue;
      }
      const t = mr.age / mr.life;
      mr.spin += mr.vSpin * dt;
      const sc = mr.startScale + (mr.endScale - mr.startScale) * (1 - Math.pow(1 - t, 3));
      this.dummy.position.set(mr.x, mr.y, mr.z);
      this._orientDummyAlong(mr.dx, mr.dy, mr.dz, mr.spin);
      this.dummy.scale.set(sc, sc, 1.0);
      this.dummy.updateMatrix();
      this.machRingMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (machDirty) this.machRingMesh.instanceMatrix.needsUpdate = true;
  }
}
