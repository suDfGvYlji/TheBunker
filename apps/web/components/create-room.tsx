"use client";

import { cardKinds, createRoomSchema, defaultTheme, maxPlayersLimit, minPlayers, themes, type Reply, type Session, type ThemeId } from "@bunker/shared";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { saveSession, serverUrl } from "../lib/session";
import { themeNames } from "../lib/themes";
import { Shell } from "./shell";

export function CreateRoom() {
  const router = useRouter();
  const submitting = useRef(false);
  const [theme, setTheme] = useState<ThemeId>(defaultTheme);
  const [maxPlayers, setMaxPlayers] = useState("16");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const fields = new FormData(event.currentTarget);
    const seats = fields.get("seats");
    const parsed = createRoomSchema.safeParse({
      nickname: fields.get("nickname"),
      hostPlays: fields.get("hostPlays") === "on",
      debugMode: fields.get("debugMode") === "on",
      maxPlayers: Number(fields.get("maxPlayers")),
      bunkerSeats: seats ? Number(seats) : undefined,
      revealsPerRound: Number(fields.get("revealsPerRound")),
      theme,
    });

    if (!parsed.success) {
      setError("Проверьте ник и настройки. Мест в бункере должно быть меньше, чем игроков в комнате.");
      return;
    }

    submitting.current = true;
    setBusy(true);
    setError("");

    try {
      const response = await fetch(`${serverUrl}/rooms`, {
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
    <Shell theme={theme}>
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
            <input name="revealsPerRound" type="number" min={1} max={cardKinds.length} defaultValue={1} required />
          </label>
          <label className="field">
            Тема комнаты
            <select value={theme} onChange={(event) => setTheme(event.target.value as ThemeId)}>
              {themes.map((id) => <option value={id} key={id}>{themeNames[id]}</option>)}
            </select>
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" className="button primary" disabled={busy}>
            {busy ? "Создаём комнату…" : "Создать комнату"}
          </button>
        </form>
      </div>
    </Shell>
  );
}
