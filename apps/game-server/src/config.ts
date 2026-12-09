import { z } from "zod";

function isOrigin(value: string) {
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && url.origin === value;
  } catch {
    return false;
  }
}

const origins = z.string()
  .transform((value) => [...new Set(value.split(",").map((origin) => origin.trim()))])
  .pipe(z.array(z.string().refine(isOrigin, "Укажите origin в формате https://имя-хоста[:порт]")).min(1));

const duration = z.coerce.number().int().min(1).max(2_147_483_647);
const configSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  ALLOWED_ORIGINS: z.preprocess(
    (value) => value ?? "http://localhost:3000,http://127.0.0.1:3000",
    origins,
  ),
  HOST_GRACE_MS: duration.default(60_000),
  ROOM_IDLE_MS: duration.default(21_600_000),
  ROOM_EMPTY_MS: duration.default(900_000),
  BUNKER_DATA_DIR: z.string().trim().min(1).optional(),
});

export type GameServerConfig = z.output<typeof configSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): GameServerConfig {
  return configSchema.parse(env);
}
