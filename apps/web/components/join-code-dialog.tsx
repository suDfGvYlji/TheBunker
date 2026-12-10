"use client";

import { useId, useRef, useState } from "react";
import { CodeForm } from "./code-form";

export function JoinCodeDialog({ label, className }: { label: string; className?: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [nonce, setNonce] = useState(0);

  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => {
          if (!dialogRef.current?.open) dialogRef.current?.showModal();
        }}
      >
        {label}
      </button>
      <dialog
        ref={dialogRef}
        className="ny-dialog"
        aria-labelledby={titleId}
        onClose={() => setNonce((value) => value + 1)}
        onClick={(event) => {
          if (event.target === dialogRef.current) dialogRef.current?.close();
        }}
      >
        <div className="ny-dialog-body">
          <p className="ny-dialog-eyebrow">Вход в лобби</p>
          <h2 id={titleId}>Войти по коду</h2>
          <p className="ny-dialog-text">Введите код из пяти символов, который прислал ведущий игры.</p>
          <CodeForm key={nonce} onJoined={() => dialogRef.current?.close()} />
          <button
            type="button"
            className="ny-dialog-close"
            aria-label="Закрыть окно"
            onClick={() => dialogRef.current?.close()}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      </dialog>
    </>
  );
}
