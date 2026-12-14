"use client";

import { useState } from "react";

export function RevealExample() {
  const [revealed, setRevealed] = useState(false);

  return (
    <figure className="rules-example">
      <figcaption>
        <h3>Попробуйте раскрыть характеристику</h3>
        <p>Одна и та же карта в личной карточке и в списке остальных игроков.</p>
      </figcaption>
      <dl className="card-list self-cards rules-reveal-cards">
        <div className={`stat-card${revealed ? " revealed" : ""}`}>
          <dt>Ваша карта · Профессия</dt>
          <dd>Электрик · Профессионал</dd>
          <dd className="hint muted">{revealed ? "Видно всем" : "Видно только вам"}</dd>
        </div>
        <div className={`stat-card${revealed ? " revealed" : ""}`}>
          <dt>Что видят остальные</dt>
          <dd aria-live="polite">{revealed ? "Электрик · Профессионал" : "Скрыто"}</dd>
        </div>
      </dl>
      <button className="button secondary" type="button" onClick={() => setRevealed(!revealed)}>
        {revealed ? "Сбросить пример" : "Раскрыть в примере"}
      </button>
    </figure>
  );
}
