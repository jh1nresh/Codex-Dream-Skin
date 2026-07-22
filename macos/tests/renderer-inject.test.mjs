import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const macosRoot = path.resolve(here, "..");
const template = await fs.readFile(path.join(macosRoot, "assets", "renderer-inject.js"), "utf8");
const css = await fs.readFile(path.join(macosRoot, "assets", "dream-skin.css"), "utf8");

assert.doesNotMatch(
  css,
  /main\.main-surface\s*>\s*header\.app-header-tint\s*\{[^}]*\b(?:position|z-index)\s*:/,
  "The skin must preserve Codex's native fixed header so the side-panel toggle remains reachable.",
);
assert.doesNotMatch(
  css,
  /main\.main-surface:not\(\.dream-skin-home-shell\)\s*>\s*\*\s*\{[^}]*\bposition\s*:/,
  "Task-route child layering must not overwrite the native header position.",
);

assert.doesNotMatch(
  css,
  /background-image:\s*var\(--dream-skin-art\),\s*var\(--dream-skin-art\)/,
  "The home hero must not stack duplicate copies of the selected image.",
);
assert.match(
  css,
  /data-dream-art-safe="left"[\s\S]{0,140}--ds-art-position:\s*100% var\(--ds-focus-y\);/,
  "A left text-safe image must preserve its right-side subject on narrower windows.",
);
assert.doesNotMatch(
  css,
  /background-size:\s*auto 100% !important;/,
  "Wide home artwork must not leave an unpainted half-card by fitting only to height.",
);
assert.doesNotMatch(
  css,
  /background-size:\s*100% 100%,\s*100% 100%,\s*100% auto;/,
  "Wide task artwork must cover the full route instead of ending above the composer.",
);
assert.match(
  css,
  /data-dream-art-task-mode="ambient"[\s\S]{0,500}body\s*\{[\s\S]{0,500}background-image:\s*var\(--dream-skin-art\) !important;[\s\S]{0,200}background-size:\s*cover !important;/,
  "Wide ambient task artwork should cover the full application window.",
);
assert.match(
  css,
  /data-dream-task-mode="banner"[\s\S]{0,900}body\s*\{[\s\S]{0,500}background-image:\s*var\(--dream-skin-art\) !important;[\s\S]{0,200}background-size:\s*cover !important;/,
  "Wide banner task artwork should use the same full-window wallpaper contract as ambient routes.",
);
assert.match(
  css,
  /data-dream-art-wide="true"\]:has\(main\.main-surface\.dream-skin-home-shell\)[\s\S]{0,100}body\s*\{[\s\S]{0,300}background-image:\s*var\(--dream-skin-art\) !important;/,
  "Wide home artwork should use the same full-window image as utility routes.",
);
assert.match(
  css,
  /data-dream-art-wide="true"\]:has\(main\.main-surface\.dream-skin-home-shell\)[\s\S]{0,120}body\s*\{[\s\S]{0,260}background-position:\s*var\(--ds-art-position\) !important;/,
  "Wide home artwork must honor the configured focal point instead of forcing a centered crop.",
);
assert.match(
  css,
  /data-dream-art-task-mode="ambient"[\s\S]{0,260}data-dream-art-wide="true"\]:has\(main\.main-surface:not\(\.dream-skin-home-shell\)\)[\s\S]{0,120}body\s*\{[\s\S]{0,260}background-position:\s*var\(--ds-art-position\) !important;/,
  "Wide task artwork must retain the same focal point as the home route.",
);
assert.match(
  css,
  /data-dream-art-wide="true"\]\s+\.composer-surface-chrome\s*\{[\s\S]{0,500}backdrop-filter:\s*none !important;/,
  "Wide artwork should use one uniform composer surface without a split blur layer.",
);
assert.match(
  css,
  /--ds-immersive-composer-solid:\s*rgb\(var\(--ds-panel-rgb\) \/ \.74\);/,
  "The light composer should retain enough transparency to reveal the selected artwork.",
);
assert.match(
  css,
  /data-dream-shell="light"\]\[data-dream-art-wide="true"\][\s\S]{0,100}\.composer-surface-chrome\s*\{[\s\S]{0,400}backdrop-filter:\s*blur\(8px\) saturate\(102%\) !important;/,
  "The translucent light composer should softly separate text from detailed artwork.",
);
assert.match(
  template,
  /\[class\*="_homeUtilityBar_"\][\s\S]{0,500}dream-skin-home-utility/,
  "The renderer should give the current native home utility bar a stable theme class.",
);
assert.match(
  css,
  /\.dream-skin-home:has\(\.dream-skin-home-utility\)[\s\S]{0,120}\.composer-surface-chrome\s*\{[\s\S]{0,180}border-radius:\s*0 0 22px 22px !important;/,
  "The home utility bar and composer should render as one continuous control.",
);
assert.match(
  css,
  /\.composer-surface-chrome button:not\(\[class~="bg-token-foreground"\]\)[\s\S]{0,100}color:\s*var\(--ds-muted\) !important;/,
  "Composer controls must remain readable when Codex native tokens lag behind a forced dark appearance.",
);
assert.match(
  css,
  /\.composer-surface-chrome button:not\(\[class~="bg-token-foreground"\]\) \*\s*\{[\s\S]{0,80}color:\s*currentColor !important;/,
  "Nested labels inside composer controls must inherit the corrected theme color.",
);
assert.match(
  css,
  /home-suggestions button \[class~="text-token-text-primary"\]\s*\{[\s\S]{0,80}color:\s*var\(--ds-text\) !important;/,
  "Home suggestion labels must override native light-shell text tokens with the selected theme color.",
);
assert.match(
  css,
  /main\.main-surface:has\(> #codex-dream-skin-audio\) \.dream-skin-home\s*\{[\s\S]{0,100}z-index:\s*1;/,
  "The WebGL background must stay behind the home route content.",
);
assert.match(
  css,
  /\.composer-surface-chrome p\.placeholder::after\s*\{[\s\S]{0,120}color:\s*rgb\(var\(--ds-muted-rgb\) \/ \.82\) !important;[\s\S]{0,80}opacity:\s*1 !important;/,
  "Composer placeholder text must not inherit a stale native color with double opacity.",
);
assert.match(
  css,
  /header\.app-header-tint\s*\{[\s\S]{0,180}background:\s*transparent !important;/,
  "Wide artwork should not paint a separate opaque header band.",
);
assert.match(
  css,
  /\.thread-scroll-container \.bg-gradient-to-t\.from-token-main-surface-primary\s*\{[\s\S]{0,100}background:\s*transparent !important;/,
  "Wide artwork should remove the native opaque fade behind the sticky composer.",
);
assert.match(
  css,
  /div\.sticky:has\(input\[type="text"\]\)[\s\S]{0,100}background:\s*transparent !important;/,
  "Search routes should not retain the native opaque sticky band.",
);
assert.match(
  css,
  /\[class~="bg-token-main-surface-primary"\]\[class~="h-full"\]\[class~="w-full"\][\s\S]{0,100}background:\s*transparent !important;/,
  "Full-size utility route wrappers should not hide the selected artwork.",
);

function createStyleDeclaration() {
  const values = new Map();
  return {
    values,
    getPropertyValue(name) { return values.get(name) ?? ""; },
    setProperty(name, value) { values.set(name, value); },
    removeProperty(name) { values.delete(name); },
  };
}

function createClassList(initial = []) {
  const values = new Set(initial);
  return {
    values,
    add(...names) { for (const name of names) values.add(name); },
    remove(...names) { for (const name of names) values.delete(name); },
    contains(name) { return values.has(name); },
    toggle(name, enabled) {
      if (enabled) values.add(name);
      else values.delete(name);
    },
  };
}

function createFakeWebGL({ compile = true, link = true } = {}) {
  let nextId = 1;
  const live = {
    shaders: new Set(),
    programs: new Set(),
    vertexArrays: new Set(),
    buffers: new Set(),
  };
  const deleted = {
    shaders: new Set(),
    programs: new Set(),
    vertexArrays: new Set(),
    buffers: new Set(),
  };
  const allocations = new Map();
  const makeResource = (kind, collection, details = {}) => {
    const resource = { kind, id: nextId++, ...details };
    live[collection].add(resource);
    return resource;
  };
  const requireLive = (collection, resource, action) => {
    assert.ok(resource && live[collection].has(resource),
      `${action} requires a live ${collection.replace(/s$/, "")}.`);
  };
  const deleteResource = (collection, resource, action) => {
    requireLive(collection, resource, action);
    live[collection].delete(resource);
    deleted[collection].add(resource);
  };
  let currentProgram = null;
  let currentVertexArray = null;
  const boundBuffers = new Map();
  const calls = {
    contextOptions: null,
    shaderSources: [],
    bufferData: [],
    bufferSubData: [],
    bufferOverruns: [],
    draws: [],
    blendFuncSeparate: [],
    viewports: [],
    uniforms: new Map(),
    deletedBuffers: 0,
    deletedPrograms: 0,
    deletedShaders: 0,
    deletedVertexArrays: 0,
  };
  const gl = {
    VERTEX_SHADER: 0x8B31,
    FRAGMENT_SHADER: 0x8B30,
    COMPILE_STATUS: 0x8B81,
    LINK_STATUS: 0x8B82,
    ARRAY_BUFFER: 0x8892,
    STATIC_DRAW: 0x88E4,
    DYNAMIC_DRAW: 0x88E8,
    FLOAT: 0x1406,
    TRIANGLES: 0x0004,
    COLOR_BUFFER_BIT: 0x4000,
    DEPTH_BUFFER_BIT: 0x0100,
    DEPTH_TEST: 0x0B71,
    CULL_FACE: 0x0B44,
    BLEND: 0x0BE2,
    LEQUAL: 0x0203,
    BACK: 0x0405,
    SRC_ALPHA: 0x0302,
    ONE: 1,
    ONE_MINUS_SRC_ALPHA: 0x0303,
    createShader(type) {
      return makeResource("shader", "shaders", { type, compiled: false, source: "" });
    },
    shaderSource(shader, source) {
      requireLive("shaders", shader, "shaderSource");
      shader.source = source;
      calls.shaderSources.push(source);
    },
    compileShader(shader) {
      requireLive("shaders", shader, "compileShader");
      shader.compiled = compile;
    },
    getShaderParameter(shader, parameter) {
      requireLive("shaders", shader, "getShaderParameter");
      assert.equal(parameter, gl.COMPILE_STATUS);
      return shader.compiled;
    },
    deleteShader(shader) {
      deleteResource("shaders", shader, "deleteShader");
      calls.deletedShaders += 1;
    },
    createProgram() {
      return makeResource("program", "programs", { attached: new Set(), linked: false });
    },
    attachShader(program, shader) {
      requireLive("programs", program, "attachShader");
      requireLive("shaders", shader, "attachShader");
      program.attached.add(shader);
    },
    linkProgram(program) {
      requireLive("programs", program, "linkProgram");
      program.linked = link && program.attached.size === 2
        && [...program.attached].every((shader) => shader.compiled);
    },
    getProgramParameter(program, parameter) {
      requireLive("programs", program, "getProgramParameter");
      assert.equal(parameter, gl.LINK_STATUS);
      return program.linked;
    },
    deleteProgram(program) {
      deleteResource("programs", program, "deleteProgram");
      if (currentProgram === program) currentProgram = null;
      calls.deletedPrograms += 1;
    },
    createVertexArray() {
      return makeResource("vertex-array", "vertexArrays", { attributes: new Map() });
    },
    bindVertexArray(vertexArray) {
      if (vertexArray !== null) requireLive("vertexArrays", vertexArray, "bindVertexArray");
      currentVertexArray = vertexArray;
    },
    deleteVertexArray(vertexArray) {
      deleteResource("vertexArrays", vertexArray, "deleteVertexArray");
      if (currentVertexArray === vertexArray) currentVertexArray = null;
      calls.deletedVertexArrays += 1;
    },
    createBuffer() { return makeResource("buffer", "buffers"); },
    bindBuffer(target, buffer) {
      assert.equal(target, gl.ARRAY_BUFFER);
      if (buffer !== null) requireLive("buffers", buffer, "bindBuffer");
      boundBuffers.set(target, buffer);
    },
    bufferData(target, data, usage) {
      const buffer = boundBuffers.get(target);
      requireLive("buffers", buffer, "bufferData");
      const bytes = typeof data === "number" ? data : data.byteLength;
      allocations.set(buffer, bytes);
      calls.bufferData.push({
        target,
        buffer,
        bytes,
        usage,
      });
    },
    bufferSubData(target, offset, data) {
      const buffer = boundBuffers.get(target);
      requireLive("buffers", buffer, "bufferSubData");
      const allocationBytes = allocations.get(buffer);
      assert.ok(Number.isInteger(allocationBytes), "bufferSubData requires allocated storage.");
      const end = offset + data.byteLength;
      const outOfBounds = offset < 0 || end > allocationBytes;
      const record = {
        target,
        buffer,
        offset,
        end,
        allocationBytes,
        outOfBounds,
        data,
        values: new Float32Array(data),
      };
      calls.bufferSubData.push(record);
      if (outOfBounds) calls.bufferOverruns.push(record);
      assert.equal(outOfBounds, false, "bufferSubData must stay within fixed GPU storage.");
    },
    deleteBuffer(buffer) {
      deleteResource("buffers", buffer, "deleteBuffer");
      allocations.delete(buffer);
      for (const [target, bound] of boundBuffers) {
        if (bound === buffer) boundBuffers.set(target, null);
      }
      calls.deletedBuffers += 1;
    },
    enableVertexAttribArray(index) {
      requireLive("vertexArrays", currentVertexArray, "enableVertexAttribArray");
      const attribute = currentVertexArray.attributes.get(index) || {};
      currentVertexArray.attributes.set(index, { ...attribute, enabled: true });
    },
    vertexAttribPointer(index, size, type, normalized, stride, offset) {
      requireLive("vertexArrays", currentVertexArray, "vertexAttribPointer");
      const buffer = boundBuffers.get(gl.ARRAY_BUFFER);
      requireLive("buffers", buffer, "vertexAttribPointer");
      const attribute = currentVertexArray.attributes.get(index) || {};
      currentVertexArray.attributes.set(index, {
        ...attribute, buffer, size, type, normalized, stride, offset,
      });
    },
    vertexAttribDivisor() {},
    getUniformLocation(program, name) {
      requireLive("programs", program, "getUniformLocation");
      return { program, name };
    },
    useProgram(program) {
      if (program !== null) {
        requireLive("programs", program, "useProgram");
        assert.equal(program.linked, true, "useProgram requires a linked program.");
      }
      currentProgram = program;
    },
    uniformMatrix4fv(location, _transpose, value) {
      assert.equal(location.program, currentProgram);
      calls.uniforms.set(location.name, new Float32Array(value));
    },
    uniform4f(location, ...value) {
      assert.equal(location.program, currentProgram);
      calls.uniforms.set(location.name, value);
    },
    uniform4fv(location, value) {
      assert.equal(location.program, currentProgram);
      calls.uniforms.set(location.name, new Float32Array(value));
    },
    uniform2f(location, ...value) {
      assert.equal(location.program, currentProgram);
      calls.uniforms.set(location.name, value);
    },
    uniform1f(location, value) {
      assert.equal(location.program, currentProgram);
      calls.uniforms.set(location.name, value);
    },
    viewport(...value) { calls.viewports.push(value); },
    clearColor() {},
    clear() {},
    enable() {},
    depthFunc() {},
    cullFace() {},
    blendFunc() {},
    blendFuncSeparate(...value) { calls.blendFuncSeparate.push(value); },
    depthMask() {},
    drawArraysInstanced(mode, first, count, instances) {
      requireLive("programs", currentProgram, "drawArraysInstanced");
      assert.equal(currentProgram.linked, true);
      requireLive("vertexArrays", currentVertexArray, "drawArraysInstanced");
      const arrayBuffer = boundBuffers.get(gl.ARRAY_BUFFER);
      requireLive("buffers", arrayBuffer, "drawArraysInstanced");
      calls.draws.push({
        tuple: [mode, first, count, instances],
        program: currentProgram,
        vertexArray: currentVertexArray,
        arrayBuffer,
      });
    },
  };
  return {
    gl,
    calls,
    resources: {
      live,
      deleted,
      allocations,
      boundBuffers,
      state: {
        get currentProgram() { return currentProgram; },
        get currentVertexArray() { return currentVertexArray; },
        get boundArrayBuffer() { return boundBuffers.get(gl.ARRAY_BUFFER) ?? null; },
      },
    },
  };
}

function createFixture(theme, {
  nativeShell = "light",
  analysisFixture = null,
  analysisCache = null,
  animationFrame = false,
  webgl2 = null,
  canvas2d = true,
  reducedMotion = false,
  hidden = false,
  innerWidth = 1280,
  innerHeight = 800,
  devicePixelRatio = 1,
  composerRect = null,
  contentRect = null,
  artSafe = null,
} = {}) {
  let fixtureShell = nativeShell;
  const nodes = new Map();
  const connectedNodes = new Set();
  const createdCanvases = [];
  const attributes = new Map();
  if (artSafe !== null) attributes.set("data-dream-art-safe", String(artSafe));
  const bodyAttributes = new Map();
  const observers = [];
  const resizeObservers = [];
  const timers = new Map();
  const animationFrames = new Map();
  const documentListeners = new Map();
  const mediaQueries = new Map();
  let nextTimer = 1;
  let nextFrame = 1;
  let nextBlob = 1;
  let clockMs = 0;
  let fixtureHidden = hidden;
  const connectNode = (node, parent) => {
    node.parentElement = parent;
    node.isConnected = true;
    connectedNodes.add(node);
    if (node.id) nodes.set(node.id, node);
  };
  const rootStyle = createStyleDeclaration();
  const root = {
    className: nativeShell === "dark" ? "electron-dark" : "electron-light",
    classList: createClassList(),
    style: rootStyle,
    appendChild(node) {
      connectNode(node, root);
    },
    getAttribute(name) { return attributes.get(name) ?? null; },
    setAttribute(name, value) { attributes.set(name, String(value)); },
    removeAttribute(name) { attributes.delete(name); },
  };
  const body = {
    className: "",
    appendChild(node) {
      connectNode(node, body);
    },
    getAttribute(name) { return bodyAttributes.get(name) ?? null; },
    setAttribute(name, value) { bodyAttributes.set(name, String(value)); },
  };
  const shellBox = { left: 280, top: 36, width: 1000, height: 764 };
  const shellMain = {
    classList: createClassList(),
    prepend(node) {
      connectNode(node, shellMain);
    },
    getBoundingClientRect() {
      return { ...shellBox };
    },
  };
  const composerNode = composerRect ? {
    getBoundingClientRect() { return { ...composerRect }; },
  } : null;
  const contentNode = contentRect ? {
    getBoundingClientRect() { return { ...contentRect }; },
  } : null;

  const createElement = (tagName) => {
    const childNodes = new Map();
    const elementAttributes = new Map();
    const eventListeners = new Map();
    const element = {
      tagName: String(tagName).toUpperCase(),
      id: "",
      dataset: {},
      style: createStyleDeclaration(),
      classList: createClassList(),
      parentElement: null,
      isConnected: false,
      tabIndex: 0,
      textContent: "",
      innerHTML: "",
      setAttribute(name, value) { elementAttributes.set(name, String(value)); },
      getAttribute(name) { return elementAttributes.get(name) ?? null; },
      addEventListener(type, callback) {
        if (!eventListeners.has(type)) eventListeners.set(type, new Set());
        eventListeners.get(type).add(callback);
      },
      removeEventListener(type, callback) {
        eventListeners.get(type)?.delete(callback);
      },
      dispatchEvent(event) {
        for (const callback of eventListeners.get(event.type) ?? []) callback(event);
      },
      listenerCount(type) {
        return eventListeners.get(type)?.size ?? 0;
      },
      querySelector(selector) {
        if (!childNodes.has(selector)) childNodes.set(selector, { textContent: "" });
        return childNodes.get(selector);
      },
      remove() {
        element.isConnected = false;
        connectedNodes.delete(element);
        if (element.id && nodes.get(element.id) === element) nodes.delete(element.id);
      },
    };
    if (tagName === "canvas") {
      createdCanvases.push(element);
      element.width = 0;
      element.height = 0;
      element.drawCalls = 0;
      element.fillRects = [];
      let contextKind = null;
      let contextValue = null;
      element.getContext = (kind, options) => {
        if (contextKind && contextKind !== kind) return null;
        if (kind === "webgl2") {
          if (!webgl2) return null;
          contextKind = kind;
          contextValue = webgl2.gl;
          webgl2.calls.contextOptions = options;
          return contextValue;
        }
        if (kind !== "2d" || !canvas2d) return null;
        if (!contextValue) {
          contextKind = kind;
          contextValue = {
            clearRect() {},
            drawImage() {},
            fillRect(...rect) {
              element.drawCalls += 1;
              element.fillRects.push({
                rect,
                alpha: this.globalAlpha,
                composite: this.globalCompositeOperation,
              });
            },
            getImageData() {
              return { data: analysisFixture?.pixels ?? new Uint8ClampedArray(0) };
            },
            fillStyle: "",
            globalAlpha: 1,
            globalCompositeOperation: "source-over",
          };
        }
        return contextValue;
      };
      element.contextKind = () => contextKind;
    }
    return element;
  };

  const document = {
    documentElement: root,
    head: root,
    body,
    hidden: fixtureHidden,
    createElement,
    addEventListener(type, callback) {
      if (!documentListeners.has(type)) documentListeners.set(type, new Set());
      documentListeners.get(type).add(callback);
    },
    removeEventListener(type, callback) {
      documentListeners.get(type)?.delete(callback);
    },
    dispatchEvent(event) {
      for (const callback of documentListeners.get(event.type) ?? []) callback(event);
    },
    getElementById(id) { return nodes.get(id) ?? null; },
    querySelector(selector) {
      if (selector === "main.main-surface" || selector === "main") return shellMain;
      if (selector === ".composer-surface-chrome") return composerNode;
      if (selector === ".thread-scroll-container" || selector === "[role='main']") {
        return contentNode;
      }
      return null;
    },
    querySelectorAll(selector) {
      if (selector.startsWith("#")) {
        const id = selector.slice(1);
        return [...connectedNodes].filter((node) => node.id === id && node.isConnected);
      }
      return [];
    },
  };
  const revokedUrls = [];
  const window = {
    addEventListener() {},
    removeEventListener() {},
    matchMedia(query) {
      if (!mediaQueries.has(query)) {
        const listeners = new Set();
        mediaQueries.set(query, {
          media: query,
          get matches() {
            return query.includes("prefers-reduced-motion")
              ? reducedMotion : fixtureShell === "dark";
          },
          addEventListener(_type, callback) { listeners.add(callback); },
          removeEventListener(_type, callback) { listeners.delete(callback); },
          listenerCount() { return listeners.size; },
        });
      }
      return mediaQueries.get(query);
    },
  };
  if (analysisCache) window.__CODEX_DREAM_SKIN_ANALYSIS_CACHE__ = analysisCache;
  if (analysisFixture) {
    window.Image = class {
      naturalWidth = analysisFixture.naturalWidth;
      naturalHeight = analysisFixture.naturalHeight;
      set src(_) { this.onload(); }
    };
  }
  const context = {
    window,
    document,
    MutationObserver: class {
      constructor(callback) {
        this.callback = callback;
        observers.push(this);
      }
      observe() {}
      disconnect() {}
    },
    ResizeObserver: class {
      constructor(callback) {
        this.callback = callback;
        this.target = null;
        resizeObservers.push(this);
      }
      observe(target) { this.target = target; }
      disconnect() { this.target = null; }
    },
    URL: {
      createObjectURL() { return `blob:fixture-${nextBlob++}`; },
      revokeObjectURL(value) { revokedUrls.push(value); },
    },
    Blob,
    Uint8Array,
    atob,
    getComputedStyle(node) {
      const skinShell = root.classList.contains("codex-dream-skin")
        ? (attributes.get("data-dream-shell") || "dark") : fixtureShell;
      return {
        colorScheme: skinShell,
        backgroundColor: fixtureShell === "dark" ? "rgb(24, 24, 27)" : "rgb(250, 250, 250)",
        pointerEvents: node?.style?.getPropertyValue?.("pointer-events") || "auto",
      };
    },
    setInterval: () => 1,
    clearInterval() {},
    setTimeout(callback, delay) {
      const id = ++nextTimer;
      timers.set(id, { callback, delay });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    cancelAnimationFrame() {},
    performance: { now: () => clockMs },
    innerWidth,
    innerHeight,
    devicePixelRatio,
  };
  if (animationFrame) {
    context.requestAnimationFrame = (callback) => {
      const id = nextFrame++;
      animationFrames.set(id, callback);
      return id;
    };
    context.cancelAnimationFrame = (id) => { animationFrames.delete(id); };
  }
  const payloadFor = (nextTheme, cssText = ".fixture { color: blue; }") => template
    .replace("__DREAM_SKIN_CSS_JSON__", JSON.stringify(cssText))
    .replace("__DREAM_SKIN_ART_JSON__", JSON.stringify("data:image/png;base64,AA=="))
    .replace("__DREAM_SKIN_THEME_JSON__", JSON.stringify(nextTheme))
    .replace("__DREAM_SKIN_VERSION_JSON__", JSON.stringify("test"))
    .replace("__DREAM_SKIN_STYLE_REVISION_JSON__", JSON.stringify(cssText))
    .replace(
      "__DREAM_SKIN_PAYLOAD_REVISION_JSON__",
      JSON.stringify(`${nextTheme.id}:${cssText}`),
    );
  const flushTimers = (maximumDelay = Infinity) => {
    const pending = [...timers.entries()].filter(([, timer]) => timer.delay <= maximumDelay);
    for (const [id, timer] of pending) {
      timers.delete(id);
      timer.callback();
    }
  };
  const flushAnimationFrames = (timestamp = clockMs + 16.667) => {
    clockMs = timestamp;
    const pending = [...animationFrames.entries()];
    animationFrames.clear();
    for (const [, callback] of pending) callback(timestamp);
  };

  return {
    animationFrames,
    attributes,
    body,
    bodyAttributes,
    connectedNodes,
    composerNode,
    contentNode,
    context,
    createdCanvases,
    document,
    documentListeners,
    flushTimers,
    flushAnimationFrames,
    nodes,
    mediaQueries,
    observers,
    payload: payloadFor(theme),
    payloadFor,
    revokedUrls,
    resizeObservers,
    root,
    rootStyle,
    shellBox,
    timers,
    window,
    setClock(value) { clockMs = Number(value); },
    setHidden(value) {
      fixtureHidden = Boolean(value);
      document.hidden = fixtureHidden;
    },
    setViewport({ width, height, pixelRatio = context.devicePixelRatio }) {
      context.innerWidth = width;
      context.innerHeight = height;
      context.devicePixelRatio = pixelRatio;
    },
    setNativeShell(value) { fixtureShell = value; },
  };
}

const defaults = createFixture({
  id: "default-contract",
  appearance: "auto",
  art: { safeArea: "auto", taskMode: "auto" },
});
const defaultResult = vm.runInNewContext(defaults.payload, defaults.context);
assert.equal(defaultResult.installed, true);
assert.equal(defaults.attributes.get("data-dream-shell"), "light");
assert.equal(defaults.attributes.get("data-dream-art-safe-area"), "center");
assert.equal(defaults.attributes.get("data-dream-art-task-mode"), "ambient");
assert.equal(defaults.attributes.get("data-dream-art-ready"), "false");
assert.equal(defaults.rootStyle.values.get("--dream-art-position"), "50.00% 50.00%");
const defaultMetrics = defaults.window.__CODEX_DREAM_SKIN_STATE__.metrics;
assert.equal(defaultMetrics.rootPasses, 1);
assert.equal(defaultMetrics.routePasses, 1);
assert.equal(defaultMetrics.layoutReads, 1);
for (let index = 0; index < 50; index += 1) defaults.observers[0].callback([]);
assert.equal(defaults.timers.size, 1, "Mutation bursts should coalesce into one scheduled ensure.");
defaults.flushTimers(64);
assert.equal(defaultMetrics.rootPasses, 1, "Subtree mutations must not recompute root theme tokens.");
assert.equal(defaultMetrics.routePasses, 2);
assert.equal(defaultMetrics.layoutReads, 1, "Subtree mutations must not force shell layout reads.");
assert.equal(defaults.resizeObservers.length, 1);
assert.ok(defaults.resizeObservers[0].target);
defaults.shellBox.left = 196;
defaults.shellBox.width = 1084;
defaults.resizeObservers[0].callback([]);
defaults.flushTimers(64);
assert.equal(defaultMetrics.layoutReads, 2, "Shell ResizeObserver changes must refresh chrome geometry.");
const defaultChrome = defaults.nodes.get("codex-dream-skin-chrome");
assert.equal(defaultChrome.style.values.get("left"), "196px");
assert.equal(defaultChrome.style.values.get("width"), "1084px");

// Auto appearance must continue following the native shell after the skin is
// already installed. The fixture makes the injected root color-scheme win
// whenever our class remains on <html>, so a temporary native probe is needed
// for each light → dark → light transition.
const shellFollow = createFixture({
  id: "shell-follow",
  appearance: "auto",
  art: { safeArea: "auto", taskMode: "auto" },
});
shellFollow.root.className = "";
vm.runInNewContext(shellFollow.payload, shellFollow.context);
assert.equal(shellFollow.attributes.get("data-dream-shell"), "light");
shellFollow.setNativeShell("dark");
shellFollow.window.__CODEX_DREAM_SKIN_STATE__.ensure();
assert.equal(shellFollow.attributes.get("data-dream-shell"), "dark");
shellFollow.setNativeShell("light");
shellFollow.window.__CODEX_DREAM_SKIN_STATE__.ensure();
assert.equal(shellFollow.attributes.get("data-dream-shell"), "light");

defaults.root.className = "";
defaults.body.setAttribute("data-theme", "dark");
defaults.observers[1].callback([{ type: "attributes", target: defaults.body }]);
defaults.flushTimers(64);
assert.equal(defaults.attributes.get("data-dream-shell"), "dark", "Body theme changes must apply without the fallback interval.");

const synchronousWide = createFixture({
  id: "synchronous-wide",
  appearance: "auto",
  art: { safeArea: "auto", taskMode: "auto" },
  artKey: "wide-art",
  artMetadata: {
    width: 2400,
    height: 1350,
    ratio: 2400 / 1350,
    wide: true,
    aspect: "wide",
    taskMode: "ambient",
  },
});
vm.runInNewContext(synchronousWide.payload, synchronousWide.context);
assert.equal(synchronousWide.attributes.get("data-dream-art-wide"), "true");
assert.equal(synchronousWide.attributes.get("data-dream-art-aspect"), "wide");
assert.equal(synchronousWide.attributes.get("data-dream-art-task-mode"), "ambient");
assert.equal(synchronousWide.attributes.get("data-dream-art-ready"), "false");

const cachedAnalysis = {
  width: 2400,
  height: 1350,
  ratio: 2400 / 1350,
  wide: true,
  aspect: "wide",
  taskMode: "ambient",
  safeArea: "left",
  focusX: 0.72,
  focusY: 0.48,
  accentRgb: { r: 180, g: 90, b: 110 },
};
const cached = createFixture({
  id: "cached-wide",
  appearance: "auto",
  art: { safeArea: "auto", taskMode: "auto" },
  artKey: "cached-art",
  artMetadata: synchronousWide.window.__CODEX_DREAM_SKIN_STATE__.artMetadata,
}, { analysisCache: new Map([["cached-art", cachedAnalysis]]) });
vm.runInNewContext(cached.payload, cached.context);
assert.equal(cached.attributes.get("data-dream-art-ready"), "true");
assert.equal(cached.attributes.get("data-dream-art-safe-area"), "left");
assert.equal(cached.window.__CODEX_DREAM_SKIN_STATE__.metrics.analysisCacheHits, 1);
assert.equal(cached.window.__CODEX_DREAM_SKIN_STATE__.metrics.analysisRuns, 0);

const previousWideState = synchronousWide.window.__CODEX_DREAM_SKIN_STATE__;
const stableStyle = synchronousWide.nodes.get("codex-dream-skin-style");
vm.runInNewContext(synchronousWide.payloadFor({
  id: "switched-wide",
  appearance: "dark",
  art: { safeArea: "right", taskMode: "ambient" },
  artKey: "switched-art",
  artMetadata: {
    width: 2400,
    height: 1350,
    ratio: 2400 / 1350,
    wide: true,
    aspect: "wide",
    taskMode: "ambient",
  },
}, ".fixture { color: red; }"), synchronousWide.context);
assert.equal(synchronousWide.nodes.get("codex-dream-skin-style"), stableStyle);
assert.equal(stableStyle.textContent, ".fixture { color: red; }");
assert.equal(stableStyle.dataset.dreamSkinVersion, "test");
assert.equal(synchronousWide.rootStyle.values.get("--dream-skin-art"), 'url("blob:fixture-2")');
assert.deepEqual(synchronousWide.revokedUrls, ["blob:fixture-1"]);
assert.equal(previousWideState.cleanup(), false, "An old async cleanup must not remove the new theme.");

const brightPixels = new Uint8ClampedArray(96 * 32 * 4);
for (let offset = 0; offset < brightPixels.length; offset += 4) {
  brightPixels[offset] = 245;
  brightPixels[offset + 1] = 224;
  brightPixels[offset + 2] = 224;
  brightPixels[offset + 3] = 255;
}
const nativeDark = createFixture({
  id: "native-dark-contract",
  appearance: "auto",
  art: { safeArea: "auto", taskMode: "auto" },
}, {
  nativeShell: "dark",
  analysisFixture: { naturalWidth: 2400, naturalHeight: 800, pixels: brightPixels },
});
vm.runInNewContext(nativeDark.payload, nativeDark.context);
await Promise.resolve();
await Promise.resolve();
nativeDark.window.__CODEX_DREAM_SKIN_STATE__.ensure();
assert.equal(nativeDark.window.__CODEX_DREAM_SKIN_STATE__.analysis.shell, "light");
assert.equal(nativeDark.attributes.get("data-dream-shell"), "dark");
assert.match(nativeDark.rootStyle.values.get("--ds-bg"), /^#[0-9a-f]{6}$/);
assert.ok(Number.parseInt(nativeDark.rootStyle.values.get("--ds-bg").slice(1), 16) < 0x303030);

const explicit = createFixture({
  id: "explicit-contract",
  appearance: "dark",
  art: { focusX: 0.15, focusY: 0.8, safeArea: "none", taskMode: "off" },
});
const explicitResult = vm.runInNewContext(explicit.payload, explicit.context);
assert.equal(explicitResult.shell, "dark");
assert.equal(explicit.attributes.get("data-dream-shell"), "dark");
assert.equal(explicit.attributes.get("data-dream-art-safe-area"), "none");
assert.equal(explicit.attributes.get("data-dream-art-safe"), "none");
assert.equal(explicit.attributes.get("data-dream-art-task-mode"), "off");
assert.equal(explicit.rootStyle.values.get("--dream-art-position"), "15.00% 80.00%");
assert.equal(explicit.window.__CODEX_DREAM_SKIN_STATE__.analysis, null);

const banner = createFixture({
  id: "banner-contract",
  appearance: "auto",
  art: { safeArea: "left", taskMode: "banner" },
  artMetadata: {
    width: 2560,
    height: 1440,
    ratio: 2560 / 1440,
    wide: true,
    aspect: "ultrawide",
    taskMode: "banner",
    safeArea: "left",
    focusX: 0.72,
    focusY: 0.44,
  },
});
vm.runInNewContext(banner.payload, banner.context);
assert.equal(banner.attributes.get("data-dream-art-wide"), "true");
assert.equal(banner.attributes.get("data-dream-art-task-mode"), "banner");
assert.equal(banner.attributes.get("data-dream-task-mode"), "banner");

const audioFrame = (sequence, overrides = {}) => ({
  type: "features",
  protocolVersion: 1,
  sequence,
  monotonicMs: (sequence - 1) * (1000 / 30),
  rms: 0.4,
  peak: 0.6,
  bass: 0.5,
  mid: 0.4,
  treble: 0.3,
  beat: false,
  bands: Array.from({ length: 64 }, (_, index) => ((sequence + index) % 20) / 20),
  ...overrides,
});

const assertArrayClose = (actual, expected, message, tolerance = 1e-5) => {
  assert.equal(actual?.length, expected.length, message);
  for (let index = 0; index < expected.length; index += 1) {
    assert.ok(Math.abs(actual[index] - expected[index]) < tolerance,
      `${message}: index ${index} expected ${expected[index]}, received ${actual[index]}`);
  }
};

const opaqueCssColors = (value) => [...value.matchAll(/#([0-9a-f]{6})\b|rgb\(([^)]+)\)/gi)]
  .map((match) => {
    if (match[1]) {
      return [0, 2, 4].map((offset) => Number.parseInt(match[1].slice(offset, offset + 2), 16));
    }
    const components = match[2].trim().split(/[\s,]+/).filter(Boolean);
    if (components.length !== 3) return null;
    return components.map((component) => (
      component.endsWith("%")
        ? Number.parseFloat(component) * 2.55
        : Number.parseFloat(component)
    ));
  })
  .filter((color) => color?.every(Number.isFinite));

const voxelGL = createFakeWebGL();
const voxelFixture = createFixture({
  id: "audio-voxel-webgl2",
  appearance: "dark",
  art: { safeArea: "center", taskMode: "ambient" },
  shader: "SENTINEL_MUST_NOT_REACH_GLSL",
}, {
  animationFrame: true,
  webgl2: voxelGL,
  innerWidth: 1920,
  innerHeight: 1080,
  devicePixelRatio: 2,
  composerRect: { left: 720, top: 780, width: 720, height: 180 },
  contentRect: { left: 480, top: 120, width: 1200, height: 720 },
  artSafe: "center",
});
vm.runInNewContext(voxelFixture.payload, voxelFixture.context);
const voxelState = voxelFixture.window.__CODEX_DREAM_SKIN_STATE__;
assert.equal(voxelState.audio.snapshot().active, false);

assert.equal(voxelState.audio.push(audioFrame(1), { fps: 30 }).backend, "webgl2");
assert.equal(voxelState.audio.push(audioFrame(2), { fps: 30 }).replaced, true);
assert.equal(voxelState.audio.push(audioFrame(3), { fps: 30 }).replaced, true);
assert.equal(voxelFixture.animationFrames.size, 1, "Voxel pushes must keep one latest-only RAF.");
const voxelCanvas = voxelFixture.nodes.get("codex-dream-skin-audio");
assert.equal(voxelCanvas.contextKind(), "webgl2");
assert.equal(voxelCanvas.getAttribute("aria-hidden"), "true");
assert.equal(voxelCanvas.tabIndex, -1);
assert.equal(voxelCanvas.style.getPropertyValue("position"), "fixed");
assert.equal(voxelCanvas.style.getPropertyValue("inset"), "0");
assert.equal(voxelCanvas.style.getPropertyValue("pointer-events"), "none");
assert.equal(voxelCanvas.style.getPropertyValue("user-select"), "none");
assert.equal(voxelCanvas.style.getPropertyValue("contain"), "strict");
const voxelBackground = voxelCanvas.style.getPropertyValue("background");
assert.doesNotMatch(
  voxelBackground,
  /\brgba\(|\bhsla\(|\btransparent\b|#[0-9a-f]{4}\b|#[0-9a-f]{8}\b|\([^)]*\/\s*[\d.]+%?[^)]*\)/i,
  "The voxel canvas background must use fully opaque color stops.",
);
const voxelBackgroundColors = opaqueCssColors(voxelBackground);
assert.ok(voxelBackgroundColors.length >= 2,
  "The voxel canvas background must expose opaque near-black color stops.");
for (const [red, green, blue] of voxelBackgroundColors) {
  const luminance = red * 0.2126 + green * 0.7152 + blue * 0.0722;
  assert.ok(blue >= red && blue >= green && Math.max(red, green, blue) <= 80 && luminance < 34,
    `Voxel background stop rgb(${red}, ${green}, ${blue}) must stay near-black purple/navy.`);
}
assert.equal(voxelGL.calls.contextOptions.antialias, false);
assert.equal(voxelGL.calls.contextOptions.stencil, false);
assert.equal(voxelGL.calls.contextOptions.premultipliedAlpha, true);
assert.equal(voxelGL.calls.contextOptions.preserveDrawingBuffer, false);
assert.equal(voxelGL.calls.shaderSources.length, 2);
for (const source of voxelGL.calls.shaderSources) {
  assert.ok(source.startsWith("#version 300 es"));
  assert.doesNotMatch(source, /SENTINEL_MUST_NOT_REACH_GLSL/);
}
const voxelFragmentShader = voxelGL.calls.shaderSources.find((source) => (
  source.includes("out vec4 outColor")
));
assert.ok(voxelFragmentShader, "The voxel fragment shader must be captured by the GL harness.");
const tipThreshold = voxelFragmentShader.match(
  /float\s+tip\s*=\s*smoothstep\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([A-Za-z]\w*)\s*\)\s*;/,
);
assert.ok(tipThreshold, "The voxel shader must define a smooth top-cap threshold.");
assert.equal(tipThreshold[3], "vTop", "The top cap must be driven only by voxel-local vTop.");
assert.ok(Number(tipThreshold[1]) >= 0.85 && Number(tipThreshold[2]) >= 0.98
  && Number(tipThreshold[2]) <= 1,
"Gold and white highlights must stay concentrated on the voxel top cap.");
const highlightThreshold = (name) => voxelFragmentShader.match(new RegExp(
  `float\\s+${name}\\s*=\\s*smoothstep\\(\\s*([\\d.]+)\\s*,\\s*([\\d.]+)\\s*,[^;\\n]+\\)\\s*\\*\\s*tip\\s*;`,
));
const goldThreshold = highlightThreshold("goldMix");
const whiteThreshold = highlightThreshold("whiteMix");
assert.ok(goldThreshold && whiteThreshold,
  "Gold and white highlight gates must both be multiplied by the top cap.");
assert.ok(Number(goldThreshold[1]) >= 0.60 && Number(goldThreshold[2]) >= 0.95
  && Number(goldThreshold[2]) <= 1,
"Gold peaks must stay reserved for high-energy bins.");
assert.ok(Number(whiteThreshold[1]) >= 0.85 && Number(whiteThreshold[2]) >= 1
  && Number(whiteThreshold[2]) <= 1.12,
"White peaks must stay reserved for the strongest transients.");
assert.ok(Number(whiteThreshold[1]) > Number(goldThreshold[1])
  && Number(whiteThreshold[2]) > Number(goldThreshold[2]));
assert.equal(voxelGL.resources.live.shaders.size, 0,
  "Linked shaders must be released after setup.");
assert.equal(voxelGL.resources.live.programs.size, 1);
assert.equal(voxelGL.resources.live.vertexArrays.size, 1);
assert.equal(voxelGL.resources.live.buffers.size, 2);

voxelFixture.flushAnimationFrames(33.334);
let voxelSnapshot = voxelState.audio.snapshot();
assert.equal(voxelSnapshot.renderer.backend, "webgl2");
assert.equal(voxelSnapshot.renderer.columns, 48);
assert.equal(voxelSnapshot.renderer.rows, 18);
assert.equal(voxelSnapshot.renderer.instanceCapacity, 864);
assert.equal(voxelSnapshot.metrics.accepted, 3);
assert.equal(voxelSnapshot.metrics.drawn, 1);
assert.equal(voxelSnapshot.metrics.renderDropped, 2);
assert.equal(voxelSnapshot.metrics.lastDrawnSequence, 3);
assert.ok(voxelSnapshot.renderer.energy > 0 && voxelSnapshot.renderer.energy < 0.4);
const expectedDrawTuple = [voxelGL.gl.TRIANGLES, 0, 36, 864];
assert.deepEqual(
  voxelGL.calls.draws.map(({ tuple }) => tuple),
  [expectedDrawTuple, expectedDrawTuple],
  "Each visual frame must issue the main and glow instanced passes.",
);
assert.equal(voxelGL.calls.bufferData.length, 2, "GPU buffers must allocate only during setup.");
const instanceAllocation = voxelGL.calls.bufferData.find(({ usage }) => (
  usage === voxelGL.gl.DYNAMIC_DRAW
));
assert.equal(instanceAllocation.bytes, 864 * 6 * 4);
assert.equal(voxelGL.calls.bufferSubData.length, 1);
assert.equal(voxelGL.calls.bufferSubData[0].values.length, 864 * 6);
assert.equal(voxelGL.calls.bufferSubData[0].buffer, instanceAllocation.buffer);
assert.equal(voxelGL.calls.bufferSubData[0].allocationBytes, 864 * 6 * 4);
assert.equal(voxelGL.calls.bufferSubData[0].end, 864 * 6 * 4);
assert.equal(voxelGL.calls.bufferSubData[0].outOfBounds, false);
assert.deepEqual(voxelGL.calls.bufferOverruns, []);
assert.ok(voxelGL.calls.draws.every(({ program, vertexArray, arrayBuffer }) => (
  voxelGL.resources.live.programs.has(program)
    && voxelGL.resources.live.vertexArrays.has(vertexArray)
    && arrayBuffer === instanceAllocation.buffer
)));
assert.equal(voxelGL.resources.state.currentProgram, voxelGL.calls.draws.at(-1).program);
assert.equal(voxelGL.resources.state.currentVertexArray, null,
  "The renderer must unbind its VAO after each frame.");
assert.equal(voxelGL.resources.state.boundArrayBuffer, instanceAllocation.buffer);
assert.deepEqual(voxelGL.calls.blendFuncSeparate, [
  [voxelGL.gl.ONE, voxelGL.gl.ONE_MINUS_SRC_ALPHA, voxelGL.gl.ONE, voxelGL.gl.ONE_MINUS_SRC_ALPHA],
  [voxelGL.gl.ONE, voxelGL.gl.ONE, voxelGL.gl.ONE, voxelGL.gl.ONE_MINUS_SRC_ALPHA],
]);
assert.equal(voxelCanvas.width, 1600);
assert.equal(voxelCanvas.height, 900);
assert.deepEqual(voxelGL.calls.viewports.at(-1), [0, 0, 1600, 900]);
assertArrayClose(voxelGL.calls.uniforms.get("uResolution"), [1600, 900], "Resolution uniform");
const voxelViewProjection = voxelGL.calls.uniforms.get("uViewProjection");
assert.equal(voxelViewProjection.length, 16);
assert.ok(voxelViewProjection.every(Number.isFinite),
  "The voxel camera must publish a finite view-projection matrix.");
assert.equal(voxelGL.calls.uniforms.get("uMainStart"), 280 / 1920);
assertArrayClose(
  voxelGL.calls.uniforms.get("uComposer"),
  [720 / 1920, 120 / 1080, 1440 / 1920, 300 / 1080],
  "Composer quiet-zone uniform",
);
assertArrayClose(
  voxelGL.calls.uniforms.get("uContent"),
  [480 / 1920, 240 / 1080, 1680 / 1920, 960 / 1080],
  "Content quiet-zone uniform",
);
assert.equal(voxelFixture.attributes.get("data-dream-art-safe"), "center");
assert.equal(voxelGL.calls.uniforms.get("uSafeMode"), 0);

voxelState.audio.push(audioFrame(4, {
  rms: 1,
  peak: 1,
  bass: 1,
  mid: 1,
  treble: 1,
  beat: true,
  bands: Array(64).fill(1),
}), { fps: 30 });
voxelFixture.flushAnimationFrames(66.668);
const attackSnapshot = voxelState.audio.snapshot();
assert.ok(attackSnapshot.renderer.energy > voxelSnapshot.renderer.energy);
assert.ok(attackSnapshot.renderer.energy < 1, "Brightness must not jump from minimum to maximum.");
assert.ok(attackSnapshot.renderer.beatPulse <= 0.1, "Beat pulse must stay flash-bounded.");
assert.equal(voxelGL.calls.bufferData.length, 2, "Frames must not reallocate GPU buffers.");
assert.equal(voxelGL.calls.bufferSubData.length, 2);
assert.equal(voxelGL.calls.bufferSubData[0].data, voxelGL.calls.bufferSubData[1].data,
  "The fixed instance typed array must be reused.");
assert.ok(voxelGL.calls.bufferSubData.every(({ buffer, outOfBounds }) => (
  buffer === instanceAllocation.buffer && !outOfBounds
)));

voxelFixture.setHidden(true);
voxelFixture.document.dispatchEvent({ type: "visibilitychange" });
assert.equal(voxelState.audio.push(audioFrame(5), { fps: 30 }).accepted, true);
assert.equal(voxelFixture.animationFrames.size, 0, "Hidden documents must not schedule GPU draws.");
voxelFixture.setHidden(false);
voxelFixture.document.dispatchEvent({ type: "visibilitychange" });
assert.equal(voxelFixture.animationFrames.size, 1);
voxelFixture.flushAnimationFrames(100.002);
assert.equal(voxelState.audio.snapshot().metrics.lastDrawnSequence, 5);

let contextLossPrevented = false;
const oldWebGLDrawCount = voxelGL.calls.draws.length;
voxelCanvas.dispatchEvent({
  type: "webglcontextlost",
  preventDefault() { contextLossPrevented = true; },
});
assert.equal(contextLossPrevented, true);
assert.equal(voxelCanvas.isConnected, false);
assert.equal(voxelCanvas.listenerCount("webglcontextlost"), 0);
assert.equal(voxelState.audio.snapshot().renderer.backend, "canvas2d");
assert.equal(voxelState.audio.push(audioFrame(5), { fps: 30 }).accepted, false,
  "Context loss must not reset the accepted sequence floor.");
assert.equal(voxelState.audio.push(audioFrame(6), { fps: 30 }).backend, "canvas2d");
const fallbackCanvas = voxelFixture.nodes.get("codex-dream-skin-audio");
assert.equal(fallbackCanvas.contextKind(), "2d");
assert.equal(voxelFixture.document.querySelectorAll("#codex-dream-skin-audio").length, 1);
voxelFixture.flushAnimationFrames(133.336);
const fallbackSnapshot = voxelState.audio.snapshot();
assert.equal(fallbackCanvas.drawCalls, 68,
  "Canvas2D fallback must render 64 bands plus four readability masks.");
const fallbackMasks = fallbackCanvas.fillRects.slice(-4);
assert.deepEqual(fallbackMasks.map(({ composite }) => composite),
  Array(4).fill("destination-out"));
assert.deepEqual(fallbackMasks.map(({ alpha }) => alpha), [0.78, 0.82, 0.38, 0.32]);
assertArrayClose(fallbackMasks[0].rect, [0, 0, 280 / 1920 * 1600, 900],
  "Canvas2D sidebar quiet-zone mask", 1e-4);
assertArrayClose(fallbackMasks[1].rect, [600, 650, 600, 150],
  "Canvas2D composer quiet-zone mask", 1e-4);
assertArrayClose(fallbackMasks[2].rect, [400, 100, 1000, 600],
  "Canvas2D content quiet-zone mask", 1e-4);
assertArrayClose(fallbackMasks[3].rect, [352, 0, 896, 900],
  "Canvas2D safe-area mask", 1e-4);
assert.equal(voxelGL.calls.draws.length, oldWebGLDrawCount,
  "A disposed WebGL context must never draw after fallback.");
assert.equal(fallbackSnapshot.metrics.accepted, 6);
assert.equal(fallbackSnapshot.metrics.rejected, 1);
assert.equal(fallbackSnapshot.metrics.lastAcceptedSequence, 6);
assert.equal(fallbackSnapshot.metrics.lastDrawnSequence, 6);
assert.equal(fallbackSnapshot.metrics.contextLosses, 1);
assert.equal(fallbackSnapshot.metrics.webglFailures, 0);
assert.equal(voxelGL.calls.deletedBuffers, 2);
assert.equal(voxelGL.calls.deletedPrograms, 1);
assert.equal(voxelGL.calls.deletedVertexArrays, 1);
assert.equal(voxelGL.calls.deletedShaders, 2);
assert.equal(voxelGL.resources.live.buffers.size, 0);
assert.equal(voxelGL.resources.live.programs.size, 0);
assert.equal(voxelGL.resources.live.vertexArrays.size, 0);
assert.equal(voxelGL.resources.live.shaders.size, 0);

assert.equal(voxelState.audio.stop(), true);
assert.equal(voxelFixture.nodes.has("codex-dream-skin-audio"), false);
assert.equal(voxelFixture.animationFrames.size, 0);
assert.equal(voxelFixture.timers.size, 0);
assert.equal(voxelFixture.documentListeners.get("visibilitychange")?.size ?? 0, 0);
assert.equal(
  voxelFixture.mediaQueries.get("(prefers-reduced-motion: reduce)").listenerCount(),
  0,
);
assert.equal(voxelState.cleanup(), true);

const geometryGL = createFakeWebGL();
const geometryFixture = createFixture({
  id: "audio-voxel-depth-geometry",
  appearance: "dark",
  art: { safeArea: "none", taskMode: "ambient" },
}, { animationFrame: true, webgl2: geometryGL });
vm.runInNewContext(geometryFixture.payload, geometryFixture.context);
const geometryState = geometryFixture.window.__CODEX_DREAM_SKIN_STATE__;
for (let sequence = 1; sequence <= 23; sequence += 1) {
  geometryState.audio.push(audioFrame(sequence, {
    rms: 1,
    peak: 1,
    bass: 0,
    mid: 0,
    treble: 0,
    bands: Array(64).fill(1),
  }), { fps: 10 });
  geometryFixture.flushAnimationFrames(sequence * 100);
}
const geometryInstances = geometryGL.calls.bufferSubData.at(-1).values;
const geometrySnapshot = geometryState.audio.snapshot().renderer;
const geometryVertexArray = [...geometryGL.resources.live.vertexArrays][0];
const instanceLayout = geometryVertexArray.attributes.get(2);
const instanceStride = instanceLayout.stride / Float32Array.BYTES_PER_ELEMENT;
const centerColumn = Math.floor(geometrySnapshot.columns / 2);
const instanceAt = (row) => (row * geometrySnapshot.columns + centerColumn) * instanceStride;
const geometryViewProjection = geometryGL.calls.uniforms.get("uViewProjection");
const projectY = (worldX, worldY, worldZ) => {
  const clipY = geometryViewProjection[1] * worldX
    + geometryViewProjection[5] * worldY
    + geometryViewProjection[9] * worldZ
    + geometryViewProjection[13];
  const clipW = geometryViewProjection[3] * worldX
    + geometryViewProjection[7] * worldY
    + geometryViewProjection[11] * worldZ
    + geometryViewProjection[15];
  return clipY / clipW;
};
const projectedRows = Array.from({ length: geometrySnapshot.rows }, (_, row) => {
  const offset = instanceAt(row);
  const worldX = geometryInstances[offset];
  const worldZ = geometryInstances[offset + 1];
  const height = geometryInstances[offset + 2];
  return {
    base: projectY(worldX, -1.72, worldZ),
    top: projectY(worldX, -1.72 + height, worldZ),
    energy: geometryInstances[offset + 3],
  };
});
assert.equal(projectedRows.length, 18);
assert.ok(projectedRows.every(({ base, top }) => base < 1 && top > -1 && top > base),
  "Every terrain row must intersect the visible viewport with a positive column height.");
const projectedBases = projectedRows.map(({ base }) => base);
const projectedGaps = projectedBases.slice(1).map((base, index) => base - projectedBases[index]);
assert.ok(projectedGaps.every((gap) => gap > 0.015),
  "Terrain rows must remain ordered with a visible projected gap.");
assert.ok(projectedBases.at(-1) - projectedBases[0] > 0.9,
  "The projected terrain must span enough vertical depth to read as a field.");
const projectedHeights = projectedRows.map(({ base, top }) => top - base);
assert.ok(Math.min(...projectedHeights) > 0.25
  && projectedHeights[0] / projectedHeights.at(-1) > 1.5,
"Near columns must project taller than far columns while every row remains legible.");
const frontInstance = instanceAt(0);
const farInstance = instanceAt(geometrySnapshot.rows - 1);
const frontEnergy = geometryInstances[frontInstance + 3];
const farEnergy = geometryInstances[farInstance + 3];
assert.ok(farEnergy / frontEnergy >= 0.5 && farEnergy / frontEnergy <= 0.85,
  "Far rows must retain detail across the deeper terrain span.");
geometryState.cleanup();

const decayGL = createFakeWebGL();
const decayFixture = createFixture({
  id: "audio-voxel-natural-decay",
  appearance: "dark",
  art: { safeArea: "none", taskMode: "ambient" },
}, { animationFrame: true, webgl2: decayGL });
vm.runInNewContext(decayFixture.payload, decayFixture.context);
const decayState = decayFixture.window.__CODEX_DREAM_SKIN_STATE__;
decayState.audio.push(audioFrame(1, {
  rms: 1,
  peak: 1,
  bass: 1,
  mid: 1,
  treble: 1,
  beat: true,
  bands: Array(64).fill(1),
}), { fps: 30 });
decayFixture.flushAnimationFrames(33.334);
const decayAttack = decayState.audio.snapshot().renderer.energy;
assert.ok(decayAttack > 0);
assert.equal(decayFixture.animationFrames.size, 1,
  "Residual energy must retain one bounded decay RAF without a new input frame.");
decayFixture.flushAnimationFrames(333.334);
const decayMiddle = decayState.audio.snapshot().renderer.energy;
assert.ok(decayMiddle > 0 && decayMiddle < decayAttack,
  "Silence must decay naturally after 300 ms without a synthetic zero frame.");
decayFixture.flushAnimationFrames(800);
const decayEnd = decayState.audio.snapshot();
assert.equal(decayEnd.renderer.energy, 0,
  "Silence must settle to ambient by 800 ms without a new input frame.");
assert.equal(decayFixture.animationFrames.size, 0);
assert.equal(decayFixture.timers.size, 0);
decayState.cleanup();

const bassDecayGL = createFakeWebGL();
const bassDecayFixture = createFixture({
  id: "audio-voxel-bass-decay",
  appearance: "dark",
  art: { safeArea: "none", taskMode: "ambient" },
}, { animationFrame: true, webgl2: bassDecayGL });
vm.runInNewContext(bassDecayFixture.payload, bassDecayFixture.context);
const bassDecayState = bassDecayFixture.window.__CODEX_DREAM_SKIN_STATE__;
bassDecayState.audio.push(audioFrame(1, {
  rms: 0,
  peak: 0,
  bass: 1,
  mid: 0,
  treble: 0,
  beat: false,
  bands: Array(64).fill(0),
}), { fps: 30 });
bassDecayFixture.flushAnimationFrames(33.334);
const bassAttack = bassDecayGL.calls.uniforms.get("uFeatures")[1];
assert.ok(bassAttack > 0);
assert.equal(bassDecayFixture.animationFrames.size, 1,
  "Bass-only energy and its history must retain the decay loop.");
bassDecayFixture.flushAnimationFrames(333.334);
const bassRelease = bassDecayGL.calls.uniforms.get("uFeatures")[1];
assert.ok(bassRelease > 0 && bassRelease < bassAttack);
bassDecayFixture.flushAnimationFrames(800);
assert.equal(bassDecayGL.calls.uniforms.get("uFeatures")[1], 0);
assert.equal(bassDecayFixture.animationFrames.size, 0);
bassDecayState.cleanup();

const staleGL = createFakeWebGL();
const staleFixture = createFixture({
  id: "audio-voxel-hidden-stale",
  appearance: "dark",
  art: { safeArea: "none", taskMode: "ambient" },
}, { animationFrame: true, webgl2: staleGL });
vm.runInNewContext(staleFixture.payload, staleFixture.context);
const staleState = staleFixture.window.__CODEX_DREAM_SKIN_STATE__;
staleState.audio.push(audioFrame(1), { fps: 30 });
staleFixture.setHidden(true);
staleFixture.document.dispatchEvent({ type: "visibilitychange" });
assert.equal(staleFixture.animationFrames.size, 0);
staleFixture.setClock(600);
staleFixture.setHidden(false);
staleFixture.document.dispatchEvent({ type: "visibilitychange" });
staleFixture.flushAnimationFrames(600);
const staleSnapshot = staleState.audio.snapshot();
assert.equal(staleGL.calls.draws.length, 0,
  "A frame hidden for more than 500 ms must not be replayed.");
assert.equal(staleSnapshot.metrics.drawn, 0);
assert.equal(staleSnapshot.metrics.renderDropped, 1);
assert.equal(staleSnapshot.metrics.lastDrawnSequence, null);
assert.equal(staleFixture.animationFrames.size, 0);
staleState.cleanup();

for (const failure of [
  createFakeWebGL({ compile: false }),
  createFakeWebGL({ link: false }),
]) {
  const failedFixture = createFixture({
    id: "audio-voxel-failed-gl",
    appearance: "dark",
    art: { safeArea: "none", taskMode: "ambient" },
  }, { animationFrame: true, webgl2: failure });
  vm.runInNewContext(failedFixture.payload, failedFixture.context);
  const failedState = failedFixture.window.__CODEX_DREAM_SKIN_STATE__;
  assert.equal(failedState.audio.push(audioFrame(1), { fps: 30 }).backend, "canvas2d");
  assert.equal(failedState.audio.snapshot().renderer.backend, "canvas2d");
  assert.equal(failedFixture.createdCanvases.length, 2,
    "A failed WebGL context must be replaced before requesting Canvas2D.");
  assert.equal(failedFixture.createdCanvases[0].contextKind(), "webgl2");
  assert.equal(failedFixture.createdCanvases[0].isConnected, false);
  assert.equal(failedFixture.createdCanvases[1].contextKind(), "2d");
  assert.equal(failedFixture.document.querySelectorAll("#codex-dream-skin-audio").length, 1);
  assert.equal(failure.resources.live.shaders.size, 0);
  assert.equal(failure.resources.live.programs.size, 0);
  assert.equal(failure.resources.live.vertexArrays.size, 0);
  assert.equal(failure.resources.live.buffers.size, 0);
  failedState.audio.stop();
}

const staticFixture = createFixture({
  id: "audio-voxel-static-fallback",
  appearance: "dark",
  art: { safeArea: "none", taskMode: "ambient" },
}, { animationFrame: true, canvas2d: false });
vm.runInNewContext(staticFixture.payload, staticFixture.context);
const staticState = staticFixture.window.__CODEX_DREAM_SKIN_STATE__;
const staticPush = staticState.audio.push(audioFrame(1), { fps: 30 });
assert.equal(staticPush.accepted, true);
assert.equal(staticPush.backend, "static");
assert.equal(staticState.audio.snapshot().renderer.backend, "static");
assert.equal(staticState.audio.snapshot().active, false);
assert.equal(staticFixture.document.querySelectorAll("#codex-dream-skin-audio").length, 0);
assert.equal(staticState.audio.push(audioFrame(2), { fps: 30 }).accepted, true,
  "Static mode must continue acknowledging valid feature frames.");
assert.equal(staticFixture.animationFrames.size, 0);
assert.equal(staticFixture.timers.size, 0);
assert.equal(staticFixture.documentListeners.get("visibilitychange")?.size ?? 0, 0,
  "Static fallback must release its visibility listener immediately.");
assert.equal(
  staticFixture.mediaQueries.get("(prefers-reduced-motion: reduce)").listenerCount(),
  0,
  "Static fallback must release its reduced-motion listener immediately.",
);
staticState.cleanup();

const reducedGL = createFakeWebGL();
const reducedFixture = createFixture({
  id: "audio-voxel-reduced-motion",
  appearance: "dark",
  art: { safeArea: "none", taskMode: "ambient" },
}, {
  animationFrame: true,
  webgl2: reducedGL,
  reducedMotion: true,
});
vm.runInNewContext(reducedFixture.payload, reducedFixture.context);
const reducedState = reducedFixture.window.__CODEX_DREAM_SKIN_STATE__;
reducedState.audio.push(audioFrame(1, { beat: true }), { fps: 30 });
reducedFixture.flushAnimationFrames(16.667);
assert.equal(reducedState.audio.snapshot().renderer.reducedMotion, true);
assert.ok(reducedState.audio.snapshot().renderer.beatPulse <= 0.02);
assert.equal(reducedGL.calls.uniforms.get("uMotion"), 0);
reducedState.audio.push(audioFrame(2, { beat: true }), { fps: 30 });
reducedFixture.flushAnimationFrames(50);
assert.equal(reducedGL.calls.draws.length, 2,
  "Reduced motion must cap the visual cadence at 10 FPS.");
assert.equal(reducedFixture.animationFrames.size, 1,
  "An early vsync must retain one RAF recheck instead of slipping a cadence deadline.");
assert.equal(reducedFixture.timers.size, 0);
reducedFixture.flushAnimationFrames(83.334);
assert.equal(reducedGL.calls.draws.length, 2);
assert.equal(reducedFixture.animationFrames.size, 1);
reducedFixture.flushAnimationFrames(116.667);
assert.equal(reducedGL.calls.draws.length, 4,
  "The delayed reduced-motion frame must eventually draw exactly once.");
assert.equal(reducedState.audio.snapshot().metrics.lastDrawnSequence, 2);
assert.deepEqual(
  reducedGL.calls.draws.slice(2).map(({ tuple }) => tuple),
  [
    [reducedGL.gl.TRIANGLES, 0, 36, 864],
    [reducedGL.gl.TRIANGLES, 0, 36, 864],
  ],
);
reducedState.audio.stop();
assert.equal(reducedFixture.animationFrames.size, 0);
assert.equal(reducedFixture.timers.size, 0);
assert.equal(
  reducedFixture.mediaQueries.get("(prefers-reduced-motion: reduce)").listenerCount(),
  0,
);
assert.equal(reducedFixture.documentListeners.get("visibilitychange")?.size ?? 0, 0);

const rebuildGL = createFakeWebGL();
const rebuildFixture = createFixture({
  id: "audio-voxel-rebuild",
  appearance: "dark",
  art: { safeArea: "right", taskMode: "ambient" },
}, { animationFrame: true, webgl2: rebuildGL });
vm.runInNewContext(rebuildFixture.payload, rebuildFixture.context);
const rebuildState = rebuildFixture.window.__CODEX_DREAM_SKIN_STATE__;
assert.equal(rebuildState.audio.push(audioFrame(1), { fps: 30 }).backend, "webgl2");
rebuildFixture.flushAnimationFrames(33.334);
const removedCanvas = rebuildFixture.nodes.get("codex-dream-skin-audio");
assert.equal(rebuildState.audio.snapshot().metrics.lastDrawnSequence, 1);
removedCanvas.remove();
assert.equal(rebuildFixture.nodes.has("codex-dream-skin-audio"), false);
const rebuiltPush = rebuildState.audio.push(audioFrame(2), { fps: 30 });
assert.equal(rebuiltPush.accepted, true);
assert.equal(rebuiltPush.backend, "webgl2");
const rebuiltCanvas = rebuildFixture.nodes.get("codex-dream-skin-audio");
assert.notEqual(rebuiltCanvas, removedCanvas,
  "The next push must replace an externally removed canvas.");
assert.equal(rebuiltCanvas.contextKind(), "webgl2");
assert.equal(rebuildFixture.document.querySelectorAll("#codex-dream-skin-audio").length, 1);
assert.equal(rebuildGL.calls.deletedBuffers, 2,
  "Rebuilding must dispose the first canvas GPU buffers exactly once.");
assert.equal(rebuildGL.calls.deletedPrograms, 1);
assert.equal(rebuildGL.calls.deletedVertexArrays, 1);
assert.equal(rebuildGL.resources.live.buffers.size, 2);
assert.equal(rebuildGL.resources.live.programs.size, 1);
assert.equal(rebuildGL.resources.live.vertexArrays.size, 1);
rebuildFixture.flushAnimationFrames(66.668);
const rebuiltSnapshot = rebuildState.audio.snapshot();
assert.equal(rebuiltSnapshot.metrics.accepted, 2);
assert.equal(rebuiltSnapshot.metrics.lastAcceptedSequence, 2);
assert.equal(rebuiltSnapshot.metrics.lastDrawnSequence, 2,
  "Canvas recovery must preserve sequence continuity.");
assert.equal(rebuildGL.calls.draws.length, 4);
assert.equal(rebuildGL.calls.bufferData.length, 4,
  "Each WebGL generation must allocate exactly two buffers during setup.");
const deletionCountsBeforeStop = {
  buffers: rebuildGL.calls.deletedBuffers,
  programs: rebuildGL.calls.deletedPrograms,
  shaders: rebuildGL.calls.deletedShaders,
  vertexArrays: rebuildGL.calls.deletedVertexArrays,
};
assert.equal(rebuildState.audio.stop(), true);
assert.deepEqual({
  buffers: rebuildGL.calls.deletedBuffers,
  programs: rebuildGL.calls.deletedPrograms,
  shaders: rebuildGL.calls.deletedShaders,
  vertexArrays: rebuildGL.calls.deletedVertexArrays,
}, {
  buffers: deletionCountsBeforeStop.buffers + 2,
  programs: deletionCountsBeforeStop.programs + 1,
  shaders: deletionCountsBeforeStop.shaders,
  vertexArrays: deletionCountsBeforeStop.vertexArrays + 1,
});
const deletionCountsAfterStop = {
  buffers: rebuildGL.calls.deletedBuffers,
  programs: rebuildGL.calls.deletedPrograms,
  shaders: rebuildGL.calls.deletedShaders,
  vertexArrays: rebuildGL.calls.deletedVertexArrays,
};
assert.equal(rebuildState.audio.stop(), true);
assert.deepEqual({
  buffers: rebuildGL.calls.deletedBuffers,
  programs: rebuildGL.calls.deletedPrograms,
  shaders: rebuildGL.calls.deletedShaders,
  vertexArrays: rebuildGL.calls.deletedVertexArrays,
}, deletionCountsAfterStop, "A second stop must not delete any GPU resource twice.");
assert.equal(rebuildGL.resources.live.buffers.size, 0);
assert.equal(rebuildGL.resources.live.programs.size, 0);
assert.equal(rebuildGL.resources.live.shaders.size, 0);
assert.equal(rebuildGL.resources.live.vertexArrays.size, 0);
assert.equal(rebuildGL.resources.allocations.size, 0);
assert.equal(rebuildGL.resources.state.currentProgram, null);
assert.equal(rebuildGL.resources.state.currentVertexArray, null);
assert.equal(rebuildGL.resources.state.boundArrayBuffer, null);
assert.equal(rebuildGL.resources.deleted.buffers.size, 4);
assert.equal(rebuildGL.resources.deleted.programs.size, 2);
assert.equal(rebuildGL.resources.deleted.shaders.size, 4);
assert.equal(rebuildGL.resources.deleted.vertexArrays.size, 2);
assert.equal(rebuildFixture.animationFrames.size, 0);
assert.equal(rebuildFixture.timers.size, 0);
assert.equal(rebuildFixture.documentListeners.get("visibilitychange")?.size ?? 0, 0);
assert.equal(
  rebuildFixture.mediaQueries.get("(prefers-reduced-motion: reduce)").listenerCount(),
  0,
);
assert.equal(rebuildFixture.document.querySelectorAll("#codex-dream-skin-audio").length, 0);
assert.equal(rebuildState.cleanup(), true);
assert.deepEqual({
  buffers: rebuildGL.calls.deletedBuffers,
  programs: rebuildGL.calls.deletedPrograms,
  shaders: rebuildGL.calls.deletedShaders,
  vertexArrays: rebuildGL.calls.deletedVertexArrays,
}, deletionCountsAfterStop, "Cleanup after stop must remain resource-idempotent.");

const audioFixture = createFixture({
  id: "audio-push-contract",
  appearance: "dark",
  art: { safeArea: "none", taskMode: "ambient" },
}, { animationFrame: true });
vm.runInNewContext(audioFixture.payload, audioFixture.context);
const firstAudioState = audioFixture.window.__CODEX_DREAM_SKIN_STATE__;
assert.equal(firstAudioState.audio.snapshot().active, false);
assert.equal(audioFixture.nodes.has("codex-dream-skin-audio"), false);

const firstPush = firstAudioState.audio.push(audioFrame(1), { fps: 30 });
assert.equal(firstPush.accepted, true);
assert.equal(firstPush.sequence, 1);
assert.equal(firstPush.replaced, false);
const secondPush = firstAudioState.audio.push(audioFrame(2), { fps: 30 });
assert.equal(secondPush.accepted, true);
assert.equal(secondPush.sequence, 2);
assert.equal(secondPush.replaced, true);
const thirdPush = firstAudioState.audio.push(audioFrame(3), { fps: 30 });
assert.equal(thirdPush.accepted, true);
assert.equal(thirdPush.sequence, 3);
assert.equal(thirdPush.replaced, true);
assert.equal(audioFixture.animationFrames.size, 1, "Audio pushes must share one scheduled animation frame.");
const audioCanvas = audioFixture.nodes.get("codex-dream-skin-audio");
assert.ok(audioCanvas, `Audio canvas missing; fixture nodes: ${[...audioFixture.nodes.keys()].join(", ")}`);
assert.equal(audioCanvas.getAttribute("aria-hidden"), "true");
assert.equal(audioCanvas.tabIndex, -1);
assert.equal(audioCanvas.style.getPropertyValue("pointer-events"), "none");
assert.equal(audioCanvas.style.getPropertyValue("contain"), "strict");
assert.equal(audioFixture.context.document.querySelectorAll("#codex-dream-skin-audio").length, 1);
audioFixture.flushAnimationFrames();
const coalesced = firstAudioState.audio.snapshot();
assert.equal(coalesced.metrics.accepted, 3);
assert.equal(coalesced.metrics.drawn, 1);
assert.equal(coalesced.metrics.renderDropped, 2);
assert.equal(coalesced.metrics.lastDrawnSequence, 3);
assert.equal(coalesced.canvas.count, 1);
assert.equal(coalesced.canvas.pointerEvents, "none");
assert.equal(coalesced.canvas.contain, "strict");

for (const invalid of [
  audioFrame(4, { bands: [0.2] }),
  audioFrame(4, { rms: Number.NaN }),
  audioFrame(4, { peak: Number.POSITIVE_INFINITY }),
  audioFrame(4, { bass: 1.1 }),
  audioFrame(4, { beat: "yes" }),
  audioFrame(2),
]) {
  assert.equal(firstAudioState.audio.push(invalid, { fps: 30 }).accepted, false);
}
const rejected = firstAudioState.audio.snapshot();
assert.equal(rejected.metrics.rejected, 6);
assert.equal(rejected.metrics.accepted, 3);
assert.equal(audioFixture.animationFrames.size, 1,
  "Invalid frames must not duplicate the one bounded silence-decay RAF.");

firstAudioState.audio.push(audioFrame(4), { fps: 30 });
assert.equal(audioFixture.animationFrames.size, 1);
vm.runInNewContext(audioFixture.payloadFor({
  id: "audio-push-reinstalled",
  appearance: "dark",
  art: { safeArea: "none", taskMode: "ambient" },
}), audioFixture.context);
const secondAudioState = audioFixture.window.__CODEX_DREAM_SKIN_STATE__;
assert.equal(firstAudioState.audio.snapshot().active, false);
assert.equal(audioFixture.animationFrames.size, 0, "Reinjection must cancel the old audio frame.");
assert.equal(audioFixture.nodes.has("codex-dream-skin-audio"), false);
assert.equal(firstAudioState.cleanup(), false, "Old cleanup must not remove a newer renderer generation.");

secondAudioState.audio.push(audioFrame(1), { fps: 10 });
assert.equal(audioFixture.nodes.has("codex-dream-skin-audio"), true);
assert.equal(audioFixture.animationFrames.size, 1);
assert.equal(secondAudioState.audio.stop(), true);
assert.equal(secondAudioState.audio.snapshot().active, false);
assert.equal(audioFixture.animationFrames.size, 0);
assert.equal(audioFixture.nodes.has("codex-dream-skin-audio"), false);
assert.equal(secondAudioState.cleanup(), true);
assert.equal(audioFixture.window.__CODEX_DREAM_SKIN_STATE__, undefined);
assert.equal(audioFixture.nodes.has("codex-dream-skin-audio"), false);

assert.equal(explicit.window.__CODEX_DREAM_SKIN_STATE__.cleanup(), true);
assert.equal(explicit.root.classList.contains("codex-dream-skin"), false);
assert.equal(explicit.attributes.has("data-dream-shell"), false);
assert.equal(explicit.attributes.has("data-dream-art-safe-area"), false);
assert.equal(explicit.attributes.has("data-dream-art-task-mode"), false);
assert.equal(explicit.rootStyle.values.has("--dream-art-position"), false);
assert.equal(explicit.nodes.has("codex-dream-skin-style"), false);
assert.equal(explicit.nodes.has("codex-dream-skin-chrome"), false);
assert.deepEqual(explicit.revokedUrls, ["blob:fixture-1"]);
await Promise.resolve();
await Promise.resolve();
assert.equal(explicit.root.classList.contains("codex-dream-skin"), false);
assert.equal(explicit.nodes.has("codex-dream-skin-style"), false);
assert.equal(explicit.window.__CODEX_DREAM_SKIN_STATE__, undefined);

console.log("PASS: renderer honors adaptive art metadata, fallback, and cleanup behavior.");
