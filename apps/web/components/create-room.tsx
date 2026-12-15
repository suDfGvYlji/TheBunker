"use client";

import { cardKinds, createRoomSchema, maxCustomScenarioLength, maxPlayersLimit, minPlayers, type Reply, type Session } from "@bunker/shared";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { saveSession } from "../lib/session";
import { normalizeCustomScenario, validateCustomScenario } from "../lib/custom-scenario";
import { Shell } from "./shell";
import { bunkerDraft, BunkerFields, parseBunker } from "./bunker-settings";

export function CreateRoom() {
  const router = useRouter();
  const submitting = useRef(false);
  const [maxPlayers, setMaxPlayers] = useState("16");
  const [bunker, setBunker] = useState(() => bunkerDraft());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const fields = new FormData(event.currentTarget);
    const reveals = fields.get("revealsPerRound");
    const seats = fields.get("seats");
    const customScenarioText = fields.get("customScenario");
    const customScenario = typeof customScenarioText === "string" ? normalizeCustomScenario(customScenarioText) : "";
    const scenarioError = typeof customScenarioText === "string" ? validateCustomScenario(customScenarioText) : "";
    if (scenarioError) {
      setError(scenarioError);
      return;
    }
    const customBunker = parseBunker(bunker);
    if (!customBunker.success) {
      setError(customBunker.message);
      return;
    }
    const parsed = createRoomSchema.safeParse({
      nickname: fields.get("nickname"),
      hostPlays: fields.get("hostPlays") === "on",
      debugMode: fields.get("debugMode") === "on",
      maxPlayers: Number(fields.get("maxPlayers")),
      bunkerSeats: seats ? Number(seats) : undefined,
      revealsPerRound: reveals ? Number(reveals) : undefined,
      customScenario,
      customBunker: customBunker.data,
    });

    if (!parsed.success) {
      setError("Проверьте ник и настройки. Мест в бункере должно быть меньше, чем игроков в комнате.");
      return;
    }

    submitting.current = true;
    setBusy(true);
    setError("");

    try {
      const response = await fetch(`${window.location.origin}/api/rooms`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
        signal: AbortSignal.timeout(8000),
      });
      const reply = (await response.json()) as Reply<Session>;
      if (!reply.ok) {
        setError(reply.error);
        return;
      }
      saveSession(reply.data);
      router.push(`/room/${reply.data.code}`);
    } catch {
      setError("Не удалось связаться с игровым сервером. Попробуйте ещё раз.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <Shell>
      <div className="narrow">
        <h1 className="page-title">Создать комнату</h1>
        <p className="lead">После создания отправьте друзьям код или ссылку на комнату.</p>
        <form className="panel form-panel" onSubmit={submit}>
          <label className="field">
            Ваш ник
            <input name="nickname" autoComplete="nickname" placeholder="Например, Сова" required maxLength={24} />
          </label>
          <label className="check">
            <input name="hostPlays" type="checkbox" defaultChecked />
            Участвовать в игре как персонаж
          </label>
          <label className="check">
            <input name="debugMode" type="checkbox" aria-describedby="debug-hint" />
            Режим отладки
          </label>
          <p className="muted hint" id="debug-hint">Можно сыграть в одиночку, добавить ботов в лобби и переключать вид игрока.</p>
          <div className="form-grid">
            <label className="field">
              Лимит игроков
              <input name="maxPlayers" type="number" min={minPlayers} max={maxPlayersLimit} value={maxPlayers} onChange={(event) => setMaxPlayers(event.target.value)} required />
            </label>
            <label className="field">
              Мест в бункере
              <input name="seats" type="number" min={1} max={Number(maxPlayers) - 1} placeholder="Половина игроков" />
            </label>
          </div>
          <p className="muted hint">Если оставить количество мест пустым, сервер рассчитает его при старте игры.</p>
          <label className="field">
            Карт для раскрытия за раунд
            <input name="revealsPerRound" type="number" min={1} max={cardKinds.length} placeholder="Автоматически" aria-describedby="reveals-hint" />
          </label>
          <p className="muted hint" id="reveals-hint">
            Общий лимит карт на всех игроков за раунд, который делится между живыми игроками. Оставьте поле пустым, чтобы игра каждый раунд оставляла каждому живому игроку одну закрытую карту, а остальные делила на число оставшихся исключений и округляла вверх.
          </p>
          <label className="field">
            Свой сценарий апокалипсиса
            <textarea
              name="customScenario"
              rows={6}
              aria-describedby="custom-scenario-hint"
              placeholder={"Солнечная вспышка уничтожила энергосети.\nСвязь и транспорт перестали работать…"}
            />
          </label>
          <p className="muted hint" id="custom-scenario-hint">
            Необязательно. До {maxCustomScenarioLength} символов; переносы строк сохранятся. Пустое поле включает встроенный сценарий.
          </p>
          <BunkerFields value={bunker} onChange={setBunker} disabled={busy} />
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" className="button primary" disabled={busy}>
            {busy ? "Создаём комнату…" : "Создать комнату"}
          </button>
        </form>
      </div>
    </Shell>
  );
}
