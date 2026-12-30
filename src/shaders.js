import * as THREE from 'three';

// Cohesive Pop-Art CMYK Comic Palette
export const PALETTE = {
  ink: 0x0d0d14,
  paper: 0xfaf6ea,
  metal: 0xe6e1d3,
  slate: 0x222838,
  cyan: 0x00d4ff,
  magenta: 0xff006e,
  yellow: 0xffe600,
  crimson: 0xff1e38,
};

export const SHARED_UNIFORMS = {
  uTime: { value: 0 },
  uBoilFps: { value: 11.0 },
  uGlobalBoilBoost: { value: 1.0 },
  uLightDir: { value: new THREE.Vector3(0.42, 0.88, 0.32).normalize() },
  uResolution: { value: new THREE.Vector2(1280, 800) },
};

/**
 * Pop-Art CMYK Comic Cel + Rotated Screen-Space Ben-Day Halftone + Fresnel Ink Shader.
 */
export function createComicMaterial({
  color = PALETTE.paper,
  shadowColor = null,
  dotColor = PALETTE.ink,
  map = null,
  halftoneScale = 5.5,
  halftoneStrength = 0.62,
  rimStrength = 0.85,
  specularStrength = 0.45,
  boilVertexAmp = 0.0,
  emissiveBoost = 0.0,
  doubleSided = false,
} = {}) {
  const baseCol = new THREE.Color(color);
  const shCol = shadowColor ? new THREE.Color(shadowColor) : baseCol.clone().multiplyScalar(0.70);
  const dCol = new THREE.Color(dotColor);

  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: baseCol },
      uShadowColor: { value: shCol },
      uDotColor: { value: dCol },
      uMap: { value: map },
      uHasMap: { value: map ? 1.0 : 0.0 },
      uHalftoneScale: { value: halftoneScale },
      uHalftoneStrength: { value: halftoneStrength },
      uRimStrength: { value: rimStrength },
      uSpecStrength: { value: specularStrength },
      uBoilAmp: { value: boilVertexAmp },
      uFlash: { value: 0.0 },
      uEmissive: { value: emissiveBoost },
      uTime: SHARED_UNIFORMS.uTime,
      uBoilFps: SHARED_UNIFORMS.uBoilFps,
      uGlobalBoilBoost: SHARED_UNIFORMS.uGlobalBoilBoost,
      uLightDir: SHARED_UNIFORMS.uLightDir,
    },
    side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uBoilAmp;
      uniform float uBoilFps;
      uniform float uGlobalBoilBoost;

      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      void main() {
        vUv = uv;
        vec3 pos = position;
        if (uBoilAmp > 0.0001) {
          float frame = floor(uTime * uBoilFps);
          vec3 qPos = floor(position * 6.0 + 0.5);
          float h1 = hash31(qPos + vec3(frame * 1.37, frame * 2.13, frame * 0.71)) * 2.0 - 1.0;
          pos += normal * (h1 * uBoilAmp * uGlobalBoilBoost);
        }
        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldPos.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uShadowColor;
      uniform vec3 uDotColor;
      uniform sampler2D uMap;
      uniform float uHasMap;
      uniform float uHalftoneScale;
      uniform float uHalftoneStrength;
      uniform float uRimStrength;
      uniform float uSpecStrength;
      uniform float uFlash;
      uniform float uEmissive;
      uniform vec3 uLightDir;

      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      float halftoneMask(vec2 fragCoord, float scale, float coverage) {
        float c = 0.81915;
        float s = 0.57358;
        vec2 rot = vec2(c * fragCoord.x - s * fragCoord.y, s * fragCoord.x + c * fragCoord.y);
        vec2 cell = fract(rot / scale) - 0.5;
        float dist = length(cell);
        float radius = clamp(coverage, 0.0, 0.75) * 0.62;
        return 1.0 - smoothstep(radius - 0.07, radius + 0.07, dist);
      }

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uLightDir);

        vec3 albedo = uColor;
        vec3 shadowCol = uShadowColor;
        if (uHasMap > 0.5) {
          vec4 tex = texture2D(uMap, vUv);
          albedo *= tex.rgb;
          shadowCol = albedo * 0.78;
        }

        float NdotL = dot(N, L);
        float litBand = smoothstep(0.18, 0.24, NdotL);
        float hiBand = smoothstep(0.76, 0.81, NdotL);

        vec3 col = mix(shadowCol, albedo, litBand);
        col = mix(col, min(albedo * 1.15 + vec3(0.08), vec3(1.0)), hiBand * 0.52);

        float shadowCoverage = clamp((0.44 - NdotL) * 1.05, 0.0, 0.88);
        if (shadowCoverage > 0.02 && uHalftoneStrength > 0.01) {
          float dots = halftoneMask(gl_FragCoord.xy, uHalftoneScale, shadowCoverage);
          col = mix(col, uDotColor, dots * uHalftoneStrength);
        }

        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 24.0);
        col = mix(col, vec3(1.0, 0.995, 0.96), step(0.48, spec) * uSpecStrength);

        float fresnel = 1.0 - max(dot(N, V), 0.0);
        col = mix(col, vec3(0.05, 0.05, 0.08), smoothstep(0.68, 0.77, fresnel) * uRimStrength);

        col += albedo * uEmissive;
        if (uFlash > 0.01) {
          vec3 flashCol = mix(vec3(1.0, 0.95, 0.35), vec3(1.0, 1.0, 0.98), uFlash);
          col = mix(col, flashCol, clamp(uFlash, 0.0, 1.0));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * 11fps Hand-Drawn "Line Boil" Inverted-Hull Ink Outline Shader.
 */
export function createBoilOutlineMaterial({
  thickness = 0.09,
  boilAmp = 0.044,
  color = PALETTE.ink,
} = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uThickness: { value: thickness },
      uBoilAmp: { value: boilAmp },
      uFlash: { value: 0.0 },
      uTime: SHARED_UNIFORMS.uTime,
      uBoilFps: SHARED_UNIFORMS.uBoilFps,
      uGlobalBoilBoost: SHARED_UNIFORMS.uGlobalBoilBoost,
    },
    side: THREE.BackSide,
    depthWrite: true,
    vertexShader: /* glsl */ `
      uniform float uThickness;
      uniform float uBoilAmp;
      uniform float uFlash;
      uniform float uTime;
      uniform float uBoilFps;
      uniform float uGlobalBoilBoost;

      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      void main() {
        float frame = floor(uTime * uBoilFps);
        vec3 qPos = floor(position * 4.2 + 0.5);
        float n1 = hash31(qPos + vec3(frame * 1.17, frame * 2.31, frame * 0.67)) * 2.0 - 1.0;
        float n2 = hash31(qPos + vec3(frame * 3.11, frame * 0.89, frame * 1.73)) * 2.0 - 1.0;
        float n3 = hash31(qPos + vec3(frame * 0.43, frame * 1.93, frame * 2.77)) * 2.0 - 1.0;

        float boost = uGlobalBoilBoost + uFlash * 1.85;
        float thick = uThickness * (1.0 + uFlash * 0.65) + n1 * uBoilAmp * boost;

        vec3 N = normalize(normal);
        vec3 up = abs(N.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vec3 T = normalize(cross(up, N));
        vec3 B = cross(N, T);

        vec3 wobble = (T * n2 + B * n3) * (uBoilAmp * 0.72 * boost);
        vec3 displaced = position + N * max(thick, uThickness * 0.35) + wobble;

        gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
      }
    `,
    fragmentShader: `uniform vec3 uColor; void main() { gl_FragColor = vec4(uColor, 1.0); }`,
  });
}

export function createComicMesh(geometry, materialOpts = {}, outlineOpts = {}) {
  const mat = createComicMaterial(materialOpts);
  const mesh = new THREE.Mesh(geometry, mat);
  const outlineMat = createBoilOutlineMaterial(outlineOpts);
  const outline = new THREE.Mesh(geometry, outlineMat);
  outline.renderOrder = -1;
  mesh.add(outline);
  mesh.userData.comicMat = mat;
  mesh.userData.outlineMat = outlineMat;
  return mesh;
}

function hexToCss(hex, fallback = '#00D4FF') {
  if (typeof hex === 'string') return hex;
  if (typeof hex === 'number') return `#${hex.toString(16).padStart(6, '0')}`;
  return fallback;
}

/**
 * Dynamic Pop-Art CMYK Comic Playfield Texture sized cleanly to ANY mapConfig
 * ('classic', 'doubledecker', or 'giant').
 */
export function createPlayfieldTexture(mapConfig = null) {
  const cfg = mapConfig || {
    id: 'classic',
    leftWallX: -11.0,
    rightWallX: 11.0,
    shooterLeftX: 11.4,
    shooterRightX: 13.2,
    topArchZ: -14.0,
    topArchCx: 1.1,
    topArchRx: 12.1,
    topArchRz: 10.6,
    drainZ: 21.8,
    playfieldWidth: 26.0,
    playfieldLength: 48.0,
    playfieldCx: 1.0,
    playfieldCz: -1.5,
  };

  const pfW = cfg.playfieldWidth ?? 26.0;
  const pfL = cfg.playfieldLength ?? 48.0;
  const pfCx = cfg.playfieldCx ?? 1.0;
  const pfCz = cfg.playfieldCz ?? -1.5;
  const xMin = pfCx - pfW * 0.5;
  const zMin = pfCz - pfL * 0.5;
  const centerX = ((cfg.leftWallX ?? -11) + (cfg.rightWallX ?? 11)) * 0.5;

  const W = 1024;
  const H = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const tx = (x) => ((x - xMin) / pfW) * W;
  const tz = (z) => ((z - zMin) / pfL) * H;
  const scX = W / pfW;
  const scZ = H / pfL;

  // 1. Calm High-Contrast Warm Comic Paper Base
  ctx.fillStyle = '#FAF6EA';
  ctx.fillRect(0, 0, W, H);

  // Subtle architectural comic grid / soft checkerboard tint for depth & speed perception
  ctx.save();
  const cellWorld = pfW > 30 ? 2.4 : 2.0;
  ctx.fillStyle = 'rgba(13, 13, 20, 0.028)';
  const startX = Math.floor((cfg.leftWallX ?? -11) / cellWorld) * cellWorld;
  const endX = cfg.rightWallX ?? 11;
  const startZ = Math.floor((zMin + 1) / cellWorld) * cellWorld;
  const endZ = cfg.drainZ ?? 21.8;
  for (let gx = startX, ix = 0; gx < endX; gx += cellWorld, ix++) {
    for (let gz = startZ, iz = 0; gz < endZ; gz += cellWorld, iz++) {
      if ((ix + iz) % 2 === 0) {
        ctx.fillRect(tx(gx), tz(gz), cellWorld * scX, cellWorld * scZ);
      }
    }
  }
  ctx.restore();

  // Helper: Radial Ben-Day Halftone Wash
  const drawHalftone = (cx, cz, maxR, color, step = 18, maxDot = 5.0) => {
    ctx.fillStyle = color;
    const px = tx(cx);
    const pz = tz(cz);
    const pr = maxR * scX;
    const x0 = Math.max(0, Math.floor((px - pr) / step) * step);
    const x1 = Math.min(W, Math.ceil((px + pr) / step) * step);
    const y0 = Math.max(0, Math.floor((pz - pr) / step) * step);
    const y1 = Math.min(H, Math.ceil((pz + pr) / step) * step);
    for (let y = y0; y <= y1; y += step) {
      const shift = ((y / step) % 2) * (step * 0.5);
      for (let x = x0; x <= x1; x += step) {
        const d = Math.hypot(x + shift - px, y - pz);
        if (d < pr) {
          const t = 1 - d / pr;
          const r = maxDot * t * t;
          if (r > 0.7) {
            ctx.beginPath();
            ctx.arc(x + shift, y, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
  };

  // Helper: Crisp Comic Polygon
  const drawPoly = (cx, cz, r, sides, rot, fill, stroke, lineW) => {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = rot + (i / sides) * Math.PI * 2;
      const x = tx(cx) + Math.cos(a) * r * scX;
      const y = tz(cz) + Math.sin(a) * r * scZ;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineW; ctx.stroke(); }
  };

  // Helper: Sharp Comic Shot Arrow
  const drawShotArrow = (cx, cz, angle, size, fill) => {
    ctx.save();
    ctx.translate(tx(cx), tz(cz));
    ctx.rotate(angle);
    const sx = size * scX;
    const sy = size * scZ;
    ctx.beginPath();
    ctx.moveTo(0, -sy * 1.12);
    ctx.lineTo(sx * 0.76, sy * 0.62);
    ctx.lineTo(0, sy * 0.24);
    ctx.lineTo(-sx * 0.76, sy * 0.62);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = '#0D0D14';
    ctx.lineWidth = 5.5;
    ctx.lineJoin = 'miter';
    ctx.stroke();
    ctx.restore();
  };

  // 2. Dynamic Ben-Day Halftone Zones (Bumper Nest + Center Crest + Drain Apron)
  const lowerBumpers = (cfg.bumpers || []).filter((b) => (b.deck || 0) === 0);
  if (lowerBumpers.length > 0) {
    let bxAvg = 0;
    let bzAvg = 0;
    for (const b of lowerBumpers) { bxAvg += b.x; bzAvg += b.z; }
    bxAvg /= lowerBumpers.length;
    bzAvg /= lowerBumpers.length;
    drawHalftone(bxAvg, bzAvg, pfW * 0.30, 'rgba(255, 30, 56, 0.16)', 18, 5.2);
  }

  const lowerFlippers = (cfg.flippers || []).filter((f) => (f.deck || 0) === 0);
  const bottomFlipperZ = lowerFlippers.length
    ? Math.max(...lowerFlippers.map((f) => f.pz))
    : (cfg.drainZ ?? 21.8) - 5.0;
  const crestZ = bottomFlipperZ - (pfL > 54 ? 12.2 : 11.4);

  drawHalftone(centerX, crestZ, pfW * 0.30, 'rgba(0, 212, 255, 0.11)', 20, 4.4);
  drawHalftone(centerX, (cfg.drainZ ?? 21.8) - 2.4, pfW * 0.24, 'rgba(255, 30, 56, 0.15)', 18, 4.8);

  // 3. Center Pop-Art Sunburst & Shield Medallion (always wide-open flat playfield art!)
  ctx.save();
  ctx.translate(tx(centerX), tz(crestZ));
  const burstR = (pfW > 30 ? 6.8 : 5.4) * scX;
  for (let i = 0; i < 12; i++) {
    const a0 = (i / 12) * Math.PI * 2;
    const a1 = ((i + 0.4) / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, burstR, a0, a1);
    ctx.closePath();
    ctx.fillStyle = cfg.id === 'doubledecker'
      ? 'rgba(0, 212, 255, 0.14)'
      : cfg.id === 'giant'
        ? 'rgba(255, 0, 110, 0.12)'
        : 'rgba(255, 230, 0, 0.16)';
    ctx.fill();
  }
  ctx.restore();

  const medScale = pfW > 30 ? 1.18 : 1.0;
  drawPoly(centerX, crestZ, 3.4 * medScale, 8, Math.PI / 8, '#FAF6EA', '#0D0D14', 6.5);
  drawPoly(centerX, crestZ, 2.6 * medScale, 8, Math.PI / 8, cfg.id === 'giant' ? '#FF006E' : '#00D4FF', '#0D0D14', 5);
  drawPoly(centerX, crestZ, 1.75 * medScale, 4, 0, '#FFE600', '#0D0D14', 5);
  drawPoly(centerX, crestZ, 0.88 * medScale, 4, Math.PI / 4, '#FF1E38', '#0D0D14', 4.5);

  // 4. Dynamic Starburst Rings under EVERY Deck-0 Bumper
  for (const bm of lowerBumpers) {
    const cx = tx(bm.x);
    const cz = tz(bm.z);
    const rOuter = (bm.r + 0.72) * scX;
    const rInner = (bm.r + 0.32) * scX;
    ctx.save();
    ctx.translate(cx, cz);
    ctx.beginPath();
    const spikes = 12;
    for (let i = 0; i < spikes * 2; i++) {
      const ang = (i / (spikes * 2)) * Math.PI * 2;
      const rad = i % 2 === 0 ? rOuter : rInner;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad * (scZ / scX);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 230, 0, 0.38)';
    ctx.fill();
    ctx.strokeStyle = '#0D0D14';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, 0, (bm.r + 0.56) * scX, (bm.r + 0.56) * scZ, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#0D0D14';
    ctx.lineWidth = 4.5;
    ctx.setLineDash([11, 8]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 5. Glowing Cyan Vortex Circles under EVERY Deck-0 Magnet Saucer
  for (const m of (cfg.magnets || []).filter((mg) => (mg.deck || 0) === 0)) {
    const pullR = m.pullR || 3.4;
    drawHalftone(m.x, m.z, pullR, 'rgba(0, 212, 255, 0.24)', 14, 4.2);

    ctx.save();
    ctx.translate(tx(m.x), tz(m.z));
    // Outer dashed pull field
    ctx.beginPath();
    ctx.ellipse(0, 0, pullR * scX, pullR * scZ, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#00D4FF';
    ctx.lineWidth = 6;
    ctx.setLineDash([16, 12]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Inner cyan + ink vortex rings
    ctx.beginPath();
    ctx.ellipse(0, 0, (m.r * 1.28) * scX, (m.r * 1.28) * scZ, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 212, 255, 0.32)';
    ctx.fill();
    ctx.strokeStyle = '#0D0D14';
    ctx.lineWidth = 5.5;
    ctx.stroke();

    // Swirl lightning ticks
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * m.r * 1.32 * scX, Math.sin(a) * m.r * 1.32 * scZ);
      ctx.lineTo(Math.cos(a + 0.35) * pullR * 0.85 * scX, Math.sin(a + 0.35) * pullR * 0.85 * scZ);
      ctx.strokeStyle = i % 2 === 0 ? '#00D4FF' : '#FF006E';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    ctx.restore();
  }

  // 6. Geometric Shot Chevron Guides pointing at Ramps, Spinners, Captive Balls, Orbits & Drops
  for (const rc of (cfg.ramps || []).filter((r) => (r.entryDeck || 0) === 0)) {
    const rx = (rc.entryXMin + rc.entryXMax) * 0.5;
    const rz = rc.entryZ;
    const ang = rx < centerX ? -0.18 : rx > centerX ? 0.18 : 0;
    drawShotArrow(rx, rz + 2.4, ang, 1.05, '#00D4FF');
    drawShotArrow(rx - Math.sin(ang) * 2.2, rz + 5.0, ang * 1.15, 1.18, '#00D4FF');
  }

  for (const sp of (cfg.spinners || []).filter((s) => (s.deck || 0) === 0)) {
    drawShotArrow(sp.x, sp.z + 2.2, 0, 0.92, '#FFE600');
    drawShotArrow(sp.x, sp.z + 4.3, 0, 0.82, '#FF006E');
  }

  for (const cb of (cfg.captiveBalls || []).filter((c) => (c.deck || 0) === 0)) {
    // Bold yellow-striped captive lane carpet
    const laneW = (cb.r || 0.62) * 2.2;
    const topZ = Math.min(cb.zStart, cb.zEnd) - 0.8;
    const botZ = Math.max(cb.zStart, cb.zEnd) + 0.8;
    ctx.save();
    ctx.fillStyle = 'rgba(255, 230, 0, 0.28)';
    ctx.fillRect(tx(cb.laneX - laneW * 0.5), tz(topZ), laneW * scX, (botZ - topZ) * scZ);
    ctx.strokeStyle = '#0D0D14';
    ctx.lineWidth = 4.5;
    ctx.strokeRect(tx(cb.laneX - laneW * 0.5), tz(topZ), laneW * scX, (botZ - topZ) * scZ);
    ctx.restore();
    drawShotArrow(cb.laneX, botZ + 1.5, 0, 0.95, '#FFE600');
  }

  for (const o of (cfg.orbits || []).filter((ob) => (ob.deck || 0) === 0)) {
    const ang = o.side < 0 ? -0.22 : 0.22;
    drawShotArrow(o.x, o.z + 3.2, ang, 1.0, '#FF006E');
  }

  // Center Drop Target Bank Arrows
  const lowerDrops = (cfg.dropTargets || []).filter((d) => (d.deck || 0) === 0);
  if (lowerDrops.length > 0) {
    const centerDrops = lowerDrops.filter((d) => Math.abs(d.x - centerX) < 5.0);
    if (centerDrops.length > 0) {
      const dxAvg = centerDrops.reduce((s, d) => s + d.x, 0) / centerDrops.length;
      const dzAvg = centerDrops.reduce((s, d) => s + d.z, 0) / centerDrops.length;
      drawShotArrow(dxAvg, dzAvg + 2.6, 0, 1.12, '#FFE600');
      drawShotArrow(dxAvg, dzAvg + 5.1, 0, 1.0, '#FF1E38');
    }
  }

  // 7. Upper Rollover Lane CMYK Inserts
  for (const r of (cfg.rollovers || []).filter((ro) => (ro.deck || 0) === 0)) {
    ctx.fillStyle = hexToCss(r.color, '#00D4FF');
    ctx.fillRect(tx(r.x - 0.76), tz(r.z - 1.45), 1.52 * scX, 2.9 * scZ);
    ctx.strokeStyle = '#0D0D14';
    ctx.lineWidth = 4.5;
    ctx.strokeRect(tx(r.x - 0.76), tz(r.z - 1.45), 1.52 * scX, 2.9 * scZ);
  }

  // 8. Yellow Kickback Arrow in Left Outlane
  for (const kb of (cfg.kickbacks || []).filter((k) => (k.deck || 0) === 0)) {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 230, 0, 0.34)';
    ctx.fillRect(tx(kb.x - 0.8), tz(kb.z - 4.2), 1.6 * scX, 5.4 * scZ);
    ctx.strokeStyle = '#0D0D14';
    ctx.lineWidth = 4;
    ctx.strokeRect(tx(kb.x - 0.8), tz(kb.z - 4.2), 1.6 * scX, 5.4 * scZ);
    ctx.restore();
    drawShotArrow(kb.x, kb.z - 1.6, 0, 0.78, '#FFE600');
    drawShotArrow(kb.x, kb.z - 3.4, 0, 0.68, '#00D4FF');
  }

  // 9. Shooter Lane Crisp Geometric Hazard Chevron Track
  const sLeft = (cfg.shooterLeftX ?? 11.4) - 0.08;
  const sRight = (cfg.shooterRightX ?? 13.2) + 0.08;
  const sTop = cfg.topArchZ ?? -14.0;
  const sBot = (cfg.drainZ ?? 21.8) - 0.4;
  ctx.save();
  ctx.beginPath();
  ctx.rect(tx(sLeft), tz(sTop), (sRight - sLeft) * scX, (sBot - sTop) * scZ);
  ctx.clip();
  ctx.fillStyle = '#FFE600';
  ctx.fillRect(tx(sLeft), tz(sTop), (sRight - sLeft) * scX, (sBot - sTop) * scZ);
  ctx.fillStyle = '#0D0D14';
  for (let z = sTop; z < sBot + 2; z += 2.2) {
    ctx.beginPath();
    ctx.moveTo(tx(sLeft - 0.4), tz(z));
    ctx.lineTo(tx(sRight + 0.4), tz(z - 1.0));
    ctx.lineTo(tx(sRight + 0.4), tz(z - 0.35));
    ctx.lineTo(tx(sLeft - 0.4), tz(z + 0.65));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 10. Clean Inlane Guide Lines Feeding Bottom Flippers
  const mainLeft = lowerFlippers.find((f) => f.side < 0 && f.pz >= bottomFlipperZ - 1.0);
  const mainRight = lowerFlippers.find((f) => f.side > 0 && f.pz >= bottomFlipperZ - 1.0);
  if (mainLeft && mainRight) {
    const inL = (cfg.leftWallX ?? -11) + 2.75;
    const inR = (cfg.rightWallX ?? 11) - 2.75;
    ctx.strokeStyle = '#0D0D14';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(tx(inL), tz(mainLeft.pz - 6.8));
    ctx.lineTo(tx(inL), tz(mainLeft.pz - 3.3));
    ctx.lineTo(tx(mainLeft.px), tz(mainLeft.pz));
    ctx.moveTo(tx(inR), tz(mainRight.pz - 6.8));
    ctx.lineTo(tx(inR), tz(mainRight.pz - 3.3));
    ctx.lineTo(tx(mainRight.px), tz(mainRight.pz));
    ctx.stroke();
  }

  // 11. Bold Comic Panel Border Frame around Playfield
  ctx.save();
  ctx.strokeStyle = '#0D0D14';
  ctx.lineWidth = 10;
  ctx.strokeRect(
    tx((cfg.leftWallX ?? -11) - 0.2),
    tz((cfg.topArchZ ?? -14) - (cfg.topArchRz ?? 10.6) - 0.2),
    ((cfg.shooterRightX ?? 13.2) - (cfg.leftWallX ?? -11) + 0.4) * scX,
    ((cfg.drainZ ?? 21.8) - ((cfg.topArchZ ?? -14) - (cfg.topArchRz ?? 10.6)) + 0.4) * scZ
  );
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Crisp Translucent Comic-Grid & Ben-Day Glass Playfield Texture for the Double Decker Upper Playfield.
 * Designed so BOTH the upper deck toys AND the lower deck beneath remain super readable!
 */
export function createUpperDeckTexture(upperDeck = null) {
  const W = 1024;
  const H = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, W, H);

  // 1. Translucent Cool-Cyan Comic Acrylic Base
  ctx.fillStyle = 'rgba(206, 246, 255, 0.72)';
  ctx.fillRect(0, 0, W, H);

  // 2. Crisp Blueprint Comic Grid Lines
  ctx.strokeStyle = 'rgba(0, 178, 224, 0.34)';
  ctx.lineWidth = 3;
  const gridStep = 64;
  for (let x = gridStep; x < W; x += gridStep) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = gridStep; y < H; y += gridStep) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // 3. Pop-Art Ben-Day Corner Halftone Dots
  const drawCornerDots = (cx, cy, maxR, color) => {
    ctx.fillStyle = color;
    const step = 20;
    for (let y = 0; y < H; y += step) {
      const shift = ((y / step) % 2) * (step * 0.5);
      for (let x = 0; x < W; x += step) {
        const d = Math.hypot(x + shift - cx, y - cy);
        if (d < maxR) {
          const t = 1 - d / maxR;
          const r = 6.2 * t * t;
          if (r > 0.9) {
            ctx.beginPath();
            ctx.arc(x + shift, y, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
  };
  drawCornerDots(0, 0, 320, 'rgba(0, 212, 255, 0.58)');
  drawCornerDots(W, 0, 320, 'rgba(0, 212, 255, 0.58)');
  drawCornerDots(0, H, 260, 'rgba(255, 0, 110, 0.38)');
  drawCornerDots(W, H, 260, 'rgba(255, 0, 110, 0.38)');

  // 4. Diagonal Glossy Comic Glass Reflection Streaks
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
  for (const [x0, w0] of [[180, 44], [250, 18], [670, 56]]) {
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x0 + w0, 0);
    ctx.lineTo(x0 + w0 - 260, H);
    ctx.lineTo(x0 - 260, H);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 5. Drop-Through Vortex Hole Graphic Ring (if upperDeck bounds provided)
  if (upperDeck && upperDeck.dropHole) {
    const udW = Math.max(1, upperDeck.xMax - upperDeck.xMin);
    const udL = Math.max(1, upperDeck.zMax - upperDeck.zMin);
    const hx = ((upperDeck.dropHole.x - upperDeck.xMin) / udW) * W;
    const hz = ((upperDeck.dropHole.z - upperDeck.zMin) / udL) * H;
    const hrX = (upperDeck.dropHole.r / udW) * W;
    const hrY = (upperDeck.dropHole.r / udL) * H;

    ctx.save();
    ctx.translate(hx, hz);
    // Concentric vortex guide ring
    ctx.beginPath();
    ctx.ellipse(0, 0, hrX * 1.9, hrY * 1.9, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#FFE600';
    ctx.lineWidth = 8;
    ctx.setLineDash([16, 10]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Clear the hole interior so you can literally see straight down to Deck 0!
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.ellipse(0, 0, hrX * 1.05, hrY * 1.05, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    // Crisp cyan + ink rim around the drop hole
    ctx.beginPath();
    ctx.ellipse(0, 0, hrX * 1.12, hrY * 1.12, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#00D4FF';
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.strokeStyle = '#0D0D14';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  }

  // 6. Bright Cyan Border + Bold Ink Comic Edge Trim (open front drop-off lip along bottom)
  ctx.strokeStyle = '#00D4FF';
  ctx.lineWidth = 22;
  ctx.strokeRect(11, 11, W - 22, H - 22);

  ctx.strokeStyle = '#0D0D14';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, W - 8, H - 8);

  // Dashed yellow warning chevron bar along front drop-off edge (y near H)
  ctx.fillStyle = '#FFE600';
  for (let x = 70; x < W - 70; x += 64) {
    ctx.fillRect(x, H - 26, 36, 12);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
