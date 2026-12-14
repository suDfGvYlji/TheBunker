import { randomInt } from "node:crypto";
import { childfreeRules } from "@bunker/shared";
import { pick } from "./rules";

const genders = ["Женщина", "Мужчина", "Небинарный персонаж"] as const;
const years = new Intl.PluralRules("ru");

export function dealBio(age: number): string {
  const gender = pick(genders);
  const feminine = gender === "Женщина";
  const automatic = age >= (feminine ? childfreeRules.automaticAge.female : childfreeRules.automaticAge.default);
  const childfree = automatic || randomInt(100) < childfreeRules.chancePercent;
  const plural = years.select(age);
  const unit = plural === "one" ? "год" : plural === "few" ? "года" : "лет";
  const group = age < 35 ? (feminine ? "Молодая" : "Молодой")
    : age < 60 ? (feminine ? "Зрелая" : "Зрелый")
    : (feminine ? "Пожилая" : "Пожилой");

  return `${gender} ${age} ${unit} · ${group}${childfree ? " · Чайлдфри" : ""}`;
}
