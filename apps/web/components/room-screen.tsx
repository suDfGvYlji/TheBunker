"use client";

import { maxCustomScenarioLength, minimumPlayers, type Command, type PlayerView, type PublicPlayer } from "@bunker/shared";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useGame } from "../lib/use-game";
import { normalizeCustomScenario, validateCustomScenario } from "../lib/custom-scenario";
import { EventPopups } from "./event-popups";
import { BunkerEditor } from "./bunker-settings";
import { GameBoard } from "./game-board";
import { RulesReminder } from "./rules-reminder";
import { Shell } from "./shell";

export function RoomScreen({ code }: { code: string }) {
  const { view, status, busy, error, reconnect, join, send, preview } = useGame(code);
  const missing = status === "room-missing";
  const notices: Partial<Record<typeof status, string>> = {
    connecting: "Подключаемся к игровому серверу…",
    checking: "Проверяем, существует ли комната…",
    resuming: "Восстанавливаем ваш сеанс…",
  };
  const waiting = notices[status];
  const offline = status === "offline" || status === "replaced";

  function joinRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nickname = new FormData(event.currentTarget).get("nickname");
    if (typeof nickname === "string") void join(nickname.trim());
  }

  return (
    <Shell rulesControl={<RulesReminder />}>
      {offline && (
        <div className="notice" role="status">
          <span>{status === "offline" ? "Связь с игровым сервером прервана." : "Комната открыта в другом сеансе."}</span>
          <button type="button" className="button secondary small" onClick={reconnect}>Подключиться</button>
        </div>
      )}
      {waiting && <div className="notice" role="status">{waiting}</div>}
      {error && !missing && <p className="error error-banner" role="alert">{error}</p>}
      {missing && (
        <div className="narrow panel form-panel">
          <h1 role="alert">{error}</h1>
          <p className="muted">Проверьте ссылку или введите код на главной.</p>
          <Link className="button secondary" href="/">На главную</Link>
        </div>
      )}
      {view ? (
        <RoomBody view={view} send={send} preview={preview} disabled={busy || status !== "ready"} />
      ) : status === "ready" && (
        <div className="narrow">
          <p className="eyebrow">Комната {code}</p>
          <h1 className="page-title">Войти в комнату</h1>
          <form className="panel form-panel" onSubmit={joinRoom}>
            <label className="field">
              Ваш ник
              <input name="nickname" autoComplete="nickname" placeholder="Например, Сова" required maxLength={24} disabled={busy} />
            </label>
            <button type="submit" className="button primary" disabled={busy}>
              {busy ? "Входим…" : "Войти в комнату"}
            </button>
          </form>
        </div>
      )}
    </Shell>
  );
}

type Send = (command: Command) => void;
type SetPreview = (playerId: string | null) => void;

function RoomBody({ view, send, preview, disabled }: { view: PlayerView; send: Send; preview: SetPreview; disabled: boolean }) {
  const isHost = view.self.id === view.hostId && !view.preview;
  const self = view.players.find((player) => player.id === view.self.id);
  const inLobby = view.phase === "lobby";
  const participants = view.players.filter((player) => player.participates);
  const required = minimumPlayers(view.settings.debugMode);
  const canStart = participants.filter((player) => player.connected).length >= required;
  const canManageBots = view.settings.debugMode && isHost && inLobby;
  const canPreview = view.settings.debugMode && (isHost || view.preview !== undefined);
  const canEditScenario = isHost && (inLobby || view.phase === "finished") && view.customScenario !== undefined;
  const startHint = view.settings.debugMode
    ? "Нужен хотя бы один подключённый игрок с персонажем."
    : `Нужно не менее ${required} подключённых игроков.`;
  const startButton = isHost && (
    <div className="stack-sm">
      <button className="button primary" type="button" disabled={disabled || !canStart} onClick={() => send({ type: "start" })}>
        {inLobby ? "Начать игру" : "Начать новую игру"}
      </button>
      {!canStart && <p className="muted hint">{startHint}</p>}
    </div>
  );

  return (
    <div className="room-layout">
      <EventPopups events={view.events} />
      <header className="room-header">
        <div>
          <p className="eyebrow">Комната {view.code}</p>
          <h1 className="page-title">{inLobby ? "Лобби" : "Бункер"}</h1>
        </div>
        <CopyInvite />
      </header>
      {!view.preview && <GameOwnership disabled={disabled} send={send} view={view} self={self} />}
      {canPreview && <PlayerPerspective view={view} select={preview} disabled={disabled} />}
      {canEditScenario && (
        <CustomScenarioEditor
          key={`${view.code}-${inLobby ? "lobby" : "finished"}`}
          scenario={view.customScenario ?? ""}
          disabled={disabled}
          send={send}
        />
      )}
      {isHost && view.customBunker && (
        <BunkerEditor key={view.code} bunker={view.customBunker} disabled={disabled} send={send} />
      )}
      {inLobby ? (
        <div className="lobby-grid">
          <section className="panel roster" aria-labelledby="players-title">
            <div className="section-heading">
              <h2 id="players-title">Игроки</h2>
              <span className="count">{participants.length} / {view.settings.maxPlayers}</span>
            </div>
            <ul className="roster-list">
              {view.players.map((player) => (
                <RosterRow
                  key={player.id}
                  player={player}
                  view={view}
                  disabled={disabled}
                  remove={canManageBots && player.isBot ? () => send({ type: "remove-bot", targetId: player.id }) : undefined}
                />
              ))}
            </ul>
            {canManageBots && (
              <button className="button secondary small justify-self-start" type="button" disabled={disabled || participants.length >= view.settings.maxPlayers} onClick={() => send({ type: "add-bot" })}>
                Добавить бота
              </button>
            )}
          </section>
          <aside className="panel form-panel">
            <h2>Настройки игры</h2>
            <dl className="room-settings">
              <div><dt>Мест в бункере</dt><dd>{view.settings.bunkerSeats ?? "Половина игроков"}</dd></div>
              <div><dt>Карт за раунд</dt><dd>{view.settings.revealsPerRound ?? "Автоматически"}</dd></div>
              {view.settings.debugMode && <div><dt>Режим отладки</dt><dd>Включён</dd></div>}
            </dl>
            {startButton ?? <p className="muted">Ведущий начнёт игру, когда все соберутся.</p>}
          </aside>
        </div>
      ) : (
        <GameBoard key={view.self.id} view={view} disabled={disabled || view.preview === "bot"} send={send} startButton={startButton} />
      )}
      <section className="panel form-panel ny-game-card ny-game-log" aria-labelledby="log-title">
        <div className="section-heading">
          <h2 id="log-title">Журнал действий</h2>
          <span className="count">Событий {view.events.at(-1)?.id ?? 0}</span>
        </div>
        {view.events[0]?.id > 1 && <p className="muted hint">Показаны последние {view.events.length} событий.</p>}
        <ol className="log-list" tabIndex={0} aria-label="Сначала новые события">
          {[...view.events].reverse().map((entry) => (
            <li key={entry.id}>
              <span className="ny-log-kind">{entry.category}</span>
              <span>
                {entry.round && <span className="muted">Раунд {entry.round} · </span>}
                {entry.message}
              </span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function CustomScenarioEditor({ scenario, disabled, send }: { scenario: string; disabled: boolean; send: Send }) {
  const [value, setValue] = useState(scenario);
  const savedValue = scenario;
  const validationError = validateCustomScenario(value);
  const normalizedValue = normalizeCustomScenario(value);
  const changed = normalizedValue !== savedValue;

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (validationError || !changed) return;
    send({ type: "set-custom-scenario", customScenario: normalizedValue });
  }

  return (
    <form className="panel form-panel custom-scenario" onSubmit={save}>
      <div className="section-heading">
        <div>
          <p className="eyebrow">Настройки ведущего</p>
          <h2>Сценарий апокалипсиса</h2>
        </div>
      </div>
      <label className="field">
        Свой сценарий
        <textarea
          value={value}
          rows={6}
          disabled={disabled}
          aria-invalid={Boolean(validationError)}
          aria-describedby="room-custom-scenario-hint"
          placeholder="Оставьте поле пустым, чтобы использовать встроенный сценарий."
          onChange={(event) => setValue(event.target.value)}
        />
      </label>
      <p className={validationError ? "error hint" : "muted hint"} id="room-custom-scenario-hint" role={validationError ? "alert" : undefined}>
        {validationError || (changed
          ? "Есть несохранённые изменения. Сохраните их перед запуском, чтобы игра использовала новый сценарий."
          : `Сохранено. До ${maxCustomScenarioLength} символов; переносы строк сохранятся. Пустое поле включает встроенный сценарий.`)}
      </p>
      <button className="button secondary small" type="submit" disabled={disabled || Boolean(validationError) || !changed}>
        Сохранить сценарий
      </button>
    </form>
  );
}

function PlayerPerspective({ view, select, disabled }: { view: PlayerView; select: SetPreview; disabled: boolean }) {
  const hostPlays = view.players.some((player) => player.id === view.hostId && player.participates);
  const bots = view.players.filter((player) => player.isBot);
  if (!view.preview && !hostPlays && bots.length === 0) return null;

  return (
    <div className="management">
      <label className="inline-field">
        Вид игрока
        <select value={view.preview ? view.self.id : ""} onChange={(event) => select(event.target.value || null)} disabled={disabled}>
          <option value="">Ведущий</option>
          {hostPlays && <option value={view.hostId}>Свой персонаж</option>}
          {bots.map((bot) => <option key={bot.id} value={bot.id}>{bot.nickname}</option>)}
        </select>
      </label>
      {view.preview && (
        <div className="inline-field">
          {view.preview === "bot" && <span className="muted">Только просмотр</span>}
          <button className="button secondary small" type="button" disabled={disabled} onClick={() => select(null)}>Вернуться к виду ведущего</button>
        </div>
      )}
    </div>
  );
}

function CopyInvite() {
  const fallback = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const [link, setLink] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setLink("");
    } catch {
      setCopied(false);
      setLink(window.location.href);
    }
  }

  useEffect(() => {
    if (link) {
      fallback.current?.focus();
      fallback.current?.select();
    }
  }, [link]);

  return (
    <div className="invite">
      <button type="button" className="button secondary small" onClick={copy}>
        {copied ? "Ссылка скопирована" : "Скопировать ссылку"}
      </button>
      {link && <label className="field muted hint">Скопируйте ссылку вручную<input readOnly value={link} ref={fallback} /></label>}
    </div>
  );
}

function GameOwnership({ view, self, disabled, send }: { view: PlayerView; self?: PublicPlayer; disabled: boolean; send: Send }) {
  const [now, setNow] = useState<number>();
  const transferAt = view.hostTransferAt;

  useEffect(() => {
    if (transferAt === undefined) return;
    function tick() {
      const current = Date.now();
      setNow(current);
      if (transferAt !== undefined && current >= transferAt) window.clearInterval(timer);
    }
    const timer = window.setInterval(tick, 1000);
    tick();
    return () => window.clearInterval(timer);
  }, [transferAt]);

  if (view.hostId === view.self.id) {
    return (
      <div className="management">
        <span className="muted">Вы ведущий</span>
      </div>
    );
  }

  if (transferAt === undefined || !self?.participates) return null;
  const wait = now === undefined ? undefined : Math.max(0, Math.ceil((transferAt - now) / 1000));
  return (
    <div className="management">
      <span className="muted">
        {wait === undefined ? "Ведущий отключился." : wait > 0 ? `Ведущий может вернуться в течение ${wait} с.` : "Ведущий отключился. Можно принять его права."}
      </span>
      <button className="button secondary small" type="button" disabled={disabled || wait !== 0} onClick={() => send({ type: "claim-host" })}>
        Стать ведущим
      </button>
    </div>
  );
}

function RosterRow({ player, view, remove, disabled }: { player: PublicPlayer; view: PlayerView; remove?: () => void; disabled: boolean }) {
  return (
    <li className="roster-row">
      <span className={player.connected ? "presence online" : "presence"} aria-label={player.connected ? "В сети" : "Не в сети"} role="img" />
      <strong>{player.nickname}{player.id === view.self.id && <span className="muted"> (вы)</span>}</strong>
      <span className="roster-role muted">
        {player.isBot && "Бот"}
        {player.id === view.hostId && (player.participates ? "Ведущий и игрок" : "Ведущий")}
        {player.id !== view.hostId && !player.participates && "Наблюдатель"}
      </span>
      {remove && (
        <button className="button secondary small" type="button" disabled={disabled} onClick={remove} aria-label={`Удалить ${player.nickname}`}>Удалить</button>
      )}
    </li>
  );
}
