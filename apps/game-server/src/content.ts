import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { actionCardSchema, actionIds, bunkerSchema, type ActionCard, type Bunker, type CardKind } from "@bunker/shared";

export type Content = {
  characteristics: Record<Exclude<CardKind, "bio">, string[]>;
  catastrophes: string[];
  bunkers: Bunker[];
  actions: ActionCard[];
};

export function loadContent(directory = fileURLToPath(new URL("../../../data/", import.meta.url))): Content {
  const read = <T>(name: string, schema: z.ZodType<T>): T => {
    const path = resolve(directory, name + ".json");
    try {
      return schema.parse(JSON.parse(readFileSync(path, "utf8")));
    } catch (cause) {
      throw new Error(`Не удалось загрузить ${path}`, { cause });
    }
  };

  const entries = z.array(z.string().trim().min(1));
  const deck = entries.min(30);
  return {
    characteristics: {
      profession: read("professions", deck),
      health: read("health", deck),
      hobby: read("hobbies", deck),
      phobia: read("phobias", deck),
      luggage: read("luggage", deck),
      fact: read("facts", deck),
    },
    catastrophes: read("catastrophes", entries.min(10)),
    bunkers: read("bunkers", z.array(bunkerSchema).min(10)),
    actions: read("actions", z.array(actionCardSchema).min(30)
      .refine((cards) => actionIds.every((id) => cards.some((card) => card.id === id)))),
  };
}
