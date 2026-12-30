import * as THREE from 'three';
import { PALETTE, SHARED_UNIFORMS } from './shaders.js';

const CMYK_HEX = [
  PALETTE.cyan,
  PALETTE.magenta,
  PALETTE.yellow,
  PALETTE.crimson,
  PALETTE.paper,
];

/**
 * 100% Event-Driven, 10-Type GPU-Instanced Comic & Boiling Particle System!
 * ZERO random ambient particles — every single effect is directly triggered by physical hits & shots:
 *  1. Boiling 3D Bubbles (12fps vertex-boiling CMYK spheres that grow, wobble, swell & POP!)
 *  2. Boiling Ink Pop-Rings & Concentric Shockwaves (sharp 10-sided inked rings)
 *  3. Geometric 10-Point Comic Starburst Flashes (inked burst plates under impacts)
 *  4. Bouncing Octahedron Shards (spinning geometric crystal confetti with gravity + floor bounce)
 *  5. Ben-Day Halftone Comic Smoke Puffs (billowing halftone dodecahedrons with stepped decay)
 *  6. Radial Impact Speed Lines (crisp tapered comic motion spikes)
 *  7. Comic Electric Zig-Zag Bolts (jagged 12fps boiling lightning bolts on slingshots & whirl bumper)
 *  8. Playfield Comic Ink Splats (flat boiling polygonal ink splatters stamped on heavy impacts)
 *  9. Kinetic Velocity Chevrons (V-shaped extruded comic ribbons bursting from spinner, ramp & plunger)
 * 10. 3D Boiling Vortex Torus Rings (rising spiraling geometric rings on saucer, gems & multiball!)
 */
export class BoilingParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.dummy = new THREE.Object3D();
    this.tmpColor = new THREE.Color();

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
  }

  _hidePool(mesh, count, defaultHex) {
    this.dummy.scale.set(0, 0, 0);
    this.dummy.updateMatrix();
    for (let i = 0; i < count; i++) {
      mesh.setMatrixAt(i, this.dummy.matrix);
      mesh.setColorAt(i, this.tmpColor.setHex(defaultHex));
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  }

  // 1. Boiling 3D Inked Bubbles
  _initBubbles() {
    this.maxBubbles = 360;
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
      age: 0, life: 1, maxScale: 0.3, wobblePhase: 0, popRing: true, color: PALETTE.cyan,
    }));
    this.bubbleCursor = 0;
    this._hidePool(this.bubbleMesh, this.maxBubbles, PALETTE.cyan);
  }

  // 2. Boiling Ink Pop-Rings
  _initRings() {
    this.maxRings = 200;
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
    this.maxStars = 40;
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
    this.maxShards = 280;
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
    this.maxPuffs = 100;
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
    this.maxLines = 140;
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

  // 7. NEW — Comic Electric Zig-Zag Lightning Bolts (stepped 12fps boil!)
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

  // 8. NEW — Playfield Comic Ink Splats (flat boiling polygonal ink splatters on big hits!)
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
          // Crisp black ink rim on splat lobes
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

  // 9. NEW — Kinetic Velocity Chevrons (V-shaped 3D comic streaks for Spinner, Ramp & Plunger!)
  _initChevrons() {
    this.maxChevrons = 100;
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

  // 10. NEW — 3D Rising Boiling Vortex Torus Rings (Saucer, Gems, Multiplier, Multiball!)
  _initVortices() {
    this.maxVortices = 48;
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

  // --- Low-level Spawners ---
  spawnBubble({ x, y = 0.35, z, vx = 0, vy = 3.0, vz = 0, maxScale = 0.34, life = 0.6, color = PALETTE.cyan, popRing = true }) {
    const idx = this.bubbleCursor;
    const b = this.bubbles[idx];
    this.bubbleCursor = (this.bubbleCursor + 1) % this.maxBubbles;
    b.active = true;
    b.x = x; b.y = y; b.z = z;
    b.vx = vx; b.vy = vy; b.vz = vz;
    b.age = 0; b.life = life;
    b.maxScale = maxScale; b.wobblePhase = Math.random() * Math.PI * 2;
    b.popRing = popRing; b.color = color;
    this.bubbleMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.bubbleMesh.instanceColor.needsUpdate = true;
  }

  spawnRing({ x, y = 0.55, z, startScale = 0.25, endScale = 2.2, life = 0.24, color = PALETTE.ink, tiltX = 0, tiltZ = 0 }) {
    const idx = this.ringCursor;
    const r = this.rings[idx];
    this.ringCursor = (this.ringCursor + 1) % this.maxRings;
    r.active = true;
    r.x = x; r.y = y; r.z = z;
    r.rx = tiltX; r.ry = Math.random() * Math.PI; r.rz = tiltZ;
    r.age = 0; r.life = life; r.startScale = startScale; r.endScale = endScale; r.color = color;
    this.ringMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.ringMesh.instanceColor.needsUpdate = true;
  }

  spawnStarburst({ x, y = 0.52, z, maxScale = 3.2, life = 0.16, color = PALETTE.yellow }) {
    const idx = this.starCursor;
    const st = this.stars[idx];
    this.starCursor = (this.starCursor + 1) % this.maxStars;
    st.active = true;
    st.x = x; st.y = y; st.z = z; st.rot = Math.random() * Math.PI * 2;
    st.age = 0; st.life = life; st.maxScale = maxScale;
    this.starMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.starMesh.instanceColor.needsUpdate = true;
  }

  spawnShard({ x, y = 0.65, z, vx, vy, vz, scale = 1.0, stretch = 1.35, life = 0.55, color = PALETTE.yellow }) {
    const idx = this.shardCursor;
    const s = this.shards[idx];
    this.shardCursor = (this.shardCursor + 1) % this.maxShards;
    s.active = true;
    s.x = x; s.y = y; s.z = z; s.vx = vx; s.vy = vy; s.vz = vz;
    s.rx = Math.random() * 6; s.ry = Math.random() * 6; s.rz = Math.random() * 6;
    s.vrx = (Math.random() - 0.5) * 16; s.vry = (Math.random() - 0.5) * 16; s.vrz = (Math.random() - 0.5) * 16;
    s.age = 0; s.life = life; s.scale = scale; s.stretch = stretch; s.color = color;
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
    p.age = 0; p.life = life; p.maxScale = maxScale; p.color = color;
    this.puffMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.puffMesh.instanceColor.needsUpdate = true;
  }

  spawnImpactLine({ x, y = 0.85, z, dx, dy = 0.2, dz, speed = 22, length = 1.7, life = 0.13, color = PALETTE.ink }) {
    const idx = this.lineCursor;
    const l = this.lines[idx];
    this.lineCursor = (this.lineCursor + 1) % this.maxLines;
    const len = Math.hypot(dx, dy, dz) || 1;
    l.active = true;
    l.x = x; l.y = y; l.z = z; l.dx = dx / len; l.dy = dy / len; l.dz = dz / len;
    l.speed = speed; l.length = length; l.age = 0; l.life = life; l.color = color;
    this.lineMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.lineMesh.instanceColor.needsUpdate = true;
  }

  spawnBolt({ x, y = 0.95, z, dx, dz, speed = 13, length = 2.4, width = 1.0, life = 0.2, color = PALETTE.yellow }) {
    const idx = this.boltCursor;
    const b = this.bolts[idx];
    this.boltCursor = (this.boltCursor + 1) % this.maxBolts;
    const len = Math.hypot(dx, dz) || 1;
    b.active = true;
    b.x = x; b.y = y; b.z = z; b.dx = dx / len; b.dz = dz / len;
    b.speed = speed; b.length = length; b.width = width; b.age = 0; b.life = life;
    this.boltMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.boltMesh.instanceColor.needsUpdate = true;
  }

  spawnSplat({ x, z, maxScale = 1.45, life = 0.95, color = PALETTE.cyan }) {
    const idx = this.splatCursor;
    const s = this.splats[idx];
    this.splatCursor = (this.splatCursor + 1) % this.maxSplats;
    s.active = true;
    s.x = x; s.y = 0.08 + Math.random() * 0.03; s.z = z;
    s.rot = Math.random() * Math.PI * 2;
    s.age = 0; s.life = life; s.maxScale = maxScale;
    this.splatMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.splatMesh.instanceColor.needsUpdate = true;
  }

  spawnChevron({ x, y = 0.75, z, vx, vy = 1.2, vz, scale = 0.85, life = 0.34, color = PALETTE.cyan }) {
    const idx = this.chevronCursor;
    const c = this.chevrons[idx];
    this.chevronCursor = (this.chevronCursor + 1) % this.maxChevrons;
    c.active = true;
    c.x = x; c.y = y; c.z = z; c.vx = vx; c.vy = vy; c.vz = vz;
    c.angle = Math.atan2(vx, -vz);
    c.age = 0; c.life = life; c.scale = scale;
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
    v.age = 0; v.life = life;
    this.vortexMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.vortexMesh.instanceColor.needsUpdate = true;
  }

  // --- Event-Specific High-Craft Emitters ---

  emitBumperBurst(x, z, mainColor = PALETTE.cyan, intensity = 1.0) {
    // 1. Starburst + Ink Splats + Concentric Rings
    this.spawnStarburst({ x, y: 0.48, z, maxScale: 3.5 * intensity, life: 0.17, color: PALETTE.yellow });
    this.spawnRing({ x, y: 0.72, z, startScale: 1.0, endScale: 4.8 * intensity, life: 0.28, color: PALETTE.ink });
    this.spawnRing({ x, y: 0.88, z, startScale: 0.8, endScale: 3.7 * intensity, life: 0.23, color: mainColor });

    // Boiling ink splats slapped onto the playfield around the impact
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * Math.PI * 2;
      const dist = 1.6 + Math.random() * 1.4;
      this.spawnSplat({
        x: x + Math.cos(a) * dist,
        z: z + Math.sin(a) * dist,
        maxScale: (0.85 + Math.random() * 0.75) * intensity,
        life: 0.85 + Math.random() * 0.45,
        color: i === 0 ? mainColor : PALETTE.ink,
      });
    }

    // Boiling bubble cauldron splash
    const bubCount = Math.round(16 * intensity);
    for (let i = 0; i < bubCount; i++) {
      const ang = (i / bubCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const spd = (4.0 + Math.random() * 9.0) * intensity;
      const col = i % 3 === 0 ? PALETTE.paper : (i % 4 === 0 ? PALETTE.yellow : mainColor);
      this.spawnBubble({
        x: x + Math.cos(ang) * 0.8,
        y: 0.65 + Math.random() * 0.5,
        z: z + Math.sin(ang) * 0.8,
        vx: Math.cos(ang) * spd,
        vy: 4.0 + Math.random() * 5.2,
        vz: Math.sin(ang) * spd,
        maxScale: (0.28 + Math.random() * 0.35) * Math.min(intensity, 1.3),
        life: 0.42 + Math.random() * 0.46,
        color: col,
        popRing: true,
      });
    }

    // Octahedron sparks + halftone puffs + speed lines
    for (let i = 0; i < Math.round(11 * intensity); i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 9 + Math.random() * 14;
      this.spawnShard({
        x, y: 0.9, z,
        vx: Math.cos(ang) * spd, vy: 6.5 + Math.random() * 8, vz: Math.sin(ang) * spd,
        scale: 0.8 + Math.random() * 0.7, stretch: 1.5, life: 0.4 + Math.random() * 0.35,
        color: CMYK_HEX[i % CMYK_HEX.length],
      });
    }
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.random() * 0.5;
      this.spawnPuff({
        x: x + Math.cos(ang) * 1.0, y: 0.6, z: z + Math.sin(ang) * 1.0,
        vx: Math.cos(ang) * 4.2, vy: 2.4 + Math.random() * 2.0, vz: Math.sin(ang) * 4.2,
        maxScale: 0.85 + Math.random() * 0.45, life: 0.44 + Math.random() * 0.16,
        color: i % 2 === 0 ? PALETTE.paper : mainColor,
      });
    }
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + Math.random() * 0.25;
      this.spawnImpactLine({
        x: x + Math.cos(ang) * 1.1, y: 0.95, z: z + Math.sin(ang) * 1.1,
        dx: Math.cos(ang), dy: 0.28, dz: Math.sin(ang),
        speed: 24 + Math.random() * 8, length: 2.0, life: 0.13,
        color: i % 2 === 0 ? PALETTE.ink : PALETTE.yellow,
      });
    }
  }

  emitElectricBurst(x, z, nx, nz, color = PALETTE.magenta, intensity = 1.0) {
    // Slingshot & Center Whirl-Prism signature: Zig-Zag Comic Lightning Bolts + Boiling Sparks!
    this.spawnStarburst({ x, y: 0.5, z, maxScale: 2.6 * intensity, life: 0.14, color });
    this.spawnRing({ x, y: 0.72, z, startScale: 0.45, endScale: 3.1 * intensity, life: 0.22, color: PALETTE.ink });

    const baseAng = Math.atan2(nz, nx);
    for (let i = 0; i < 5; i++) {
      const ang = baseAng + (Math.random() - 0.5) * 2.1;
      this.spawnBolt({
        x, y: 0.95 + Math.random() * 0.3, z,
        dx: Math.cos(ang), dz: Math.sin(ang),
        speed: 12 + Math.random() * 8,
        length: 2.2 + Math.random() * 1.4,
        width: 0.9 + Math.random() * 0.45,
        life: 0.2 + Math.random() * 0.08,
        color: i % 2 === 0 ? PALETTE.yellow : color,
      });
    }

    for (let i = 0; i < Math.round(11 * intensity); i++) {
      const ang = baseAng + (Math.random() - 0.5) * 1.6;
      const spd = 4.5 + Math.random() * 11;
      this.spawnBubble({
        x, y: 0.55, z,
        vx: Math.cos(ang) * spd, vy: 3.6 + Math.random() * 4.5, vz: Math.sin(ang) * spd,
        maxScale: 0.26 + Math.random() * 0.28, life: 0.38 + Math.random() * 0.38,
        color: i % 3 === 0 ? PALETTE.yellow : color,
      });
    }

    for (let i = 0; i < 7; i++) {
      const ang = baseAng + (Math.random() - 0.5) * 1.5;
      const spd = 10 + Math.random() * 12;
      this.spawnShard({
        x, y: 0.78, z,
        vx: Math.cos(ang) * spd, vy: 5 + Math.random() * 6, vz: Math.sin(ang) * spd,
        scale: 0.75 + Math.random() * 0.6, life: 0.36 + Math.random() * 0.25,
        color: i % 2 === 0 ? color : PALETTE.paper,
      });
    }
  }

  emitTargetShatter(x, z, nx, nz, color = PALETTE.cyan, isGem = false) {
    // Drop Targets & Standup Gems: Halftone smoke + Ink Splat + Vortex Ring + Bouncing Crystal Shards!
    this.spawnSplat({ x: x + nx * 0.7, z: z + nz * 0.7, maxScale: 1.55, life: 1.0, color });
    this.spawnVortex({ x, y: 0.5, z, vy: 7.5, startScale: 0.5, endScale: 2.8, life: 0.44, color });
    if (isGem) {
      this.spawnVortex({ x, y: 0.9, z, vy: 9.2, startScale: 0.35, endScale: 2.2, life: 0.38, color: PALETTE.yellow });
    }
    this.emitElectricBurst(x, z, nx, nz, color, 1.15);
    for (let i = 0; i < 4; i++) {
      this.spawnPuff({
        x, y: 0.6, z,
        vx: nx * (3 + Math.random() * 5) + (Math.random() - 0.5) * 4,
        vy: 2.8 + Math.random() * 2.5,
        vz: nz * (3 + Math.random() * 5) + (Math.random() - 0.5) * 4,
        maxScale: 0.8 + Math.random() * 0.4, life: 0.46, color: i % 2 === 0 ? PALETTE.paper : color,
      });
    }
  }

  emitSpinnerTick(x, z, dirZ = -1) {
    // Crisp Kinetic Chevrons + tiny boiling sparks fired on every spinner half-turn!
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
    this.spawnBubble({
      x: x + (Math.random() - 0.5) * 0.7, y: 0.7, z,
      vx: (Math.random() - 0.5) * 5, vy: 3.5 + Math.random() * 3, vz: dirZ * 5,
      maxScale: 0.22, life: 0.32, color: PALETTE.magenta, popRing: true,
    });
  }

  emitSaucerCharge(x, z) {
    // Rising vortex ring while saucer holds & charges the ball!
    this.spawnVortex({ x, y: 0.35, z, vy: 6.5, startScale: 1.8, endScale: 0.45, life: 0.32, color: PALETTE.cyan });
    this.spawnBubble({
      x: x + (Math.random() - 0.5) * 1.1, y: 0.35, z: z + (Math.random() - 0.5) * 1.1,
      vx: 0, vy: 4.5, vz: 0, maxScale: 0.3, life: 0.35, color: PALETTE.yellow, popRing: true,
    });
  }

  emitSaucerEject(x, z, dx, dz) {
    // Huge Boiling Geyser + 3D Vortex Stack + Chevrons + Ink Splats!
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
  }

  emitFlipperHit(x, z, vx, vz) {
    this.spawnRing({ x, y: 0.65, z, startScale: 0.28, endScale: 1.9, life: 0.16, color: PALETTE.yellow });
    this.spawnChevron({
      x, y: 0.72, z,
      vx: vx * 0.45, vy: 2.0, vz: vz * 0.45,
      scale: 0.75, life: 0.24, color: PALETTE.cyan,
    });
    for (let i = 0; i < 6; i++) {
      this.spawnBubble({
        x: x + (Math.random() - 0.5) * 0.45, y: 0.55, z: z + (Math.random() - 0.5) * 0.45,
        vx: vx * 0.22 + (Math.random() - 0.5) * 5,
        vy: 3.2 + Math.random() * 3.5,
        vz: vz * 0.22 + (Math.random() - 0.5) * 5,
        maxScale: 0.2 + Math.random() * 0.18, life: 0.3 + Math.random() * 0.25,
        color: i % 2 === 0 ? PALETTE.cyan : PALETTE.yellow,
        popRing: i < 3,
      });
    }
  }

  emitBallTrail(x, y, z, vx, vz, color = PALETTE.cyan, onRamp = false) {
    this.spawnBubble({
      x: x + (Math.random() - 0.5) * 0.35,
      y: y + (Math.random() - 0.5) * 0.2,
      z: z + (Math.random() - 0.5) * 0.35,
      vx: (Math.random() - 0.5) * 1.4,
      vy: 1.8 + Math.random() * 2.2,
      vz: (Math.random() - 0.5) * 1.4,
      maxScale: onRamp ? 0.24 : 0.16 + Math.random() * 0.12,
      life: 0.3 + Math.random() * 0.22,
      color,
      popRing: Math.random() < 0.42,
    });
    if (onRamp && Math.random() < 0.45) {
      this.spawnChevron({
        x, y: y + 0.15, z,
        vx: vx * 0.2, vy: 1.5, vz: vz * 0.2,
        scale: 0.65, life: 0.26, color: PALETTE.yellow,
      });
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
    }
  }

  update(dt) {
    // ZERO random ambient emitters! Only active event-driven particles update here!

    // 1. Bubbles (grow -> simmer & boil -> swell -> POP!)
    for (let i = 0; i < this.maxBubbles; i++) {
      const b = this.bubbles[i];
      if (!b.active) continue;
      b.age += dt;
      if (b.age >= b.life) {
        b.active = false;
        if (b.popRing) {
          this.spawnRing({
            x: b.x, y: b.y, z: b.z,
            startScale: b.maxScale * 0.75, endScale: b.maxScale * 2.55, life: 0.16,
            color: b.color === PALETTE.paper ? PALETTE.ink : b.color,
            tiltX: (Math.random() - 0.5) * 0.6, tiltZ: (Math.random() - 0.5) * 0.6,
          });
        }
        if (b.maxScale > 0.25) {
          this.onBubblePop?.();
          for (let d = 0; d < 2; d++) {
            const a = Math.random() * Math.PI * 2;
            this.spawnShard({
              x: b.x, y: b.y, z: b.z,
              vx: Math.cos(a) * 4.8, vy: 2.6 + Math.random() * 3.0, vz: Math.sin(a) * 4.8,
              scale: 0.36, stretch: 1.0, life: 0.22, color: b.color,
            });
          }
        }
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.bubbleMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      const t = b.age / b.life;
      b.vx *= Math.exp(-2.8 * dt);
      b.vz *= Math.exp(-2.8 * dt);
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
    this.bubbleMesh.instanceMatrix.needsUpdate = true;

    // 2. Pop-Rings
    for (let i = 0; i < this.maxRings; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      r.age += dt;
      if (r.age >= r.life) {
        r.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.ringMesh.setMatrixAt(i, this.dummy.matrix);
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
    this.ringMesh.instanceMatrix.needsUpdate = true;

    // 3. Geometric Starbursts
    for (let i = 0; i < this.maxStars; i++) {
      const st = this.stars[i];
      if (!st.active) continue;
      st.age += dt;
      if (st.age >= st.life) {
        st.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.starMesh.setMatrixAt(i, this.dummy.matrix);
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
    this.starMesh.instanceMatrix.needsUpdate = true;

    // 4. Bouncing Shards
    for (let i = 0; i < this.maxShards; i++) {
      const s = this.shards[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.shardMesh.setMatrixAt(i, this.dummy.matrix);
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
    this.shardMesh.instanceMatrix.needsUpdate = true;

    // 5. Halftone Smoke Puffs
    for (let i = 0; i < this.maxPuffs; i++) {
      const p = this.puffs[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.puffMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      const t = p.age / p.life;
      p.vx *= Math.exp(-3.5 * dt); p.vz *= Math.exp(-3.5 * dt);
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const steppedT = Math.floor(t * 6) / 6;
      const sc = p.maxScale * (t < 0.2 ? (0.4 + t * 3.0) : Math.max(0.05, 1.0 - steppedT));
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.rx + steppedT * 1.4, p.ry + steppedT * 2.1, 0);
      this.dummy.scale.setScalar(sc);
      this.dummy.updateMatrix();
      this.puffMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.puffMesh.instanceMatrix.needsUpdate = true;

    // 6. Radial Speed Lines
    for (let i = 0; i < this.maxLines; i++) {
      const l = this.lines[i];
      if (!l.active) continue;
      l.age += dt;
      if (l.age >= l.life) {
        l.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.lineMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      const t = l.age / l.life;
      l.x += l.dx * l.speed * dt; l.y += l.dy * l.speed * dt; l.z += l.dz * l.speed * dt;
      this.dummy.position.set(l.x, l.y, l.z);
      this.dummy.lookAt(l.x + l.dx, l.y + l.dy, l.z + l.dz);
      const thick = 1.0 - t;
      this.dummy.scale.set(thick, thick, l.length * (1.0 - t * 0.45));
      this.dummy.updateMatrix();
      this.lineMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.lineMesh.instanceMatrix.needsUpdate = true;

    // 7. Electric Zig-Zag Lightning Bolts
    for (let i = 0; i < this.maxBolts; i++) {
      const b = this.bolts[i];
      if (!b.active) continue;
      b.age += dt;
      if (b.age >= b.life) {
        b.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.boltMesh.setMatrixAt(i, this.dummy.matrix);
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
    this.boltMesh.instanceMatrix.needsUpdate = true;

    // 8. Playfield Comic Ink Splats
    for (let i = 0; i < this.maxSplats; i++) {
      const s = this.splats[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.splatMesh.setMatrixAt(i, this.dummy.matrix);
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
    this.splatMesh.instanceMatrix.needsUpdate = true;

    // 9. Kinetic Velocity Chevrons
    for (let i = 0; i < this.maxChevrons; i++) {
      const c = this.chevrons[i];
      if (!c.active) continue;
      c.age += dt;
      if (c.age >= c.life) {
        c.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.chevronMesh.setMatrixAt(i, this.dummy.matrix);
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
    this.chevronMesh.instanceMatrix.needsUpdate = true;

    // 10. Rising 3D Boiling Vortex Torus Rings
    for (let i = 0; i < this.maxVortices; i++) {
      const v = this.vortices[i];
      if (!v.active) continue;
      v.age += dt;
      if (v.age >= v.life) {
        v.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.vortexMesh.setMatrixAt(i, this.dummy.matrix);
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
    this.vortexMesh.instanceMatrix.needsUpdate = true;
  }
}
