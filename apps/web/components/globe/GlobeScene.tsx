'use client';

import { useMemo, useRef } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  BADALONA_PUBLIC,
  latLonToVector3,
  sampleDescent,
  DESCENT_KEYFRAMES,
} from '@roccovision/geospatial';
import { applyCameraState, idleOrbit, GLOBE_RADIUS } from './CameraController';

/* ------------------------------------------------------------------
   Atmosphere - a cheap, good-looking rim-light shell.
   Rendered back-side only with additive blending so it reads as glow
   around the limb of the planet without a post-processing pass.
   ------------------------------------------------------------------ */

const ATMOSPHERE_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const ATMOSPHERE_FRAG = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  uniform vec3 uColor;
  uniform vec3 uSunDir;
  uniform float uPower;
  uniform float uIntensity;

  void main() {
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float rim = pow(1.0 - abs(dot(vNormal, viewDir)), uPower);

    // Fade the glow towards the night side so the terminator stays readable.
    float sun = dot(normalize(vWorldPos), normalize(uSunDir));
    float dayFalloff = smoothstep(-0.55, 0.45, sun);

    float alpha = rim * uIntensity * (0.28 + 0.72 * dayFalloff);
    gl_FragColor = vec4(uColor, clamp(alpha, 0.0, 1.0));
  }
`;

function Atmosphere({ sunDir }: { sunDir: THREE.Vector3 }) {
  const uniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color('#2f81d4') },
      uSunDir: { value: sunDir.clone() },
      // A tight, high exponent keeps the glow as a thin limb rather than a
      // thick blue hoop around the planet.
      uPower: { value: 4.2 },
      uIntensity: { value: 0.95 },
    }),
    [sunDir],
  );

  return (
    <mesh scale={1.016}>
      <sphereGeometry args={[GLOBE_RADIUS, 64, 64]} />
      <shaderMaterial
        vertexShader={ATMOSPHERE_VERT}
        fragmentShader={ATMOSPHERE_FRAG}
        uniforms={uniforms}
        side={THREE.BackSide}
        blending={THREE.AdditiveBlending}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}

/* ------------------------------------------------------------------
   Earth - day texture, night lights on the dark side, subtle relief.
   ------------------------------------------------------------------ */

const EARTH_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const EARTH_FRAG = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;

  uniform sampler2D uDay;
  uniform sampler2D uNight;
  uniform sampler2D uRelief;
  uniform vec3 uSunDir;
  uniform float uExposure;

  void main() {
    vec3 day = texture2D(uDay, vUv).rgb;
    vec3 night = texture2D(uNight, vUv).rgb;
    float relief = texture2D(uRelief, vUv).r;

    vec3 n = normalize(vNormalW);
    vec3 sun = normalize(uSunDir);
    float lambert = dot(n, sun);

    // Soft terminator rather than a hard line.
    float dayMix = smoothstep(-0.18, 0.28, lambert);

    // Relief adds a touch of shading so mountains register at mid altitude.
    float shade = 1.0 + (relief - 0.5) * 0.28;

    vec3 lit = day * shade * (0.34 + 1.18 * max(lambert, 0.0));
    vec3 dark = night * 1.65;

    vec3 color = mix(dark, lit, dayMix);

    // Gentle atmospheric scatter towards the limb.
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 3.6);
    color += vec3(0.19, 0.38, 0.72) * fresnel * 0.4 * dayMix;

    color *= uExposure;
    // Filmic-ish shoulder, keeps the bright Sahara from clipping.
    color = color / (color + vec3(0.92)) * 1.42;

    gl_FragColor = vec4(color, 1.0);
  }
`;

function Earth({
  sunDir,
  quality,
  exposure,
}: {
  sunDir: THREE.Vector3;
  quality: 'high' | 'low';
  exposure: number;
}) {
  const [day, night, relief] = useLoader(THREE.TextureLoader, [
    '/imagery/earth-blue-marble.jpg',
    '/imagery/earth-night.jpg',
    '/imagery/earth-topology.png',
  ]);

  const uniforms = useMemo(() => {
    for (const t of [day, night, relief]) {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = quality === 'high' ? 8 : 2;
      t.wrapS = THREE.RepeatWrapping;
    }
    return {
      uDay: { value: day },
      uNight: { value: night },
      uRelief: { value: relief },
      uSunDir: { value: sunDir.clone() },
      uExposure: { value: 1.08 },
    };
  }, [day, night, relief, sunDir, quality]);

  // Lift exposure as we fall. Physically this is the surface filling the frame
  // and the atmosphere scattering more light in; practically it stops the last
  // stretch of the descent reading as a dim brown smear.
  useFrame(() => {
    uniforms.uExposure.value = THREE.MathUtils.lerp(
      uniforms.uExposure.value,
      exposure,
      0.12,
    );
  });

  const segments = quality === 'high' ? 128 : 64;

  return (
    <mesh>
      <sphereGeometry args={[GLOBE_RADIUS, segments, segments]} />
      <shaderMaterial vertexShader={EARTH_VERT} fragmentShader={EARTH_FRAG} uniforms={uniforms} />
    </mesh>
  );
}

/* ------------------------------------------------------------------
   Badalona beacon - a real coordinate, pulsing.
   ------------------------------------------------------------------ */

function Beacon({ visible, pulse }: { visible: boolean; pulse: number }) {
  const group = useRef<THREE.Group>(null);

  const position = useMemo(() => {
    const v = latLonToVector3(BADALONA_PUBLIC.lat, BADALONA_PUBLIC.lon, GLOBE_RADIUS * 1.001);
    return new THREE.Vector3(v.x, v.y, v.z);
  }, []);

  const quaternion = useMemo(() => {
    const q = new THREE.Quaternion();
    q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), position.clone().normalize());
    return q;
  }, [position]);

  const worldPos = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ camera }) => {
    if (!group.current) return;
    // World position, not local: the beacon rides inside the rotating Earth
    // group, so its local coordinate is not where it actually is.
    group.current.getWorldPosition(worldPos);
    // Scale the marker with distance so it stays legible from orbit and
    // disappears politely once we are inside the atmosphere.
    const d = camera.position.distanceTo(worldPos);
    const s = THREE.MathUtils.clamp(d * 0.055, 0.004, 0.16);
    group.current.scale.setScalar(s);
    group.current.visible = visible && d > 0.012;
  });

  const ringScale = 1 + pulse * 2.4;
  const ringOpacity = Math.max(0, 1 - pulse) * 0.85;

  return (
    <group ref={group} position={position} quaternion={quaternion}>
      <mesh>
        <circleGeometry args={[0.1, 32]} />
        <meshBasicMaterial color="#f2a71b" transparent opacity={0.95} depthWrite={false} />
      </mesh>
      <mesh scale={ringScale}>
        <ringGeometry args={[0.16, 0.22, 48]} />
        <meshBasicMaterial
          color="#f2ebdc"
          transparent
          opacity={ringOpacity}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <mesh scale={1 + pulse * 1.1}>
        <ringGeometry args={[0.3, 0.33, 48]} />
        <meshBasicMaterial
          color="#d8402f"
          transparent
          opacity={ringOpacity * 0.5}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------
   Starfield - deterministic, so every render of the film matches.
   ------------------------------------------------------------------ */

function Starfield({ count = 2600 }: { count?: number }) {
  const geometry = useMemo(() => {
    // Mulberry32: a small deterministic PRNG. The sky must be identical in
    // every captured frame or the video would shimmer.
    let seed = 0x9e3779b9;
    const rand = () => {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      // Uniform points on a sphere.
      const u = rand() * 2 - 1;
      const theta = rand() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      const radius = 42 + rand() * 18;

      positions[i * 3] = r * Math.cos(theta) * radius;
      positions[i * 3 + 1] = u * radius;
      positions[i * 3 + 2] = r * Math.sin(theta) * radius;

      // Stars run slightly blue or slightly warm; pure white reads as cheap.
      const warm = rand();
      const c = new THREE.Color().setHSL(warm > 0.72 ? 0.09 : 0.58, 0.28, 0.72 + rand() * 0.28);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
      sizes[i] = rand() > 0.965 ? 2.4 : 1.0;
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    return g;
  }, [count]);

  return (
    <points geometry={geometry} frustumCulled={false}>
      <pointsMaterial
        vertexColors
        size={0.14}
        sizeAttenuation
        transparent
        opacity={0.9}
        depthWrite={false}
      />
    </points>
  );
}

/* ------------------------------------------------------------------
   Rig - maps timeline progress onto the real descent path.
   ------------------------------------------------------------------ */

function Rig({
  descent,
  idleSeconds,
  spinDegrees,
}: {
  descent: number | null;
  idleSeconds: number;
  spinDegrees: number;
}) {
  const { camera } = useThree();

  useFrame(() => {
    const cam = camera as THREE.PerspectiveCamera;
    if (descent === null) {
      idleOrbit(cam, idleSeconds);
    } else {
      const state = sampleDescent(descent);
      // The planet spins beneath us, so the camera's longitude is offset by
      // the same angle to keep it locked on the real target coordinate.
      applyCameraState(cam, { ...state, lon: state.lon + spinDegrees });
    }
  });

  return null;
}

/**
 * Earth's rotation during the opening hold.
 *
 * The first cut held a completely static frame for 2.6 s before the descent
 * began - the automated QA caught it as a frozen sequence, and it read as a
 * broken video rather than as a dramatic pause. The planet now turns.
 *
 * The rate decays exponentially rather than stopping, so there is no moment
 * where the motion visibly switches off as the dive takes over.
 */
const SPIN_MAX_RAD = 0.17;
const SPIN_TAU_SEC = 5;
export const spinRadians = (seconds: number): number =>
  SPIN_MAX_RAD * (1 - Math.exp(-Math.max(0, seconds) / SPIN_TAU_SEC));

export type GlobeSceneProps = {
  /**
   * Normalised descent progress 0..1, or null for the idle orbit shown
   * before the journey starts.
   */
  descent: number | null;
  /** Seconds of wall/timeline clock, used for the idle orbit and the beacon pulse. */
  seconds: number;
  showBeacon?: boolean;
  quality?: 'high' | 'low';
  className?: string;
};

export default function GlobeScene({
  descent,
  seconds,
  showBeacon = true,
  quality = 'high',
  className,
}: GlobeSceneProps) {
  // Sun direction chosen so Europe sits near the terminator: the target glows
  // against the night side, which is exactly the shot the story wants.
  const sunDir = useMemo(() => new THREE.Vector3(0.42, 0.26, 0.87).normalize(), []);
  const pulse = (seconds % 2) / 2;

  // Earth and the beacon rotate together, so the beacon stays over Badalona.
  // The sun stays fixed in world space, which is what makes the terminator
  // creep across the surface as the planet turns.
  const spin = spinRadians(seconds);
  const spinDeg = (spin * 180) / Math.PI;

  // 1.08 from orbit, rising to 1.7 on the final approach.
  const exposure = 1.08 + (descent ?? 0) * 0.82;

  return (
    <Canvas
      className={className}
      dpr={quality === 'high' ? [1, 2] : [1, 1.4]}
      gl={{
        antialias: quality === 'high',
        powerPreference: 'high-performance',
        alpha: false,
        preserveDrawingBuffer: true,
      }}
      camera={{ fov: 45, near: 0.01, far: 100, position: [0, 0, 3.1] }}
      onCreated={({ gl, scene }) => {
        gl.setClearColor('#07295a', 1);
        scene.fog = null;
      }}
      frameloop="always"
    >
      <Starfield count={quality === 'high' ? 2600 : 1200} />
      <ambientLight intensity={0.12} />
      <group rotation={[0, spin, 0]}>
        <Earth sunDir={sunDir} quality={quality} exposure={exposure} />
        <Beacon visible={showBeacon} pulse={pulse} />
      </group>
      <Atmosphere sunDir={sunDir} />
      <Rig descent={descent} idleSeconds={seconds} spinDegrees={spinDeg} />
    </Canvas>
  );
}

export { DESCENT_KEYFRAMES };
