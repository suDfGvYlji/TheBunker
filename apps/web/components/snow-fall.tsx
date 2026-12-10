"use client";

import { useEffect, useRef, useState } from "react";

const snowflake =
  "M0 0L10.0 0.0M6.0 0.0l2.3 -2.8M6.0 0.0l2.3 2.8M0 0L5.0 8.7M3.0 5.2l3.5 0.6M3.0 5.2l-1.2 3.4M0 0L-5.0 8.7M-3.0 5.2l1.2 3.4M-3.0 5.2l-3.5 0.6M0 0L-10.0 0.0M-6.0 0.0l-2.3 2.8M-6.0 0.0l-2.3 -2.8M0 0L-5.0 -8.7M-3.0 -5.2l-3.5 -0.6M-3.0 -5.2l1.2 -3.4M0 0L5.0 -8.7M3.0 -5.2l-1.2 -3.4M3.0 -5.2l3.5 -0.6";

const COUNT = 180;
const MAX_ANGLE = 5;
const FALL_DISTANCE = 1680;
const MIN_SCALE = 0.45;
const MAX_SCALE = 1.09;
const MIN_FALL = 9;
const MAX_FALL = 20;
const MIN_SPIN = 6;
const MAX_SPIN = 14;
const MAX_DELAY = 18;

type SnowflakeSpec = {
  x: number;
  scale: number;
  fall: number;
  spin: number;
  delay: number;
  reverse: boolean;
  opacity: number;
};

function randomBetween(min: number, max: number) {
  return min + Math.random() * (max - min);
}

function createSnowflakes(count: number): SnowflakeSpec[] {
  return Array.from({ length: count }, () => {
    const scale = randomBetween(MIN_SCALE, MAX_SCALE);

    return {
      x: Number(randomBetween(-40, 1320).toFixed(2)),
      scale: Number(scale.toFixed(3)),
      fall: Number(randomBetween(MIN_FALL, MAX_FALL).toFixed(2)),
      spin: Number(randomBetween(MIN_SPIN, MAX_SPIN).toFixed(2)),
      delay: Number(randomBetween(0, MAX_DELAY).toFixed(2)),
      reverse: Math.random() < 0.5,
      opacity: Number((0.3 + ((scale - MIN_SCALE) / (MAX_SCALE - MIN_SCALE)) * 0.4).toFixed(2)),
    };
  });
}

export function SnowFall() {
  const svgRef = useRef<SVGSVGElement>(null);
  const [flakes, setFlakes] = useState<SnowflakeSpec[]>([]);

  useEffect(() => {
    setFlakes(createSnowflakes(COUNT));
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const handlePointerMove = (event: PointerEvent) => {
      const ratio = Math.min(Math.max(event.clientX / window.innerWidth, 0), 1);
      const angle = (ratio - 0.5) * 2 * MAX_ANGLE;
      const drift = Math.tan((angle * Math.PI) / 180) * FALL_DISTANCE;

      svg.style.setProperty("--ny-snow-drift", `${drift.toFixed(2)}px`);
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
    };
  }, []);

  return (
    <svg
      ref={svgRef}
      aria-hidden="true"
      className="ny-decor ny-decor-snow"
      viewBox="0 0 1280 1420"
      preserveAspectRatio="xMidYMin slice"
    >
      <defs>
        <path id="ny-sf-fall" d={snowflake} />
      </defs>
      {flakes.map(({ x, scale, fall, spin, delay, reverse, opacity }, index) => (
        <g
          key={index}
          transform={`translate(${x} 0)`}
          opacity={opacity}
          stroke="#F3EBD8"
          strokeWidth="1.4"
          strokeLinecap="round"
          fill="none"
        >
          <g className="ny-snow-fall" style={{ animationDuration: `${fall}s`, animationDelay: `-${delay}s` }}>
            <g transform={`scale(${scale})`}>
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
        </g>
      ))}
    </svg>
  );
}
