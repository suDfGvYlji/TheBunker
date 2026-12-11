import Link from "next/link";
import { JoinCodeDialog } from "../components/join-code-dialog";
import { NewYearFrame } from "../components/new-year-frame";

export default function Home() {
  return (
    <NewYearFrame>
      <header className="ny-header">
        <Link className="ny-brand" href="/">БУНКЕР / НОВЫЙ ГОД</Link>
        <nav className="ny-nav" aria-label="Основная навигация">
          <Link href="/rules">Правила</Link>
          <Link href="/create">Создать комнату</Link>
          <JoinCodeDialog label="Войти по коду" className="ny-nav-join" />
        </nav>
      </header>

      <main className="ny-main">
        <section className="ny-hero" aria-labelledby="ny-title">
          <p className="ny-badge">Заперты в бункере</p>
          <h1 id="ny-title" className="ny-title">
            Бункер<br />
            <span>Новогодняя ночь</span>
          </h1>
          <p className="ny-lead">
            Мир закончится в полночь, а вечеринка продолжается. Мест в бункере хватит не всем.
            Отстаивайте своё место, раскрывайте секреты и голосуйте, пока часы не пробили двенадцать.
          </p>
          <div className="ny-actions">
            <Link className="ny-button ny-button-primary" href="/create">Начать игру</Link>
            <JoinCodeDialog label="Войти по коду" className="ny-button ny-button-ghost" />
          </div>
        </section>

        <section className="ny-rules" id="rules" aria-label="Правила игры">
          <h2 className="ny-rule-label">Как играть?</h2>
          <div className="ny-rules-grid">
            <article className="ny-rule">
              <p className="ny-rule-label">01 / Раздача</p>
              <h3>Получите своего выжившего</h3>
              <p>Вы получите девять характеристик персонажа и одну одноразовую карту действия. Скрытые характеристики сначала видите только вы.</p>
            </article>
            <article className="ny-rule">
              <p className="ny-rule-label">02 / Обсуждение</p>
              <h3>Отстаивайте свою позицию</h3>
              <p>Интерфейс показывает ориентир по раскрытиям на раунд. Оценивайте карты с учётом катастрофы, убежища и состава команды.</p>
            </article>
            <article className="ny-rule">
              <p className="ny-rule-label">03 / Голосование</p>
              <h3>Последний тост</h3>
              <p>Живые игроки голосуют тайно и могут изменить выбор до подсчёта. При ничьей переголосование проходит между лидерами голосования.</p>
            </article>
          </div>
          <Link className="ny-rules-link" href="/rules">
            Подробные правила игры <span aria-hidden="true">→</span>
          </Link>
        </section>
      </main>
    </NewYearFrame>
  );
}
