import type { ActionConfig, LovelaceCard } from "custom-card-helpers";
import type { HapticType } from "custom-card-helpers/src/haptic";
import type { BaseActionConfig } from "custom-card-helpers/src/types";

declare global {
  interface HTMLElementTagNameMap {
    "hui-error-card": LovelaceCard;
  }

  const __NAME__: string;
  const __BRANCH__: string;
  const __COMMIT__: string;
  const __VERSION__: string;
  const __BUILD_TIME__: string;
}

export interface TemplateConfig {
  entity?: string;
  attribute?: string;
  prefix?: string;
  postfix?: string;
  case?: "upper" | "lower" | "first";
}

export type Template = string | TemplateConfig;

export type StyleConfig = Partial<
  Record<
    "button" | "icon" | "name" | "state" | "ripple",
    Record<string, string | Template>
  >
>;

export interface ButtonConfig {
  entity?: string;
  name?: string | false | Template;
  state?: false | string | Template;
  icon?: false | string | Template;
  image?: string | Template;
  preset?: string;
  active?: string[];
  ripple?: "fill" | "none" | "circle";
  layout?: Array<string | Array<string>>;
  align_icon?: "top" | "left" | "right" | "bottom"; // deprecated
  tooltip?: string | false;
  tap_action?: ButtonActionConfig;
  hold_action?: ButtonActionConfig;
  double_tap_action?: ButtonActionConfig;
  styles: StyleConfig;
  state_styles?: Record<string, StyleConfig>;
  state_icons?: Record<string, string>;
  state_text?: Record<string, string>;
}

export interface PaperButtonRowConfig {
  type?: string;
  preset?: string;
  buttons: ButtonConfig[][];
  align_icons?: "top" | "left" | "right" | "bottom";
  base_config?: ButtonConfig;
  styles: Record<string, string | Template>;
  extra_styles?: string;
  position?: "center" | "right";
  hide_badge?: boolean;
  hide_state?: boolean;
  is_extended_row?: boolean;
}

export interface ExternalButtonConfig
  extends Omit<ButtonConfig, "layout" | "active" | "style" | "styles"> {
  layout?: string | Array<string | Array<string>>;
  active?: string | string[];
  style?: StyleConfig;
  styles?: StyleConfig;
}

export type ExternalButtonType = string | ExternalButtonConfig;

export interface ExternalPaperButtonRowConfig
  extends Omit<PaperButtonRowConfig, "buttons" | "styles"> {
  buttons: Array<ExternalButtonType | Array<ExternalButtonType>>;
  styles?: Record<string, string | Template>;
  is_extended_row?: boolean;
}

export interface FireEventActionConfig extends BaseActionConfig {
  action: "fire-event";
  event_type: string;
  event_data?: Record<string, unknown>;
  repeat?: number;
  haptic?: HapticType;
}

export interface ServiceActionConfig extends BaseActionConfig {
  action: "call-service" | "perform-action";
  service?: string;
  perform_action?: string;
  service_data?: Record<string, unknown>;
  data?: Record<string, unknown>;
  target?: {
    entity_id?: string | string[];
    device_id?: string | string[];
    area_id?: string | string[];
    floor_id?: string | string[];
    label_id?: string | string[];
  };
  repeat?: number;
  haptic?: HapticType;
}

export type ButtonActionConfig =
  | Exclude<ActionConfig, { action: "call-service" }>
  | FireEventActionConfig
  | ServiceActionConfig;
