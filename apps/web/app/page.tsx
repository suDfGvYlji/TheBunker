import Link from "next/link";
import { CodeForm } from "../components/code-form";
import { Shell } from "../components/shell";

export default function Home() {
  return (
    <Shell>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Социальная дедукция · от 4 игроков</p>
          <h1>Кто попадёт<br />в <span>бункер?</span></h1>
          <p className="lead">За дверью безопасно, но мест хватит не всем. Раскрывайте карты, убеждайте остальных и решайте, кому остаться.</p>
          <Link className="button primary hero-button" href="/create">Создать комнату <span aria-hidden="true">↗</span></Link>
          <CodeForm />
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="art-wall" />
          <div className="door-frame">
            <div className="door">
              <div className="door-hub"><i /><i /><i /></div>
            </div>
          </div>
          <div className="art-stripe" />
        </div>
      </section>
      <section className="rules" id="rules" aria-labelledby="rules-title">
        <h2 id="rules-title">Как играть</h2>
        <div className="rule-grid">
          <article className="panel rule"><h3>Получите персонажа</h3><p>У каждого свой набор характеристик и одна карта действия. Узнайте, что случилось с миром и что есть в убежище.</p></article>
          <article className="panel rule"><h3>Убедите остальных</h3><p>Выберите, какие характеристики раскрыть в этом раунде. Обсудите, кто пригодится в бункере.</p></article>
          <article className="panel rule"><h3>Проголосуйте</h3><p>Тайно выберите, кто выбывает. Игра закончится, когда оставшихся игроков будет столько же, сколько мест в бункере.</p></article>
        </div>
      </section>
    </Shell>
  );
}
