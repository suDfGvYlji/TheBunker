"use client";

import { customBunkerSchema, type Command, type CustomBunker } from "@bunker/shared";
import { useState, type FormEvent } from "react";

export function bunkerDraft(bunker: CustomBunker = {}) {
  return {
    title: bunker.title ?? "",
    area: bunker.area?.toString() ?? "",
    duration: bunker.duration ?? "",
    supplies: bunker.supplies ?? "",
    feature: bunker.feature ?? "",
  };
}

type Draft = ReturnType<typeof bunkerDraft>;

export function parseBunker(draft: Draft) {
  const parsed = customBunkerSchema.safeParse({
    ...draft,
    area: draft.area ? Number(draft.area) : undefined,
  });
  if (parsed.success) return parsed;
  const message = parsed.error.issues[0]?.path[0] === "area"
    ? "Введите площадь больше нуля или оставьте поле пустым."
    : "Уберите управляющие символы из описания бункера.";
  return { success: false, message } as const;
}

export function BunkerFields({ value, onChange, disabled }: {
  value: Draft;
  onChange: (draft: Draft) => void;
  disabled: boolean;
}) {
  const custom = Object.values(value).some((field) => field.trim());
  return (
    <details className="bunker-settings">
      <summary>Настройки бункера <span className="muted">{custom ? "Свои параметры" : "Случайный шаблон"}</span></summary>
      <div className="bunker-fields">
        <p className="muted hint">Заполните любые поля. При старте игры пустые поля заполнятся из одного случайного шаблона.</p>
        <div className="form-grid">
          <label className="field">
            Название
            <input maxLength={120} placeholder="Подземный архив" disabled={disabled}
              value={value.title} onChange={(e) => onChange({ ...value, title: e.target.value })} />
          </label>
          <label className="field">
            Площадь, м²
            <input type="number" step="any" min="0" placeholder="148" disabled={disabled}
              value={value.area} onChange={(e) => onChange({ ...value, area: e.target.value })} />
          </label>
        </div>
        <label className="field">
          Срок пребывания в бункере
          <input maxLength={80} placeholder="Например, 1 год и 6 месяцев" disabled={disabled}
            value={value.duration} onChange={(e) => onChange({ ...value, duration: e.target.value })} />
        </label>
        <label className="field">
          Запасы
          <textarea rows={2} maxLength={400} placeholder="Крупы и сушёные овощи на четыре месяца" disabled={disabled}
            value={value.supplies} onChange={(e) => onChange({ ...value, supplies: e.target.value })} />
        </label>
        <label className="field">
          Особенность
          <textarea rows={3} maxLength={400} placeholder="Есть библиотека и запасной выход" disabled={disabled}
            value={value.feature} onChange={(e) => onChange({ ...value, feature: e.target.value })} />
        </label>
        <button className="button secondary small" type="button" disabled={disabled || !custom}
          onClick={() => onChange(bunkerDraft())}>Очистить поля</button>
      </div>
    </details>
  );
}

export function BunkerEditor({ bunker, disabled, send }: {
  bunker: CustomBunker;
  disabled: boolean;
  send: (command: Command) => void;
}) {
  const [draft, setDraft] = useState(() => bunkerDraft(bunker));
  const parsed = parseBunker(draft);
  const changed = !parsed.success || (["title", "area", "duration", "supplies", "feature"] as const)
    .some((key) => parsed.data[key] !== bunker[key]);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (parsed.success && changed) send({ type: "set-custom-bunker", customBunker: parsed.data });
  }

  return (
    <form className="panel form-panel" onSubmit={save}>
      <BunkerFields value={draft} onChange={setDraft} disabled={disabled} />
      {changed && (
        <>
          {parsed.success
            ? <p className="muted hint">Сохраните изменения перед началом игры.</p>
            : <p className="error hint" role="alert">{parsed.message}</p>}
          <button type="submit" className="button primary" disabled={disabled || !parsed.success}>Сохранить бункер</button>
        </>
      )}
    </form>
  );
}
