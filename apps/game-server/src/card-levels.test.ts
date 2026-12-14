import { expect, it, vi } from "vitest";
import { cardValue } from "./card-levels";

const rng = vi.hoisted(() => vi.fn<(min: number, max?: number) => number>());
vi.mock("node:crypto", () => ({ randomInt: rng }));

it.each([
  ["profession", "Новичок", "Стажёр", "Любитель", "Опытный", "Профессионал", "Эксперт"],
  ["hobby", "Новичок", "Любитель", "Опытный", "Продвинутый", "Мастер"],
] as const)("показывает только название и уровень для %s", (kind, ...names) => {
  names.forEach((name, index) => {
    rng.mockReturnValueOnce(index);
    expect(cardValue(kind, "Тест", 40)).toBe(`Тест · ${name}`);
    expect(rng).toHaveBeenLastCalledWith(names.length);
  });
});

it.each([[18, 4], [20, 4], [21, 5], [25, 5], [26, 6]])("ограничивает уровни профессии по возрасту %i", (age, count) => {
  rng.mockReturnValueOnce(0);
  cardValue("profession", "Повар", age);
  expect(rng).toHaveBeenLastCalledWith(count);
});

it("выдаёт «Идеально здоров» без степени в 50 из 100 исходов", () => {
  for (let roll = 0; roll < 100; roll++) {
    rng.mockReturnValueOnce(roll);
    if (roll >= 50) rng.mockReturnValueOnce(0);
    expect(cardValue("health", "Астма", 30)).toBe(roll < 50 ? "Идеально здоров" : "Астма · Лёгкая");
  }
});

it("заменяет старую степень болезни и сохраняет нейтральные характеристики", () => {
  for (const [i, level] of ["Лёгкая", "Средняя", "Тяжёлая", "Критическая"].entries()) {
    rng.mockReturnValueOnce(99).mockReturnValueOnce(i);
    expect(cardValue("health", "Сколиоз в лёгкой форме", 30)).toBe(`Сколиоз · ${level}`);
  }
  rng.mockReturnValueOnce(99).mockReturnValueOnce(99);
  expect(cardValue("health", "Отличный слух", 40)).toBe("Отличный слух");
  expect(cardValue("health", "Первая отрицательная группа крови", 40)).toBe("Первая отрицательная группа крови");
});
