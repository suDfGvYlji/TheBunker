import Link from "next/link";
import { Shell } from "../components/shell";

export default function NotFound() {
  return (
    <Shell>
      <div className="narrow panel form-panel">
        <h1>Страница не найдена</h1>
        <p className="muted">Проверьте ссылку или вернитесь на главную, чтобы войти по коду комнаты.</p>
        <Link className="button secondary" href="/">На главную</Link>
      </div>
    </Shell>
  );
}
