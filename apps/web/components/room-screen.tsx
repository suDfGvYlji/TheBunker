"use client";

import { minimumPlayers, themes, type Command, type PlayerView, type PublicPlayer, type ThemeId } from "@bunker/shared";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useGame } from "../lib/use-game";
import { themeNames } from "../lib/themes";
import { GameBoard } from "./game-board";
import { Shell } from "./shell";

export function RoomScreen({ code }: { code: string }) {
  const { view, status, busy, error, reconnect, join, send } = useGame(code);
  const joining = status === "ready" && !view;
  const waiting = status === "connecting" || status === "resuming";
  const offline = status === "offline" || status === "replaced";

  function joinRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nickname = new FormData(event.currentTarget).get("nickname");
    if (typeof nickname === "string") void join(nickname.trim());
  }

  return (
    <Shell theme={view?.settings.theme}>
      {offline && (
        <div className="notice" role="status">
          <span>{status === "offline" ? "Связь с игровым сервером прервана." : "Комната открыта в другом сеансе."}</span>
          <button type="button" className="button secondary small" onClick={reconnect}>Подключиться</button>
        </div>
      )}
      {waiting && <div className="notice" role="status">{status === "resuming" ? "Восстанавливаем ваш сеанс…" : "Подключаемся к игровому серверу…"}</div>}
      {error && <p className="error error-banner" role="alert">{error}</p>}
      {view ? (
        <RoomBody view={view} send={send} disabled={busy || status !== "ready"} />
      ) : (
        <div className="narrow">
          <p className="eyebrow">Комната {code}</p>
          <h1 className="page-title">Войти в комнату</h1>
          <form className="panel form-panel" onSubmit={joinRoom}>
            <label className="field">
              Ваш ник
              <input name="nickname" autoComplete="nickname" placeholder="Например, Сова" required maxLength={24} disabled={!joining || busy} />
            </label>
            <button type="submit" className="button primary" disabled={!joining || busy}>
              {busy ? "Входим…" : "Войти в комнату"}
            </button>
          </form>
        </div>
      )}
    </Shell>
  );
}

type Send = (command: Command) => void;

function RoomBody({ view, send, disabled }: { view: PlayerView; send: Send; disabled: boolean }) {
  const isHost = view.self.id === view.hostId;
  const self = view.players.find((player) => player.id === view.self.id);
  const inLobby = view.phase === "lobby";
  const required = minimumPlayers(view.settings.debugMode);
  const canStart = view.players.filter((player) => player.participates && player.connected).length >= required;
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
      <header className="room-header">
        <div>
          <p className="eyebrow">Комната {view.code}</p>
          <h1 className="page-title">{inLobby ? "Лобби" : "Бункер"}</h1>
        </div>
        <CopyInvite />
      </header>
      <GameOwnership disabled={disabled} send={send} view={view} self={self} />
      {inLobby ? (
        <div className="lobby-grid">
          <section className="panel roster" aria-labelledby="players-title">
            <div className="section-heading">
              <h2 id="players-title">Игроки</h2>
              <span className="count">{view.players.filter((player) => player.participates).length} / {view.settings.maxPlayers}</span>
            </div>
            <ul className="roster-list">
              {view.players.map((player) => <RosterRow key={player.id} player={player} view={view} />)}
            </ul>
          </section>
          <aside className="panel form-panel">
            <h2>Настройки игры</h2>
            <dl className="room-settings">
              <div><dt>Мест в бункере</dt><dd>{view.settings.bunkerSeats ?? "Половина игроков"}</dd></div>
              <div><dt>Карт за раунд</dt><dd>{view.settings.revealsPerRound}</dd></div>
              <div><dt>Тема</dt><dd>{themeNames[view.settings.theme]}</dd></div>
              {view.settings.debugMode && <div><dt>Режим отладки</dt><dd>Включён</dd></div>}
            </dl>
            {startButton ?? <p className="muted">Ведущий начнёт игру, когда все соберутся.</p>}
          </aside>
        </div>
      ) : (
        <GameBoard view={view} disabled={disabled} send={send} startButton={startButton} />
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
        <label className="inline-field">
          Тема комнаты
          <select
            value={view.settings.theme}
            disabled={disabled}
            onChange={(event) => send({ type: "theme", theme: event.target.value as ThemeId })}
          >
            {themes.map((id) => <option value={id} key={id}>{themeNames[id]}</option>)}
          </select>
        </label>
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

function RosterRow({ player, view }: { player: PublicPlayer; view: PlayerView }) {
  return (
    <li className="roster-row">
      <span className={player.connected ? "presence online" : "presence"} aria-label={player.connected ? "В сети" : "Не в сети"} role="img" />
      <strong>{player.nickname}{player.id === view.self.id && <span className="muted"> (вы)</span>}</strong>
      <span className="roster-role muted">
        {player.id === view.hostId && (player.participates ? "Ведущий и игрок" : "Ведущий")}
        {player.id !== view.hostId && !player.participates && "Наблюдатель"}
      </span>
    </li>
  );
}
