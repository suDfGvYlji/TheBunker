import { customScenarioSchema, maxCustomScenarioLength } from "@bunker/shared";

export function normalizeCustomScenario(value: string) {
  return value.replace(/\r\n?/g, "\n").trim();
}

export function validateCustomScenario(value: string) {
  const scenario = normalizeCustomScenario(value);
  if (scenario.length > maxCustomScenarioLength) {
    return `Сценарий должен быть не длиннее ${maxCustomScenarioLength} символов.`;
  }
  if (!customScenarioSchema.safeParse(value).success) {
    return "Уберите из сценария управляющие символы.";
  }
  return "";
}
