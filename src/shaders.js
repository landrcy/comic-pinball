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
 * Custom Pop-Art CMYK Comic Cel + Screen-Space Ben-Day Halftone + Crosshatch + Fresnel Ink Shader.
 * Pure geometric surfaces get crisp 3-band toon lighting, angled halftone dots in shadows,
 * hard specular shine bands, impact flash, and optional subtle boiling edge displacement.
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

      // Crisp screen-space rotated Ben-Day halftone pattern
      float halftoneMask(vec2 fragCoord, float scale, float coverage) {
        // Rotate 35 deg for classic comic print angle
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

        // Stepped 3-tone comic cel shading
        float litBand = smoothstep(0.18, 0.24, NdotL);
        float hiBand = smoothstep(0.76, 0.81, NdotL);

        vec3 col = mix(shadowCol, albedo, litBand);
        col = mix(col, min(albedo * 1.16 + vec3(0.08), vec3(1.0)), hiBand * 0.55);

        // Ben-Day halftone dots in shadow & mid-shadow transition
        float shadowCoverage = clamp((0.44 - NdotL) * 1.05, 0.0, 0.88);
        if (shadowCoverage > 0.02 && uHalftoneStrength > 0.01) {
          float dots = halftoneMask(gl_FragCoord.xy, uHalftoneScale, shadowCoverage);
          col = mix(col, uDotColor, dots * uHalftoneStrength);
        }

        // Crisp hard-edge comic specular highlight band
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 24.0);
        float specBand = step(0.48, spec);
        col = mix(col, vec3(1.0, 0.995, 0.96), specBand * uSpecStrength);

        // Subtle graphic ink rim on grazing curves
        float fresnel = 1.0 - max(dot(N, V), 0.0);
        float inkRim = smoothstep(0.68, 0.77, fresnel) * uRimStrength;
        col = mix(col, vec3(0.05, 0.05, 0.08), inkRim);

        // Emissive pop + hit impact flash (snaps toward bright white/yellow)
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
 * Displaces vertices along normals + jittered tangent directions stepped at 11fps,
 * so every geometric shape's thick black ink silhouette constantly boils like animated comic ink.
 */
export function createBoilOutlineMaterial({
  thickness = 0.085,
  boilAmp = 0.045,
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
        // Stepped comic animation frame (11fps hand-drawn line boil!)
        float frame = floor(uTime * uBoilFps);

        // Quantize position slightly so adjacent vertices share coherent boiling strokes
        // while keeping corners sketchy and alive
        vec3 qPos = floor(position * 4.5 + 0.5);
        float n1 = hash31(qPos + vec3(frame * 1.17, frame * 2.31, frame * 0.67)) * 2.0 - 1.0;
        float n2 = hash31(qPos + vec3(frame * 3.11, frame * 0.89, frame * 1.73)) * 2.0 - 1.0;
        float n3 = hash31(qPos + vec3(frame * 0.43, frame * 1.93, frame * 2.77)) * 2.0 - 1.0;

        float boost = uGlobalBoilBoost + uFlash * 1.8;
        float thick = uThickness * (1.0 + uFlash * 0.65) + n1 * uBoilAmp * boost;

        // Build perpendicular tangent basis for authentic lateral hand-drawn wobble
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

/**
 * Helper: wraps any Three.js BufferGeometry into a comic-shaded mesh + boiling ink outline pair.
 */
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
 * Generates a crisp 1024x2048 Classic Pop-Art CMYK Geometric Playfield CanvasTexture.
 * Pure geometric shapes: Ben-Day halftone fields, bold chevrons, concentric boiling-well rings,
 * crisp lane guides, CMYK rollover badges, and shooter lane speed stripes.
 */
export function createPlayfieldTexture() {
  const W = 1024;
  const H = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Map table coords X in [-10.0, +11.4] -> [0, W], Z in [-20.0, +20.0] -> [0, H]
  const tx = (x) => ((x + 10.0) / 21.4) * W;
  const tz = (z) => ((z + 20.0) / 40.0) * H;
  const sc = W / 21.4;

  // 1. Base Stark Comic Paper White
  ctx.fillStyle = '#FFFDF5';
  ctx.fillRect(0, 0, W, H);

  // 2. Subtle comic grid & diagonal Ben-Day halftone background panels
  const drawHalftoneBand = (cx, cz, maxR, color, step = 18, maxDot = 6.5) => {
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

  // Large pop-art CMYK Ben-Day radial zones
  drawHalftoneBand(-3.1, -8.2, 6.2, 'rgba(0, 212, 255, 0.28)', 16, 6.2);
  drawHalftoneBand(2.9, -8.4, 6.2, 'rgba(255, 0, 110, 0.24)', 16, 6.2);
  drawHalftoneBand(0.0, -3.2, 6.4, 'rgba(255, 215, 0, 0.34)', 16, 6.4);
  drawHalftoneBand(0.0, 11.2, 7.5, 'rgba(0, 212, 255, 0.16)', 18, 5.4);
  drawHalftoneBand(0.0, 16.5, 5.5, 'rgba(255, 30, 56, 0.22)', 16, 5.5);

  // 3. Geometric Pop-Art Sunburst Rays behind the center diamond
  ctx.save();
  ctx.translate(tx(0), tz(3.2));
  const rayCount = 16;
  for (let i = 0; i < rayCount; i++) {
    const a0 = (i / rayCount) * Math.PI * 2;
    const a1 = ((i + 0.45) / rayCount) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 4.4 * sc, a0, a1);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 230, 0, 0.26)' : 'rgba(255, 0, 110, 0.10)';
    ctx.fill();
  }
  ctx.restore();

  // 4. Center Geometric Concentric Medallion (clean pop-art emblem, zero text clutter)
  const drawPoly = (cx, cz, r, sides, rot, fill, stroke, lineW) => {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = rot + (i / sides) * Math.PI * 2;
      const x = tx(cx) + Math.cos(a) * r * sc;
      const y = tz(cz) + Math.sin(a) * r * sc;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineW;
      ctx.stroke();
    }
  };

  drawPoly(0, 3.2, 3.1, 8, Math.PI / 8, '#FFFDF5', '#0D0D14', 8);
  drawPoly(0, 3.2, 2.45, 8, Math.PI / 8, '#00D4FF', '#0D0D14', 6);
  drawPoly(0, 3.2, 1.75, 4, 0, '#FFE600', '#0D0D14', 6);
  drawPoly(0, 3.2, 0.95, 4, Math.PI / 4, '#FF006E', '#0D0D14', 6);
  drawPoly(0, 3.2, 0.42, 8, 0, '#FFFDF5', '#0D0D14', 5);

  // 5. Pop-Bumper Boiling Well Circles (thick inked concentric targets under the 3 bumpers)
  const bumperWells = [
    { x: -3.1, z: -8.2, col: '#00D4FF' },
    { x: 2.9, z: -8.4, col: '#FF006E' },
    { x: 0.0, z: -3.2, col: '#FFE600' },
  ];
  for (const b of bumperWells) {
    ctx.beginPath();
    ctx.arc(tx(b.x), tz(b.z), 2.55 * sc, 0, Math.PI * 2);
    ctx.fillStyle = b.col;
    ctx.globalAlpha = 0.22;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#0D0D14';
    ctx.lineWidth = 6;
    ctx.setLineDash([16, 10]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(tx(b.x), tz(b.z), 1.98 * sc, 0, Math.PI * 2);
    ctx.strokeStyle = '#0D0D14';
    ctx.lineWidth = 7;
    ctx.stroke();
  }

  // 6. Bold Geometric Chevrons pointing to the Right Ramp, Left Drop Targets & Center Lanes
  const drawChevron = (cx, cz, angle, size, fill) => {
    ctx.save();
    ctx.translate(tx(cx), tz(cz));
    ctx.rotate(angle);
    const s = size * sc;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.9);
    ctx.lineTo(s * 0.82, s * 0.45);
    ctx.lineTo(0, s * 0.05);
    ctx.lineTo(-s * 0.82, s * 0.45);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = '#0D0D14';
    ctx.lineWidth = 6;
    ctx.lineJoin = 'miter';
    ctx.stroke();
    ctx.restore();
  };

  // Ramp lead-in chevrons (pointing up-right toward ramp entry at x=5.5, z=-5.6)
  drawChevron(4.5, 1.8, 0.18, 1.05, '#FFE600');
  drawChevron(4.95, -0.4, 0.18, 1.05, '#FF1E38');
  drawChevron(5.35, -2.6, 0.18, 1.05, '#00D4FF');

  // Drop-target lead-in chevrons (pointing left toward left bank)
  drawChevron(-4.8, 1.2, -1.15, 0.95, '#FF006E');
  drawChevron(-5.2, -1.2, -1.15, 0.95, '#FFE600');
  drawChevron(-5.4, -3.5, -1.15, 0.95, '#00D4FF');

  // Center flipper aim triangles
  drawChevron(0.0, 9.2, 0.0, 1.05, '#FFE600');
  drawChevron(0.0, 7.2, 0.0, 0.82, '#00D4FF');

  // 7. Shooter Lane Diagonal Comic Hazard / Speed Stripes (right side x in [9.3, 10.9])
  ctx.save();
  ctx.beginPath();
  ctx.rect(tx(9.25), tz(-11.0), 1.75 * sc, 29.8 * sc);
  ctx.clip();
  ctx.fillStyle = '#FFE600';
  ctx.fillRect(tx(9.25), tz(-11.0), 1.75 * sc, 29.8 * sc);
  ctx.fillStyle = '#0D0D14';
  for (let z = -12; z < 21; z += 1.7) {
    ctx.beginPath();
    ctx.moveTo(tx(9.0), tz(z));
    ctx.lineTo(tx(11.3), tz(z - 0.85));
    ctx.lineTo(tx(11.3), tz(z - 0.25));
    ctx.lineTo(tx(9.0), tz(z + 0.6));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 8. Upper Rollover Lane Stripes (C, M, Y at top)
  const laneXs = [-2.6, 0.0, 2.6];
  const laneCols = ['#00D4FF', '#FF006E', '#FFE600'];
  laneXs.forEach((lx, idx) => {
    ctx.fillStyle = laneCols[idx];
    ctx.fillRect(tx(lx - 0.72), tz(-16.2), 1.44 * sc, 3.0 * sc);
    ctx.strokeStyle = '#0D0D14';
    ctx.lineWidth = 6;
    ctx.strokeRect(tx(lx - 0.72), tz(-16.2), 1.44 * sc, 3.0 * sc);
  });

  // 9. Drain Warning Graphic Band at Bottom
  ctx.fillStyle = '#FF1E38';
  ctx.globalAlpha = 0.16;
  ctx.fillRect(tx(-9.0), tz(16.2), 18.0 * sc, 3.8 * sc);
  ctx.globalAlpha = 1.0;

  // Bold ink lane guide lines toward flippers
  ctx.strokeStyle = '#0D0D14';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(tx(-7.3), tz(11.6));
  ctx.lineTo(tx(-4.35), tz(14.5));
  ctx.moveTo(tx(7.3), tz(11.6));
  ctx.lineTo(tx(4.35), tz(14.5));
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
