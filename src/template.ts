import { hasTemplate, subscribeRenderTemplate } from "card-tools/src/templates";
import type { PaperButtonsRow } from "./main";

export interface JinjaSubscription {
  template: string;
  variables: Record<string, unknown>;
  callback: (res: string) => void;
}

export function renderTemplateObjects(templates, hass) {
  for (const item of templates) {
    item.callback(renderTemplateObject(item.template, hass));
  }
}

export function renderTemplateObject(template, hass) {
  let state = hass.states[template.entity];

  if (!state) return;

  if (template.attribute) {
    state = state.attributes[template.attribute];
  } else {
    state = state.state;
  }

  if (state === undefined || state === null) return;

  let result = (template.prefix || "") + state + (template.postfix || "");

  if (template.case) {
    result = handleCase(result, template.case);
  }

  return result;
}

function handleCase(text: string, text_case: string) {
  if (!text) return text;
  switch (text_case) {
    case "upper":
      return text.toUpperCase();
    case "lower":
      return text.toLowerCase();
    case "first":
      return text[0].toUpperCase() + text.slice(1);
    default:
      return text;
  }
}

export function subscribeTemplate(this: PaperButtonsRow, config, object, key) {
  const option = object[key];

  if (typeof option === "object") {
    if (!option.entity) option.entity = config.entity;

    if (option.entity !== config.entity) this._entities?.push(option.entity);

    this._templates?.push({
      template: option,
      callback: (res) => {
        if (res !== undefined) {
          object[key] = res;
        }
      },
    });
  } else if (hasTemplate(option)) {
    this._jinjaSubscriptions?.push({
      template: option,
      variables: { config },
      callback: (res) => {
        object[key] = res;
        this.requestUpdate("_config", null);
      },
    });
    object[key] = "";
  }
}

export function subscribeJinjaList(
  subscriptions: JinjaSubscription[],
): Promise<() => void>[] {
  return subscriptions.map((sub) =>
    subscribeRenderTemplate(null, sub.callback, {
      template: sub.template,
      variables: sub.variables,
    }),
  );
}
