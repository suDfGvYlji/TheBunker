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

const largeGarlandDots = [
  [-4, 104, "#E8C46A"], [34, 154, "#E05A5A"], [89, 192, "#5CC8C0"], [148, 226, "#F3EBD8"],
  [209, 257, "#E8C46A"], [271, 287, "#E05A5A"], [333, 315, "#5CC8C0"], [396, 342, "#F3EBD8"],
  [453, 367, "#E8C46A"], [515, 390, "#E05A5A"], [578, 411, "#5CC8C0"], [641, 431, "#F3EBD8"],
  [705, 450, "#E8C46A"], [766, 469, "#E05A5A"], [826, 489, "#5CC8C0"], [887, 509, "#F3EBD8"],
  [949, 527, "#E8C46A"], [1011, 541, "#E05A5A"], [1078, 550, "#5CC8C0"], [1140, 554, "#F3EBD8"],
  [1202, 555, "#E8C46A"], [1265, 555, "#E05A5A"],
  [1276, 578, "#F3EBD8"], [1212, 590, "#E8C46A"], [1150, 609, "#E05A5A"], [1090, 639, "#5CC8C0"],
  [1036, 673, "#F3EBD8"], [983, 709, "#E8C46A"], [928, 743, "#E05A5A"], [868, 772, "#5CC8C0"],
  [811, 798, "#F3EBD8"], [753, 822, "#E8C46A"], [695, 843, "#E05A5A"], [627, 862, "#5CC8C0"],
  [563, 878, "#F3EBD8"], [498, 893, "#E8C46A"], [433, 906, "#E05A5A"], [368, 917, "#5CC8C0"],
  [303, 925, "#F3EBD8"], [239, 929, "#E8C46A"], [176, 927, "#E05A5A"], [114, 919, "#5CC8C0"],
  [51, 908, "#F3EBD8"],
  [17, 914, "#E05A5A"], [73, 943, "#5CC8C0"], [129, 972, "#F3EBD8"], [186, 1001, "#E8C46A"],
  [242, 1030, "#E05A5A"], [299, 1058, "#5CC8C0"], [356, 1085, "#F3EBD8"], [414, 1112, "#E8C46A"],
  [477, 1139, "#E05A5A"], [539, 1163, "#5CC8C0"], [602, 1187, "#F3EBD8"], [665, 1209, "#E8C46A"],
  [729, 1231, "#E05A5A"], [793, 1252, "#5CC8C0"], [857, 1272, "#F3EBD8"], [921, 1292, "#E8C46A"],
  [984, 1311, "#E05A5A"], [1048, 1327, "#5CC8C0"], [1113, 1339, "#F3EBD8"], [1178, 1343, "#E8C46A"],
  [1242, 1335, "#E05A5A"],
] as const;

const extraGarlands = [
  {
    d: "M-40 115C130 80 280 175 450 180C620 185 730 110 900 135C1040 155 1190 230 1340 205",
    angle: -19,
    origin: "640 180",
  },
  {
    d: "M-40 620C120 580 270 680 440 690C610 700 730 620 900 645C1040 665 1190 750 1340 720",
    angle: 12,
    origin: "640 670",
  },
  {
    d: "M1340 1010C1180 970 1040 1060 880 1080C720 1100 590 1020 430 1040C280 1058 120 1140 -40 1120",
    angle: 26,
    origin: "640 1070",
  },
] as const;

const bulbColors = [
  ["#E8C46A", 0],
  ["#E05A5A", 60],
  ["#5CC8C0", 120],
  ["#F3EBD8", 180],
] as const;

function ExtraGarland({ d, angle, origin }: { d: string; angle: number; origin: string }) {
  return (
    <g transform={`rotate(${angle} ${origin})`} opacity="0.6">
      <path d={d} fill="none" stroke="#2F6B4F" strokeWidth="2.2" />
      {bulbColors.map(([color, offset]) => (
        <path
          key={color}
          className="ny-bulb"
          d={d}
          fill="none"
          stroke={color}
          strokeWidth="8"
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
      <svg aria-hidden="true" className="ny-decor" viewBox="0 0 1280 1000" preserveAspectRatio="xMidYMin slice">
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

      <svg aria-hidden="true" className="ny-decor" viewBox="0 0 1280 1420" preserveAspectRatio="xMidYMin slice">
        {extraGarlands.map((garland) => (
          <ExtraGarland key={garland.d} {...garland} />
        ))}
      </svg>

      <svg aria-hidden="true" className="ny-decor" viewBox="0 0 1280 1420" preserveAspectRatio="xMidYMin slice">
        <path
          d="M-40 50C-9 90 11 142 53 169C172 247 304 304 435 359C537 402 644 431 749 464C841 493 932 529 1028 544C1131 560 1236 552 1340 556"
          fill="none"
          stroke="#2F6B4F"
          strokeWidth="3"
        />
        <path
          d="M1340 566C1274 581 1204 585 1142 612C1060 647 994 710 914 750C829 792 742 832 651 856C518 892 382 922 245 929C149 934 55 905 -40 893"
          fill="none"
          stroke="#2F6B4F"
          strokeWidth="3"
        />
        <path
          d="M-40 885C118 963 271 1051 433 1120C580 1183 732 1234 884 1281C971 1308 1060 1336 1151 1343C1215 1348 1277 1324 1340 1315"
          fill="none"
          stroke="#2F6B4F"
          strokeWidth="3"
        />
        <g>
          {largeGarlandDots.map(([cx, cy, fill], index) => (
            <circle
              key={`${cx}-${cy}`}
              className="ny-bulb"
              cx={cx}
              cy={cy}
              r="7"
              fill={fill}
              style={{ animationDelay: `${((index * 0.23) % 3.4).toFixed(2)}s` }}
            />
          ))}
        </g>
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
