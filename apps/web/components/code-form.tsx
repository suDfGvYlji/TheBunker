"use client";

import { roomCodeSchema } from "@bunker/shared";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export function CodeForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = roomCodeSchema.safeParse(code);
    if (!parsed.success) {
      setError("Введите код из пяти символов. Используйте латинские буквы и цифры от 2 до 9.");
      return;
    }
    router.push(`/room/${parsed.data}`);
  }

  return (
    <form className="join-code" onSubmit={submit}>
      <label htmlFor="room-code">Уже есть код комнаты?</label>
      <div className="join-fields">
        <input
          id="room-code"
          className="code-input"
          placeholder="ABCDE"
          value={code}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          required
          maxLength={5}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "code-error" : undefined}
          onChange={(event) => {
            setCode(event.target.value.toUpperCase());
            setError("");
          }}
        />
        <button className="button secondary" type="submit">Войти <span aria-hidden="true">↗</span></button>
      </div>
      {error && <p className="error" id="code-error" role="alert">{error}</p>}
    </form>
  );
}
