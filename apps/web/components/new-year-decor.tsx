import { SnowFall } from "./snow-fall";

const garlandDots = [
  [80, 26, "#E8C46A"],
  [160, 32, "#E05A5A"],
  [240, 26, "#5CC8C0"],
  [400, 26, "#F3EBD8"],
  [480, 32, "#E8C46A"],
  [560, 26, "#E05A5A"],
  [720, 26, "#5CC8C0"],
  [800, 32, "#F3EBD8"],
  [880, 26, "#E8C46A"],
  [1040, 26, "#E05A5A"],
  [1120, 32, "#5CC8C0"],
  [1200, 26, "#F3EBD8"],
] as const;

const garlands = [
  {
    d: "M-40 115C130 80 280 175 450 180C620 185 730 110 900 135C1040 155 1190 230 1340 205",
    angle: -19,
    origin: "640 180",
    opacity: 0.8,
    scale: 1,
  },
  {
    d: "M1340 720C1190 750 1040 665 900 645C730 620 610 700 440 690C270 680 120 580 -40 620",
    angle: 12,
    origin: "640 670",
    opacity: 0.8,
    scale: 1,
  },
  {
    d: "M1340 1010C1180 970 1040 1060 880 1080C720 1100 590 1020 430 1040C280 1058 120 1140 -40 1120",
    angle: 26,
    origin: "640 1070",
    opacity: 0.8,
    scale: 1,
  },
  {
    d: "M1340 310C1180 270 1040 360 880 380C720 400 590 320 430 340C280 358 120 440 -40 420",
    angle: 21,
    origin: "640 360",
    opacity: 1,
    scale: 1.8,
  },
  {
    d: "M-40 810C40 835 140 775 260 810C380 845 500 775 620 810C740 845 860 775 980 810C1100 845 1220 775 1340 810",
    angle: -21,
    origin: "640 800",
    opacity: 1,
    scale: 1.8,
  },
] as const;

const bulbColors = [
  ["#E8C46A", 0],
  ["#E05A5A", 60],
  ["#5CC8C0", 120],
  ["#F3EBD8", 180],
] as const;

function ExtraGarland({ d, angle, origin, opacity, scale }: { d: string; angle: number; origin: string, opacity : number, scale : number }) {
  return (
    <g transform={`rotate(${angle} ${origin})`} opacity={opacity}>
      <path d={d} fill="none" stroke="#2F6B4F" strokeWidth={scale * 2.2} />
      {bulbColors.map(([color, offset]) => (
        <path
          key={color}
          className="ny-bulb"
          d={d}
          fill="none"
          stroke={color}
          strokeWidth={scale * 8}
          strokeLinecap="round"
          strokeDasharray="0.1 240"
          strokeDashoffset={offset}
          style={{ animationDelay: `${((offset / 60) * 0.35).toFixed(2)}s` }}
        />
      ))}
    </g>
  );
}

export function NewYearDecor() {
  return (
    <>
      <svg aria-hidden="true" className="ny-decor ny-decor-garland ny-decor-garland-top" viewBox="0 0 1280 1000" preserveAspectRatio="xMidYMin slice">
        <path d="M0 8Q160 56 320 8Q480 56 640 8Q800 56 960 8Q1120 56 1280 8" fill="none" stroke="#2F6B4F" strokeWidth="3" />
        <g>
          {garlandDots.map(([cx, cy, fill], index) => (
            <circle
              key={`${cx}-${cy}`}
              className="ny-bulb"
              cx={cx}
              cy={cy}
              r="7"
              fill={fill}
              style={{ animationDelay: `${((index * 0.37) % 3.2).toFixed(2)}s` }}
            />
          ))}
        </g>
      </svg>

      <svg aria-hidden="true" className="ny-decor ny-decor-garland" viewBox="0 0 1280 1420" preserveAspectRatio="xMidYMin slice">
        {garlands.map((garland) => (
          <ExtraGarland key={garland.d} {...garland} />
        ))}
      </svg>

      <SnowFall />

      <svg aria-hidden="true" className="ny-hills" viewBox="0 0 1280 150" preserveAspectRatio="none">
        <path d="M0 70Q120 20 260 62T520 58T780 50T1040 60T1280 40V700H0Z" fill="#8E9BC4" opacity="0.35" />
        <path d="M0 100Q160 50 340 92T700 84T1000 96T1280 76V700H0Z" fill="#C9D2EC" opacity="0.7" />
        <path
          d="M0 128 C133.33 102.67 273.33 100.67 420 122 C566.67 143.33 713.33 142 860 118 C980.97 98.21 1097.4 93.38 1209.29 103.51 C1233.07 105.67 1256.64 108.5 1280 112 L1280 700 L-1.69 700 Z"
          fill="#F3EBD8"
        />
      </svg>
    </>
  );
}
