
"use client";

import { useEffect, useState } from "react";
import { Dumbbell } from "lucide-react";

type Props = {
  images: string[];
  name: string;
  active?: boolean;
  className?: string;
  intervalMs?: number;
};

const validImagePath = (path: string) =>
  /^[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\.(jpg|jpeg|png)$/i.test(
    path
  );

export default function ExerciseImageLoop({
  images,
  name,
  active = false,
  className = "h-52 w-full",
  intervalMs = 800,
}: Props) {
  const [frame, setFrame] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  const safeImages = (images || []).filter(validImagePath);
  const imageKey = safeImages.join("|");

  useEffect(() => {
    const media = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    );

    const update = () => setReducedMotion(media.matches);

    update();
    media.addEventListener("change", update);

    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (
      !active ||
      reducedMotion ||
      safeImages.length <= 1
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      setFrame((previous) =>
        (previous + 1) % safeImages.length
      );
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [
    active,
    reducedMotion,
    imageKey,
    intervalMs,
    safeImages.length,
  ]);

  const currentFrame =
    active && !reducedMotion
      ? frame % Math.max(safeImages.length, 1)
      : 0;

  if (safeImages.length === 0) {
    return (
      <div
        className={`flex items-center justify-center rounded-xl bg-[#1D2620] ${className}`}
      >
        <Dumbbell size={32} className="text-lime-400" />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden rounded-xl bg-white ${className}`}
    >
      {safeImages.map((path, index) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={path}
          src={`/exercise-images/${path}`}
          alt={`${name} position ${index + 1}`}
          aria-hidden={index !== currentFrame}
          loading="lazy"
          className={`absolute inset-0 h-full w-full object-contain transition-opacity duration-200 ${
            index === currentFrame
              ? "opacity-100"
              : "opacity-0"
          }`}
        />
      ))}
    </div>
  );
}
