import Link from "next/link";
import { JoinCodeDialog } from "../components/join-code-dialog";
import { NewYearDecor } from "../components/new-year-decor";

export default function Home() {
  return (
    <div className="ny">
      <div className="ny-canvas">
        <NewYearDecor />

        <div className="ny-content">
          <header className="ny-header">
            <Link className="ny-brand" href="/">БУНКЕР / НОВЫЙ ГОД</Link>
            <nav className="ny-nav" aria-label="Основная навигация">
              <a href="#rules">Правила</a>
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
                Мир закончится в полночь, а вечеринка продолжается. В бункере хватит места только половине из вас.
                Отстаивайте своё место, раскрывайте секреты и голосуйте, пока часы не пробили двенадцать.
              </p>
              <div className="ny-actions">
                <Link className="ny-button ny-button-primary" href="/create">Начать игру</Link>
                <JoinCodeDialog label="Войти по коду" className="ny-button ny-button-ghost" />
              </div>
            </section>

            <section className="ny-rules" id="rules" aria-label="Правила игры">
              <div className="ny-rules-grid">
                <article className="ny-rule">
                  <p className="ny-rule-label">01 / Раздача</p>
                  <h2>Получите своего выжившего</h2>
                  <p>Каждому игроку достаются профессия, навык, недостаток и секрет. Одна из карт скрыта, пока вы сами не решите её раскрыть.</p>
                </article>
                <article className="ny-rule">
                  <p className="ny-rule-label">02 / Обсуждение</p>
                  <h2>Отстаивайте свою позицию</h2>
                  <p>Показывайте карты, рассказывайте о себе и задавайте вопросы другим. Запасов в бункере хватит на новый год, но не на всех.</p>
                </article>
                <article className="ny-rule">
                  <p className="ny-rule-label">03 / Голосование</p>
                  <h2>Последний тост</h2>
                  <p>В каждом раунде голосуйте за того, кто покинет бункер. Те, кто останется к полуночи, встретят январь вместе.</p>
                </article>
              </div>
            </section>
          </main>
        </div>
      </div>
    </div>
  );
}
