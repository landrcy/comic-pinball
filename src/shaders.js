import * as THREE from 'three';

// Classic Pop-Art CMYK Palette
export const PALETTE = {
  ink: 0x0d0d14,
  paper: 0xfffdf5,
  cream: 0xf6f1e1,
  cyan: 0x00d4ff,
  cyanDeep: 0x0088cc,
  magenta: 0xff006e,
  magentaDeep: 0xb5004d,
  yellow: 0xffe600,
  yellowDeep: 0xe6a800,
  crimson: 0xff1e38,
  crimsonDeep: 0xb00e22,
  slate: 0x1d2230,
};

// Shared global shader uniforms updated every frame
export const SHARED_UNIFORMS = {
  uTime: { value: 0 },
  uBoilFps: { value: 11.0 },
  uGlobalBoilBoost: { value: 1.0 },
  uLightDir: { value: new THREE.Vector3(0.45, 0.85, 0.35).normalize() },
  uResolution: { value: new THREE.Vector2(1280, 800) },
};

/**
 * Custom Pop-Art CMYK Comic Cel + Screen-Space Ben-Day Halftone + Fresnel Ink Shader.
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
  const shCol = shadowColor
    ? new THREE.Color(shadowColor)
    : baseCol.clone().multiplyScalar(0.68);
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
          float h2 = hash31(qPos + vec3(frame * 2.91, frame * 0.53, frame * 1.97)) * 2.0 - 1.0;
          pos += normal * (h1 * uBoilAmp * uGlobalBoilBoost);
          pos.y += h2 * uBoilAmp * 0.5 * uGlobalBoilBoost;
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
          shadowCol = albedo * 0.76;
        }

        float NdotL = dot(N, L);
        float litBand = smoothstep(0.18, 0.24, NdotL);
        float hiBand = smoothstep(0.76, 0.81, NdotL);

        vec3 col = mix(shadowCol, albedo, litBand);
        col = mix(col, min(albedo * 1.16 + vec3(0.08), vec3(1.0)), hiBand * 0.55);

        float shadowCoverage = clamp((0.44 - NdotL) * 1.05, 0.0, 0.88);
        if (shadowCoverage > 0.02 && uHalftoneStrength > 0.01) {
          float dots = halftoneMask(gl_FragCoord.xy, uHalftoneScale, shadowCoverage);
          col = mix(col, uDotColor, dots * uHalftoneStrength);
        }

        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 24.0);
        float specBand = step(0.48, spec);
        col = mix(col, vec3(1.0, 0.995, 0.96), specBand * uSpecStrength);

        float fresnel = 1.0 - max(dot(N, V), 0.0);
        float inkRim = smoothstep(0.68, 0.77, fresnel) * uRimStrength;
        col = mix(col, vec3(0.05, 0.05, 0.08), inkRim);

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
 * Hand-drawn 11fps "Line Boil" Inverted-Hull Ink Outline Shader.
 */
export function createBoilOutlineMaterial({
  thickness = 0.095,
  boilAmp = 0.048,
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
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
      }
    `,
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

/**
 * Generates a crisp 1024x2048 Pop-Art CMYK Geometric Playfield Texture for the expanded board:
 * X in [-13.5, +15.5] (width = 29.0, center X = +1.0)
 * Z in [-28.5, +25.5] (length = 54.0, center Z = -1.5)
 */
export function createPlayfieldTexture() {
  const W = 1024;
  const H = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const tx = (x) => ((x + 13.5) / 29.0) * W;
  const tz = (z) => ((z + 28.5) / 54.0) * H;
  const scX = W / 29.0;
  const scZ = H / 54.0;
  const sc = (scX + scZ) * 0.5;

  // 1. Base Stark Comic Paper White
  ctx.fillStyle = '#FFFDF5';
  ctx.fillRect(0, 0, W, H);

  // 2. Ben-Day halftone radial zones across the spacious playfield
  const drawHalftoneBand = (cx, cz, maxR, color, step = 18, maxDot = 6.2) => {
    ctx.fillStyle = color;
    const px = tx(cx);
    const pz = tz(cz);
    const pr = maxR * sc;
    const x0 = Math.max(0, Math.floor((px - pr) / step) * step);
    const x1 = Math.min(W, Math.ceil((px + pr) / step) * step);
    const y0 = Math.max(0, Math.floor((pz - pr) / step) * step);
    const y1 = Math.min(H, Math.ceil((pz + pr) / step) * step);
    for (let y = y0; y <= y1; y += step) {
      const rowShift = ((y / step) % 2) * (step * 0.5);
      for (let x = x0; x <= x1; x += step) {
        const d = Math.hypot(x + rowShift - px, y - pz);
        if (d < pr) {
          const t = 1 - d / pr;
          const r = maxDot * t * t;
          if (r > 0.7) {
            ctx.beginPath();
            ctx.arc(x + rowShift, y, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
  };

  drawHalftoneBand(-4.6, -12.6, 6.2, 'rgba(0, 212, 255, 0.26)', 16, 5.8);
  drawHalftoneBand(4.6, -12.6, 6.2, 'rgba(255, 0, 110, 0.24)', 16, 5.8);
  drawHalftoneBand(0.0, -7.2, 6.0, 'rgba(255, 220, 0, 0.34)', 16, 6.0);
  drawHalftoneBand(0.0, -17.0, 5.8, 'rgba(255, 30, 56, 0.24)', 16, 5.8);
  drawHalftoneBand(-8.4, -15.5, 4.8, 'rgba(0, 212, 255, 0.28)', 15, 5.6);
  drawHalftoneBand(0.0, 1.8, 7.2, 'rgba(255, 230, 0, 0.20)', 18, 5.4);
  drawHalftoneBand(0.0, 14.5, 8.2, 'rgba(0, 212, 255, 0.14)', 18, 5.0);
  drawHalftoneBand(0.0, 21.5, 6.5, 'rgba(255, 30, 56, 0.20)', 16, 5.4);

  // 3. Center Whirl-Prism Sunburst + Geometric Medallion at (0, 1.8)
  ctx.save();
  ctx.translate(tx(0), tz(1.8));
  for (let i = 0; i < 16; i++) {
    const a0 = (i / 16) * Math.PI * 2;
    const a1 = ((i + 0.45) / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 5.4 * sc, a0, a1);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 230, 0, 0.24)' : 'rgba(0, 212, 255, 0.12)';
    ctx.fill();
  }
  ctx.restore();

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

  drawPoly(0, 1.8, 3.6, 8, Math.PI / 8, '#FFFDF5', '#0D0D14', 7);
  drawPoly(0, 1.8, 2.8, 8, Math.PI / 8, '#00D4FF', '#0D0D14', 6);
  drawPoly(0, 1.8, 2.0, 4, 0, '#FFE600', '#0D0D14', 6);
  drawPoly(0, 1.8, 1.1, 4, Math.PI / 4, '#FF006E', '#0D0D14', 5);

  // 4. Lower Center Geometric Target Ring (above flippers, spacious clean sightline)
  drawPoly(0, 10.6, 2.5, 6, Math.PI / 6, '#FFFDF5', '#0D0D14', 6);
  drawPoly(0, 10.6, 1.7, 6, Math.PI / 6, '#FFE600', '#0D0D14', 5);
  drawPoly(0, 10.6, 0.85, 3, -Math.PI / 2, '#FF006E', '#0D0D14', 5);

  // 5. Pop-Bumper Dashed Target Rings (4 spaced bumpers)
  const bumperWells = [
    { x: -4.6, z: -12.6, col: '#00D4FF' },
    { x: 4.6, z: -12.6, col: '#FF006E' },
    { x: 0.0, z: -7.2, col: '#FFE600' },
    { x: 0.0, z: -17.0, col: '#FF1E38' },
  ];
  for (const b of bumperWells) {
    ctx.beginPath();
    ctx.ellipse(tx(b.x), tz(b.z), 2.35 * scX, 2.35 * scZ, 0, 0, Math.PI * 2);
    ctx.fillStyle = b.col;
    ctx.globalAlpha = 0.2;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#0D0D14';
    ctx.lineWidth = 5;
    ctx.setLineDash([14, 10]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Kickback Saucer Target Ring at (-8.4, -15.5)
  drawPoly(-8.4, -15.5, 2.1, 6, 0, 'rgba(0,212,255,0.28)', '#0D0D14', 6);

  // 6. Bold Geometric Chevrons pointing to Major Shot Lanes (Spinner, Ramp, Drop Bank, Standup Gems)
  const drawChevron = (cx, cz, angle, size, fill) => {
    ctx.save();
    ctx.translate(tx(cx), tz(cz));
    ctx.rotate(angle);
    const sx = size * scX;
    const sy = size * scZ;
    ctx.beginPath();
    ctx.moveTo(0, -sy * 0.9);
    ctx.lineTo(sx * 0.85, sy * 0.45);
    ctx.lineTo(0, sy * 0.05);
    ctx.lineTo(-sx * 0.85, sy * 0.45);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = '#0D0D14';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.restore();
  };

  // Right Ramp entry chevrons (pointing up-right to x=8.2, z=-8.6)
  drawChevron(5.8, -0.5, 0.22, 1.1, '#FFE600');
  drawChevron(6.4, -3.0, 0.22, 1.1, '#FF1E38');
  drawChevron(7.0, -5.5, 0.22, 1.1, '#00D4FF');

  // Left Spinner orbit chevrons (pointing up-left to x=-9.8, z=-7.2)
  drawChevron(-7.6, -1.2, -0.22, 1.05, '#00D4FF');
  drawChevron(-8.3, -3.8, -0.22, 1.05, '#FF006E');

  // Left Drop Bank arrows (pointing left toward x=-10.8)
  drawChevron(-7.6, 5.2, -1.35, 0.9, '#FF006E');
  drawChevron(-7.9, 2.6, -1.35, 0.9, '#FFE600');

  // Right Standup Gem arrows (pointing right toward x=+10.4)
  drawChevron(7.4, 5.0, 1.35, 0.9, '#00D4FF');
  drawChevron(7.7, 2.4, 1.35, 0.9, '#FFE600');

  // Center Aim Chevrons
  drawChevron(0.0, 14.8, 0.0, 1.1, '#FFE600');
  drawChevron(0.0, 7.2, 0.0, 0.95, '#00D4FF');

  // 7. Shooter Lane Comic Diagonal Hazard Stripes (right side x in [12.9, 14.7])
  ctx.save();
  ctx.beginPath();
  ctx.rect(tx(12.85), tz(-15.0), 1.95 * scX, 39.2 * scZ);
  ctx.clip();
  ctx.fillStyle = '#FFE600';
  ctx.fillRect(tx(12.85), tz(-15.0), 1.95 * scX, 39.2 * scZ);
  ctx.fillStyle = '#0D0D14';
  for (let z = -16; z < 26; z += 2.0) {
    ctx.beginPath();
    ctx.moveTo(tx(12.5), tz(z));
    ctx.lineTo(tx(15.2), tz(z - 1.0));
    ctx.lineTo(tx(15.2), tz(z - 0.3));
    ctx.lineTo(tx(12.5), tz(z + 0.7));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 8. 4 Upper Rollover Lane Stripes (C, M, Y, K at z=-22.0)
  const laneXs = [-4.2, -1.4, 1.4, 4.2];
  const laneCols = ['#00D4FF', '#FF006E', '#FFE600', '#FF1E38'];
  laneXs.forEach((lx, idx) => {
    ctx.fillStyle = laneCols[idx];
    ctx.fillRect(tx(lx - 0.8), tz(-23.6), 1.6 * scX, 3.2 * scZ);
    ctx.strokeStyle = '#0D0D14';
    ctx.lineWidth = 5;
    ctx.strokeRect(tx(lx - 0.8), tz(-23.6), 1.6 * scX, 3.2 * scZ);
  });

  // 9. Drain Warning Band + Inlane Ink Guides
  ctx.fillStyle = '#FF1E38';
  ctx.globalAlpha = 0.14;
  ctx.fillRect(tx(-12.5), tz(20.8), 25.0 * scX, 4.6 * scZ);
  ctx.globalAlpha = 1.0;

  ctx.strokeStyle = '#0D0D14';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(tx(-9.6), tz(15.6));
  ctx.lineTo(tx(-5.15), tz(19.2));
  ctx.moveTo(tx(9.6), tz(15.6));
  ctx.lineTo(tx(5.15), tz(19.2));
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
