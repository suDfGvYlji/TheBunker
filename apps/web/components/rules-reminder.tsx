"use client";

import Link from "next/link";
import { useId, useRef } from "react";
import { rulesRoundSteps } from "../lib/rules-content";

export function RulesReminder() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  return (
    <>
      <button
        type="button"
        className="header-link ny-nav-join"
        aria-haspopup="dialog"
        onClick={() => dialogRef.current?.showModal()}
      >
        Правила игры
      </button>
      <dialog
        ref={dialogRef}
        className="ny-dialog"
        aria-labelledby={titleId}
        onClick={(event) => {
          if (event.target === dialogRef.current) dialogRef.current.close();
        }}
      >
        <div className="ny-dialog-body">
          <p className="ny-dialog-eyebrow">Краткая памятка</p>
          <h2 id={titleId}>Как проходит партия</h2>
          <ol className="stack-sm">
            {rulesRoundSteps.map((step) => (
              <li key={step.title}>
                <strong>{step.title}</strong>
                <p className="ny-dialog-text">{step.text}</p>
              </li>
            ))}
          </ol>
          <p className="ny-dialog-text">
            Оценивайте персонажей с учётом катастрофы и бункера. Свои скрытые характеристики видит только их владелец.
          </p>
          <Link className="button secondary" href="/rules" target="_blank" rel="noreferrer">
            Открыть полное руководство
          </Link>
          <button
            type="button"
            className="ny-dialog-close"
            aria-label="Закрыть памятку"
            onClick={() => dialogRef.current?.close()}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      </dialog>
    </>
  );
}
