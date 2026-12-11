"use client";

import { roomCodeSchema } from "@bunker/shared";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { checkRoom } from "../lib/check-room";

export function CodeForm({ onJoined }: { onJoined?: () => void }) {
  const router = useRouter();
  const id = useId();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const pending = useRef<AbortController | null>(null);

  useEffect(() => () => pending.current?.abort(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const parsed = roomCodeSchema.safeParse(code);
    if (!parsed.success) {
      setError("Введите код из пяти символов. Используйте латинские буквы и цифры от 2 до 9.");
      return;
    }
    const request = new AbortController();
    pending.current = request;
    setChecking(true);
    setError("");
    try {
      const exists = await checkRoom(parsed.data, request.signal);
      if (request.signal.aborted) return;
      if (!exists) {
        setError("Комната с таким кодом не найдена.");
        return;
      }
      onJoined?.();
      router.push(`/room/${parsed.data}`);
    } catch {
      if (!request.signal.aborted) setError("Не удалось проверить комнату. Попробуйте ещё раз.");
    } finally {
      pending.current = null;
      if (!request.signal.aborted) setChecking(false);
    }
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
        readOnly={checking}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => {
          setCode(event.target.value.toUpperCase());
          setError("");
        }}
      />
      {error && <p className="ny-code-error" id={`${id}-error`} role="alert">{error}</p>}
      <button className="ny-button ny-button-primary ny-code-submit" type="submit" disabled={checking}>
        {checking ? "Проверяем комнату…" : "Войти в комнату"}
      </button>
    </form>
  );
}
