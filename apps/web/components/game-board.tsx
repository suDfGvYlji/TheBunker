"use client";

import { cardLabels, type Card, type CardKind, type Command, type Phase, type PlayerView, type PublicPlayer } from "@bunker/shared";
import { useState, type FormEvent, type ReactNode } from "react";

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
  const lastEliminated = game.eliminated.at(-1);
  const playerName = (id: string) => players.find((player) => player.id === id)?.nickname ?? "Игрок";
  const others = players.filter((player) => player.id !== self.id && player.participates && (!game.solo || player.alive));

  return (
    <>
      <div className="game-grid">
        <section className="panel scenario">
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

        <section className="panel phase-panel" aria-labelledby="phase-name">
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
              <p className="muted">Места распределены. Карточки участников открыты.</p>
              {startButton}
            </>
          )}
        </section>
      </div>

      {phase === "finished" ? <Results view={view} game={game} /> : (
        <>
          {me?.participates && (
            <section className="panel character-section" aria-labelledby="self-title">
              <div className="section-heading">
                <h2 id="self-title">Ваш персонаж</h2>
                {me.progress && <span className="count">Раскрыто {me.progress.revealed} / {me.progress.required}</span>}
              </div>
              <CardList
                cards={self.cards}
                owner
                disabled={disabled}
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
          {others.length > 0 && (
            <section aria-labelledby="other-title" className="stack">
              <h2 id="other-title">{me?.participates ? "Остальные игроки" : "Игроки"}</h2>
              <div className="character-grid">
                {others.map((player) => <PlayerCard key={player.id} player={player} />)}
              </div>
            </section>
          )}
        </>
      )}

      {game.actions.length > 0 && (
        <section className="panel form-panel" aria-labelledby="log-title">
          <h2 id="log-title">Журнал действий</h2>
          <ul className="log-list">
            {[...game.actions].reverse().map((entry, index) => (
              <li key={`${entry.actionId}-${entry.playerId}-${index}`}>
                <strong>{playerName(entry.playerId)}</strong> · {entry.title}
                {entry.targetId && ` → ${playerName(entry.targetId)}`}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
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
      {(!player.alive || player.progress) && (
        <p className="muted hint">
          {player.alive && player.progress
            ? `Раскрыто ${player.progress.revealed} / ${player.progress.required}`
            : "Выбыл"}
        </p>
      )}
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
  const targeting = exchange || action.id === "force-reveal" || action.id === "peek";
  const availableKinds = view.self.cards.filter((card) => !card.revealed).map((card) => card.kind);
  const targets = view.players.filter((player) => (
    player.id !== view.self.id && player.participates && player.alive && player.cards.some(
      (card) => !card.revealed && (!exchange || availableKinds.includes(card.kind)),
    )
  ));
  const target = targets.find((player) => player.id === targetId);
  const kinds = availableKinds.filter((availableKind) => target?.cards.some((card) => card.kind === availableKind && !card.revealed));
  const validKind = kind && kinds.includes(kind);
  const waitingForVote = action.id === "cancel-vote" && view.phase === "reveal-round";
  const immunityUnavailable = action.id === "immunity" && view.phase === "revote";

  function play(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || (targeting && !target) || (exchange && !validKind) || waitingForVote || immunityUnavailable) return;
    send({
      type: "action",
      actionId: action.id,
      round: game.round,
      ballotId: game.ballotId,
      ...(targeting && target ? { targetId: target.id } : {}),
      ...(exchange && validKind ? { kind } : {}),
    });
  }

  return (
    <form className="action-card" onSubmit={play}>
      <div className="stack-sm">
        <p className="eyebrow">Одноразовое действие</p>
        <h3>{action.title}</h3>
        <p className="muted">{action.description}</p>
      </div>
      {targeting && targets.length === 0 && <p className="hint muted">Нет подходящих игроков со скрытыми картами.</p>}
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
      {exchange && target && (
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
      <button className="button secondary small" type="submit" disabled={disabled || Boolean(targeting && !target) || Boolean(exchange && !validKind) || waitingForVote || immunityUnavailable}>
        Применить карту
      </button>
    </form>
  );
}
