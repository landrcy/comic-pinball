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
 * Multi-layer GPU-instanced Comic Boiling Particle System:
 * 1. Boiling 3D Bubbles (inked cel-shaded icosahedrons with 12fps boiling vertex wobble that rise, swell & POP!)
 * 2. Boiling Ink Pop-Rings & Bumper Shockwaves (octagonal rings with stepped boiling silhouette edges)
 * 3. Geometric Comic Shards & Star Sparks (inked octahedrons bouncing off the playfield with gravity)
 * 4. Halftone Comic Smoke Puffs (billowing Ben-Day dotted geometric clouds on launches/multiball/slams)
 * 5. Comic Speed / Impact Burst Lines (crisp tapered geometric wedges snapping out radially on big hits)
 */
export class BoilingParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.dummy = new THREE.Object3D();
    this.tmpColor = new THREE.Color();

    this._initBubbles();
    this._initRings();
    this._initShards();
    this._initPuffs();
    this._initLines();

    // Ambient simmering zones (3 pop bumpers + drain cauldron + slingshot coils)
    this.ambientEmitters = [
      { x: -3.1, y: 0.15, z: -8.2, r: 2.1, color: PALETTE.cyan, rate: 4.5, acc: 0 },
      { x: 2.9, y: 0.15, z: -8.4, r: 2.1, color: PALETTE.magenta, rate: 4.5, acc: 0 },
      { x: 0.0, y: 0.15, z: -3.2, r: 2.2, color: PALETTE.yellow, rate: 4.8, acc: 0 },
      { x: 0.0, y: 0.05, z: 18.2, r: 3.4, color: PALETTE.crimson, rate: 3.8, acc: 0 },
      { x: -5.4, y: 0.2, z: 8.6, r: 1.1, color: PALETTE.cyan, rate: 2.0, acc: 0 },
      { x: 5.4, y: 0.2, z: 8.6, r: 1.1, color: PALETTE.magenta, rate: 2.0, acc: 0 },
    ];
  }

  _initBubbles() {
    this.maxBubbles = 320;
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

          // Stepped 12fps boiling bubble wobble unique per instance
          float frame = floor(uTime * (uBoilFps + 1.0));
          vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float seed = hash31(floor(instOrigin * 3.0) + vec3(frame * 1.13));
          float h = hash31(floor(position * 5.0) + vec3(frame * 1.91 + seed * 17.0, frame * 0.77, seed * 9.3));
          float boilDisp = (h * 2.0 - 1.0) * 0.16;

          vec3 pos = position + normal * boilDisp;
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
          // Crisp 2-tone comic bubble fill
          vec3 col = mix(vColor * 0.74, min(vColor * 1.12 + 0.08, vec3(1.0)), step(0.05, NdotL));

          // Glossy white comic bubble dot highlight
          vec3 H = normalize(L + V);
          float spec = pow(max(dot(N, H), 0.0), 18.0);
          col = mix(col, vec3(1.0, 0.995, 0.96), step(0.55, spec));

          // Bold comic black ink rim around every bubble
          float fresnel = 1.0 - max(dot(N, V), 0.0);
          float inkBorder = smoothstep(0.48, 0.56, fresnel);
          col = mix(col, vec3(0.05, 0.05, 0.08), inkBorder);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.bubbleMesh = new THREE.InstancedMesh(geo, mat, this.maxBubbles);
    this.bubbleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bubbleMesh.frustumCulled = false;
    this.scene.add(this.bubbleMesh);

    this.bubbles = Array.from({ length: this.maxBubbles }, () => ({
      active: false,
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0,
      age: 0, life: 1,
      maxScale: 0.3,
      wobblePhase: 0,
      popRing: true,
      color: PALETTE.cyan,
    }));
    this.bubbleCursor = 0;

    // Hide all initially
    this.dummy.scale.set(0, 0, 0);
    this.dummy.updateMatrix();
    for (let i = 0; i < this.maxBubbles; i++) {
      this.bubbleMesh.setMatrixAt(i, this.dummy.matrix);
      this.bubbleMesh.setColorAt(i, this.tmpColor.setHex(PALETTE.cyan));
    }
    this.bubbleMesh.instanceMatrix.needsUpdate = true;
    this.bubbleMesh.instanceColor.needsUpdate = true;
  }

  _initRings() {
    this.maxRings = 180;
    // Crisp razor-sharp inked octagonal comic pop ring lying flat in XZ plane
    const geo = new THREE.RingGeometry(0.76, 1.0, 10);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: SHARED_UNIFORMS.uTime,
        uBoilFps: SHARED_UNIFORMS.uBoilFps,
      },
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uBoilFps;
        varying vec3 vColor;
        varying vec2 vUv;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        void main() {
          vUv = uv;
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
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        void main() {
          gl_FragColor = vec4(vColor, 0.96);
        }
      `,
    });

    this.ringMesh = new THREE.InstancedMesh(geo, mat, this.maxRings);
    this.ringMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.ringMesh.frustumCulled = false;
    this.scene.add(this.ringMesh);

    this.rings = Array.from({ length: this.maxRings }, () => ({
      active: false,
      x: 0, y: 0, z: 0,
      rx: 0, ry: 0, rz: 0,
      age: 0, life: 0.25,
      startScale: 0.2,
      endScale: 1.5,
      color: PALETTE.ink,
    }));
    this.ringCursor = 0;

    this.dummy.scale.set(0, 0, 0);
    this.dummy.updateMatrix();
    for (let i = 0; i < this.maxRings; i++) {
      this.ringMesh.setMatrixAt(i, this.dummy.matrix);
      this.ringMesh.setColorAt(i, this.tmpColor.setHex(PALETTE.ink));
    }
    this.ringMesh.instanceMatrix.needsUpdate = true;
    this.ringMesh.instanceColor.needsUpdate = true;

    // Pure geometric 8-point comic starburst flash plates (no text, sharp pop-art impact burst!)
    this.maxStars = 32;
    const starShape = new THREE.Shape();
    const spikes = 10;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? 1.0 : 0.42;
      const a = (i / (spikes * 2)) * Math.PI * 2;
      const sx = Math.cos(a) * r;
      const sy = Math.sin(a) * r;
      if (i === 0) starShape.moveTo(sx, sy);
      else starShape.lineTo(sx, sy);
    }
    starShape.closePath();
    const starGeo = new THREE.ShapeGeometry(starShape);
    starGeo.rotateX(-Math.PI / 2);

    const starMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: SHARED_UNIFORMS.uTime,
        uBoilFps: SHARED_UNIFORMS.uBoilFps,
      },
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
          float dist = length(vLocal);
          // Crisp ink outline around starburst spikes
          vec3 col = dist > 0.78 ? vec3(0.05, 0.05, 0.08) : vColor;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.starMesh = new THREE.InstancedMesh(starGeo, starMat, this.maxStars);
    this.starMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.starMesh.frustumCulled = false;
    this.scene.add(this.starMesh);

    this.stars = Array.from({ length: this.maxStars }, () => ({
      active: false,
      x: 0, y: 0, z: 0,
      rot: 0,
      age: 0, life: 0.16,
      maxScale: 2.8,
    }));
    this.starCursor = 0;

    this.dummy.scale.set(0, 0, 0);
    this.dummy.updateMatrix();
    for (let i = 0; i < this.maxStars; i++) {
      this.starMesh.setMatrixAt(i, this.dummy.matrix);
      this.starMesh.setColorAt(i, this.tmpColor.setHex(PALETTE.yellow));
    }
    this.starMesh.instanceMatrix.needsUpdate = true;
    this.starMesh.instanceColor.needsUpdate = true;
  }

  _initShards() {
    this.maxShards = 240;
    const geo = new THREE.OctahedronGeometry(0.28, 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uLightDir: SHARED_UNIFORMS.uLightDir,
      },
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
          float lit = step(0.1, dot(N, normalize(uLightDir)));
          vec3 col = mix(vColor * 0.72, min(vColor * 1.15 + 0.1, vec3(1.0)), lit);
          float rim = smoothstep(0.55, 0.65, 1.0 - max(dot(N, V), 0.0));
          col = mix(col, vec3(0.05, 0.05, 0.08), rim);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.shardMesh = new THREE.InstancedMesh(geo, mat, this.maxShards);
    this.shardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.shardMesh.frustumCulled = false;
    this.scene.add(this.shardMesh);

    this.shards = Array.from({ length: this.maxShards }, () => ({
      active: false,
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0,
      rx: 0, ry: 0, rz: 0,
      vrx: 0, vry: 0, vrz: 0,
      age: 0, life: 0.6,
      scale: 1,
      stretch: 1,
      color: PALETTE.yellow,
    }));
    this.shardCursor = 0;

    this.dummy.scale.set(0, 0, 0);
    this.dummy.updateMatrix();
    for (let i = 0; i < this.maxShards; i++) {
      this.shardMesh.setMatrixAt(i, this.dummy.matrix);
      this.shardMesh.setColorAt(i, this.tmpColor.setHex(PALETTE.yellow));
    }
    this.shardMesh.instanceMatrix.needsUpdate = true;
    this.shardMesh.instanceColor.needsUpdate = true;
  }

  _initPuffs() {
    this.maxPuffs = 90;
    const geo = new THREE.DodecahedronGeometry(0.65, 0);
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
          vec3 pos = position + normal * (h * 0.12);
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

          // Ben-Day halftone dots on comic smoke puffs
          vec2 cell = fract(gl_FragCoord.xy / 5.5) - 0.5;
          float dotMask = 1.0 - smoothstep(0.24, 0.30, length(cell));
          float inShadow = 1.0 - step(0.15, NdotL);
          vec3 col = mix(vColor, vec3(0.06, 0.06, 0.09), inShadow * dotMask * 0.78);

          // Heavy comic ink silhouette
          float fresnel = 1.0 - max(dot(N, V), 0.0);
          col = mix(col, vec3(0.05, 0.05, 0.08), smoothstep(0.45, 0.55, fresnel));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.puffMesh = new THREE.InstancedMesh(geo, mat, this.maxPuffs);
    this.puffMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.puffMesh.frustumCulled = false;
    this.scene.add(this.puffMesh);

    this.puffs = Array.from({ length: this.maxPuffs }, () => ({
      active: false,
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0,
      rx: 0, ry: 0,
      age: 0, life: 0.55,
      maxScale: 0.9,
      color: PALETTE.paper,
    }));
    this.puffCursor = 0;

    this.dummy.scale.set(0, 0, 0);
    this.dummy.updateMatrix();
    for (let i = 0; i < this.maxPuffs; i++) {
      this.puffMesh.setMatrixAt(i, this.dummy.matrix);
      this.puffMesh.setColorAt(i, this.tmpColor.setHex(PALETTE.paper));
    }
    this.puffMesh.instanceMatrix.needsUpdate = true;
    this.puffMesh.instanceColor.needsUpdate = true;
  }

  _initLines() {
    this.maxLines = 120;
    // Tapered comic impact spike wedge along +Z
    const geo = new THREE.ConeGeometry(0.12, 1.0, 4);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    this.lineMesh = new THREE.InstancedMesh(geo, mat, this.maxLines);
    this.lineMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.lineMesh.frustumCulled = false;
    this.scene.add(this.lineMesh);

    this.lines = Array.from({ length: this.maxLines }, () => ({
      active: false,
      x: 0, y: 0, z: 0,
      dx: 0, dy: 0, dz: 1,
      speed: 18,
      length: 1.6,
      age: 0, life: 0.14,
      color: PALETTE.ink,
    }));
    this.lineCursor = 0;

    this.dummy.scale.set(0, 0, 0);
    this.dummy.updateMatrix();
    for (let i = 0; i < this.maxLines; i++) {
      this.lineMesh.setMatrixAt(i, this.dummy.matrix);
      this.lineMesh.setColorAt(i, this.tmpColor.setHex(PALETTE.ink));
    }
    this.lineMesh.instanceMatrix.needsUpdate = true;
    this.lineMesh.instanceColor.needsUpdate = true;
  }

  spawnBubble({
    x, y = 0.25, z,
    vx = 0, vy = 2.6, vz = 0,
    maxScale = 0.34,
    life = 0.65,
    color = PALETTE.cyan,
    popRing = true,
  }) {
    const b = this.bubbles[this.bubbleCursor];
    this.bubbleCursor = (this.bubbleCursor + 1) % this.maxBubbles;
    b.active = true;
    b.x = x; b.y = y; b.z = z;
    b.vx = vx; b.vy = vy; b.vz = vz;
    b.age = 0;
    b.life = life;
    b.maxScale = maxScale;
    b.wobblePhase = Math.random() * Math.PI * 2;
    b.popRing = popRing;
    b.color = color;
    this.bubbleMesh.setColorAt(this.bubbleCursor === 0 ? this.maxBubbles - 1 : this.bubbleCursor - 1, this.tmpColor.setHex(color));
    this.bubbleMesh.instanceColor.needsUpdate = true;
  }

  spawnRing({
    x, y = 0.55, z,
    startScale = 0.25,
    endScale = 2.2,
    life = 0.24,
    color = PALETTE.ink,
    tiltX = 0,
    tiltZ = 0,
  }) {
    const idx = this.ringCursor;
    const r = this.rings[idx];
    this.ringCursor = (this.ringCursor + 1) % this.maxRings;
    r.active = true;
    r.x = x; r.y = y; r.z = z;
    r.rx = tiltX; r.ry = Math.random() * Math.PI; r.rz = tiltZ;
    r.age = 0; r.life = life;
    r.startScale = startScale;
    r.endScale = endScale;
    r.color = color;
    this.ringMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.ringMesh.instanceColor.needsUpdate = true;
  }

  spawnShard({
    x, y = 0.65, z,
    vx, vy, vz,
    scale = 1.0,
    stretch = 1.35,
    life = 0.55,
    color = PALETTE.yellow,
  }) {
    const idx = this.shardCursor;
    const s = this.shards[idx];
    this.shardCursor = (this.shardCursor + 1) % this.maxShards;
    s.active = true;
    s.x = x; s.y = y; s.z = z;
    s.vx = vx; s.vy = vy; s.vz = vz;
    s.rx = Math.random() * 6; s.ry = Math.random() * 6; s.rz = Math.random() * 6;
    s.vrx = (Math.random() - 0.5) * 16;
    s.vry = (Math.random() - 0.5) * 16;
    s.vrz = (Math.random() - 0.5) * 16;
    s.age = 0; s.life = life;
    s.scale = scale; s.stretch = stretch;
    s.color = color;
    this.shardMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.shardMesh.instanceColor.needsUpdate = true;
  }

  spawnPuff({
    x, y = 0.45, z,
    vx = 0, vy = 2.0, vz = 0,
    maxScale = 0.9,
    life = 0.5,
    color = PALETTE.paper,
  }) {
    const idx = this.puffCursor;
    const p = this.puffs[idx];
    this.puffCursor = (this.puffCursor + 1) % this.maxPuffs;
    p.active = true;
    p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.rx = Math.random() * 6; p.ry = Math.random() * 6;
    p.age = 0; p.life = life;
    p.maxScale = maxScale;
    p.color = color;
    this.puffMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.puffMesh.instanceColor.needsUpdate = true;
  }

  spawnImpactLine({ x, y = 0.85, z, dx, dy = 0.2, dz, speed = 22, length = 1.7, life = 0.13, color = PALETTE.ink }) {
    const idx = this.lineCursor;
    const l = this.lines[idx];
    this.lineCursor = (this.lineCursor + 1) % this.maxLines;
    const len = Math.hypot(dx, dy, dz) || 1;
    l.active = true;
    l.x = x; l.y = y; l.z = z;
    l.dx = dx / len; l.dy = dy / len; l.dz = dz / len;
    l.speed = speed; l.length = length;
    l.age = 0; l.life = life;
    l.color = color;
    this.lineMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.lineMesh.instanceColor.needsUpdate = true;
  }

  spawnStarburst({ x, y = 0.52, z, maxScale = 3.2, life = 0.16, color = PALETTE.yellow }) {
    const idx = this.starCursor;
    const st = this.stars[idx];
    this.starCursor = (this.starCursor + 1) % this.maxStars;
    st.active = true;
    st.x = x; st.y = y; st.z = z;
    st.rot = Math.random() * Math.PI * 2;
    st.age = 0; st.life = life;
    st.maxScale = maxScale;
    this.starMesh.setColorAt(idx, this.tmpColor.setHex(color));
    this.starMesh.instanceColor.needsUpdate = true;
  }

  /**
   * Big Comic Pop-Bumper Boiling Eruption!
   */
  emitBumperBurst(x, z, mainColor = PALETTE.cyan, intensity = 1.0) {
    // Pure geometric 10-point comic starburst flash right under the bumper!
    this.spawnStarburst({ x, y: 0.48, z, maxScale: 3.3 * intensity, life: 0.17, color: PALETTE.yellow });

    // Double concentric comic shockwave rings (ink + color)
    this.spawnRing({ x, y: 0.72, z, startScale: 0.9, endScale: 4.3 * intensity, life: 0.26, color: PALETTE.ink });
    this.spawnRing({ x, y: 0.86, z, startScale: 0.7, endScale: 3.4 * intensity, life: 0.22, color: mainColor });

    // Boiling bubbling cauldron splash (14-20 swelling bubbles that float up and POP!)
    const bubCount = Math.round(16 * intensity);
    for (let i = 0; i < bubCount; i++) {
      const ang = (i / bubCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const spd = (3.5 + Math.random() * 8.5) * intensity;
      const col = i % 3 === 0 ? PALETTE.paper : (i % 4 === 0 ? PALETTE.yellow : mainColor);
      this.spawnBubble({
        x: x + Math.cos(ang) * 0.65,
        y: 0.6 + Math.random() * 0.5,
        z: z + Math.sin(ang) * 0.65,
        vx: Math.cos(ang) * spd,
        vy: 3.6 + Math.random() * 5.2,
        vz: Math.sin(ang) * spd,
        maxScale: (0.26 + Math.random() * 0.34) * Math.min(intensity, 1.3),
        life: 0.42 + Math.random() * 0.48,
        color: col,
        popRing: true,
      });
    }

    // Geometric octahedron sparks
    const shardCount = Math.round(12 * intensity);
    for (let i = 0; i < shardCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 8 + Math.random() * 14;
      this.spawnShard({
        x, y: 0.9, z,
        vx: Math.cos(ang) * spd,
        vy: 6 + Math.random() * 8,
        vz: Math.sin(ang) * spd,
        scale: 0.75 + Math.random() * 0.75,
        stretch: 1.5,
        life: 0.38 + Math.random() * 0.35,
        color: CMYK_HEX[i % CMYK_HEX.length],
      });
    }

    // Halftone ink smoke puffs
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.random() * 0.6;
      this.spawnPuff({
        x: x + Math.cos(ang) * 0.9,
        y: 0.55,
        z: z + Math.sin(ang) * 0.9,
        vx: Math.cos(ang) * 3.8,
        vy: 2.2 + Math.random() * 1.8,
        vz: Math.sin(ang) * 3.8,
        maxScale: 0.8 + Math.random() * 0.45,
        life: 0.42 + Math.random() * 0.18,
        color: i % 2 === 0 ? PALETTE.paper : mainColor,
      });
    }

    // Radial comic speed/impact spike lines
    const lineCount = 9;
    for (let i = 0; i < lineCount; i++) {
      const ang = (i / lineCount) * Math.PI * 2 + Math.random() * 0.25;
      this.spawnImpactLine({
        x: x + Math.cos(ang) * 1.0,
        y: 0.95,
        z: z + Math.sin(ang) * 1.0,
        dx: Math.cos(ang),
        dy: 0.28,
        dz: Math.sin(ang),
        speed: 22 + Math.random() * 8,
        length: 1.8 + Math.random() * 0.9,
        life: 0.12 + Math.random() * 0.04,
        color: i % 2 === 0 ? PALETTE.ink : PALETTE.yellow,
      });
    }
  }

  /**
   * Slingshot / Drop Target Directional Comic Burst
   */
  emitDirectionalBurst(x, z, nx, nz, color = PALETTE.magenta, intensity = 1.0) {
    this.spawnRing({ x, y: 0.68, z, startScale: 0.4, endScale: 2.8 * intensity, life: 0.22, color: PALETTE.ink });
    this.spawnRing({ x, y: 0.78, z, startScale: 0.3, endScale: 2.1 * intensity, life: 0.19, color });

    const baseAng = Math.atan2(nz, nx);
    for (let i = 0; i < Math.round(12 * intensity); i++) {
      const ang = baseAng + (Math.random() - 0.5) * 1.6;
      const spd = 4 + Math.random() * 11;
      this.spawnBubble({
        x, y: 0.55, z,
        vx: Math.cos(ang) * spd,
        vy: 3.5 + Math.random() * 4.5,
        vz: Math.sin(ang) * spd,
        maxScale: 0.24 + Math.random() * 0.3,
        life: 0.38 + Math.random() * 0.42,
        color: i % 3 === 0 ? PALETTE.yellow : color,
      });
    }

    for (let i = 0; i < 8; i++) {
      const ang = baseAng + (Math.random() - 0.5) * 1.5;
      const spd = 9 + Math.random() * 12;
      this.spawnShard({
        x, y: 0.75, z,
        vx: Math.cos(ang) * spd,
        vy: 5 + Math.random() * 6,
        vz: Math.sin(ang) * spd,
        scale: 0.7 + Math.random() * 0.65,
        life: 0.35 + Math.random() * 0.25,
        color: i % 2 === 0 ? color : PALETTE.paper,
      });
    }

    for (let i = 0; i < 6; i++) {
      const ang = baseAng + (Math.random() - 0.5) * 1.3;
      this.spawnImpactLine({
        x, y: 0.85, z,
        dx: Math.cos(ang),
        dy: 0.25,
        dz: Math.sin(ang),
        speed: 24,
        length: 1.55,
        life: 0.11,
        color: i % 2 === 0 ? PALETTE.ink : color,
      });
    }
  }

  /**
   * Flipper Strike Pop & Fizzy Sparks
   */
  emitFlipperHit(x, z, vx, vz) {
    this.spawnRing({ x, y: 0.65, z, startScale: 0.25, endScale: 1.75, life: 0.16, color: PALETTE.yellow });
    for (let i = 0; i < 6; i++) {
      this.spawnBubble({
        x: x + (Math.random() - 0.5) * 0.4,
        y: 0.55,
        z: z + (Math.random() - 0.5) * 0.4,
        vx: vx * 0.25 + (Math.random() - 0.5) * 5,
        vy: 3.2 + Math.random() * 3.5,
        vz: vz * 0.25 + (Math.random() - 0.5) * 5,
        maxScale: 0.18 + Math.random() * 0.18,
        life: 0.3 + Math.random() * 0.28,
        color: i % 2 === 0 ? PALETTE.cyan : PALETTE.yellow,
        popRing: i < 3,
      });
    }
  }

  /**
   * Fast-moving pinball fizzy boiling wake
   */
  emitBallTrail(x, y, z, color = PALETTE.cyan) {
    this.spawnBubble({
      x: x + (Math.random() - 0.5) * 0.35,
      y: y + (Math.random() - 0.5) * 0.2,
      z: z + (Math.random() - 0.5) * 0.35,
      vx: (Math.random() - 0.5) * 1.4,
      vy: 1.8 + Math.random() * 2.2,
      vz: (Math.random() - 0.5) * 1.4,
      maxScale: 0.14 + Math.random() * 0.14,
      life: 0.28 + Math.random() * 0.24,
      color,
      popRing: Math.random() < 0.35,
    });
  }

  /**
   * Plunger Launch Smoke + Boiling Burst
   */
  emitPlungerLaunch(x, z, power01) {
    for (let i = 0; i < 6; i++) {
      this.spawnPuff({
        x: x + (Math.random() - 0.5) * 0.8,
        y: 0.5,
        z: z + (Math.random() - 0.5) * 0.5,
        vx: (Math.random() - 0.5) * 3.5,
        vy: 2.0 + Math.random() * 3.0,
        vz: 1.5 + Math.random() * 3.0,
        maxScale: 0.65 + power01 * 0.55,
        life: 0.4 + Math.random() * 0.2,
        color: i % 2 === 0 ? PALETTE.paper : PALETTE.yellow,
      });
    }
    this.emitDirectionalBurst(x, z, 0, -1, PALETTE.yellow, 0.7 + power01 * 0.6);
  }

  /**
   * Massive Table-Wide Multiball Boiling Overdrive Eruption!
   */
  emitMultiballEruption() {
    const spots = [
      { x: -3.1, z: -8.2, col: PALETTE.cyan },
      { x: 2.9, z: -8.4, col: PALETTE.magenta },
      { x: 0.0, z: -3.2, col: PALETTE.yellow },
      { x: 0.0, z: 3.2, col: PALETTE.crimson },
    ];
    for (const s of spots) {
      this.emitBumperBurst(s.x, s.z, s.col, 1.35);
    }
  }

  update(dt, multiballActive = false) {
    const rateBoost = multiballActive ? 2.6 : 1.0;

    // 1. Continuous ambient boiling/simmering bubbles from hot playfield zones
    for (const em of this.ambientEmitters) {
      em.acc += dt * em.rate * rateBoost;
      while (em.acc >= 1.0) {
        em.acc -= 1.0;
        const ang = Math.random() * Math.PI * 2;
        const dist = (0.35 + Math.random() * 0.65) * em.r;
        this.spawnBubble({
          x: em.x + Math.cos(ang) * dist,
          y: em.y,
          z: em.z + Math.sin(ang) * dist,
          vx: (Math.random() - 0.5) * 0.85,
          vy: 1.9 + Math.random() * 2.2,
          vz: (Math.random() - 0.5) * 0.85,
          maxScale: 0.16 + Math.random() * 0.22,
          life: 0.55 + Math.random() * 0.55,
          color: Math.random() < 0.22 ? PALETTE.paper : em.color,
          popRing: Math.random() < 0.55,
        });
      }
    }

    // 2. Update Bubbles (grow -> simmer & wobble -> swell -> POP into ring + micro-droplets!)
    for (let i = 0; i < this.maxBubbles; i++) {
      const b = this.bubbles[i];
      if (!b.active) continue;
      b.age += dt;
      if (b.age >= b.life) {
        b.active = false;
        // POP! Spawn crisp inked pop ring + tiny burst droplets
        if (b.popRing) {
          this.spawnRing({
            x: b.x,
            y: b.y,
            z: b.z,
            startScale: b.maxScale * 0.75,
            endScale: b.maxScale * 2.55,
            life: 0.16,
            color: b.color === PALETTE.paper ? PALETTE.ink : b.color,
            tiltX: (Math.random() - 0.5) * 0.6,
            tiltZ: (Math.random() - 0.5) * 0.6,
          });
        }
        if (b.maxScale > 0.25) {
          for (let d = 0; d < 2; d++) {
            const a = Math.random() * Math.PI * 2;
            this.spawnShard({
              x: b.x, y: b.y, z: b.z,
              vx: Math.cos(a) * 4.5,
              vy: 2.5 + Math.random() * 3.0,
              vz: Math.sin(a) * 4.5,
              scale: 0.35,
              stretch: 1.0,
              life: 0.22,
              color: b.color,
            });
          }
        }
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.bubbleMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      const t = b.age / b.life;
      // Buoyancy + light air drag + simmering horizontal weave
      b.vx *= Math.exp(-2.8 * dt);
      b.vz *= Math.exp(-2.8 * dt);
      b.vy += 2.6 * dt;
      const simmer = Math.sin(b.age * 18.0 + b.wobblePhase) * 1.4;
      b.x += (b.vx + simmer) * dt;
      b.y += b.vy * dt;
      b.z += (b.vz + Math.cos(b.age * 15.0 + b.wobblePhase) * 1.2) * dt;

      // Elastic pop-in -> gentle simmer -> pre-pop swell!
      let sc;
      if (t < 0.16) {
        const k = t / 0.16;
        sc = b.maxScale * (0.2 + 0.92 * Math.sin(k * Math.PI * 0.5));
      } else if (t > 0.84) {
        const k = (t - 0.84) / 0.16;
        sc = b.maxScale * (1.0 + 0.32 * k); // Swells right before POP!
      } else {
        sc = b.maxScale * (0.96 + 0.08 * Math.sin(b.age * 24.0 + b.wobblePhase));
      }

      // Stepped squash/stretch for comic boil feel
      const sq = 1.0 + Math.sin(Math.floor(b.age * 12) * 1.9 + b.wobblePhase) * 0.12;
      this.dummy.position.set(b.x, b.y, b.z);
      this.dummy.rotation.set(0, b.wobblePhase, 0);
      this.dummy.scale.set(sc * sq, sc / sq, sc * sq);
      this.dummy.updateMatrix();
      this.bubbleMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.bubbleMesh.instanceMatrix.needsUpdate = true;

    // 3. Update Pop-Rings & Shockwaves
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
      const ease = 1 - Math.pow(1 - t, 3);
      const sc = r.startScale + (r.endScale - r.startScale) * ease;
      this.dummy.position.set(r.x, r.y, r.z);
      this.dummy.rotation.set(r.rx, r.ry + t * 0.5, r.rz);
      this.dummy.scale.set(sc, 1, sc);
      this.dummy.updateMatrix();
      this.ringMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.ringMesh.instanceMatrix.needsUpdate = true;

    // 4. Update Geometric Shards (with gravity & playfield bounce)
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
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      if (s.y < 0.2) {
        s.y = 0.2;
        s.vy = Math.abs(s.vy) * 0.45;
        s.vx *= 0.72;
        s.vz *= 0.72;
      }
      s.rx += s.vrx * dt;
      s.ry += s.vry * dt;
      s.rz += s.vrz * dt;
      const t = s.age / s.life;
      const sc = s.scale * (1 - t * t);
      this.dummy.position.set(s.x, s.y, s.z);
      this.dummy.rotation.set(s.rx, s.ry, s.rz);
      this.dummy.scale.set(sc, sc * s.stretch, sc);
      this.dummy.updateMatrix();
      this.shardMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.shardMesh.instanceMatrix.needsUpdate = true;

    // 5. Update Halftone Smoke Puffs (stepped 12fps scale decay!)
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
      p.vx *= Math.exp(-3.5 * dt);
      p.vz *= Math.exp(-3.5 * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      // Quantize scale to ~6 steps for authentic comic book smoke disappearance
      const steppedT = Math.floor(t * 6) / 6;
      const sc = p.maxScale * (t < 0.2 ? (0.4 + t * 3.0) : Math.max(0.05, 1.0 - steppedT));
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.rx + steppedT * 1.4, p.ry + steppedT * 2.1, 0);
      this.dummy.scale.set(sc, sc, sc);
      this.dummy.updateMatrix();
      this.puffMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.puffMesh.instanceMatrix.needsUpdate = true;

    // 6. Update Comic Impact Speed Lines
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
      l.x += l.dx * l.speed * dt;
      l.y += l.dy * l.speed * dt;
      l.z += l.dz * l.speed * dt;
      this.dummy.position.set(l.x, l.y, l.z);
      this.dummy.lookAt(l.x + l.dx, l.y + l.dy, l.z + l.dz);
      const thick = 1.0 - t;
      this.dummy.scale.set(thick, thick, l.length * (1.0 - t * 0.45));
      this.dummy.updateMatrix();
      this.lineMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.lineMesh.instanceMatrix.needsUpdate = true;

    // 7. Update Geometric Comic Starburst Impact Flashes (punchy stepped 2-frame pop!)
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
  }
}
