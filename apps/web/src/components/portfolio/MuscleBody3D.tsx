
"use client";

import { useMemo, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { ThreeElements } from "@react-three/fiber";

type MuscleData = {
  muscle: string;
  sets: number;
};

type Props = {
  muscles: MuscleData[];
};

type Region =
  | "chest"
  | "back"
  | "shoulders"
  | "biceps"
  | "triceps"
  | "core"
  | "glutes"
  | "quads"
  | "hamstrings"
  | "calves";

const REGIONS: Region[] = [
  "chest", "back", "shoulders", "biceps",
  "triceps", "core", "glutes", "quads",
  "hamstrings", "calves",
];

const NEUTRAL = "#35433B";
const LEVELS = [
  "#35433B",
  "#426741",
  "#5C9146",
  "#86C44C",
  "#B8F45A",
];

function normalizeMuscle(name: string): Region | null {
  const key = name.toLowerCase().trim();

  if (/chest|pectoral/.test(key)) return "chest";
  if (/shoulder|deltoid/.test(key)) return "shoulders";
  if (/bicep/.test(key)) return "biceps";
  if (/tricep/.test(key)) return "triceps";
  if (/abdom|oblique|core|abs/.test(key)) return "core";
  if (/glute/.test(key)) return "glutes";
  if (/quad/.test(key)) return "quads";
  if (/hamstring/.test(key)) return "hamstrings";
  if (/calf|calves|gastrocnemius|soleus/.test(key)) {
    return "calves";
  }
  if (/back|lat|trap|rhomboid/.test(key)) return "back";

  return null;
}

function BodyPart({
  position,
  scale,
  color,
  ...props
}: {
  position: [number, number, number];
  scale: [number, number, number];
  color: string;
} & Omit<ThreeElements["mesh"], "position" | "scale">) {
  return (
    <mesh position={position} scale={scale} {...props}>
      <sphereGeometry args={[1, 24, 16]} />
      <meshStandardMaterial
        color={color}
        roughness={0.72}
        metalness={0.04}
      />
    </mesh>
  );
}

function BodyModel({
  colors,
}: {
  colors: Record<Region, string>;
}) {
  const parts: {
    region: Region;
    position: [number, number, number];
    scale: [number, number, number];
  }[] = [];

  for (const side of [-1, 1]) {
    parts.push(
      {
        region: "chest",
        position: [side * 0.25, 1.18, 0.24],
        scale: [0.27, 0.18, 0.15],
      },
      {
        region: "back",
        position: [side * 0.23, 1.09, -0.22],
        scale: [0.26, 0.39, 0.12],
      },
      {
        region: "shoulders",
        position: [side * 0.58, 1.22, 0],
        scale: [0.22, 0.23, 0.23],
      },
      {
        region: "biceps",
        position: [side * 0.71, 0.78, 0.14],
        scale: [0.16, 0.32, 0.15],
      },
      {
        region: "triceps",
        position: [side * 0.71, 0.78, -0.14],
        scale: [0.15, 0.30, 0.13],
      },
      {
        region: "core",
        position: [side * 0.17, 0.72, 0.22],
        scale: [0.17, 0.35, 0.10],
      },
      {
        region: "glutes",
        position: [side * 0.24, 0.27, -0.18],
        scale: [0.25, 0.23, 0.17],
      },
      {
        region: "quads",
        position: [side * 0.25, -0.25, 0.14],
        scale: [0.21, 0.46, 0.18],
      },
      {
        region: "hamstrings",
        position: [side * 0.25, -0.28, -0.14],
        scale: [0.19, 0.43, 0.14],
      },
      {
        region: "calves",
        position: [side * 0.25, -1.08, -0.035],
        scale: [0.145, 0.36, 0.14],
      }
    );
  }

  return (
    <group>
      {/* Head */}
      <BodyPart
        position={[0, 1.75, 0]}
        scale={[0.23, 0.29, 0.22]}
        color="#78887D"
      />

      {/* Neck */}
      <BodyPart
        position={[0, 1.42, 0]}
        scale={[0.12, 0.15, 0.12]}
        color="#78887D"
      />

      {/* Base torso and pelvis */}
      <BodyPart
        position={[0, 0.96, 0]}
        scale={[0.46, 0.63, 0.23]}
        color={NEUTRAL}
      />
      <BodyPart
        position={[0, 0.27, 0]}
        scale={[0.37, 0.25, 0.23]}
        color={NEUTRAL}
      />

      {/* Forearms */}
      {[-1, 1].map((side) => (
        <BodyPart
          key={`forearm-${side}`}
          position={[side * 0.77, 0.23, 0]}
          scale={[0.12, 0.32, 0.12]}
          color="#65776A"
        />
      ))}

      {/* Lower legs */}
      {[-1, 1].map((side) => (
        <BodyPart
          key={`lower-${side}`}
          position={[side * 0.25, -1.13, 0]}
          scale={[0.12, 0.46, 0.11]}
          color="#65776A"
        />
      ))}

      {/* Feet */}
      {[-1, 1].map((side) => (
        <BodyPart
          key={`foot-${side}`}
          position={[side * 0.25, -1.61, 0.14]}
          scale={[0.16, 0.09, 0.30]}
          color="#65776A"
        />
      ))}

      {parts.map((part, index) => (
        <BodyPart
          key={`${part.region}-${index}`}
          position={part.position}
          scale={part.scale}
          color={colors[part.region]}
        />
      ))}
    </group>
  );
}

export default function MuscleBody3D({ muscles }: Props) {
  const [autoRotate, setAutoRotate] = useState(false);

  const { colors, rankings } = useMemo(() => {
    const totals = Object.fromEntries(
      REGIONS.map((region) => [region, 0])
    ) as Record<Region, number>;

    for (const item of muscles) {
      const region = normalizeMuscle(item.muscle);
      if (region) totals[region] += item.sets;
    }

    const max = Math.max(...Object.values(totals), 0);

    const colors = {} as Record<Region, string>;

    for (const region of REGIONS) {
      const relative = max > 0 ? totals[region] / max : 0;
      const level =
        totals[region] === 0
          ? 0
          : Math.min(4, Math.max(1, Math.ceil(relative * 4)));

      colors[region] = LEVELS[level];
    }

    return {
      colors,
      rankings: Object.entries(totals).sort(
        (a, b) => b[1] - a[1]
      ),
    };
  }, [muscles]);

  return (
    <div className="grid h-full min-h-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_220px]">
      <div className="relative h-full min-h-0 overflow-hidden rounded-2xl border border-white/5 bg-[#0C120E]">
        <Canvas
          camera={{ position: [0, 0.1, 5.8], fov: 38 }}
          dpr={[1, 1.75]}
          gl={{ antialias: true, alpha: false }}
          fallback={
            <p className="p-6 text-sm text-gray-400">
              3D rendering is unavailable on this device.
            </p>
          }
        >
          <color attach="background" args={["#0C120E"]} />
          <ambientLight intensity={1.7} />
          <directionalLight
            position={[3, 5, 5]}
            intensity={2.1}
          />
          <directionalLight
            position={[-3, 2, -5]}
            intensity={1.3}
          />

          <BodyModel colors={colors} />

          <OrbitControls
            enablePan={false}
            enableZoom
            minDistance={3.7}
            maxDistance={8}
            minPolarAngle={0.3}
            maxPolarAngle={Math.PI - 0.3}
            autoRotate={autoRotate}
            autoRotateSpeed={0.75}
          />
        </Canvas>

        <div className="absolute bottom-4 left-4 rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-xs text-gray-300">
          Drag to rotate · Scroll to zoom
        </div>

        <button
          type="button"
          onClick={() => setAutoRotate((current) => !current)}
          aria-pressed={autoRotate}
          className="absolute right-4 top-4 rounded-lg border border-white/10 bg-[#1B241E] px-3 py-2 text-xs font-medium text-lime-400 hover:bg-[#29382E]"
        >
          {autoRotate ? "Stop rotation" : "Auto rotate"}
        </button>
      </div>

      <div className="min-h-0 space-y-5 overflow-y-auto pr-2">
        <div>
          <h3 className="text-sm font-semibold text-white">
            Muscle Engagement
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-gray-400">
            Relative distribution of logged sets during
            the selected period.
          </p>
        </div>

        <div className="space-y-3">
          {rankings.map(([name, sets]) => (
            <div key={name}>
              <div className="mb-1 flex justify-between gap-3 text-xs">
                <span className="capitalize text-gray-300">
                  {name}
                </span>
                <span className="text-gray-400">
                  {sets} sets
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
                <div
                  className="h-full rounded-full bg-[#B8F45A]"
                  style={{
                    width: `${
                      rankings[0][1] > 0
                        ? (sets / rankings[0][1]) * 100
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-2">
          <p className="text-xs text-gray-400">
            Less worked → More worked
          </p>
          <div className="flex gap-2">
            {LEVELS.map((color) => (
              <span
                key={color}
                className="h-4 flex-1 rounded"
                style={{ background: color }}
              />
            ))}
          </div>
        </div>

        <p className="text-xs leading-relaxed text-gray-500">
          Visualization of logged primary-muscle sets,
          not a medical or physiological measurement
          of muscle activation.
        </p>
      </div>
    </div>
  );
}
