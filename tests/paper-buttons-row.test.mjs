import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test, { after, before } from "node:test";
import zlib from "node:zlib";
import { createServer } from "vite";

function installDomGlobals() {
  const listeners = new Map();
  const registry = new Map();
  const whenDefinedWaiters = new Map();
  const storage = new Map();

  class MockEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.bubbles = Boolean(init.bubbles);
      this.composed = Boolean(init.composed);
      this.cancelable = init.cancelable ?? true;
      this.defaultPrevented = false;
      this.propagationStopped = false;
      this.detail = init.detail;
      this.target = init.target ?? null;
      this.currentTarget = init.currentTarget ?? null;
    }
    preventDefault() {
      if (this.cancelable) this.defaultPrevented = true;
    }
    stopPropagation() {
      this.propagationStopped = true;
    }
  }

  class MockCustomEvent extends MockEvent {}

  class MockClassList {
    constructor(el) {
      this.el = el;
    }
    contains(cls) {
      return (this.el.className || "").split(/\s+/).includes(cls);
    }
  }

  class MockElement {
    constructor(tagName = "div") {
      this.tagName = tagName.toUpperCase();
      this.children = [];
      this.parentNode = null;
      this.parentElement = null;
      this.style = {};
      this.className = "";
      this.classList = new MockClassList(this);
      this._listeners = new Map();
      this.shadowRoot = null;
    }
    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === globalThis.document.body || cur === globalThis.document) {
          return true;
        }
        cur = cur.parentNode;
      }
      return false;
    }
    get nextElementSibling() {
      if (!this.parentNode) return null;
      const idx = this.parentNode.children.indexOf(this);
      return this.parentNode.children[idx + 1] ?? null;
    }
    appendChild(child) {
      child.parentNode = this;
      child.parentElement = this;
      this.children.push(child);
      if (
        this === globalThis.document.body &&
        typeof child.connectedCallback === "function"
      ) {
        child.connectedCallback();
      }
      return child;
    }
    insertBefore(newNode, refNode) {
      if (!refNode) return this.appendChild(newNode);
      const idx = this.children.indexOf(refNode);
      newNode.parentNode = this;
      newNode.parentElement = this;
      if (idx === -1) this.children.push(newNode);
      else this.children.splice(idx, 0, newNode);
      return newNode;
    }
    addEventListener(type, fn, opts) {
      if (!this._listeners.has(type)) this._listeners.set(type, new Set());
      const list = this._listeners.get(type);
      list.add(fn);
      if (opts?.signal) {
        opts.signal.addEventListener("abort", () => list.delete(fn), {
          once: true,
        });
      }
    }
    removeEventListener(type, fn) {
      this._listeners.get(type)?.delete(fn);
    }
    dispatchEvent(ev) {
      if (!ev.target) ev.target = this;
      let cur = this;
      while (cur) {
        ev.currentTarget = cur;
        for (const fn of [...(cur._listeners.get(ev.type) ?? [])]) {
          fn.call(cur, ev);
        }
        if (!ev.bubbles || ev.propagationStopped) break;
        cur = cur.parentNode;
      }
      return !ev.defaultPrevented;
    }
    querySelector(selector) {
      if (selector === "paper-buttons-row-action-handler") {
        return (
          this.children.find(
            (c) => c.tagName === "PAPER-BUTTONS-ROW-ACTION-HANDLER",
          ) ?? null
        );
      }
      return null;
    }
    attachShadow() {
      this.shadowRoot = new MockElement("#shadow-root");
      this.shadowRoot.adoptedStyleSheets = [];
      return this.shadowRoot;
    }
  }

  class MockDocument extends MockElement {
    constructor() {
      super("#document");
      this.body = new MockElement("body");
      this.body.parentNode = this;
      this._queryOverride = null;
    }
    createElement(tag) {
      const Ctor = registry.get(tag);
      const el = Ctor ? new Ctor() : new MockElement(tag);
      el.tagName = tag.toUpperCase();
      return el;
    }
    createTreeWalker() {
      return { nextNode: () => null };
    }
    createComment() {
      return new MockElement("#comment");
    }
    createTextNode() {
      return new MockElement("#text");
    }
    importNode(node) {
      return node;
    }
    querySelector(selector) {
      if (this._queryOverride) return this._queryOverride(selector);
      return super.querySelector(selector);
    }
    addEventListener(type, fn, opts) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      const list = listeners.get(type);
      list.add(fn);
      if (opts?.signal) {
        opts.signal.addEventListener("abort", () => list.delete(fn), {
          once: true,
        });
      }
    }
    dispatchDocumentEvent(type) {
      const ev = new MockEvent(type);
      for (const fn of [...(listeners.get(type) ?? [])]) {
        fn(ev);
      }
    }
    listenerCount(type) {
      return listeners.get(type)?.size ?? 0;
    }
  }

  const doc = new MockDocument();
  const win = {
    document: doc,
    location: { search: "", hash: "" },
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    addEventListener: () => {},
    dispatchEvent: () => true,
  };

  const globals = {
    window: win,
    location: win.location,
    document: doc,
    navigator: { maxTouchPoints: 0, msMaxTouchPoints: 0 },
    HTMLElement: MockElement,
    Element: MockElement,
    Node: MockElement,
    Event: MockEvent,
    CustomEvent: MockCustomEvent,
    CSSStyleSheet: class {
      replaceSync() {}
    },
    localStorage: {
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k),
      clear: () => storage.clear(),
    },
    getComputedStyle: () => ({
      getPropertyValue: () => "",
    }),
    customElements: {
      define(name, ctor) {
        if (registry.has(name)) {
          throw new Error(`Duplicate custom element: ${name}`);
        }
        registry.set(name, ctor);
        const waiters = whenDefinedWaiters.get(name);
        if (waiters) {
          for (const resolve of waiters) resolve();
          whenDefinedWaiters.delete(name);
        }
      },
      get(name) {
        return registry.get(name);
      },
      whenDefined(name) {
        if (registry.has(name)) return Promise.resolve();
        return new Promise((resolve) => {
          if (!whenDefinedWaiters.has(name)) {
            whenDefinedWaiters.set(name, []);
          }
          whenDefinedWaiters.get(name).push(resolve);
        });
      },
    },
  };

  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, {
      value,
      configurable: true,
      writable: true,
    });
  }

  // Expose localStorage bracket access used by card-tools/src/deviceID.js
  globalThis.localStorage["lovelace-player-device-id"] = "test-device-id";

  return {
    doc,
    MockElement,
    MockEvent,
    registry,
    customElements: globals.customElements,
  };
}

const dom = installDomGlobals();

let vite;
let actionHandlerMod;
let actionMod;
let entityMod;
let entityRowMod;
let presetsMod;
let templateMod;
let mainMod;

before(async () => {
  vite = await createServer({
    configFile: false,
    define: {
      __NAME__: JSON.stringify("PAPER-BUTTONS-ROW"),
      __BRANCH__: JSON.stringify("test"),
      __VERSION__: JSON.stringify("v0.0.0-test"),
      __COMMIT__: JSON.stringify("0000000"),
      __BUILD_TIME__: JSON.stringify("2026-12-15T00:00:00Z"),
    },
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
  });

  actionHandlerMod = await vite.ssrLoadModule("/src/action-handler.ts");
  actionMod = await vite.ssrLoadModule("/src/action.ts");
  entityMod = await vite.ssrLoadModule("/src/entity.ts");
  entityRowMod = await vite.ssrLoadModule("/src/entity-row.ts");
  presetsMod = await vite.ssrLoadModule("/src/presets.ts");
  templateMod = await vite.ssrLoadModule("/src/template.ts");
  mainMod = await vite.ssrLoadModule("/src/main.ts");
});

after(async () => {
  await vite?.close();
});

test("dist bundle exists, has valid syntax, gzip matches, and hacs.json is valid", async () => {
  const hacs = JSON.parse(fs.readFileSync(path.resolve("hacs.json"), "utf8"));
  assert.equal(hacs.name, "Paper Buttons Row (Maintained)");
  assert.equal(hacs.filename, "paper-buttons-row.js");
  assert.equal(hacs.render_readme, true);

  const jsPath = path.resolve("dist/paper-buttons-row.js");
  const gzPath = path.resolve("dist/paper-buttons-row.js.gz");
  assert.equal(
    fs.existsSync(jsPath),
    true,
    "dist/paper-buttons-row.js missing",
  );
  assert.equal(
    fs.existsSync(gzPath),
    true,
    "dist/paper-buttons-row.js.gz missing",
  );

  const jsContent = fs.readFileSync(jsPath);
  const gunzipped = zlib.gunzipSync(fs.readFileSync(gzPath));
  assert.equal(Buffer.compare(jsContent, gunzipped), 0);

  // Import the built ESM bundle in a fresh Node subprocess to verify zero syntax/runtime load errors
  const { execFileSync } = await import("node:child_process");
  execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
      Object.defineProperty(globalThis, "navigator", { value: { maxTouchPoints: 0, msMaxTouchPoints: 0 }, configurable: true });
      globalThis.window = { location: { search: "" }, setTimeout, clearTimeout, addEventListener: () => {}, dispatchEvent: () => true };
      globalThis.HTMLElement = class { constructor() { this.style = {}; } appendChild() {} addEventListener() {} };
      globalThis.Element = globalThis.HTMLElement;
      globalThis.Node = globalThis.HTMLElement;
      globalThis.CSSStyleSheet = class { replaceSync() {} };
      globalThis.localStorage = { "lovelace-player-device-id": "x" };
      globalThis.document = { body: { querySelector: () => null, appendChild: () => {} }, querySelector: () => null, createElement: () => new globalThis.HTMLElement(), createTreeWalker: () => ({}), addEventListener: () => {} };
      const defined = new Map();
      globalThis.customElements = { define: (n, c) => defined.set(n, c), get: (n) => defined.get(n), whenDefined: () => new Promise(() => {}) };
      await import(${JSON.stringify(path.resolve("dist/paper-buttons-row.js"))});
      if (!defined.has("paper-buttons-row")) throw new Error("paper-buttons-row not defined");
      if (!defined.has("paper-buttons-row-action-handler")) throw new Error("action-handler not defined");
      `,
    ],
    { stdio: "pipe" },
  );
});

test("#245/#247/#248: ActionHandler works without mwc-ripple startPress/endPress and cleans up", async () => {
  const button = new dom.MockElement("paper-button");
  const childSpan = new dom.MockElement("span");
  button.appendChild(childSpan);

  const actions = [];
  button.addEventListener("action", (ev) => actions.push(ev.detail.action));

  actionHandlerMod.actionHandlerBind(button, {
    hasHold: true,
    hasDoubleClick: false,
  });

  const handler = dom.doc.body.querySelector(
    "paper-buttons-row-action-handler",
  );
  assert.ok(handler, "action handler element mounted");
  handler.holdTime = 20;

  // Trigger hold long enough to invoke _startAnimation without startPress
  const down = new dom.MockEvent("mousedown");
  down.clientX = 42;
  down.clientY = 84;
  button.dispatchEvent(down);

  await new Promise((r) => setTimeout(r, 40));
  assert.equal(handler.style.transform, "translate(-50%, -50%) scale(1)");

  // Cancel via scroll (reproduces #245 stack trace path) without endPress
  dom.doc.dispatchDocumentEvent("scroll");
  assert.equal(handler.style.transform, "translate(-50%, -50%) scale(0)");

  // Empty TouchList must not throw
  const emptyTouch = new dom.MockEvent("touchstart");
  emptyTouch.touches = [];
  emptyTouch.changedTouches = [];
  button.dispatchEvent(emptyTouch);
  dom.doc.dispatchDocumentEvent("touchcancel");

  // Quick tap on child span dispatches action reliably on bound button element
  const tapDown = new dom.MockEvent("mousedown");
  tapDown.clientX = 10;
  tapDown.clientY = 10;
  button.dispatchEvent(tapDown);

  const click = new dom.MockEvent("click", {
    target: childSpan,
    bubbles: true,
  });
  button.dispatchEvent(click);
  assert.deepEqual(actions, ["tap"]);

  // Legacy mwc-ripple methods are still called when present
  let started = 0;
  let ended = 0;
  handler.ripple.startPress = () => {
    started += 1;
  };
  handler.ripple.endPress = () => {
    ended += 1;
  };
  button.dispatchEvent(tapDown);
  await new Promise((r) => setTimeout(r, 35));
  button.dispatchEvent(new dom.MockEvent("click", { target: button }));
  assert.equal(started, 1);
  assert.equal(ended, 1);
  assert.deepEqual(actions, ["tap", "hold"]);

  // Disconnecting aborts document listeners rather than leaking on reconnect
  const scrollCountBefore = dom.doc.listenerCount("scroll");
  handler.disconnectedCallback();
  assert.equal(dom.doc.listenerCount("scroll"), scrollCountBefore - 1);
  handler.connectedCallback();
  assert.equal(dom.doc.listenerCount("scroll"), scrollCountBefore);
});

test("#244 & #237: entity-row supports modern .row slot and idempotent patching", async () => {
  class MockEntityRow extends dom.MockElement {
    firstUpdated() {}
  }
  dom.registry.set("mock-entity-row", MockEntityRow);

  let hookRuns = 0;
  let insertedBeforeCount = 0;
  const origError = console.error;
  const errors = [];
  console.error = (...args) => errors.push(args.join(" "));

  try {
    entityRowMod.createModule("mock-entity-row", () => {
      hookRuns += 1;
    });
    // Second registration must be a no-op (idempotent sentinel)
    entityRowMod.createModule("mock-entity-row", () => {
      hookRuns += 1;
    });
    await Promise.resolve();

    const rowInst = new MockEntityRow("mock-entity-row");
    rowInst.firstUpdated();
    assert.equal(hookRuns, 1);

    // Trigger hui-generic-entity-row handler with modern .row > slot structure
    class MockGenericRow extends dom.MockElement {
      firstUpdated() {}
    }
    dom.customElements.define("hui-generic-entity-row", MockGenericRow);
    await Promise.resolve();

    const modernRow = new MockGenericRow("hui-generic-entity-row");
    modernRow.config = {
      extend_paper_buttons_row: { buttons: [{ name: "Test" }] },
    };
    const rowDiv = new dom.MockElement("div");
    rowDiv.className = "row";
    const slot = new dom.MockElement("slot");
    rowDiv.appendChild(slot);
    modernRow.shadowRoot = {
      querySelector: (sel) => (sel === "slot" ? slot : null),
    };
    rowDiv.insertBefore = (node, ref) => {
      insertedBeforeCount += 1;
      return dom.MockElement.prototype.insertBefore.call(rowDiv, node, ref);
    };
    modernRow.firstUpdated();
    assert.equal(insertedBeforeCount, 1);
    assert.equal(errors.length, 0);
  } finally {
    console.error = origError;
  }
});

test("#243: computeStateName uses formatEntityName on HA >=2026.4 and detects changes", () => {
  const stateObj = {
    entity_id: "light.ceiling_light",
    attributes: { friendly_name: "Living room Ceiling light" },
  };

  const modernHass = {
    config: { version: "2026.12.2" },
    formatEntityName: () => "Ceiling light",
    entities: {},
    devices: {},
    areas: {},
    floors: {},
  };
  assert.equal(
    entityMod.computeStateName(modernHass, stateObj),
    "Ceiling light",
  );

  const legacyHass = {
    config: { version: "2026.3.1" },
    formatEntityName: () => "Wrong signature",
  };
  assert.equal(
    entityMod.computeStateName(legacyHass, stateObj),
    "Living room Ceiling light",
  );
  assert.equal(entityMod.computeStateName(modernHass, undefined), "Unknown");

  assert.equal(
    entityMod.entityNamesChanged(modernHass, {
      ...modernHass,
      areas: {},
    }),
    true,
  );
  assert.equal(entityMod.entityNamesChanged(modernHass, modernHass), false);

  const row = new mainMod.PaperButtonsRow();
  row._entities = ["light.ceiling_light"];
  row.hass = { ...modernHass, states: { "light.ceiling_light": stateObj } };
  const changedProps = new Map([
    ["hass", { ...modernHass, states: row.hass.states }],
  ]);
  assert.equal(row.shouldUpdate(changedProps), false);
  const areaChangedProps = new Map([
    ["hass", { ...modernHass, areas: {}, states: row.hass.states }],
  ]);
  assert.equal(row.shouldUpdate(areaChangedProps), true);
});

test("#221: renderIcon omits <ha-state-icon> when icon is false", () => {
  const row = new mainMod.PaperButtonsRow();
  row.hass = { states: {} };
  const entity = {
    entity_id: "script.run_orbit",
    state: "off",
    attributes: {},
  };

  const hidden = row.renderIcon(
    { entity: "script.run_orbit", icon: false, styles: {} },
    {},
    entity,
  );
  assert.equal(hidden, "");

  const shown = row.renderIcon(
    { entity: "script.run_orbit", styles: {} },
    {},
    entity,
  );
  assert.notEqual(shown, "");
  assert.ok(shown.strings.join("").includes("<ha-state-icon"));
});

test("#160/#201: _getStateColor resolves active/inactive CSS vars for covers and locks", () => {
  const origGetComputedStyle = globalThis.getComputedStyle;
  globalThis.getComputedStyle = () => ({
    getPropertyValue: (prop) => {
      if (prop === "--state-cover-active-color") return "#9c27b0";
      if (prop === "--state-cover-inactive-color") return "#44739e";
      if (prop === "--state-active-color") return "#fdd835";
      return "";
    },
  });

  try {
    const row = new mainMod.PaperButtonsRow();
    assert.deepEqual(
      row._getStateColor({ state: "open", attributes: {} }, "cover"),
      [156, 39, 176],
    );
    assert.deepEqual(
      row._getStateColor({ state: "closed", attributes: {} }, "cover"),
      [68, 115, 158],
    );
    assert.deepEqual(
      row._getStateColor({ state: "unlocked", attributes: {} }, "lock"),
      [253, 216, 53],
    );
  } finally {
    globalThis.getComputedStyle = origGetComputedStyle;
  }
});

test("#222: handleButtonPreset picks up dashboard presets dynamically without stale caching", () => {
  let activePresets = {};
  dom.doc._queryOverride = (selector) => {
    if (selector === "home-assistant") {
      return {
        shadowRoot: {
          querySelector: () => ({
            shadowRoot: {
              querySelector: () => ({
                shadowRoot: {
                  querySelector: () => ({
                    shadowRoot: {
                      querySelector: () => ({
                        lovelace: {
                          config: {
                            paper_buttons_row: { presets: activePresets },
                          },
                        },
                        ___curView: 0,
                      }),
                    },
                  }),
                },
              }),
            },
          }),
        },
      };
    }
    return null;
  };

  try {
    const first = presetsMod.handleButtonPreset({
      preset: "custom",
      styles: {},
    });
    assert.equal(first.icon, undefined);

    activePresets = { custom: { icon: "mdi:star" } };
    const second = presetsMod.handleButtonPreset({
      preset: "custom",
      styles: {},
    });
    assert.equal(second.icon, "mdi:star");
  } finally {
    dom.doc._queryOverride = null;
  }
});

test("#141: handleAction supports data and perform-action alongside service_data", () => {
  const calls = [];
  const hass = {
    localize: (k) => k,
    callService: (domain, service, data, target) =>
      calls.push({ domain, service, data, target }),
  };
  const node = new dom.MockElement("div");

  actionMod.handleAction(
    node,
    hass,
    {
      styles: {},
      tap_action: {
        action: "call-service",
        service: "light.turn_on",
        data: { brightness: 128 },
        target: { entity_id: "light.desk" },
      },
    },
    "tap",
  );

  actionMod.handleAction(
    node,
    hass,
    {
      styles: {},
      tap_action: {
        action: "perform-action",
        perform_action: "scene.turn_on",
        data: { transition: 2 },
        target: { entity_id: "scene.movie" },
      },
    },
    "tap",
  );

  assert.deepEqual(calls, [
    {
      domain: "light",
      service: "turn_on",
      data: { brightness: 128 },
      target: { entity_id: "light.desk" },
    },
    {
      domain: "scene",
      service: "turn_on",
      data: { transition: 2 },
      target: { entity_id: "scene.movie" },
    },
  ]);

  const tooltip = entityMod.computeTooltip(
    {
      styles: {},
      tap_action: { action: "perform-action", perform_action: "scene.turn_on" },
    },
    hass,
  );
  assert.ok(tooltip.includes("call_service"));
});

test("#237/#107: template case transforms and missing entity state text are safe", () => {
  const hass = {
    states: {
      "sensor.empty": { state: "", attributes: {} },
    },
  };

  assert.equal(
    templateMod.renderTemplateObject(
      { entity: "sensor.empty", case: "first" },
      hass,
    ),
    "",
  );
  assert.equal(
    templateMod.renderTemplateObject(
      { entity: "sensor.empty", attribute: "missing" },
      hass,
    ),
    undefined,
  );

  const row = new mainMod.PaperButtonsRow();
  const rendered = row.renderState(
    { entity: "switch.missing", state: { case: "upper" }, styles: {} },
    {},
  );
  assert.equal(rendered.values[1], "");
});

test("#236/#237: Jinja template subscriptions re-render, unsubscribe on disconnect, and resubscribe on reconnect", async () => {
  let subCount = 0;
  let unsubCount = 0;
  let lastHandler = null;
  const mockHass = {
    user: { name: "Test" },
    localize: (k) => k,
    states: {},
    connection: {
      subscribeMessage(handler) {
        subCount += 1;
        lastHandler = handler;
        return Promise.resolve(() => {
          unsubCount += 1;
        });
      },
    },
  };

  dom.doc._queryOverride = (selector) => {
    if (selector === "home-assistant") {
      return { hass: mockHass };
    }
    return null;
  };

  try {
    const row = new mainMod.PaperButtonsRow();
    const requestUpdateCalls = [];
    row.scheduleUpdate = () => {};
    row.requestUpdate = (name, oldVal) => {
      requestUpdateCalls.push([name, oldVal]);
    };

    row.setConfig({
      buttons: [
        {
          name: "{{ 'hello' }}",
          styles: { icon: { color: "{{ 'red' }}" } },
        },
      ],
    });
    assert.equal(subCount, 2);

    // Emit WS template result and verify requestUpdate("_config", null) fires
    lastHandler({ result: "blue" });
    assert.deepEqual(requestUpdateCalls.at(-1), ["_config", null]);

    // Disconnect unsubscribes both templates
    row.disconnectedCallback();
    await Promise.resolve();
    assert.equal(unsubCount, 2);

    // Reconnect re-subscribes both templates cleanly
    row.connectedCallback();
    assert.equal(subCount, 4);
    await new Promise((r) => setTimeout(r, 0));
  } finally {
    dom.doc._queryOverride = null;
  }
});
