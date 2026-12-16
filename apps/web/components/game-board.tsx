"use client";

import { cardKinds, cardLabels, type Card, type CardKind, type Command, type Phase, type PlayerView, type PublicPlayer } from "@bunker/shared";
import { useLayoutEffect, useState, type FormEvent, type ReactNode } from "react";

type Game = NonNullable<PlayerView["game"]>;
type Send = (command: Command) => void;

const phaseNames: Record<Exclude<Phase, "lobby">, string> = {
  "reveal-round": "Раскрытие карт",
  voting: "Тайное голосование",
  revote: "Переголосование",
  elimination: "Итоги голосования",
  finished: "Игра завершена",
};

export function GameBoard({ view, disabled, send, startButton }: { view: PlayerView; disabled: boolean; send: Send; startButton: ReactNode }) {
  const { phase, game, self, players } = view;
  if (!game || phase === "lobby") return null;
  const me = players.find((player) => player.id === self.id);
  const isHost = view.hostId === self.id && !view.preview;
  const voting = phase === "voting" || phase === "revote";
  const revealing = phase === "reveal-round";
  const globalRevealLimitReached = game.revealProgress.revealed >= game.revealProgress.required;
  const personalRevealLimitReached = Boolean(me?.progress && me.progress.revealed >= me.progress.required);
  const revealLimitReached = globalRevealLimitReached || personalRevealLimitReached;
  const lastEliminated = game.eliminated.at(-1);
  const playerName = (id: string) => players.find((player) => player.id === id)?.nickname ?? "Игрок";
  const participants = players.filter((player) => player.participates);

  return (
    <div className="ny-game-board">
      <div className="ny-game-opening">
        <section className="panel scenario ny-game-card">
          <p className="eyebrow">Что произошло</p>
          <h2>{game.catastrophe}</h2>
          <div className="bunker-info">
            <h3>{game.bunker.title}</h3>
            <dl className="room-settings">
              <div><dt>Площадь</dt><dd>{game.bunker.area} м²</dd></div>
              <div><dt>Запасы</dt><dd>{game.bunker.supplies}</dd></div>
              <div><dt>Особенность</dt><dd>{game.bunker.feature}</dd></div>
            </dl>
          </div>
          <div className="stats">
            <span>Мест <strong>{game.seats}</strong></span>
            <span>Участников <strong>{players.filter((player) => player.participates && player.alive).length}</strong></span>
          </div>
        </section>

        <section className="panel phase-panel ny-game-card" aria-labelledby="phase-name">
          <p className="eyebrow">Раунд {game.round}</p>
          <h2 id="phase-name">{phaseNames[phase]}</h2>
          {revealing && (
            <>
              <p className="muted">
                {game.solo
                  ? "Одиночная отладочная партия. Ведущий может перейти к итогам после раскрытия карт."
                  : me?.alive
                    ? "Выберите в своей карточке, что о себе рассказать. Обсудите, кто пригодится в бункере."
                    : "Игроки раскрывают характеристики и обсуждают, кто пригодится в бункере."}
              </p>
              {revealLimitReached && (
                <p className="hint muted">
                  {personalRevealLimitReached
                    ? "Ваш лимит раскрытий в этом раунде исчерпан."
                    : "Лимит раскрытий за раунд исчерпан."}
                </p>
              )}
              {isHost && (game.solo ? (
                <button className="button primary" type="button" disabled={disabled} onClick={() => send({ type: "finish-solo", ballotId: game.ballotId })}>Завершить отладочную партию</button>
              ) : (
                <button className="button primary" type="button" disabled={disabled} onClick={() => send({ type: "open-voting", round: game.round, ballotId: game.ballotId })}>Открыть голосование</button>
              ))}
            </>
          )}
          {voting && (
            <VotingPanel view={view} game={game} disabled={disabled} send={send} canVote={Boolean(me?.participates && me.alive)} />
          )}
          {phase === "elimination" && (
            <>
              <p className="muted">{lastEliminated ? `Выбывает: ${playerName(lastEliminated)}.` : "Голосование завершено."}</p>
              {isHost && <button className="button primary" type="button" disabled={disabled} onClick={() => send({ type: "next-round", round: game.round })}>Следующий раунд</button>}
            </>
          )}
          {phase === "finished" && (
            <>
              <p className="muted">Места распределены. У каждого персонажа раскрыто 8 из 9 характеристик.</p>
              {startButton}
            </>
          )}
        </section>
      </div>

      {phase === "finished" ? <Results view={view} game={game} /> : (
        <>
          {me?.participates && (
            <section className="panel character-section ny-game-card" aria-labelledby="self-title">
              <div className="section-heading">
                <h2 id="self-title">Ваш персонаж</h2>
                {me.progress && (
                  <span className="count">Раскрыто за раунд {me.progress.revealed} / {me.progress.required}</span>
                )}
              </div>
              <CardList
                cards={self.cards}
                owner
                disabled={disabled || revealLimitReached}
                reveal={revealing && me.alive ? (kind) => send({ type: "reveal", kind, round: game.round }) : undefined}
              />
              {me.alive && self.action && (revealing || voting) && (
                <ActionPanel key={self.action.id} view={view} game={game} disabled={disabled} send={send} />
              )}
              {self.peeked && (
                <div className="private-result">
                  <h3>Видно только вам</h3>
                  <p>{playerName(self.peeked.playerId)} · {cardLabels[self.peeked.card.kind]}: {self.peeked.card.value}</p>
                </div>
              )}
            </section>
          )}
          <PlayerTable view={view} players={participants} seats={game.seats} />
        </>
      )}

      {phase !== "finished" && (
        <GameTimer game={game} isHost={isHost} disabled={disabled} send={send} />
      )}
    </div>
  );
}

function PlayerTable({ view, players, seats }: { view: PlayerView; players: PublicPlayer[]; seats: number }) {
  const ownCards = new Map(view.self.cards.map((card) => [card.kind, card]));

  return (
    <section className="panel ny-game-card ny-player-table-card" aria-labelledby="players-title">
      <div className="section-heading">
        <h2 id="players-title">Все игроки</h2>
        <span className="count">Мест {seats} · Игроков {players.length}</span>
      </div>
      <div className="ny-player-table-wrap" tabIndex={0} role="region" aria-label="Характеристики всех игроков">
        <table className="ny-player-table">
          <thead>
            <tr>
              <th scope="col">Игрок</th>
              {cardKinds.map((kind) => <th scope="col" key={kind}>{cardLabels[kind]}</th>)}
            </tr>
          </thead>
          <tbody>
            {players.map((player) => {
              const isSelf = player.id === view.self.id;
              const publicCards = new Map(player.cards.map((card) => [card.kind, card]));
              const status = [
                player.id === view.hostId ? "Ведущий" : undefined,
                player.isBot ? "Бот" : player.connected ? "В сети" : "Не в сети",
                !player.alive ? "Выбыл" : undefined,
              ].filter(Boolean).join(" · ");
              return (
                <tr className={isSelf ? "ny-player-self" : undefined} key={player.id}>
                  <th scope="row">
                    <span className="ny-player-name">{isSelf ? "Вы" : player.nickname}</span>
                    <span className="ny-player-meta">{status}</span>
                  </th>
                  {cardKinds.map((kind) => {
                    const card = isSelf ? ownCards.get(kind) : publicCards.get(kind);
                    const hiddenOwnCard = isSelf && card && !card.revealed;
                    return (
                      <td key={kind}>
                        {card?.value
                          ? <span className={hiddenOwnCard ? "ny-private-value" : undefined}>{card.value}</span>
                          : card ? <span className="ny-hidden-card">Скрыто</span> : null}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {view.self.cards.length > 0 && <p className="muted hint">Приглушённым курсивом показаны ваши нераскрытые карты. Их видите только вы.</p>}
    </section>
  );
}

function timerRemainingSeconds(timer: Game["timer"]): number {
  if (!timer) return 0;
  if ("paused" in timer) return Math.max(0, Math.ceil(timer.remainingMs / 1000));
  return Math.max(0, Math.ceil((timer.endsAt - timer.serverNow) / 1000));
}

function GameTimer({ game, isHost, disabled, send }: { game: Game; isHost: boolean; disabled: boolean; send: Send }) {
  const { timer, round } = game;
  const [duration, setDuration] = useState("60");
  const [remaining, setRemaining] = useState(() => timerRemainingSeconds(timer));
  const paused = Boolean(timer && "paused" in timer);

  useLayoutEffect(() => {
    if (!timer) {
      setRemaining(0);
      return;
    }
    if ("paused" in timer) {
      setRemaining(timerRemainingSeconds(timer));
      return;
    }
    // Measure elapsed time locally so a different device clock won't shift the countdown.
    const deadline = Date.now() + (timer.endsAt - timer.serverNow);
    let timeout: number;
    function tick() {
      window.clearTimeout(timeout);
      const ms = deadline - Date.now();
      setRemaining(Math.max(0, Math.ceil(ms / 1000)));
      if (ms > 0) timeout = window.setTimeout(tick, ms % 1000 || 1000);
    }
    tick();
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearTimeout(timeout);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [timer]);

  const expired = Boolean(timer && !paused && remaining <= 0);
  if ((!timer || expired) && !isHost) return null;
  const active = Boolean(timer && (paused || remaining > 0));
  const clock = [Math.floor(remaining / 60), remaining % 60].map((n) => String(n).padStart(2, "0")).join(":");
  return (
    <div className="game-timer game-timer-fixed">
      {timer && !expired && (
        <div className="game-timer-display">
          <span role="status">{paused ? "Пауза" : "Осталось"}</span>
          <strong role="timer" aria-label="Оставшееся время">{clock}</strong>
        </div>
      )}
      {isHost && (active ? (
        <div className="game-timer-actions">
          {[30, 60, 300].map((seconds) => (
            <button
              key={seconds}
              type="button"
              className="button secondary small game-timer-add"
              disabled={disabled}
              aria-label={`Добавить ${seconds === 30 ? "30 секунд" : seconds === 60 ? "1 минуту" : "5 минут"}`}
              title={`+${seconds < 60 ? `${seconds} с` : `${seconds / 60} мин`}`}
              onClick={() => send({ type: "add-timer", seconds, round })}
            >
              <IconAddTime />
              {seconds < 60 ? `+${seconds}с` : `+${seconds / 60}м`}
            </button>
          ))}
          <button
            type="button"
            className="button secondary small game-timer-icon"
            disabled={disabled}
            aria-label={paused ? "Продолжить таймер" : "Поставить таймер на паузу"}
            title={paused ? "Продолжить" : "Пауза"}
            onClick={() => send({ type: "pause-timer", round })}
          >
            {paused ? <IconPlay /> : <IconPause />}
          </button>
          <button
            type="button"
            className="button secondary small game-timer-icon"
            disabled={disabled}
            aria-label="Остановить таймер"
            title="Остановить"
            onClick={() => send({ type: "stop-timer", round })}
          >
            <IconStop />
          </button>
        </div>
      ) : (
        <form className="game-timer-controls game-timer-setup" onSubmit={(event) => {
          event.preventDefault();
          send({ type: "start-timer", seconds: Number(duration), round });
        }}>
          <label className="game-timer-field">Таймер, сек.
            <input type="number" min={1} max={3600} required disabled={disabled}
              value={duration} onChange={(event) => setDuration(event.target.value)} />
          </label>
          <div className="game-timer-presets" role="group" aria-label="Быстрый выбор времени">
            {[60, 300, 600].map((seconds) => (
              <button
                key={seconds}
                type="button"
                className="button secondary small game-timer-preset"
                aria-pressed={duration === String(seconds)}
                disabled={disabled}
                onClick={() => setDuration(String(seconds))}
              >
                <IconClock />
                {seconds / 60}м
              </button>
            ))}
          </div>
          <button type="submit" className="button secondary small game-timer-start" disabled={disabled}>
            <IconPlay /> Запустить таймер
          </button>
        </form>
      ))}
    </div>
  );
}

function IconAddTime() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" focusable="false">
      <circle cx="11" cy="13" r="7" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M11 9.5V13l2.6 1.8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M18 3v6M15 6h6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function IconClock() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" focusable="false">
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 8v4l3 2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconPause() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" focusable="false">
      <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" />
      <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" />
    </svg>
  );
}

function IconPlay() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" focusable="false">
      <path d="M8 5.5v13l11-6.5z" fill="currentColor" />
    </svg>
  );
}

function IconStop() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" focusable="false">
      <rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" />
    </svg>
  );
}

function VotingPanel({ view, game, disabled, send, canVote }: { view: PlayerView; game: Game; disabled: boolean; send: Send; canVote: boolean }) {
  const candidates = view.players.filter((player) => game.candidates.includes(player.id));
  const options = canVote ? candidates.filter((player) => player.id !== view.self.id) : [];
  const twoPlayers = candidates.length === 2 && view.players.filter((player) => player.participates && player.alive).length === 2;
  const botInFinalPair = twoPlayers && candidates.some((player) => player.isBot);
  return (
    <>
      <p className="muted">Проголосовали {game.voted} из {game.eligibleVoters}.</p>
      {twoPlayers && <p className="hint muted">{botInFinalPair
        ? "Чтобы избежать ничьей, в этой паре голосует один участник. Если в паре есть человек, голосует он. Ведущий затем подводит итог."
        : "Если оба проголосуют друг против друга, будет ничья. Ведущий может завершить голосование после первого голоса."}</p>}
      {options.length > 0 ? (
        <>
          <p className="hint muted">Выберите, кто выбывает. До подсчёта голос можно изменить.</p>
          <div className="vote-options">
            {options.map((player) => (
              <button
                type="button"
                key={player.id}
                className="button secondary small"
                aria-pressed={view.self.vote === player.id}
                disabled={disabled || view.self.vote === player.id}
                onClick={() => send({ type: "vote", targetId: player.id, ballotId: game.ballotId })}
              >
                {player.nickname}
                {view.self.vote === player.id && <span aria-label="Ваш голос">✓</span>}
              </button>
            ))}
          </div>
        </>
      ) : <p className="hint muted">Кандидаты: {candidates.map((player) => player.nickname).join(", ") || "пока нет"}.</p>}
      {view.hostId === view.self.id && !view.preview && (
        <button className="button primary" type="button" disabled={disabled} onClick={() => send({ type: "close-voting", ballotId: game.ballotId })}>Подсчитать голоса</button>
      )}
    </>
  );
}

function Results({ view, game }: { view: PlayerView; game: Game }) {
  const survivors = view.players.filter((player) => player.participates && player.alive);
  const eliminated = game.eliminated
    .map((id) => view.players.find((player) => player.id === id))
    .filter((player): player is PublicPlayer => Boolean(player));
  return (
    <>
      <section className="stack" aria-labelledby="survivors">
        <h2 id="survivors">Попали в бункер</h2>
        <div className="character-grid">
          {survivors.map((player) => <PlayerCard key={player.id} player={player} />)}
        </div>
      </section>
      {eliminated.length > 0 && (
        <section className="stack" aria-labelledby="eliminated">
          <h2 id="eliminated">Выбыли по порядку</h2>
          <ol className="character-grid result-order">
            {eliminated.map((player) => <li key={player.id}><PlayerCard player={player} /></li>)}
          </ol>
        </section>
      )}
    </>
  );
}

function PlayerCard({ player }: { player: PublicPlayer }) {
  return (
    <article className="panel player-card">
      <div className="section-heading">
        <h3>{player.nickname}</h3>
        {player.isBot
          ? <span className="muted hint">Бот</span>
          : <span className={player.connected ? "presence online" : "presence"} aria-label={player.connected ? "В сети" : "Не в сети"} role="img" />}
      </div>
      {!player.alive && <p className="muted hint">Выбыл</p>}
      <CardList cards={player.cards} />
    </article>
  );
}

function CardList({ cards, owner, reveal, disabled }: { cards: Array<Omit<Card, "value"> & { value?: string }>; owner?: boolean; reveal?: (kind: CardKind) => void; disabled?: boolean }) {
  return (
    <dl className={owner ? "card-list self-cards" : "card-list"}>
      {cards.map((card) => (
        <div className={card.revealed ? "stat-card revealed" : "stat-card"} key={card.kind}>
          <dt>{cardLabels[card.kind]}</dt>
          <dd className={card.value === undefined ? "muted" : undefined}>{card.value ?? "Закрыта"}</dd>
          {owner && <dd className="card-access">
            {card.revealed ? <span className="hint reveal-mark">Видно всем</span>
              : reveal ? (
                <button className="button secondary small" type="button" disabled={disabled} onClick={() => reveal(card.kind)} aria-label={`Раскрыть: ${cardLabels[card.kind]}`}>Раскрыть</button>
              ) : <span className="muted hint">Видно вам</span>}
          </dd>}
        </div>
      ))}
    </dl>
  );
}

function ActionPanel({ view, game, disabled, send }: { view: PlayerView; game: Game; disabled: boolean; send: Send }) {
  const [targetId, setTargetId] = useState("");
  const [kind, setKind] = useState<CardKind>();
  const action = view.self.action;
  if (!action) return null;
  const exchange = action.id === "exchange";
  const copy = action.id === "copy";
  const redraw = action.id === "redraw";
  const shuffle = action.id === "shuffle";
  const disarm = action.id === "disarm";
  const protect = action.id === "protect";
  const targeting = exchange || copy || disarm || protect || action.id === "force-reveal" || action.id === "peek";
  const selectsKind = exchange || copy || redraw || shuffle;
  const ownHiddenKinds = view.self.cards.filter((card) => !card.revealed).map((card) => card.kind);
  const selectableOwnKinds = ownHiddenKinds.filter((hiddenKind) => hiddenKind !== "bio");
  const livingOthers = view.players.filter((player) => (
    player.id !== view.self.id && player.participates && player.alive
  ));
  const targets = livingOthers.filter((player) => {
    if (disarm || protect) return true;
    if (exchange || copy) {
      const sourceKinds = copy ? selectableOwnKinds : ownHiddenKinds;
      return player.cards.some((card) => !card.revealed && sourceKinds.includes(card.kind));
    }
    return player.cards.some((card) => !card.revealed);
  });
  const target = targets.find((player) => player.id === targetId);
  const kinds = exchange || copy
    ? (copy ? selectableOwnKinds : ownHiddenKinds).filter(
      (availableKind) => target?.cards.some((card) => card.kind === availableKind && !card.revealed),
    )
    : shuffle
      ? selectableOwnKinds.filter((availableKind) => view.players.filter(
        (player) => player.participates && player.alive
          && player.cards.some((card) => card.kind === availableKind && !card.revealed),
      ).length > 1)
      : redraw ? selectableOwnKinds : [];
  const validKind = kind && kinds.includes(kind);
  const waitingForVote = action.id === "cancel-vote" && view.phase === "reveal-round";
  const immunityUnavailable = (action.id === "immunity" || protect) && view.phase === "revote";
  const forceRevealUnavailable = action.id === "force-reveal"
    && game.revealProgress.revealed >= game.revealProgress.required;
  const alreadyHealthy = action.id === "cure"
    && view.self.cards.find((card) => card.kind === "health")?.value === "Идеально здоров";
  const unavailable = waitingForVote || immunityUnavailable || forceRevealUnavailable || alreadyHealthy;

  function play(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || (targeting && !target) || (selectsKind && !validKind) || unavailable) return;
    send({
      type: "action",
      actionId: action.id,
      round: game.round,
      ballotId: game.ballotId,
      ...(targeting && target ? { targetId: target.id } : {}),
      ...(selectsKind && validKind ? { kind } : {}),
    });
  }

  return (
    <form className="action-card" onSubmit={play}>
      <div className="stack-sm">
        <p className="eyebrow">Одноразовое действие</p>
        <h3>{action.title}</h3>
        <p className="muted">{action.description}</p>
      </div>
      {targeting && targets.length === 0 && <p className="hint muted">Нет подходящих игроков для этого действия.</p>}
      {targeting && targets.length > 0 && (
        <label className="field">
          Выберите игрока
          <select
            value={target?.id ?? ""}
            onChange={(event) => {
              setTargetId(event.target.value);
              setKind(undefined);
            }}
            disabled={disabled}
          >
            <option value="">Игрок</option>
            {targets.map((player) => <option value={player.id} key={player.id}>{player.nickname}</option>)}
          </select>
        </label>
      )}
      {selectsKind && (!targeting || target) && (
        <label className="field">
          Выберите характеристику
          <select
            value={validKind ? kind : ""}
            onChange={(event) => setKind(kinds.find((availableKind) => availableKind === event.target.value))}
            disabled={disabled}
          >
            <option value="">Характеристика</option>
            {kinds.map((availableKind) => <option value={availableKind} key={availableKind}>{cardLabels[availableKind]}</option>)}
          </select>
        </label>
      )}
      {waitingForVote && <p className="hint muted">Карту можно использовать во время голосования.</p>}
      {immunityUnavailable && <p className="hint muted">Карту нельзя применить во время переголосования.</p>}
      {forceRevealUnavailable && <p className="hint muted">Лимит раскрытий за раунд исчерпан.</p>}
      {alreadyHealthy && <p className="hint muted">Персонаж уже идеально здоров.</p>}
      {selectsKind && (!targeting || target) && kinds.length === 0 && <p className="hint muted">Нет подходящих скрытых характеристик.</p>}
      <button className="button secondary small" type="submit" disabled={disabled || Boolean(targeting && !target) || Boolean(selectsKind && !validKind) || unavailable}>
        Применить карту
      </button>
    </form>
  );
}
