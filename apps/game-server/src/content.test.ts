import { cpSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { loadContent } from "./content";

it("загружает старый набор инвентаря и добавляет недостающие новые колоды", () => {
  const directory = mkdtempSync(join(tmpdir(), "bunker-content-"));
  try {
    cpSync(fileURLToPath(new URL("../../../data/", import.meta.url)), directory, { recursive: true });
    renameSync(join(directory, "inventory.json"), join(directory, "luggage.json"));
    rmSync(join(directory, "large-inventory.json"));
    rmSync(join(directory, "human-traits.json"));

    const inventory = Array.from({ length: 30 }, (_, index) => `Пользовательский предмет ${index + 1}`);
    writeFileSync(join(directory, "luggage.json"), JSON.stringify(inventory));
    const bundled = loadContent().characteristics;
    expect(loadContent(directory).characteristics).toEqual({ ...bundled, inventory });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
