import { cardLabels, experienceLevels } from "@bunker/shared";
import type { Metadata } from "next";
import actionCards from "../../../../data/actions.json";
import { RevealExample } from "../../components/rules/reveal-example";
import { RulesContents } from "../../components/rules/rules-contents";
import { Shell } from "../../components/shell";
import { rulesActions, rulesFaq, rulesRoundSteps, rulesSections, rulesTraits } from "../../lib/rules-content";
import "./rules.css";

export const metadata: Metadata = {
  title: "Правила игры · Бункер",
  description: "Руководство по игре «Бункер — Новогодняя ночь». Подготовка партии, карты персонажей, голосование и памятка ведущего.",
};

const contents = rulesSections.map(({ id, title }) => ({ id, title }));

export default function RulesPage() {
  return (
    <Shell rulesControl={false}>
      <div className="rules-guide">
        <header className="rules-intro" id="rules-top">
          <p className="eyebrow">Руководство выжившего</p>
          <h1 className="page-title">Правила игры</h1>
          <p className="lead">Всё, что нужно знать, прежде чем двери бункера закроются</p>
        </header>

        <div className="rules-layout">
          <RulesContents sections={contents} />
          <div className="rules-chapters">
            {rulesSections.map(({ id, title, paragraphs, bullets }) => (
              <section key={id} id={id} className="panel ny-game-card rules-chapter" aria-labelledby={`${id}-title`} tabIndex={-1}>
                <h2 id={`${id}-title`}>{title}</h2>
                {paragraphs?.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                {bullets && <ul className="rules-prose-list">{bullets.map((item) => <li key={item}>{item}</li>)}</ul>}
                {id === "shelter" && <SeatsExample />}
                {id === "character" && (
                  <>
                    <figure className="rules-example">
                      <figcaption>
                        <h3>Карточка персонажа «Сова»</h3>
                        <p>Три из девяти характеристик. У той же Совы будут и другие карты.</p>
                      </figcaption>
                      <dl className="card-list self-cards rules-reveal-cards">
                        <div className="stat-card"><dt>Профессия</dt><dd>Электрик · Профессионал</dd></div>
                        <div className="stat-card"><dt>Хобби</dt><dd>Радиолюбительство · Мастер</dd></div>
                        <div className="stat-card"><dt>Фобия</dt><dd>Клаустрофобия</dd></div>
                      </dl>
                    </figure>
                    <h3 id="experience">Уровни мастерства</h3>
                    <p>При раздаче игра случайно выбирает уровень с учётом возраста персонажа. У профессии и хобби разные шкалы. Например, пять лет опыта дают уровень «Профессионал» в профессии и «Мастер» в хобби.</p>
                    <div className="form-grid">
                      {(["profession", "hobby"] as const).map((kind) => (
                        <section className="rules-example" key={kind}>
                          <h4>{cardLabels[kind]}</h4>
                          <dl className="rules-levels">
                            {experienceLevels[kind].map(([min, name, range]) => (
                              <div key={min}><dt>{name}</dt><dd>{range}</dd></div>
                            ))}
                          </dl>
                        </section>
                      ))}
                    </div>
                    <dl className="card-list self-cards rules-traits">
                      {rulesTraits.map(({ kind, purpose, example }) => (
                        <div className="stat-card" key={kind}>
                          <dt>{cardLabels[kind]}</dt>
                          <dd className="rules-trait-purpose">{purpose}</dd>
                          <dd className="hint muted">{example}</dd>
                        </div>
                      ))}
                    </dl>
                  </>
                )}
                {id === "actions" && <ActionCards />}
                {id === "round" && (
                  <ol className="rules-round">
                    {rulesRoundSteps.map(({ title, text }) => (
                      <li key={title}>
                        <div>
                          <h3>{title}</h3>
                          <p>{text}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
                {id === "reveal" && <RevealExample />}
                {id === "faq" && (
                  <div className="rules-faq">
                    {rulesFaq.map(({ question, answer }) => (
                      <details key={question}>
                        <summary>{question}</summary>
                        <p>{answer}</p>
                      </details>
                    ))}
                  </div>
                )}
              </section>
            ))}
            <a className="button secondary rules-back" href="#rules-top">
              К началу страницы <span aria-hidden="true">↑</span>
            </a>
          </div>
        </div>
      </div>
    </Shell>
  );
}

function SeatsExample() {
  return (
    <figure className="rules-example rules-seats">
      <figcaption>
        <h3>7 игроков, 3 места</h3>
        <p>При автоматической вместимости из семи игроков бункер примет троих. Партия закончится после четырёх исключений.</p>
      </figcaption>
      <div className="rules-seat-row" aria-hidden="true">
        {Array.from({ length: 7 }, (_, index) => (
          <span key={index} data-seat={index < 3}>{index < 3 ? "✓" : "—"}</span>
        ))}
      </div>
    </figure>
  );
}

function ActionCards() {
  return (
    <div className="rules-action-list">
      {rulesActions.map(({ id, title, effect, timing, target, duration, limits }) => (
        <article className="action-card" key={id}>
          <h3>{title}</h3>
          <p>{effect}</p>
          <dl className="rules-action-facts">
            <div><dt>Когда</dt><dd>{timing}</dd></div>
            <div><dt>Цель</dt><dd>{target}</dd></div>
            <div><dt>Длительность</dt><dd>{duration}</dd></div>
            <div><dt>Ограничения</dt><dd>{limits}</dd></div>
          </dl>
          {id === "double-vote" && (
            <p className="hint">Например, если за исключение Совы проголосовали два человека и один сыграл эту карту, при подсчёте Сова получит три голоса.</p>
          )}
          <details className="rules-action-names">
            <summary>Названия в колоде</summary>
            <ul>
              {actionCards.filter((card) => card.id === id).map((card) => <li key={card.title}>{card.title}</li>)}
            </ul>
          </details>
        </article>
      ))}
    </div>
  );
}
