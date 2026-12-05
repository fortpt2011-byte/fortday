import * as THREE from 'three';

export type WindUniforms = {
  uTime: { value: number };
  uWindStrength: { value: number };
};

export type SkyDomeRig = {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  uniforms: {
    uTime: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uSkyTop: { value: THREE.Color };
    uSkyMid: { value: THREE.Color };
    uSkyHorizon: { value: THREE.Color };
    uSunColor: { value: THREE.Color };
    uCloudTint: { value: THREE.Color };
    uStarAlpha: { value: number };
    uAuroraAlpha: { value: number };
    uCloudCoverage: { value: number };
    uLightningFlash: { value: number };
  };
  dispose: () => void;
};

export type OceanShaderRig = {
  material: THREE.ShaderMaterial;
  uniforms: {
    uTime: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uSkyColor: { value: THREE.Color };
    uFogColor: { value: THREE.Color };
    uFogNear: { value: number };
    uFogFar: { value: number };
    uDeepColor: { value: THREE.Color };
    uShallowColor: { value: THREE.Color };
    uWaveAmp: { value: number };
    uQuality: { value: number }; // 0 low, 1 medium, 2 high
  };
  dispose: () => void;
};

export type StormWallRig = {
  material: THREE.ShaderMaterial;
  uniforms: {
    uTime: { value: number };
    uColorA: { value: THREE.Color };
    uColorB: { value: THREE.Color };
    uFlash: { value: number };
  };
  dispose: () => void;
};

/**
 * Dynamic atmospheric sky dome with Rayleigh/Mie scattering, sun halo,
 * drifting layered volumetric-style clouds, twinkling starfield, moon, and Aurora Borealis.
 */
export function createDynamicSkyDome(): SkyDomeRig {
  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.45, 0.65, -0.60).normalize() },
    uSkyTop: { value: new THREE.Color(0.09, 0.39, 0.82) },
    uSkyMid: { value: new THREE.Color(0.28, 0.64, 0.95) },
    uSkyHorizon: { value: new THREE.Color(0.72, 0.89, 1.0) },
    uSunColor: { value: new THREE.Color(1.0, 0.95, 0.83) },
    uCloudTint: { value: new THREE.Color(1.0, 0.99, 0.97) },
    uStarAlpha: { value: 0.0 },
    uAuroraAlpha: { value: 0.0 },
    uCloudCoverage: { value: 0.52 },
    uLightningFlash: { value: 0.0 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSkyTop;
      uniform vec3 uSkyMid;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSunColor;
      uniform vec3 uCloudTint;
      uniform float uStarAlpha;
      uniform float uAuroraAlpha;
      uniform float uCloudCoverage;
      uniform float uLightningFlash;

      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i + vec2(0.0, 0.0)), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbmClouds(vec2 p) {
        float v = 0.0;
        float a = 0.52;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 4; i++) {
          v += a * vnoise(p);
          p = rot * p * 2.06 + vec2(13.1, 7.4);
          a *= 0.48;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);

        // Smooth 3-stop atmospheric sky gradient
        vec3 sky = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.28, h));
        sky = mix(sky, uSkyTop, smoothstep(0.22, 0.88, h));

        // Subtle below-horizon blend into horizon mist
        if (dir.y < 0.0) {
          sky = mix(uSkyHorizon, uSkyHorizon * 0.62, clamp(-dir.y * 3.0, 0.0, 1.0));
        }

        // Sun scattering (Mie warm glow + crisp solar disc)
        vec3 sunDir = normalize(uSunDir);
        float sunDot = max(dot(dir, sunDir), 0.0);
        float dayMask = clamp(1.0 - uStarAlpha * 0.85, 0.0, 1.0);
        float mieWide = pow(sunDot, 5.0) * 0.28 * dayMask;
        float mieTight = pow(sunDot, 42.0) * 0.55 * dayMask;
        float sunDisc = smoothstep(0.9965, 0.9988, sunDot) * 1.15 * dayMask;
        sky += uSunColor * (mieWide + mieTight + sunDisc);

        // Moon disc at twilight / night
        if (uStarAlpha > 0.05 && dir.y > 0.02) {
          vec3 moonDir = normalize(vec3(-sunDir.x * 0.8, 0.42, -sunDir.z * 0.8));
          float mDot = max(dot(dir, moonDir), 0.0);
          float moonGlow = pow(mDot, 28.0) * 0.22 * uStarAlpha;
          float moonDisc = smoothstep(0.9982, 0.9992, mDot) * 0.95 * uStarAlpha;
          sky += vec3(0.84, 0.92, 1.0) * (moonGlow + moonDisc);
        }

        // Twinkling starfield at night
        if (uStarAlpha > 0.01 && dir.y > 0.04) {
          vec2 starUv = dir.xz / (dir.y + 0.35) * 62.0;
          vec2 cell = floor(starUv);
          float rnd = hash21(cell);
          if (rnd > 0.968) {
            vec2 f = fract(starUv) - 0.5;
            float d = length(f);
            float twinkle = 0.65 + 0.35 * sin(uTime * (2.5 + rnd * 4.0) + rnd * 50.0);
            float star = smoothstep(0.22, 0.02, d) * twinkle * smoothstep(0.04, 0.32, dir.y);
            sky += vec3(0.92, 0.96, 1.0) * star * uStarAlpha * 0.95;
          }
        }

        // Shimmering dual-ribbon Aurora Borealis curtains visible across northern sky horizon
        if (uAuroraAlpha > 0.01 && dir.y > 0.015) {
          float waveA = sin(dir.x * 5.2 + uTime * 0.42 + sin(dir.z * 3.1 - uTime * 0.24) * 1.2) * 0.055;
          float bandA = exp(-abs(dir.y - (0.21 + waveA)) * 16.5);
          float waveB = cos(dir.x * 3.8 - uTime * 0.31 + 1.4) * 0.045;
          float bandB = exp(-abs(dir.y - (0.31 + waveB)) * 14.0);
          float curtain = 0.55 + 0.45 * sin(dir.x * 26.0 + uTime * 1.1 + waveA * 22.0);
          float northArc = smoothstep(0.35, -0.55, dir.z);
          float elevFade = smoothstep(0.015, 0.11, dir.y) * smoothstep(0.75, 0.28, dir.y);
          vec3 colEmerald = vec3(0.08, 0.96, 0.68);
          vec3 colCyanViolet = mix(vec3(0.18, 0.78, 1.0), vec3(0.68, 0.38, 1.0), clamp((dir.y - 0.18) * 3.8, 0.0, 1.0));
          vec3 aur = (colEmerald * bandA + colCyanViolet * bandB * 0.85) * curtain * (0.45 + 0.55 * northArc) * elevFade;
          sky += aur * uAuroraAlpha * 0.82;
        }

        // Layered volumetric-style drifting clouds projected onto sky dome
        if (dir.y > 0.015) {
          vec2 uv = dir.xz / (dir.y + 0.24);
          vec2 windA = vec2(uTime * 0.014, uTime * 0.006);
          vec2 windB = vec2(uTime * 0.021, -uTime * 0.004);
          float c1 = fbmClouds(uv * 0.78 + windA);
          float c2 = fbmClouds(uv * 1.42 + windB + vec2(4.2, -3.1));
          float density = mix(c1, c2, 0.38);

          float thresh = 0.94 - uCloudCoverage * 0.88;
          float cloudMask = smoothstep(thresh, thresh + 0.25, density);
          float horizonFade = smoothstep(0.015, 0.14, dir.y);
          cloudMask *= horizonFade * 0.84;

          // Pseudo self-shadowing toward sun direction
          vec2 sunStep = sunDir.xz * 0.09;
          float litSample = fbmClouds((uv + sunStep) * 0.78 + windA);
          float shade = clamp((density - litSample) * 2.4 + 0.64, 0.28, 1.0);
          vec3 cloudShadow = mix(uSkyMid * 0.8, uCloudTint * 0.68, 0.55);
          vec3 cloudLit = uCloudTint * (1.0 + pow(sunDot, 5.0) * 0.32);
          vec3 cloudCol = mix(cloudShadow, cloudLit, shade);

          sky = mix(sky, cloudCol, cloudMask);
        }

        // Storm lightning ambient sky flash
        if (uLightningFlash > 0.001) {
          sky += vec3(0.76, 0.84, 1.0) * uLightningFlash * (0.45 + 0.55 * h);
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const geo = new THREE.SphereGeometry(680, 32, 20);
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;

  return {
    mesh,
    material,
    uniforms,
    dispose: () => {
      geo.dispose();
      material.dispose();
    },
  };
}

/**
 * Animated Gerstner-inspired ocean & river water shader with Fresnel sky reflections,
 * dynamic sun specular sparkles, lagoon turquoise tint, and subtle wave foam crests.
 */
export function createOceanShaderMaterial(): OceanShaderRig {
  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.45, 0.65, -0.60).normalize() },
    uSunColor: { value: new THREE.Color(1.0, 0.95, 0.83) },
    uSkyColor: { value: new THREE.Color(0.55, 0.82, 1.0) },
    uFogColor: { value: new THREE.Color(0.63, 0.84, 0.98) },
    uFogNear: { value: 185 },
    uFogFar: { value: 495 },
    uDeepColor: { value: new THREE.Color(0x0b5f9e) },
    uShallowColor: { value: new THREE.Color(0x16b5d6) },
    uWaveAmp: { value: 0.28 },
    uQuality: { value: 2 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: true,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uWaveAmp;
      varying vec3 vWorldPos;
      varying float vWaveH;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float w1 = sin(wp.x * 0.075 + uTime * 1.45) * cos(wp.z * 0.065 + uTime * 1.1);
        float w2 = sin((wp.x * 0.04 - wp.z * 0.05) * 2.1 - uTime * 1.9);
        float disp = (w1 * 0.65 + w2 * 0.35) * uWaveAmp;
        wp.y += disp;
        vWorldPos = wp.xyz;
        vWaveH = disp;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyColor;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform float uQuality;

      varying vec3 vWorldPos;
      varying float vWaveH;

      void main() {
        vec2 p = vWorldPos.xz;
        float distCam = length(cameraPosition - vWorldPos);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        // Analytical multi-directional ripple normal (very fast on GPU & software GL)
        float nx = cos(p.x * 0.24 + uTime * 1.7) * 0.09 + cos((p.x + p.y) * 0.14 - uTime * 1.3) * 0.06;
        float nz = sin(p.y * 0.22 + uTime * 1.4) * 0.09 - sin((p.x - p.y) * 0.16 + uTime * 1.6) * 0.06;

        if (uQuality >= 1.0) {
          nx += cos(p.x * 0.62 - p.y * 0.35 + uTime * 2.6) * 0.055;
          nz += sin(p.y * 0.58 + p.x * 0.41 - uTime * 2.3) * 0.055;
        }
        if (uQuality >= 2.0 && distCam < 210.0) {
          float detailFade = 1.0 - smoothstep(80.0, 210.0, distCam);
          nx += sin(p.x * 1.65 + uTime * 3.4) * 0.03 * detailFade;
          nz += cos(p.y * 1.55 - uTime * 3.1) * 0.03 * detailFade;
        }

        vec3 N = normalize(vec3(nx, 1.0, nz));

        // Coastal shallow turquoise band near island radius (~158m) & Crystal Lagoon (12, 66)
        float rCenter = length(p);
        float coastal = 1.0 - smoothstep(138.0, 205.0, rCenter);
        float lagoon = 1.0 - smoothstep(12.0, 44.0, length(p - vec2(12.0, 66.0)));
        float shallowMask = clamp(max(coastal * 0.72, lagoon * 0.95), 0.0, 1.0);

        vec3 baseCol = mix(uDeepColor, uShallowColor, shallowMask);

        // Animated caustic shimmer in shallow water / lagoon
        if (uQuality >= 1.0 && shallowMask > 0.12) {
          float c = sin(p.x * 0.55 + uTime * 2.2) * sin(p.y * 0.55 - uTime * 1.8);
          float caustic = smoothstep(0.45, 0.95, c) * shallowMask * 0.16;
          baseCol += vec3(0.45, 0.95, 1.0) * caustic;
        }

        // Schlick Fresnel reflection toward sky
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);
        fresnel = clamp(0.10 + fresnel * 0.72, 0.10, 0.85);
        vec3 col = mix(baseCol, uSkyColor * 1.05, fresnel);

        // Crisp sun specular highlight & broad sparkle
        vec3 H = normalize(L + V);
        float specTight = pow(max(dot(N, H), 0.0), 110.0) * 1.35;
        float specBroad = pow(max(dot(N, H), 0.0), 18.0) * 0.16;
        col += uSunColor * (specTight + specBroad);

        // Stylized foam rings near beach shoreline & wave peaks
        float ringWave = sin(rCenter * 0.42 - uTime * 2.2 + sin(atan(p.y, p.x) * 9.0) * 1.4);
        float shoreBand = smoothstep(172.0, 152.0, rCenter) * smoothstep(125.0, 146.0, rCenter);
        float shoreFoam = smoothstep(0.62, 0.92, ringWave) * shoreBand * 0.55;
        float crestFoam = smoothstep(0.16, 0.28, vWaveH + abs(nx) * 0.45) * 0.22;
        col = mix(col, vec3(0.92, 0.98, 1.0), clamp(shoreFoam + crestFoam, 0.0, 0.72));

        // Distance fog continuity
        float fogF = smoothstep(uFogNear, uFogFar, distCam);
        col = mix(col, uFogColor, fogF);

        float alpha = mix(0.84, 0.96, clamp(1.0 - shallowMask * 0.45 + fogF * 0.3, 0.0, 1.0));
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  return {
    material,
    uniforms,
    dispose: () => material.dispose(),
  };
}

/**
 * Injects gentle GPU vertex wind-sway into any MeshStandardMaterial via onBeforeCompile,
 * supporting both InstancedMesh and standard Mesh while keeping full PBR lighting & shadows.
 */
export function attachWindSway(
  mat: THREE.MeshStandardMaterial,
  wind: WindUniforms,
  amplitude = 0.22,
  baseY = 1.6,
  cacheKey = 'default',
): void {
  mat.customProgramCacheKey = () => `fortday-wind-${cacheKey}-${amplitude.toFixed(2)}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = wind.uTime;
    shader.uniforms.uWindStrength = wind.uWindStrength;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uWindTime;
        uniform float uWindStrength;
        `,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        if (uWindStrength > 0.001) {
          float hFactor = clamp((position.y - ${baseY.toFixed(2)}) * 0.26, 0.0, 1.6);
          float phase = 0.0;
          #ifdef USE_INSTANCING
            phase = instanceMatrix[3][0] * 0.19 + instanceMatrix[3][2] * 0.23;
          #else
            phase = position.x * 0.5 + position.z * 0.5;
          #endif
          float gust = sin(uWindTime * 1.85 + phase) + 0.45 * sin(uWindTime * 3.4 + phase * 1.7 + position.y * 0.6);
          transformed.x += gust * ${amplitude.toFixed(3)} * hFactor * uWindStrength;
          transformed.z += cos(uWindTime * 1.55 + phase * 1.2) * ${(amplitude * 0.55).toFixed(3)} * hFactor * uWindStrength;
        }
        `,
      );
  };
}

/**
 * Animated swirling electric violet storm cylinder shader.
 */
export function createStormWallMaterial(): StormWallRig {
  const uniforms = {
    uTime: { value: 0 },
    uColorA: { value: new THREE.Color(0x9333ea) },
    uColorB: { value: new THREE.Color(0xd946ef) },
    uFlash: { value: 0 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uFlash;
      varying vec2 vUv;

      void main() {
        float ang = vUv.x * 36.0;
        float y = vUv.y * 14.0;
        float swirl = sin(ang + y * 1.4 - uTime * 2.2) * 0.5 + 0.5;
        float rain = sin(ang * 3.5 - uTime * 4.5 + sin(y * 2.0 + uTime) * 1.2) * 0.5 + 0.5;
        float scan = smoothstep(0.72, 0.98, sin(y * 4.2 + uTime * 3.2) * 0.5 + 0.5);
        float groundGlow = exp(-vUv.y * 5.2) * 0.35;
        float topFade = smoothstep(1.0, 0.72, vUv.y);

        vec3 col = mix(uColorA, uColorB, swirl * 0.65 + scan * 0.35);
        col += vec3(0.88, 0.78, 1.0) * (scan * 0.26 + uFlash * 0.55 + groundGlow);
        float alpha = (0.10 + swirl * 0.055 + rain * 0.035 + scan * 0.055 + groundGlow * 0.38) * topFade;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.52));
      }
    `,
  });

  return {
    material,
    uniforms,
    dispose: () => material.dispose(),
  };
}

/**
 * Generates a jagged 3D lightning bolt BufferGeometry for live storm thunderstrikes.
 */
export function createLightningBoltPoints(
  x: number,
  z: number,
  topY: number,
  groundY: number,
  segments = 11,
): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const y = topY + (groundY - topY) * t;
    const jitter = i === 0 || i === segments ? 0 : (1 - Math.abs(t - 0.5) * 1.4) * 5.8;
    pts.push(
      new THREE.Vector3(
        x + (Math.random() - 0.5) * jitter * 2,
        y,
        z + (Math.random() - 0.5) * jitter * 2,
      ),
    );
  }
  return pts;
}
