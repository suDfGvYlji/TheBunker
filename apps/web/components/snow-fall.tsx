"use client";

import { memo, useEffect, useRef, useState } from "react";

const snowflake =
  "M0 0L10.0 0.0M6.0 0.0l2.3 -2.8M6.0 0.0l2.3 2.8M0 0L5.0 8.7M3.0 5.2l3.5 0.6M3.0 5.2l-1.2 3.4M0 0L-5.0 8.7M-3.0 5.2l1.2 3.4M-3.0 5.2l-3.5 0.6M0 0L-10.0 0.0M-6.0 0.0l-2.3 2.8M-6.0 0.0l-2.3 -2.8M0 0L-5.0 -8.7M-3.0 -5.2l-3.5 -0.6M-3.0 -5.2l1.2 -3.4M0 0L5.0 -8.7M3.0 -5.2l-1.2 -3.4M3.0 -5.2l3.5 -0.6";

const COUNT = 100;
const MAX_ANGLE = 5;
const FALL_DISTANCE = 1680;
const MIN_SCALE = 0.35;
const MAX_SCALE = 0.9;
const MIN_FALL = 9;
const MAX_FALL = 20;
const MIN_SPIN = 6;
const MAX_SPIN = 14;
const MAX_DELAY = 18;
const INV_SCALE_RANGE = 0.4 / (MAX_SCALE - MIN_SCALE);
const DEG_TO_RAD = Math.PI / 180;

type SnowflakeSpec = {
  x: number;
  scale: number;
  fall: number;
  spin: number;
  delay: number;
  reverse: boolean;
  opacity: number;
  sway: number;
};

function randomBetween(min: number, max: number) {
  return min + Math.random() * (max - min);
}

function round(val: number, factor = 100) {
  return Math.round(val * factor) / factor;
}

function createSnowflakes(count: number): SnowflakeSpec[] {
  const snowflakes = new Array<SnowflakeSpec>(count);

  for (let i = 0; i < count; i++) {
    const scale = randomBetween(MIN_SCALE, MAX_SCALE);
    const sway = round(0.5 + ((scale - MIN_SCALE) / (MAX_SCALE - MIN_SCALE)) * 0.8 + randomBetween(-0.2, 0.2));
    snowflakes[i] = {
      x: round(randomBetween(-40, 1320), 10),
      scale: round(scale, 1000),
      fall: round(randomBetween(MIN_FALL, MAX_FALL)),
      spin: round(randomBetween(MIN_SPIN, MAX_SPIN)),
      delay: round(randomBetween(0, MAX_DELAY)),
      reverse: Math.random() < 0.5,
      opacity: round(0.3 + (scale - MIN_SCALE) * INV_SCALE_RANGE),
      sway : sway,
    };
  }

  return snowflakes;
}

export const SnowFall = memo(function SnowFall() {
  const svgRef = useRef<SVGSVGElement>(null);
  const [flakes, setFlakes] = useState<SnowflakeSpec[]>([]);

  useEffect(() => {
    setFlakes(createSnowflakes(COUNT));
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    let width = window.innerWidth;
    let rafId: number | null = null;
    let latestX = width / 2;

    const handleResize = () => {
      width = window.innerWidth;
    };

    const updateDrift = () => {
      rafId = null;
      const ratio = Math.min(Math.max(latestX / width, 0), 1);
      const angle = (ratio - 0.5) * 2 * MAX_ANGLE;
      const drift = Math.tan(angle * DEG_TO_RAD) * FALL_DISTANCE;

      svg.style.setProperty("--ny-snow-drift", `${drift.toFixed(1)}px`);
    };

    const handlePointerMove = (event: PointerEvent) => {
      latestX = event.clientX;
      if (rafId === null) {
        rafId = requestAnimationFrame(updateDrift);
      }
    };

    window.addEventListener("resize", handleResize, { passive: true });
    window.addEventListener("pointermove", handlePointerMove, { passive: true });

    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("pointermove", handlePointerMove);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <svg
      ref={svgRef}
      aria-hidden="true"
      className="ny-decor ny-decor-snow"
      viewBox="0 0 1280 1420"
      preserveAspectRatio="xMidYMin slice"
      stroke="#F3EBD8"
      strokeWidth="1.4"
      strokeLinecap="round"
      fill="none"
    >
      <defs>
        <path id="ny-sf-fall" d={snowflake} />
      </defs>
      {flakes.map(({ x, scale, fall, spin, delay, reverse, opacity, sway }, index) => (
        <g
          key={index}
          transform={`translate(${x} 0) scale(${scale})`}
          opacity={opacity}
        >
          <g
            className="ny-snow-fall"
            style={{
              animationDuration: `${fall}s`,
              animationDelay: `-${delay}s`,
              "--sway": sway,
            } as React.CSSProperties}
          >
            <use
              href="#ny-sf-fall"
              className="ny-snow-spin"
              style={{
                animationDuration: `${spin}s`,
                animationDirection: reverse ? "reverse" : "normal",
              }}
            />
          </g>
        </g>
      ))}
    </svg>
  );
});
