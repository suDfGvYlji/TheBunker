import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { cardKinds, maxCustomScenarioLength, type ClientToServerEvents, type PlayerView, type Reply, type ServerToClientEvents, type Session } from "@bunker/shared";
import pino from "pino";
import { io, type Socket } from "socket.io-client";
import { afterAll, beforeAll, expect, it } from "vitest";
import { loadConfig } from "./config";
import { loadContent } from "./content";
import { Rooms } from "./rooms";
import { createGameServer } from "./transport";

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

const clients: Client[] = [];
const rooms = new Rooms();
let service: ReturnType<typeof createGameServer>;
let address: string;
const allowedOrigin = "https://web.example.org";

beforeAll(async () => {
  service = createGameServer(loadConfig({ ALLOWED_ORIGINS: allowedOrigin }), loadContent(), pino({ enabled: false }), rooms);
  service.server.listen(0, "127.0.0.1");
  await once(service.server, "listening");
  address = `http://127.0.0.1:${(service.server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  for (const client of clients) client.disconnect();
  await service?.close();
});

async function connect() {
  const client: Client = io(address, { transports: ["websocket"], forceNew: true, reconnection: false });
  clients.push(client);
  await new Promise<void>((resolve, reject) => {
    client.once("connect", resolve);
    client.once("connect_error", reject);
  });
  return client;
}

function nextView(client: Client, phase: PlayerView["phase"] = "lobby") {
  return new Promise<PlayerView>((resolve) => {
    function receive(view: PlayerView) {
      if (view.phase !== phase) return;
      client.off("view", receive);
      resolve(view);
    }
    client.on("view", receive);
  });
}

it("принимает разрешённый origin и проверяет настройки новой комнаты", async () => {
  const rejected = await fetch(`${address}/rooms`, {
    method: "POST",
    headers: { Origin: "https://example.com", "Content-Type": "application/json" },
    body: JSON.stringify({ nickname: "Оператор" }),
  });
  expect(rejected.status).toBe(403);

  const invalid = await fetch(`${address}/rooms`, {
    method: "POST",
    headers: { Origin: allowedOrigin, "Content-Type": "application/json" },
    body: JSON.stringify({ nickname: "Оператор", bunkerSeats: 16 }),
  });
  expect(invalid.status).toBe(400);
  expect(invalid.headers.get("access-control-allow-origin")).toBe(allowedOrigin);
});

it("принимает запросы с адреса веб-прокси и блокирует запросы с другого origin", async () => {
  const headers = { "X-Forwarded-Host": "bunker.example.org:8443", "X-Forwarded-Proto": "https" };
  const origin = "https://bunker.example.org:8443";
  const health = (origin: string, fetchSite = "same-origin") => fetch(`${address}/health`, {
    headers: { ...headers, Origin: origin, "Sec-Fetch-Site": fetchSite },
  });
  expect((await health(origin)).status).toBe(200);
  expect((await health("http://bunker.example.org:8443")).status).toBe(403);
  expect((await health("https://other.example.org")).status).toBe(403);
  expect((await health(origin, "cross-site")).status).toBe(403);

  const client: Client = io(address, {
    transports: ["websocket"],
    forceNew: true,
    reconnection: false,
    extraHeaders: { ...headers, Origin: origin },
  });
  clients.push(client);
  await new Promise<void>((resolve, reject) => {
    client.once("connect", resolve);
    client.once("connect_error", reject);
  });
  client.disconnect();
});

it("проверяет существование комнаты и сообщает, если та закрылась до входа", async () => {
  const created = await fetch(`${address}/rooms`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nickname: "Оператор" }),
  });
  const reply: Reply<Session> = await created.json();
  if (!reply.ok) throw new Error(reply.error);
  const session = reply.data;

  const roomUrl = `${address}/rooms/${session.code.toLowerCase()}`;
  const existing = await fetch(roomUrl);
  expect(existing.status).toBe(204);
  expect(existing.headers.get("cache-control")).toBe("no-store");
  expect(await existing.text()).toBe("");
  expect((await fetch(`${address}/rooms/123`)).status).toBe(400);

  const client = await connect();
  expect(await client.emitWithAck("resume", { ...session, token: "0".repeat(64) }))
    .toMatchObject({ ok: false, code: "session-expired" });

  rooms.store.delete(session.code);
  expect((await fetch(roomUrl)).status).toBe(404);
  expect(await client.emitWithAck("join", { code: session.code, nickname: "Гость" }))
    .toMatchObject({ ok: false, code: "room-not-found" });
  expect(await client.emitWithAck("resume", session))
    .toMatchObject({ ok: false, code: "room-not-found" });
  client.disconnect();
});

it("рассылает персональные состояния, восстанавливает токен и отзывает старый сокет", async () => {
  const scenario = "Над городом погасло солнце, а запасы топлива закончились.";
  const response = await fetch(`${address}/rooms`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nickname: "Оператор", customScenario: `  ${scenario}  ` }),
  });
  expect(response.status).toBe(201);
  const created: Reply<Session> = await response.json();
  if (!created.ok) throw new Error(created.error);
  const session = created.data;

  const host = await connect();
  const lobby = nextView(host);
  expect(await host.timeout(1000).emitWithAck("resume", session)).toMatchObject({ ok: true });
  const hostLobby = await lobby;
  const hostId = hostLobby.self.id;
  expect(hostLobby.customScenario).toBe(scenario);
  expect(hostLobby.settings).not.toHaveProperty("theme");
  expect(await host.timeout(1000).emitWithAck("command", { type: "add-bot" })).toMatchObject({ ok: false });
  expect(await host.timeout(1000).emitWithAck("preview", { playerId: hostId })).toMatchObject({ ok: false });

  const guests = [];
  for (const nickname of ["Проводник", "Связист", "Метеоролог"]) {
    const guest = await connect();
    expect(await guest.timeout(1000).emitWithAck("command", { type: "start" })).toMatchObject({
      ok: false,
      code: "session-expired",
    });
    const joined = nextView(guest);
    expect(await guest.timeout(1000).emitWithAck("join", { code: session.code, nickname }))
      .toMatchObject({ ok: true });
    expect(await joined).not.toHaveProperty("customScenario");
    guests.push(guest);
  }

  expect(await guests[0].timeout(1000).emitWithAck("command", { type: "set-custom-scenario", customScenario: "" }))
    .toMatchObject({ ok: false });
  const hostUpdate = nextView(host, "reveal-round");
  const guestUpdate = nextView(guests[0], "reveal-round");
  expect(await host.timeout(1000).emitWithAck("command", { type: "start" })).toMatchObject({ ok: true });
  const hostView = await hostUpdate;
  const guestView = await guestUpdate;
  expect(hostView.phase).toBe("reveal-round");
  expect(hostView.game?.catastrophe).toBe(scenario);
  expect(guestView.game?.catastrophe).toBe(scenario);
  expect(hostView.self.cards.map((card) => card.kind)).toEqual(cardKinds);
  expect(guestView.players.find((player) => player.id === hostId)?.cards).toEqual(
    hostView.self.cards.map(({ kind }) => ({ kind, revealed: false })),
  );
  expect(JSON.stringify(guestView)).not.toContain(session.token);

  const startTimer = { type: "start-timer", seconds: 60, round: 1 } as const;
  expect(await guests[0].emitWithAck("command", startTimer)).toMatchObject({ ok: false });
  const updates = [host, ...guests].map((client) => nextView(client, "reveal-round"));
  expect(await host.emitWithAck("command", startTimer)).toMatchObject({ ok: true });
  const timers = (await Promise.all(updates)).map((view) => view.game?.timer);
  const deadline = timers[0] && "endsAt" in timers[0] ? timers[0].endsAt : undefined;
  expect(deadline).toBeGreaterThan(Date.now());
  for (const timer of timers) expect(timer && "endsAt" in timer ? timer.endsAt : undefined).toBe(deadline);

  const replacement = await connect();
  const resumedView = nextView(replacement, "reveal-round");
  const revoked = new Promise<void>((resolve) => host.once("session-replaced", resolve));
  const disconnected = new Promise<void>((resolve) => host.once("disconnect", () => resolve()));
  expect(await replacement.timeout(1000).emitWithAck("resume", session)).toMatchObject({ ok: true });
  const resumed = await resumedView;
  expect(resumed.self).toEqual(hostView.self);
  const resumedTimer = resumed.game?.timer;
  expect(resumedTimer && "endsAt" in resumedTimer ? resumedTimer.endsAt : undefined).toBe(deadline);
  await revoked;
  await disconnected;
  expect(host.connected).toBe(false);
});

it("принимает один сценарий, позволяет заменить его между партиями и возвращает стандартную колоду после очистки", async () => {
  async function create(customScenario: unknown) {
    return fetch(`${address}/rooms`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nickname: "Оператор", debugMode: true, customScenario }),
    });
  }

  expect((await create(["Море отступило.", "Время остановилось."])).status).toBe(400);
  expect((await create("я".repeat(maxCustomScenarioLength + 1))).status).toBe(400);
  expect((await create("Снег\u0000идёт")).status).toBe(400);

  const customScenario = "Море отступило от берега.\nВ порту закончилась питьевая вода.";
  const response = await create(`  ${customScenario.replace("\n", "\r\n")}  `);
  const created: Reply<Session> = await response.json();
  if (!created.ok) throw new Error(created.error);
  const host = (await connect()).timeout(1000);
  const lobby = nextView(host);
  expect(await host.emitWithAck("resume", created.data)).toMatchObject({ ok: true });
  expect((await lobby).customScenario).toBe(customScenario);

  const firstRound = nextView(host, "reveal-round");
  expect(await host.emitWithAck("command", { type: "start" })).toMatchObject({ ok: true });
  const firstGame = (await firstRound).game!;
  expect(firstGame.catastrophe).toBe(customScenario);
  const clear = { type: "set-custom-scenario" as const, customScenario: "  " };
  expect(await host.emitWithAck("command", clear)).toMatchObject({ ok: false });

  const finished = nextView(host, "finished");
  expect(await host.emitWithAck("command", { type: "finish-solo", ballotId: firstGame.ballotId }))
    .toMatchObject({ ok: true });
  await finished;
  const replacement = "Сутки стали длиться один час.";
  const edited = nextView(host, "finished");
  expect(await host.emitWithAck("command", { type: "set-custom-scenario", customScenario: replacement }))
    .toMatchObject({ ok: true });
  const updated = await edited;
  expect(updated.customScenario).toBe(replacement);
  expect(updated.game?.catastrophe).toBe(firstGame.catastrophe);

  const saved = nextView(host, "finished");
  expect(await host.emitWithAck("command", clear)).toMatchObject({ ok: true });
  expect((await saved).customScenario).toBe("");
  const nextRound = nextView(host, "reveal-round");
  expect(await host.emitWithAck("command", { type: "start" })).toMatchObject({ ok: true });
  expect(loadContent().catastrophes).toContain((await nextRound).game?.catastrophe);
});

it("автоматизирует ботов и отдаёт их личный вид только ведущему отладочной комнаты", async () => {
  const response = await fetch(`${address}/rooms`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nickname: "Бот 1", debugMode: true, maxPlayers: 4 }),
  });
  const created: Reply<Session> = await response.json();
  if (!created.ok) throw new Error(created.error);
  const host = (await connect()).timeout(1000);
  const lobby = nextView(host);
  expect(await host.emitWithAck("resume", created.data)).toMatchObject({ ok: true });
  const hostId = (await lobby).self.id;
  const guest = (await connect()).timeout(1000);
  const joined = nextView(guest);
  expect(await guest.emitWithAck("join", { code: created.data.code, nickname: "Гость" })).toMatchObject({ ok: true });
  const guestId = (await joined).self.id;
  expect(await guest.emitWithAck("command", { type: "add-bot" })).toMatchObject({ ok: false });
  expect(await host.emitWithAck("command", { type: "remove-bot", targetId: guestId })).toMatchObject({ ok: false });

  const added = nextView(host);
  expect(await host.emitWithAck("command", { type: "add-bot" })).toMatchObject({ ok: true });
  const bot = (await added).players.find((player) => player.isBot)!;
  expect(bot).toMatchObject({ nickname: "Бот 2", connected: true });
  const removed = nextView(host);
  expect(await host.emitWithAck("command", { type: "remove-bot", targetId: bot.id })).toMatchObject({ ok: true });
  expect((await removed).players.some((player) => player.id === bot.id)).toBe(false);

  await host.emitWithAck("command", { type: "add-bot" });
  await host.emitWithAck("command", { type: "add-bot" });
  expect(await host.emitWithAck("command", { type: "add-bot" })).toMatchObject({ ok: false });
  const started = nextView(host, "reveal-round");
  expect(await host.emitWithAck("command", { type: "start" })).toMatchObject({ ok: true });
  const hostView = await started;
  const botView = hostView.players.find((player) => player.isBot)!;
  expect(botView.cards.filter((card) => card.value)).toHaveLength(4);
  expect(await guest.emitWithAck("preview", { playerId: botView.id })).toMatchObject({ ok: false });
  expect(await host.emitWithAck("preview", { playerId: guestId })).toMatchObject({ ok: false });

  const asBot = nextView(host, "reveal-round");
  expect(await host.emitWithAck("preview", { playerId: botView.id })).toMatchObject({ ok: true });
  const botPerspective = await asBot;
  expect(botPerspective.preview).toBe("bot");
  expect(botPerspective.self.id).toBe(botView.id);
  expect(botPerspective.self.cards.every((card) => !!card.value)).toBe(true);
  expect(botPerspective.players.find((player) => player.id === hostId)?.cards.every((card) => !card.value)).toBe(true);
  expect(botPerspective.players.find((player) => player.isBot && player.id !== botView.id)?.cards
    .filter((card) => card.value)).toHaveLength(4);
  expect(botPerspective.game?.revealProgress).toEqual({ revealed: 8, required: 16 });
  expect(botPerspective.players.filter((player) => player.progress).map((player) => player.id)).toEqual([botView.id]);
  expect(botPerspective.players.find((player) => player.id === botView.id)?.progress).toEqual({ revealed: 4, required: 4 });
  expect(await host.emitWithAck("command", { type: "reveal", round: 1, kind: "health" })).toMatchObject({ ok: false });

  const asSelf = nextView(host, "reveal-round");
  expect(await host.emitWithAck("preview", { playerId: hostId })).toMatchObject({ ok: true });
  expect(await asSelf).toMatchObject({ preview: "self", self: { id: hostId } });
  expect(await host.emitWithAck("command", { type: "reveal", round: 1, kind: "health" })).toMatchObject({ ok: true });
  expect(await host.emitWithAck("command", { type: "open-voting", round: 1, ballotId: 0 })).toMatchObject({ ok: false });

  const asHost = nextView(host, "reveal-round");
  expect(await host.emitWithAck("preview", { playerId: null })).toMatchObject({ ok: true });
  expect((await asHost).preview).toBeUndefined();
  const voting = nextView(host, "voting");
  expect(await host.emitWithAck("command", { type: "open-voting", round: 1, ballotId: 0 })).toMatchObject({ ok: true });
  expect((await voting).game).toMatchObject({ voted: 2, eligibleVoters: 4 });
});
