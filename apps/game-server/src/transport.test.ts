import { once } from "node:events";
import type { AddressInfo } from "node:net";
import type { ClientToServerEvents, PlayerView, Reply, ServerToClientEvents, Session } from "@bunker/shared";
import pino from "pino";
import { io, type Socket } from "socket.io-client";
import { afterAll, beforeAll, expect, it } from "vitest";
import { loadConfig } from "./config";
import { loadContent } from "./content";
import { createGameServer } from "./transport";

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

const clients: Client[] = [];
let service: ReturnType<typeof createGameServer>;
let address: string;

beforeAll(async () => {
  service = createGameServer(loadConfig({}), loadContent(), pino({ enabled: false }));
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
    headers: { Origin: "http://localhost:3000", "Content-Type": "application/json" },
    body: JSON.stringify({ nickname: "Оператор", bunkerSeats: 16 }),
  });
  expect(invalid.status).toBe(400);
  expect(invalid.headers.get("access-control-allow-origin")).toBe("http://localhost:3000");
});

it("рассылает персональные состояния, восстанавливает токен и отзывает старый сокет", async () => {
  const response = await fetch(`${address}/rooms`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nickname: "Оператор" }),
  });
  expect(response.status).toBe(201);
  const created: Reply<Session> = await response.json();
  if (!created.ok) throw new Error(created.error);
  const session = created.data;

  const host = await connect();
  const lobby = nextView(host);
  expect(await host.timeout(1000).emitWithAck("resume", session)).toMatchObject({ ok: true });
  const hostId = (await lobby).self.id;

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
    await joined;
    guests.push(guest);
  }

  const hostUpdate = nextView(host, "reveal-round");
  const guestUpdate = nextView(guests[0], "reveal-round");
  expect(await host.timeout(1000).emitWithAck("command", { type: "start" })).toMatchObject({ ok: true });
  const hostView = await hostUpdate;
  const guestView = await guestUpdate;
  expect(hostView.phase).toBe("reveal-round");
  expect(hostView.self.cards).toHaveLength(7);
  expect(guestView.players.find((player) => player.id === hostId)?.cards).toEqual(
    hostView.self.cards.map(({ kind }) => ({ kind, revealed: false })),
  );
  expect(JSON.stringify(guestView)).not.toContain(session.token);

  const replacement = await connect();
  const resumedView = nextView(replacement, "reveal-round");
  const revoked = new Promise<void>((resolve) => host.once("session-replaced", resolve));
  const disconnected = new Promise<void>((resolve) => host.once("disconnect", () => resolve()));
  expect(await replacement.timeout(1000).emitWithAck("resume", session)).toMatchObject({ ok: true });
  const resumed = await resumedView;
  expect(resumed.self).toEqual(hostView.self);
  await revoked;
  await disconnected;
  expect(host.connected).toBe(false);
});
