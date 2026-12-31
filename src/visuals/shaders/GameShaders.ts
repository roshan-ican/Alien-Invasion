import * as THREE from 'three';

/**
 * Fresnel atmospheric rim scattering shader (blue for Earth, dusty dusk-orange for Mars).
 */
export function createAtmosphereMaterial(
  colorHex: string,
  power = 3.0,
  intensity = 1.25,
  sunDir = new THREE.Vector3(0.6, 0.35, 0.7).normalize(),
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uPower: { value: power },
      uIntensity: { value: intensity },
      uSunDir: { value: sunDir.clone() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uPower;
      uniform float uIntensity;
      uniform vec3 uSunDir;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndv = max(dot(N, V), 0.0);
        float rim = pow(1.0 - ndv, uPower);
        float sunLit = smoothstep(-0.35, 0.55, dot(N, normalize(uSunDir)));
        float alpha = rim * (0.25 + 0.75 * sunLit) * uIntensity;
        gl_FragColor = vec4(uColor * alpha, clamp(alpha, 0.0, 1.0));
      }
    `,
  });
}

/**
 * Animated solar granulation + limb darkening shader.
 */
export function createSunMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float vnoise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
              mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
              mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }

      void main() {
        vec3 p = vLocalPos * 5.0 + vec3(uTime * 0.14, -uTime * 0.09, uTime * 0.11);
        float n = vnoise(p) * 0.6 + vnoise(p * 2.3 - uTime * 0.2) * 0.4;
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float limb = pow(max(dot(N, V), 0.05), 0.45);
        vec3 deep = vec3(0.75, 0.18, 0.02);
        vec3 mid = vec3(1.0, 0.48, 0.08);
        vec3 hot = vec3(1.0, 0.96, 0.78);
        vec3 col = mix(deep, mid, smoothstep(0.2, 0.75, n));
        col = mix(col, hot, smoothstep(0.55, 0.98, n * limb + 0.18));
        gl_FragColor = vec4(col * (0.75 + 0.55 * limb), 1.0);
      }
    `,
  });
}

/**
 * Dual-tone UV-scrolled starfighter thruster plume shader (customizable per ship livery).
 */
export function createThrusterPlumeMaterial(
  innerHex: string,
  outerHex: string,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uThrottle: { value: 0.8 },
      uInnerColor: { value: new THREE.Color(innerHex) },
      uOuterColor: { value: new THREE.Color(outerHex) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uThrottle;
      uniform vec3 uInnerColor;
      uniform vec3 uOuterColor;
      varying vec2 vUv;
      void main() {
        // vUv.y: 1 at nozzle base, 0 at exhaust tip
        float along = vUv.y;
        float flicker = 0.86 + 0.14 * sin(vUv.y * 22.0 + uTime * 38.0 + sin(vUv.x * 12.56));
        float alpha = pow(along, 1.35) * flicker * clamp(uThrottle, 0.2, 1.8);
        vec3 col = mix(uOuterColor, uInnerColor, smoothstep(0.42, 0.95, along));
        gl_FragColor = vec4(col * alpha * 1.4, clamp(alpha, 0.0, 1.0));
      }
    `,
  });
}

/**
 * Swirling fiery amber-orange Alien Tripod Cyclops optic shader with charge telegraph.
 */
export function createTripodEyeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCharge: { value: 0 },
      uHitFlash: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalV;
      void main() {
        vUv = uv;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uCharge;
      uniform float uHitFlash;
      varying vec2 vUv;
      varying vec3 vNormalV;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float ang = atan(p.y, p.x);
        float swirl = sin(ang * 6.0 - uTime * (2.5 + uCharge * 8.0) + r * 8.0) * 0.5 + 0.5;
        float pulse = 0.85 + 0.15 * sin(uTime * (3.2 + uCharge * 12.0));
        float coreRad = mix(0.48, 0.26, uCharge);
        float core = smoothstep(coreRad + 0.35, 0.0, r);
        float ring = smoothstep(0.98, 0.55, r);

        vec3 darkRim = vec3(0.32, 0.06, 0.01);
        vec3 amber = vec3(1.0, 0.44, 0.07);
        vec3 whiteHot = vec3(1.0, 0.96, 0.72);

        vec3 col = mix(darkRim, amber, ring * (0.7 + 0.3 * swirl));
        col = mix(col, whiteHot, clamp(core * pulse + uCharge * 0.55, 0.0, 1.0));
        col = mix(col, vec3(1.0, 1.0, 1.0), clamp(uHitFlash, 0.0, 1.0));

        gl_FragColor = vec4(col * (1.2 + uCharge * 0.9), 1.0);
      }
    `,
  });
}

/**
 * Incandescent scrolling orange thermal Heat-Ray shader.
 */
export function createHeatRayMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      varying vec2 vUv;
      void main() {
        float wave = 0.78 + 0.22 * sin(vUv.y * 45.0 - uTime * 42.0);
        float edge = 1.0 - abs(vUv.x * 2.0 - 1.0);
        vec3 outer = vec3(1.0, 0.36, 0.04);
        vec3 inner = vec3(1.0, 0.96, 0.78);
        vec3 col = mix(outer, inner, smoothstep(0.25, 0.92, edge) * wave);
        float alpha = smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.94, vUv.y) * uIntensity;
        gl_FragColor = vec4(col * 1.65, clamp(alpha, 0.0, 1.0));
      }
    `,
  });
}
