"use client";

import { roomCodeSchema } from "@bunker/shared";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";

export function CodeForm({ onJoined }: { onJoined?: () => void }) {
  const router = useRouter();
  const id = useId();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = roomCodeSchema.safeParse(code);
    if (!parsed.success) {
      setError("Введите код из пяти символов. Используйте латинские буквы и цифры от 2 до 9.");
      return;
    }
    onJoined?.();
    router.push(`/room/${parsed.data}`);
  }

  return (
    <form className="ny-code-form" onSubmit={submit} noValidate>
      <label htmlFor={`${id}-code`}>Код комнаты</label>
      <input
        id={`${id}-code`}
        className="ny-code-input"
        placeholder="ABCDE"
        value={code}
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        required
        maxLength={5}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => {
          setCode(event.target.value.toUpperCase());
          setError("");
        }}
      />
      {error && <p className="ny-code-error" id={`${id}-error`} role="alert">{error}</p>}
      <button className="ny-button ny-button-primary ny-code-submit" type="submit">
        Войти в комнату
      </button>
    </form>
  );
}
