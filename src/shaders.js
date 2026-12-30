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

/**
 * Clean, Iconic Classic Arcade Williams Fan-Layout Playfield Texture (1024x2048).
 * Maps X in [-12.0, +14.0] (w = 26.0, center X = +1.0)
 *      Z in [-25.5, +22.5] (len = 48.0, center Z = -1.5)
 * Uncluttered stark comic paper center with classic 5-shot fan arrow arc + subtle Ben-Day accents!
 */
export function createPlayfieldTexture() {
  const W = 1024;
  const H = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const tx = (x) => ((x + 12.0) / 26.0) * W;
  const tz = (z) => ((z + 25.5) / 48.0) * H;
  const scX = W / 26.0;
  const scZ = H / 48.0;

  // 1. Clean Stark Warm Comic Paper Base (high contrast for pinball readability!)
  ctx.fillStyle = '#FAF6EA';
  ctx.fillRect(0, 0, W, H);

  // 2. Subtle Ben-Day halftone shading ONLY in the upper jet-bumper nest & lower drain apron
  const drawHalftone = (cx, cz, maxR, color, step = 18, maxDot = 5.4) => {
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

  drawHalftone(0.0, -14.8, 7.6, 'rgba(255, 30, 56, 0.16)', 18, 5.2);
  drawHalftone(0.0, 4.5, 8.2, 'rgba(0, 212, 255, 0.10)', 20, 4.5);
  drawHalftone(0.0, 19.2, 6.2, 'rgba(255, 30, 56, 0.16)', 18, 5.0);

  // 3. Classic Williams Center Playfield Graphic Crest (flat, uncluttered, wide-open center!)
  ctx.save();
  ctx.translate(tx(0), tz(5.2));
  // Subtle pop-art sunburst circle
  for (let i = 0; i < 12; i++) {
    const a0 = (i / 12) * Math.PI * 2;
    const a1 = ((i + 0.4) / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 5.8 * scX, a0, a1);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 230, 0, 0.16)';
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

  // Classic crisp center shield medallion (flat floor artwork — ball glides right over it!)
  drawPoly(0, 5.2, 3.6, 8, Math.PI / 8, '#FAF6EA', '#0D0D14', 7);
  drawPoly(0, 5.2, 2.75, 8, Math.PI / 8, '#00D4FF', '#0D0D14', 5);
  drawPoly(0, 5.2, 1.85, 4, 0, '#FFE600', '#0D0D14', 5);
  drawPoly(0, 5.2, 0.9, 4, Math.PI / 4, '#FF1E38', '#0D0D14', 5);

  // 4. CLASSIC WILLIAMS 5-SHOT FAN INSERT ARROWS (radiating cleanly toward all 5 major shots!)
  const drawShotArrow = (cx, cz, angle, size, fill) => {
    ctx.save();
    ctx.translate(tx(cx), tz(cz));
    ctx.rotate(angle);
    const sx = size * scX;
    const sy = size * scZ;
    ctx.beginPath();
    ctx.moveTo(0, -sy * 1.15);
    ctx.lineTo(sx * 0.78, sy * 0.65);
    ctx.lineTo(0, sy * 0.25);
    ctx.lineTo(-sx * 0.78, sy * 0.65);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = '#0D0D14';
    ctx.lineWidth = 6;
    ctx.lineJoin = 'miter';
    ctx.stroke();
    ctx.restore();
  };

  // Shot 1: Far-Left Orbit
  drawShotArrow(-7.8, -1.6, -0.34, 1.15, '#FF006E');
  drawShotArrow(-8.6, -4.4, -0.22, 1.0, '#FFE600');

  // Shot 2: Left Twin Ramp
  drawShotArrow(-4.8, -1.8, -0.18, 1.2, '#00D4FF');
  drawShotArrow(-5.2, -4.6, -0.10, 1.05, '#00D4FF');

  // Shot 3: Center 3-Drop Bank -> Jet Bumper Nest
  drawShotArrow(0.0, -2.2, 0.0, 1.25, '#FFE600');
  drawShotArrow(0.0, -5.0, 0.0, 1.1, '#FF1E38');

  // Shot 4: Right Twin Ramp
  drawShotArrow(4.8, -1.8, 0.18, 1.2, '#00D4FF');
  drawShotArrow(5.2, -4.6, 0.10, 1.05, '#00D4FF');

  // Shot 5: Far-Right Orbit
  drawShotArrow(7.8, -1.6, 0.34, 1.15, '#FF006E');
  drawShotArrow(8.6, -4.4, 0.22, 1.0, '#FFE600');

  // 5. Classic Jet Bumper Nest Dashed Rings (3 matching upper-center bumpers)
  for (const [bx, bz] of [[-3.1, -13.6], [3.1, -13.6], [0.0, -17.4]]) {
    ctx.beginPath();
    ctx.ellipse(tx(bx), tz(bz), 1.95 * scX, 1.95 * scZ, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#0D0D14';
    ctx.lineWidth = 5;
    ctx.setLineDash([12, 9]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 6. Upper 3 Rollover Lane Inserts (C, M, Y)
  const laneXs = [-2.8, 0.0, 2.8];
  const laneCols = ['#00D4FF', '#FFE600', '#FF006E'];
  laneXs.forEach((lx, idx) => {
    ctx.fillStyle = laneCols[idx];
    ctx.fillRect(tx(lx - 0.78), tz(-22.2), 1.56 * scX, 2.9 * scZ);
    ctx.strokeStyle = '#0D0D14';
    ctx.lineWidth = 5;
    ctx.strokeRect(tx(lx - 0.78), tz(-22.2), 1.56 * scX, 2.9 * scZ);
  });

  // 7. Shooter Lane Clean Geometric Chevron Track (right side x in [11.4, 13.2])
  ctx.save();
  ctx.beginPath();
  ctx.rect(tx(11.35), tz(-14.0), 1.95 * scX, 35.4 * scZ);
  ctx.clip();
  ctx.fillStyle = '#FFE600';
  ctx.fillRect(tx(11.35), tz(-14.0), 1.95 * scX, 35.4 * scZ);
  ctx.fillStyle = '#0D0D14';
  for (let z = -14; z < 23; z += 2.2) {
    ctx.beginPath();
    ctx.moveTo(tx(11.0), tz(z));
    ctx.lineTo(tx(13.6), tz(z - 1.0));
    ctx.lineTo(tx(13.6), tz(z - 0.35));
    ctx.lineTo(tx(11.0), tz(z + 0.65));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 8. Clean Inlane Track Lines & Drain Graphic
  ctx.strokeStyle = '#0D0D14';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(tx(-8.2), tz(10.0));
  ctx.lineTo(tx(-8.2), tz(13.4));
  ctx.lineTo(tx(-4.55), tz(16.8));
  ctx.moveTo(tx(8.2), tz(10.0));
  ctx.lineTo(tx(8.2), tz(13.4));
  ctx.lineTo(tx(4.55), tz(16.8));
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
