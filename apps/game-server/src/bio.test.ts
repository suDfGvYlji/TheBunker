import { beforeEach, expect, it, vi } from "vitest";
import { dealBio } from "./bio";

const rng = vi.hoisted(() => vi.fn<(max: number) => number>());
vi.mock("node:crypto", () => ({ randomInt: rng }));

beforeEach(() => {
  rng.mockReset();
});

it.each([
  [0, 21, 14, "Женщина 21 год · Молодая · Чайлдфри"],
  [0, 54, 15, "Женщина 54 года · Зрелая"],
  [1, 74, 99, "Мужчина 74 года · Пожилой"],
  [1, 35, 0, "Мужчина 35 лет · Зрелый · Чайлдфри"],
  [2, 74, 99, "Небинарный персонаж 74 года · Пожилой"],
  [2, 18, 1, "Небинарный персонаж 18 лет · Молодой · Чайлдфри"],
] as const)("выдаёт статус случайно для варианта %i в возрасте %i", (gender, age, roll, expected) => {
  rng.mockReturnValueOnce(gender).mockReturnValueOnce(roll);
  expect(dealBio(age)).toBe(expected);
  expect(rng).toHaveBeenLastCalledWith(100);
});

it.each([[0, 55], [0, 82], [1, 75], [1, 77], [1, 82], [2, 75], [2, 77], [2, 82]])("выдаёт статус автоматически для варианта %i в возрасте %i", (gender, age) => {
  rng.mockReturnValueOnce(gender);
  expect(dealBio(age)).toMatch(/ · Чайлдфри$/);
  expect(rng).toHaveBeenCalledTimes(1);
});
