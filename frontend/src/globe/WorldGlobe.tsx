import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import { Globe, Layers, Minus, Plus, RotateCcw } from "lucide-react";
import type { CountryOut } from "../types/api";
import { ErrorBoundary } from "../components/ErrorBoundary";

export interface GlobeMarker {
  code: string;
  name: string;
  region_code: string;
  latitude: number;
  longitude: number;
  article_count: number;
  publisher_count: number;
  isBreaking?: boolean;
}

const EARTH_RADIUS = 2.0;

function latLonToVector3(lat: number, lon: number, radius: number): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  return new THREE.Vector3(
    -radius * Math.cos(theta) * Math.sin(phi),
    radius * Math.cos(phi),
    radius * Math.sin(theta) * Math.sin(phi)
  );
}

const CONTINENT_POLYGONS: [number, number][][] = [
  [[-168, 66], [-140, 70], [-95, 72], [-58, 52], [-75, 35], [-81, 25], [-97, 26], [-105, 20], [-84, 9], [-115, 32], [-125, 49], [-152, 60]],
  [[-52, 60], [-42, 82], [-20, 78], [-38, 62]],
  [[-80, 10], [-62, 10], [-35, -6], [-40, -22], [-58, -38], [-68, -55], [-74, -46], [-71, -18], [-81, -5]],
  [[-10, 36], [3, 43], [-5, 48], [6, 54], [10, 60], [28, 70], [42, 66], [40, 45], [26, 40], [15, 38], [0, 38]],
  [[-6, 50], [2, 51], [-2, 58], [-8, 55]],
  [[-17, 15], [-6, 36], [10, 37], [32, 31], [43, 12], [51, 11], [40, -10], [32, -26], [18, -34], [12, -16], [8, 4], [-10, 5]],
  [[42, 42], [60, 68], [105, 74], [168, 66], [142, 50], [128, 38], [122, 24], [108, 12], [100, 14], [90, 22], [78, 8], [68, 24], [56, 26], [44, 13], [35, 32]],
  [[130, 31], [140, 36], [145, 44], [139, 41], [132, 34]],
  [[96, 5], [106, -6], [118, -8], [128, -3], [116, 4]],
  [[114, -22], [130, -12], [142, -11], [153, -27], [148, -38], [136, -35], [115, -34]],
  [[167, -46], [174, -41], [178, -37], [172, -35], [169, -43]],
];

function createEditorialEarthTexture(): THREE.CanvasTexture {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#0b0f16";
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
    ctx.lineWidth = 1;
    for (let lon = -180; lon <= 180; lon += 30) {
      const x = ((lon + 180) / 360) * width;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let lat = -60; lat <= 60; lat += 30) {
      const y = ((90 - lat) / 180) * height;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
    ctx.beginPath();
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
    ctx.stroke();

    ctx.fillStyle = "#1c2432";
    ctx.strokeStyle = "#3b475c";
    ctx.lineWidth = 1.4;

    for (const poly of CONTINENT_POLYGONS) {
      ctx.beginPath();
      poly.forEach(([lon, lat], i) => {
        const x = ((lon + 180) / 360) * width;
        const y = ((90 - lat) / 180) * height;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function EarthScene({
  markers,
  selectedCode,
  onSelectCountry,
  autoRotate,
  zoomCommand,
}: {
  markers: GlobeMarker[];
  selectedCode: string | null;
  onSelectCountry: (code: string) => void;
  autoRotate: boolean;
  zoomCommand: { id: number; delta: number; reset?: boolean } | null;
}) {
  const globeGroupRef = useRef<THREE.Group>(null);
  const controlsRef = useRef<React.ElementRef<typeof OrbitControls>>(null);
  const targetCameraPos = useRef<THREE.Vector3 | null>(null);
  const { camera } = useThree();
  const [hoveredCode, setHoveredCode] = useState<string | null>(null);

  const earthTexture = useMemo(() => createEditorialEarthTexture(), []);

  useEffect(() => {
    return () => {
      earthTexture.dispose();
    };
  }, [earthTexture]);

  useEffect(() => {
    if (!selectedCode) return;
    const match = markers.find((m) => m.code === selectedCode);
    if (!match) return;
    const dist = Math.max(3.6, Math.min(camera.position.length(), 4.6));
    targetCameraPos.current = latLonToVector3(match.latitude, match.longitude, dist);
  }, [selectedCode, markers, camera]);

  useEffect(() => {
    if (!zoomCommand) return;
    if (zoomCommand.reset) {
      targetCameraPos.current = new THREE.Vector3(0, 1.4, 5.2);
      return;
    }
    const dir = camera.position.clone().normalize();
    const nextDist = THREE.MathUtils.clamp(camera.position.length() + zoomCommand.delta, 2.9, 7.2);
    targetCameraPos.current = dir.multiplyScalar(nextDist);
  }, [zoomCommand, camera]);

  useFrame((_, delta) => {
    if (targetCameraPos.current) {
      camera.position.lerp(targetCameraPos.current, Math.min(1, delta * 4.5));
      camera.lookAt(0, 0, 0);
      if (camera.position.distanceTo(targetCameraPos.current) < 0.03) {
        targetCameraPos.current = null;
      }
    }
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate && !selectedCode && !hoveredCode;
      controlsRef.current.update();
    }
  });

  return (
    <>
      <ambientLight intensity={1.35} />
      <directionalLight position={[6, 4, 5]} intensity={1.4} color="#e2e8f0" />
      <directionalLight position={[-6, -3, -5]} intensity={0.45} color="#64748b" />

      <group ref={globeGroupRef}>
        <mesh>
          <sphereGeometry args={[EARTH_RADIUS, 48, 48]} />
          <meshStandardMaterial map={earthTexture} roughness={0.85} metalness={0.08} />
        </mesh>

        <mesh scale={[1.028, 1.028, 1.028]}>
          <sphereGeometry args={[EARTH_RADIUS, 36, 36]} />
          <meshBasicMaterial color="#334155" transparent opacity={0.14} side={THREE.BackSide} />
        </mesh>

        {markers.map((marker) => {
          const pos = latLonToVector3(marker.latitude, marker.longitude, EARTH_RADIUS + 0.035);
          const isSelected = marker.code === selectedCode;
          const isHovered = marker.code === hoveredCode;
          const baseScale = Math.min(0.085, 0.035 + Math.log10(marker.article_count + 1) * 0.028);
          const color = marker.isBreaking ? "#DC2626" : isSelected ? "#FFFFFF" : "#CBD5E1";

          return (
            <group key={marker.code} position={pos}>
              <mesh
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectCountry(marker.code);
                }}
                onPointerOver={(e) => {
                  e.stopPropagation();
                  setHoveredCode(marker.code);
                  document.body.style.cursor = "pointer";
                }}
                onPointerOut={() => {
                  setHoveredCode(null);
                  document.body.style.cursor = "auto";
                }}
              >
                <sphereGeometry args={[isSelected || isHovered ? baseScale * 1.45 : baseScale, 16, 16]} />
                <meshStandardMaterial
                  color={color}
                  emissive={marker.isBreaking ? "#991B1B" : isSelected ? "#64748B" : "#1E293B"}
                  emissiveIntensity={0.6}
                />
              </mesh>

              {(isSelected || isHovered) && (
                <Html distanceFactor={8} position={[0, 0.12, 0]} style={{ pointerEvents: "none" }}>
                  <div className="whitespace-nowrap rounded border border-terminal-border bg-[#090B0E]/95 px-2 py-1 font-mono text-[10px] text-gray-100 shadow-lg">
                    <span className="font-semibold text-white">{marker.name}</span>
                    <span className="ml-1.5 text-terminal-muted">{marker.article_count} art.</span>
                  </div>
                </Html>
              )}
            </group>
          );
        })}
      </group>

      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        enableZoom
        minDistance={2.9}
        maxDistance={7.2}
        rotateSpeed={0.55}
        autoRotate={autoRotate}
        autoRotateSpeed={0.45}
      />
    </>
  );
}

interface WorldGlobeProps {
  countries: CountryOut[];
  breakingCountryCodes?: Set<string>;
  selectedCode: string | null;
  onSelectCountry: (code: string) => void;
  heightClass?: string;
}

export const WorldGlobe: React.FC<WorldGlobeProps> = ({
  countries,
  breakingCountryCodes,
  selectedCode,
  onSelectCountry,
  heightClass = "h-[460px]",
}) => {
  const [autoRotate, setAutoRotate] = useState(true);
  const [zoomCommand, setZoomCommand] = useState<{ id: number; delta: number; reset?: boolean } | null>(null);
  const [useFallback2D, setUseFallback2D] = useState(() => {
    if (typeof window === "undefined") return false;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const smallMobile = window.innerWidth < 520;
    return reduced || smallMobile;
  });

  const markers: GlobeMarker[] = useMemo(() => {
    return countries
      .filter(
        (c) =>
          c.code !== "INTL" &&
          c.article_count > 0 &&
          typeof c.latitude === "number" &&
          typeof c.longitude === "number"
      )
      .map((c) => ({
        code: c.code,
        name: c.name,
        region_code: c.region_code,
        latitude: c.latitude as number,
        longitude: c.longitude as number,
        article_count: c.article_count,
        publisher_count: c.publisher_count,
        isBreaking: breakingCountryCodes?.has(c.code) ?? false,
      }));
  }, [countries, breakingCountryCodes]);

  return (
    <div className="relative overflow-hidden rounded-md border border-terminal-border bg-[#07090C]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-terminal-border bg-terminal-surface/90 px-3.5 py-2">
        <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-terminal-muted">
          <Globe className="h-3.5 w-3.5 text-gray-300" />
          <span>Active Geographic Markers: {markers.length}</span>
          {breakingCountryCodes && breakingCountryCodes.size > 0 && (
            <span className="inline-flex items-center gap-1 text-red-400">
              <span className="h-1.5 w-1.5 rounded-full bg-red-500" /> Breaking Active
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {!useFallback2D && (
            <>
              <button
                type="button"
                onClick={() => setZoomCommand({ id: Date.now(), delta: -0.8 })}
                aria-label="Zoom in"
                className="rounded border border-terminal-border bg-terminal-bg p-1 text-gray-300 hover:border-gray-500 hover:text-white"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoomCommand({ id: Date.now(), delta: 0.8 })}
                aria-label="Zoom out"
                className="rounded border border-terminal-border bg-terminal-bg p-1 text-gray-300 hover:border-gray-500 hover:text-white"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoomCommand({ id: Date.now(), delta: 0, reset: true })}
                aria-label="Reset camera"
                className="rounded border border-terminal-border bg-terminal-bg p-1 text-gray-300 hover:border-gray-500 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setAutoRotate((r) => !r)}
                className="rounded border border-terminal-border bg-terminal-bg px-2 py-1 font-mono text-[10px] uppercase text-gray-300 hover:border-gray-500"
              >
                {autoRotate ? "Pause Spin" : "Auto Spin"}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setUseFallback2D((v) => !v)}
            className="inline-flex items-center gap-1 rounded border border-terminal-border bg-terminal-bg px-2 py-1 font-mono text-[10px] uppercase text-gray-300 hover:border-gray-500"
          >
            <Layers className="h-3 w-3" />
            {useFallback2D ? "3D Earth" : "2D Index"}
          </button>
        </div>
      </div>

      {useFallback2D ? (
        <div className="p-4">
          <p className="text-xs text-terminal-muted">
            Lightweight geographic index (optimized for mobile and reduced-motion viewing). Select any country with collected reporting:
          </p>
          {markers.length === 0 ? (
            <p className="mt-4 font-mono text-xs text-terminal-subtle">
              No country-mapped articles ingested yet. Run ingestion from Settings to populate real geographic markers.
            </p>
          ) : (
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
              {markers.map((m) => (
                <button
                  key={m.code}
                  type="button"
                  onClick={() => onSelectCountry(m.code)}
                  className={`flex items-center justify-between rounded border px-3 py-2 text-left transition-colors ${
                    selectedCode === m.code
                      ? "border-white bg-terminal-elevated text-white"
                      : "border-terminal-border bg-terminal-surface text-gray-200 hover:border-gray-500"
                  }`}
                >
                  <div>
                    <div className="text-xs font-semibold flex items-center gap-1.5">
                      {m.isBreaking && <span className="h-1.5 w-1.5 rounded-full bg-red-500" />}
                      {m.name}
                    </div>
                    <div className="font-mono text-[10px] text-terminal-muted">
                      {m.code} • {m.latitude.toFixed(1)}°, {m.longitude.toFixed(1)}°
                    </div>
                  </div>
                  <span className="font-mono text-xs text-gray-300">{m.article_count}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <ErrorBoundary fallbackTitle="3D WebGL Globe Unavailable">
          <div className={`relative w-full ${heightClass}`}>
            <Canvas
              dpr={[1, 1.75]}
              camera={{ position: [0, 1.4, 5.2], fov: 42 }}
              gl={{ antialias: true, powerPreference: "default" }}
            >
              <EarthScene
                markers={markers}
                selectedCode={selectedCode}
                onSelectCountry={onSelectCountry}
                autoRotate={autoRotate}
                zoomCommand={zoomCommand}
              />
            </Canvas>

            {markers.length === 0 && (
              <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-4">
                <div className="rounded border border-terminal-border bg-terminal-bg/90 px-3 py-1.5 font-mono text-[11px] text-terminal-muted">
                  No country-attributed articles stored yet — markers appear strictly from real ingested data.
                </div>
              </div>
            )}
          </div>
        </ErrorBoundary>
      )}
    </div>
  );
};
