((cssText, artDataUrl, themeConfig) => {
  const STATE_KEY = "__CODEX_DREAM_SKIN_STATE__";
  const DISABLED_KEY = "__CODEX_DREAM_SKIN_DISABLED__";
  const STYLE_ID = "codex-dream-skin-style";
  const CHROME_ID = "codex-dream-skin-chrome";
  const AUDIO_CANVAS_ID = "codex-dream-skin-audio";
  const SHELL_ATTR = "data-dream-shell";
  const ART_ATTRS = [
    "data-dream-art-wide", "data-dream-art-safe", "data-dream-task-mode",
    "data-dream-art-safe-area", "data-dream-art-task-mode", "data-dream-art-aspect",
    "data-dream-art-ready",
  ];
  const VERSION = __DREAM_SKIN_VERSION_JSON__;
  const STYLE_REVISION = __DREAM_SKIN_STYLE_REVISION_JSON__;
  const PAYLOAD_REVISION = __DREAM_SKIN_PAYLOAD_REVISION_JSON__;
  const THEME = themeConfig && typeof themeConfig === "object" ? themeConfig : {};
  const ART = THEME.art && typeof THEME.art === "object" ? THEME.art : {};
  const ART_METADATA = THEME.artMetadata && typeof THEME.artMetadata === "object"
    ? THEME.artMetadata : null;
  const ANALYSIS_CACHE_KEY = "__CODEX_DREAM_SKIN_ANALYSIS_CACHE__";
  const THEME_VARIABLES = [
    "--ds-bg", "--ds-panel", "--ds-panel-2", "--ds-green", "--ds-lime",
    "--ds-cyan", "--ds-purple", "--ds-text", "--ds-muted", "--ds-line",
    "--ds-bg-rgb", "--ds-panel-rgb", "--ds-panel-2-rgb", "--ds-accent-rgb",
    "--ds-accent-alt-rgb", "--ds-secondary-rgb", "--ds-highlight-rgb",
    "--ds-text-rgb", "--ds-muted-rgb", "--ds-line-rgb",
    "--dream-art-focus-x", "--dream-art-focus-y", "--dream-art-position",
    "--dream-skin-focus-x", "--dream-skin-focus-y", "--dream-skin-art-position",
    "--dream-skin-name", "--dream-skin-tagline", "--dream-skin-project-prefix",
    "--dream-skin-project-label",
  ];
  const installToken = {};
  const existingAnalysisCache = window[ANALYSIS_CACHE_KEY];
  const analysisCache = existingAnalysisCache && typeof existingAnalysisCache.get === "function" &&
    typeof existingAnalysisCache.set === "function" ? existingAnalysisCache : new Map();
  window[ANALYSIS_CACHE_KEY] = analysisCache;
  let artAnalysis = typeof THEME.artKey === "string" ? analysisCache.get(THEME.artKey) ?? null : null;
  let analysisTimer = null;
  let samplingNativeShell = false;
  let rootObserver = null;
  const now = () => typeof performance === "object" && typeof performance.now === "function"
    ? performance.now() : Date.now();
  const metrics = {
    ensureCalls: 0,
    rootPasses: 0,
    routePasses: 0,
    layoutReads: 0,
    attributeWrites: 0,
    styleWrites: 0,
    textWrites: 0,
    analysisRuns: 0,
    analysisCacheHits: artAnalysis ? 1 : 0,
    firstEnsureMs: null,
    analysisMs: null,
  };
  window[DISABLED_KEY] = false;

  const previous = window[STATE_KEY];
  const artUrl = (() => {
    const comma = artDataUrl.indexOf(",");
    const mime = /^data:([^;,]+)/.exec(artDataUrl)?.[1] || "image/png";
    const binary = atob(artDataUrl.slice(comma + 1));
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return URL.createObjectURL(new Blob([bytes], { type: mime }));
  })();

  try { previous?.audio?.stop?.({ retire: true }); } catch {}
  if (previous?.observer) previous.observer.disconnect();
  if (previous?.rootObserver) previous.rootObserver.disconnect();
  if (previous?.resizeObserver) previous.resizeObserver.disconnect();
  if (previous?.timer) clearInterval(previous.timer);
  if (previous?.scheduler?.timeout) clearTimeout(previous.scheduler.timeout);
  if (previous?.scheduler?.frame != null && typeof cancelAnimationFrame === "function") {
    cancelAnimationFrame(previous.scheduler.frame);
  }
  if (previous?.analysisTimer) clearTimeout(previous.analysisTimer);
  if (previous?.resizeHandler) window.removeEventListener("resize", previous.resizeHandler);
  if (previous?.mediaHandler && previous?.mediaQuery) {
    try { previous.mediaQuery.removeEventListener("change", previous.mediaHandler); } catch {}
  }

  const cssString = (value) => JSON.stringify(String(value ?? ""));

  const setStyleProperty = (root, name, value) => {
    if (root.style.getPropertyValue(name) !== value) {
      root.style.setProperty(name, value);
      metrics.styleWrites += 1;
    }
  };

  const setAttribute = (root, name, value) => {
    const normalized = String(value);
    if (root.getAttribute(name) !== normalized) {
      root.setAttribute(name, normalized);
      metrics.attributeWrites += 1;
    }
  };

  const setTextContent = (node, value) => {
    if (node && node.textContent !== value) {
      node.textContent = value;
      metrics.textWrites += 1;
    }
  };

  const parseRgb = (value) => {
    if (!value || value === "transparent") return null;
    const hex = String(value).trim().match(/^#([0-9a-f]{6})$/i);
    if (hex) {
      const number = Number.parseInt(hex[1], 16);
      return { r: number >> 16, g: (number >> 8) & 255, b: number & 255 };
    }
    const m = String(value).match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
    if (!m) return null;
    return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]) };
  };

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  const rgbString = (value) => {
    const rgb = parseRgb(value);
    return rgb ? `${Math.round(rgb.r)} ${Math.round(rgb.g)} ${Math.round(rgb.b)}` : null;
  };

  const rgbToHex = ({ r, g, b }) => `#${[r, g, b]
    .map((value) => clamp(Math.round(value), 0, 255).toString(16).padStart(2, "0"))
    .join("")}`;

  const rgbToHsl = ({ r, g, b }) => {
    const values = [r, g, b].map((value) => value / 255);
    const max = Math.max(...values);
    const min = Math.min(...values);
    const lightness = (max + min) / 2;
    if (max === min) return { h: 0, s: 0, l: lightness };
    const delta = max - min;
    const saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    let hue;
    if (max === values[0]) hue = (values[1] - values[2]) / delta + (values[1] < values[2] ? 6 : 0);
    else if (max === values[1]) hue = (values[2] - values[0]) / delta + 2;
    else hue = (values[0] - values[1]) / delta + 4;
    return { h: hue * 60, s: saturation, l: lightness };
  };

  const hslToRgb = ({ h, s, l }) => {
    const hue = ((h % 360) + 360) % 360 / 360;
    if (s === 0) {
      const neutral = Math.round(l * 255);
      return { r: neutral, g: neutral, b: neutral };
    }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const channel = (offset) => {
      let t = hue + offset;
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    return { r: channel(1 / 3) * 255, g: channel(0) * 255, b: channel(-1 / 3) * 255 };
  };

  const luminance = ({ r, g, b }) => {
    const lin = [r, g, b].map((c) => {
      const x = c / 255;
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  };

  /** Detect Codex app light/dark shell for CSS branching. */
  const detectShellMode = () => {
    const root = document.documentElement;
    const body = document.body;
    const cls = `${root.className || ""} ${body?.className || ""}`.toLowerCase();

    if (/\b(dark|theme-dark|appearance-dark)\b/.test(cls)) return "dark";
    if (/\b(light|theme-light|appearance-light)\b/.test(cls)) return "light";

    const dataTheme = (
      root.getAttribute("data-theme") ||
      root.getAttribute("data-appearance") ||
      root.getAttribute("data-color-mode") ||
      body?.getAttribute("data-theme") ||
      body?.getAttribute("data-appearance") ||
      ""
    ).toLowerCase();
    if (dataTheme.includes("dark")) return "dark";
    if (dataTheme.includes("light")) return "light";

    // Radios in profile menu (if present in DOM)
    const checked = document.querySelector('input[name="appearance-theme"]:checked');
    if (checked) {
      const label = (checked.getAttribute("aria-label") || checked.value || "").toLowerCase();
      if (label.includes("暗") || label.includes("dark")) return "dark";
      if (label.includes("浅") || label.includes("light")) return "light";
      if (label.includes("系统") || label.includes("system")) {
        return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
      }
    }

    // The skin itself declares color-scheme on :root.  Once installed,
    // reading getComputedStyle(root) directly would therefore keep `auto`
    // themes locked to the previous shell mode. Temporarily remove only our
    // own root class/attribute, sample the native computed scheme, then restore
    // synchronously. Mutation records created by this probe are drained below
    // so the root observer does not schedule a redundant ensure pass.
    try {
      const hadSkin = root.classList.contains("codex-dream-skin");
      const savedShell = root.getAttribute(SHELL_ATTR);
      samplingNativeShell = true;
      if (hadSkin) root.classList.remove("codex-dream-skin");
      if (savedShell !== null) root.removeAttribute(SHELL_ATTR);
      let colorScheme = "";
      try {
        colorScheme = getComputedStyle(root).colorScheme || "";
      } finally {
        if (hadSkin) root.classList.add("codex-dream-skin");
        if (savedShell !== null) root.setAttribute(SHELL_ATTR, savedShell);
        rootObserver?.takeRecords?.();
        samplingNativeShell = false;
      }
      if (colorScheme.includes("dark") && !colorScheme.includes("light")) return "dark";
      if (colorScheme.includes("light") && !colorScheme.includes("dark")) return "light";
    } catch {
      samplingNativeShell = false;
    }

    try {
      return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    } catch {}

    // Only use surface luminance before the skin owns those surfaces. Sampling
    // our own translucent layers would create route-dependent light/dark flips.
    if (!root.classList.contains("codex-dream-skin")) {
      const samples = [
        body,
        document.querySelector("main.main-surface"),
        document.querySelector("aside.app-shell-left-panel"),
      ].filter(Boolean);
      let votesLight = 0;
      let votesDark = 0;
      for (const el of samples) {
        try {
          const rgb = parseRgb(getComputedStyle(el).backgroundColor);
          if (!rgb) continue;
          const L = luminance(rgb);
          if (L >= 0.55) votesLight += 1;
          else if (L <= 0.25) votesDark += 1;
        } catch {}
      }
      if (votesLight > votesDark) return "light";
      if (votesDark > votesLight) return "dark";
    }
    return "light";
  };

  const makeAdaptivePalette = (sample, shell) => {
    const source = sample || { r: 108, g: 126, b: 136 };
    const hsl = rgbToHsl(source);
    const hue = hsl.s < 0.12 ? 214 : hsl.h;
    const saturation = clamp(hsl.s, 0.38, 0.72);
    const accent = hslToRgb({ h: hue, s: saturation, l: shell === "light" ? 0.42 : 0.66 });
    const accentAlt = hslToRgb({ h: hue + 12, s: saturation * 0.82, l: shell === "light" ? 0.52 : 0.73 });
    const secondary = hslToRgb({ h: hue - 24, s: saturation * 0.64, l: shell === "light" ? 0.56 : 0.62 });
    const highlight = hslToRgb({ h: hue + 24, s: saturation * 0.76, l: shell === "light" ? 0.36 : 0.58 });
    const neutral = (lightness, chroma = 0.08) => rgbToHex(hslToRgb({ h: hue, s: chroma, l: lightness }));
    return shell === "light" ? {
      background: neutral(0.965, 0.07),
      panel: neutral(0.987, 0.035),
      panelAlt: neutral(0.945, 0.09),
      accent: rgbToHex(accent),
      accentAlt: rgbToHex(accentAlt),
      secondary: rgbToHex(secondary),
      highlight: rgbToHex(highlight),
      text: neutral(0.13, 0.10),
      muted: neutral(0.42, 0.08),
      line: `rgba(${Math.round(accent.r)}, ${Math.round(accent.g)}, ${Math.round(accent.b)}, .24)`,
    } : {
      background: neutral(0.055, 0.045),
      panel: neutral(0.085, 0.04),
      panelAlt: neutral(0.125, 0.05),
      accent: rgbToHex(accent),
      accentAlt: rgbToHex(accentAlt),
      secondary: rgbToHex(secondary),
      highlight: rgbToHex(highlight),
      text: neutral(0.93, 0.025),
      muted: neutral(0.69, 0.03),
      line: `rgba(${Math.round(accent.r)}, ${Math.round(accent.g)}, ${Math.round(accent.b)}, .28)`,
    };
  };

  const resolvedShell = () => {
    if (THEME.appearance === "light" || THEME.appearance === "dark") return THEME.appearance;
    // Image luminance may tune accents and scrims, but auto appearance follows
    // Codex/ChatGPT (or the OS fallback) so a bright wallpaper cannot flip a
    // native dark session back to a light shell after analysis.
    return detectShellMode();
  };

  const applyTheme = (root, shell) => {
    const colors = THEME.colors || {};
    const explicit = new Set(Array.isArray(THEME.explicitColorKeys) ? THEME.explicitColorKeys : []);
    const adaptive = makeAdaptivePalette(artAnalysis?.accentRgb, shell);
    const legacyLight = !THEME.appearance && shell === "light";
    const structural = new Set(["background", "panel", "panelAlt", "text", "muted"]);
    const pick = (name) => {
      const allowExplicit = explicit.has(name) && !(legacyLight && structural.has(name));
      return allowExplicit && typeof colors[name] === "string" ? colors[name] : adaptive[name];
    };
    const accent = pick("accent");
    const accentAlt = explicit.has("accentAlt") ? pick("accentAlt") : (explicit.has("accent") ? accent : adaptive.accentAlt);
    const variables = {
      "--ds-bg": pick("background"),
      "--ds-panel": pick("panel"),
      "--ds-panel-2": pick("panelAlt"),
      "--ds-green": accent,
      "--ds-lime": accentAlt,
      "--ds-cyan": pick("secondary"),
      "--ds-purple": pick("highlight"),
      "--ds-text": pick("text"),
      "--ds-muted": pick("muted"),
      "--ds-line": explicit.has("line") && typeof colors.line === "string" ? colors.line : adaptive.line,
    };

    for (const [name, value] of Object.entries(variables)) {
      if (typeof value === "string" && value) setStyleProperty(root, name, value);
    }
    const rgbVariables = {
      "--ds-bg-rgb": variables["--ds-bg"],
      "--ds-panel-rgb": variables["--ds-panel"],
      "--ds-panel-2-rgb": variables["--ds-panel-2"],
      "--ds-accent-rgb": variables["--ds-green"],
      "--ds-accent-alt-rgb": variables["--ds-lime"],
      "--ds-secondary-rgb": variables["--ds-cyan"],
      "--ds-highlight-rgb": variables["--ds-purple"],
      "--ds-text-rgb": variables["--ds-text"],
      "--ds-muted-rgb": variables["--ds-muted"],
      "--ds-line-rgb": variables["--ds-line"],
    };
    for (const [name, value] of Object.entries(rgbVariables)) {
      const rgb = rgbString(value);
      if (rgb) setStyleProperty(root, name, rgb);
    }
    setStyleProperty(root, "--dream-skin-name", cssString(THEME.name || "Codex Dream Skin"));
    setStyleProperty(root, "--dream-skin-tagline", cssString(THEME.tagline || "Make something wonderful."));
    setStyleProperty(root, "--dream-skin-project-prefix", cssString(THEME.projectPrefix || "选择项目 · "));
    setStyleProperty(root, "--dream-skin-project-label", cssString(THEME.projectLabel || "◉  选择项目"));
  };

  const applyArtMetadata = (root) => {
    const profile = artAnalysis || ART_METADATA;
    const inferredSafe = profile?.safeArea || "center";
    const safeArea = ART.safeArea && ART.safeArea !== "auto" ? ART.safeArea : inferredSafe;
    const canonicalSafe = ["left", "right", "center", "none"].includes(safeArea)
      ? safeArea : "center";
    const focusX = typeof ART.focusX === "number" ? ART.focusX
      : profile?.focusX ?? (safeArea === "left" ? 0.72 : safeArea === "right" ? 0.28 : 0.5);
    const focusY = typeof ART.focusY === "number" ? ART.focusY : profile?.focusY ?? 0.5;
    const taskMode = ART.taskMode && ART.taskMode !== "auto"
      ? ART.taskMode : profile?.taskMode || "ambient";
    const wide = profile?.wide || false;
    const aspect = profile?.aspect || "unknown";
    const focusXValue = `${(clamp(focusX, 0, 1) * 100).toFixed(2)}%`;
    const focusYValue = `${(clamp(focusY, 0, 1) * 100).toFixed(2)}%`;

    setAttribute(root, "data-dream-art-wide", wide ? "true" : "false");
    setAttribute(root, "data-dream-art-safe", canonicalSafe);
    setAttribute(root, "data-dream-task-mode", taskMode);
    setAttribute(root, "data-dream-art-safe-area", safeArea);
    setAttribute(root, "data-dream-art-task-mode", taskMode);
    setAttribute(root, "data-dream-art-aspect", aspect);
    setAttribute(root, "data-dream-art-ready", artAnalysis ? "true" : "false");
    setStyleProperty(root, "--dream-art-focus-x", focusXValue);
    setStyleProperty(root, "--dream-art-focus-y", focusYValue);
    setStyleProperty(root, "--dream-art-position", `${focusXValue} ${focusYValue}`);
    setStyleProperty(root, "--dream-skin-focus-x", focusXValue);
    setStyleProperty(root, "--dream-skin-focus-y", focusYValue);
    setStyleProperty(root, "--dream-skin-art-position", `${focusXValue} ${focusYValue}`);
  };

  const analyzeArt = () => new Promise((resolve) => {
    const startedAt = now();
    metrics.analysisRuns += 1;
    if (typeof window.Image !== "function" || !document?.createElement) {
      metrics.analysisMs = Number((now() - startedAt).toFixed(3));
      resolve(null);
      return;
    }
    const image = new window.Image();
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      if (analysisTimer) clearTimeout(analysisTimer);
      analysisTimer = null;
      metrics.analysisMs = Number((now() - startedAt).toFixed(3));
      resolve(value);
    };
    analysisTimer = setTimeout(() => finish(null), 6000);
    image.onerror = () => finish(null);
    image.onload = () => {
      try {
        const ratio = image.naturalWidth / image.naturalHeight;
        if (!Number.isFinite(ratio) || ratio <= 0) throw new Error("Invalid image dimensions");
        const maxDimension = 96;
        const width = Math.max(16, Math.round(ratio >= 1 ? maxDimension : maxDimension * ratio));
        const height = Math.max(16, Math.round(ratio >= 1 ? maxDimension / ratio : maxDimension));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext?.("2d", { willReadFrequently: true });
        if (!context) throw new Error("Canvas is unavailable");
        context.drawImage(image, 0, 0, width, height);
        const data = context.getImageData(0, 0, width, height).data;
        const samples = new Array(width * height);
        const bins = Array.from({ length: 24 }, () => ({ weight: 0, r: 0, g: 0, b: 0 }));
        let lightTotal = 0;
        let count = 0;

        for (let y = 0; y < height; y += 1) {
          for (let x = 0; x < width; x += 1) {
            const offset = (y * width + x) * 4;
            if (data[offset + 3] < 32) continue;
            const rgb = { r: data[offset], g: data[offset + 1], b: data[offset + 2] };
            const light = (0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b) / 255;
            const hsl = rgbToHsl(rgb);
            samples[y * width + x] = { light, saturation: hsl.s };
            lightTotal += light;
            count += 1;
            if (hsl.s >= 0.16 && hsl.l >= 0.16 && hsl.l <= 0.86) {
              const bin = bins[Math.min(23, Math.floor(hsl.h / 15))];
              const weight = hsl.s * (1 - Math.abs(hsl.l - 0.52) * 0.85);
              bin.weight += weight;
              bin.r += rgb.r * weight;
              bin.g += rgb.g * weight;
              bin.b += rgb.b * weight;
            }
          }
        }
        if (!count) throw new Error("Image has no visible pixels");
        const brightness = lightTotal / count;
        const information = (start, end) => {
          let total = 0;
          let totalSquared = 0;
          let edges = 0;
          let edgeCount = 0;
          let pixels = 0;
          for (let y = 0; y < height; y += 1) {
            for (let x = start; x < end; x += 1) {
              const sample = samples[y * width + x];
              if (!sample) continue;
              total += sample.light;
              totalSquared += sample.light * sample.light;
              pixels += 1;
              const previous = x > start ? samples[y * width + x - 1] : null;
              const above = y > 0 ? samples[(y - 1) * width + x] : null;
              if (previous) { edges += Math.abs(sample.light - previous.light); edgeCount += 1; }
              if (above) { edges += Math.abs(sample.light - above.light); edgeCount += 1; }
            }
          }
          const mean = pixels ? total / pixels : 0;
          const variance = pixels ? Math.max(0, totalSquared / pixels - mean * mean) : 1;
          return Math.sqrt(variance) * 0.58 + (edgeCount ? edges / edgeCount : 1) * 0.42;
        };
        const zoneWidth = Math.max(1, Math.floor(width * 0.38));
        const leftInformation = information(0, zoneWidth);
        const rightInformation = information(width - zoneWidth, width);
        let safeArea = "center";
        if (leftInformation < rightInformation * 0.86) safeArea = "left";
        else if (rightInformation < leftInformation * 0.86) safeArea = "right";

        let saliencyTotal = 0;
        let saliencyX = 0;
        let saliencyY = 0;
        for (let y = 0; y < height; y += 1) {
          for (let x = 0; x < width; x += 1) {
            const sample = samples[y * width + x];
            if (!sample) continue;
            const previous = x > 0 ? samples[y * width + x - 1] : null;
            const above = y > 0 ? samples[(y - 1) * width + x] : null;
            const edge = (previous ? Math.abs(sample.light - previous.light) : 0) +
              (above ? Math.abs(sample.light - above.light) : 0);
            const weight = 0.01 + Math.abs(sample.light - brightness) * 0.48 +
              sample.saturation * 0.34 + edge * 0.28;
            saliencyTotal += weight;
            saliencyX += (x + 0.5) / width * weight;
            saliencyY += (y + 0.5) / height * weight;
          }
        }
        let focusX = saliencyTotal ? saliencyX / saliencyTotal : 0.5;
        let focusY = saliencyTotal ? saliencyY / saliencyTotal : 0.5;
        if (safeArea === "left") focusX = Math.max(0.64, focusX);
        if (safeArea === "right") focusX = Math.min(0.36, focusX);
        focusX = clamp(focusX, 0.12, 0.88);
        focusY = clamp(focusY, 0.18, 0.82);

        const accentBin = bins.reduce((best, candidate) => candidate.weight > best.weight ? candidate : best, bins[0]);
        const accentRgb = accentBin.weight > 0 ? {
          r: accentBin.r / accentBin.weight,
          g: accentBin.g / accentBin.weight,
          b: accentBin.b / accentBin.weight,
        } : null;
        const aspect = ratio >= 2.25 ? "ultrawide" : ratio >= 1.45 ? "wide"
          : ratio >= 1.08 ? "landscape" : ratio >= 0.9 ? "square" : "portrait";
        finish({
          width: image.naturalWidth,
          height: image.naturalHeight,
          ratio,
          wide: ratio >= 1.75,
          aspect,
          brightness,
          shell: brightness >= 0.58 ? "light" : "dark",
          safeArea,
          focusX,
          focusY,
          taskMode: ratio >= 2.25 ? "banner" : "ambient",
          accentRgb,
        });
      } catch {
        finish(null);
      }
    };
    image.src = artUrl;
  });

  let chromeParts = null;
  let observedShellMain = null;
  let resizeObserver = null;

  const ensureStyle = (root) => {
    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement("style");
      style.id = STYLE_ID;
      style.textContent = cssText;
      style.dataset.dreamSkinVersion = VERSION;
      (document.head || root).appendChild(style);
    } else if (style.dataset.dreamSkinStyleRevision !== STYLE_REVISION) {
      style.textContent = cssText;
    }
    style.dataset.dreamSkinVersion = VERSION;
    style.dataset.dreamSkinStyleRevision = STYLE_REVISION;
    return style;
  };

  const applyRootState = (root) => {
    metrics.rootPasses += 1;
    ensureStyle(root);
    const shell = resolvedShell();
    setAttribute(root, SHELL_ATTR, shell);
    setStyleProperty(root, "--dream-skin-art", `url("${artUrl}")`);
    applyTheme(root, shell);
    applyArtMetadata(root);
    root.classList.add("codex-dream-skin");
    return shell;
  };

  const syncRouteState = (shell, { layout = false } = {}) => {
    metrics.routePasses += 1;
    const root = document.documentElement;
    if (!root) return;
    shell ||= root.getAttribute(SHELL_ATTR) || resolvedShell();
    const shellMain = document.querySelector("main.main-surface") || document.querySelector("main");
    const homeIndicator = document.querySelector('[data-testid="home-icon"]');
    const home = homeIndicator?.closest('[role="main"]') ||
      [...document.querySelectorAll('[role="main"]')].find((candidate) =>
        candidate.querySelector('[data-feature="game-source"]') &&
        candidate.querySelector('.group\\\\/home-suggestions')) || null;
    for (const candidate of document.querySelectorAll('[role="main"].dream-skin-home')) {
      if (candidate !== home) candidate.classList.remove("dream-skin-home");
    }
    if (home) home.classList.add("dream-skin-home");
    const homeUtilityBars = new Set(home
      ? home.querySelectorAll('[class*="_homeUtilityBar_"]')
      : []);
    for (const candidate of document.querySelectorAll(".dream-skin-home-utility")) {
      if (!homeUtilityBars.has(candidate)) candidate.classList.remove("dream-skin-home-utility");
    }
    for (const candidate of homeUtilityBars) candidate.classList.add("dream-skin-home-utility");

    if (!shellMain || !document.body) return;
    if (observedShellMain !== shellMain) {
      resizeObserver?.disconnect();
      resizeObserver?.observe(shellMain);
      observedShellMain = shellMain;
      layout = true;
    }
    shellMain.classList.toggle("dream-skin-home-shell", Boolean(home));
    let chrome = document.getElementById(CHROME_ID);
    let created = false;
    if (!chrome || chrome.parentElement !== document.body) {
      chrome?.remove();
      chrome = document.createElement("div");
      chrome.id = CHROME_ID;
      chrome.setAttribute("aria-hidden", "true");
      chrome.innerHTML = `
        <div class="dream-skin-brand">
          <span class="dream-skin-portal-mark">◉</span>
          <span><b></b><small></small></span>
        </div>
        <div class="dream-skin-status"><i></i><span></span></div>
        <div class="dream-skin-quote"></div>
        <div class="dream-skin-particles"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
        <div class="dream-skin-orbit"></div>`;
      document.body.appendChild(chrome);
      created = true;
      chromeParts = null;
    }
    if (!chromeParts || chromeParts.chrome !== chrome) {
      chromeParts = {
        chrome,
        name: chrome.querySelector(".dream-skin-brand b"),
        subtitle: chrome.querySelector(".dream-skin-brand small"),
        status: chrome.querySelector(".dream-skin-status span"),
        quote: chrome.querySelector(".dream-skin-quote"),
      };
    }
    setTextContent(chromeParts.name, THEME.name || "Codex Dream Skin");
    setTextContent(chromeParts.subtitle, THEME.brandSubtitle || "CODEX DREAM SKIN");
    setTextContent(chromeParts.status, THEME.statusText || "DREAM SKIN ONLINE");
    setTextContent(chromeParts.quote, THEME.quote || "MAKE SOMETHING WONDERFUL");
    if (layout || created) {
      metrics.layoutReads += 1;
      const shellBox = shellMain.getBoundingClientRect();
      setStyleProperty(chrome, "left", `${Math.round(shellBox.left)}px`);
      setStyleProperty(chrome, "top", `${Math.round(shellBox.top)}px`);
      setStyleProperty(chrome, "width", `${Math.round(shellBox.width)}px`);
      setStyleProperty(chrome, "height", `${Math.round(shellBox.height)}px`);
    }
    chrome.classList.toggle("dream-skin-home-shell", Boolean(home));
    if (chrome.dataset.dreamShell !== shell) {
      chrome.dataset.dreamShell = shell;
      metrics.attributeWrites += 1;
    }
    audio?.markLayoutDirty?.();
  };

  const ensure = ({ root: rootPass = true, route = true, layout = true } = {}) => {
    if (window[DISABLED_KEY]) return;
    const root = document.documentElement;
    if (!root) return;
    metrics.ensureCalls += 1;
    const shell = rootPass ? applyRootState(root) : null;
    if (route) syncRouteState(shell, { layout });
  };

  const createAudioController = () => {
    const BAND_COUNT = 64;
    const GRID_COLUMNS = 48;
    const HISTORY_ROWS = 18;
    const INSTANCE_STRIDE = 6;
    const INSTANCE_COUNT = GRID_COLUMNS * HISTORY_ROWS;
    const STALE_FRAME_MS = 500;
    const SILENCE_DECAY_MS = 800;
    const allowedFrameKeys = new Set([
      "type", "protocolVersion", "sequence", "monotonicMs", "rms", "peak",
      "bass", "mid", "treble", "beat", "bands",
    ]);
    const smoothedBands = new Float32Array(BAND_COUNT);
    const history = new Float32Array(INSTANCE_COUNT);
    const instanceData = new Float32Array(INSTANCE_COUNT * INSTANCE_STRIDE);
    const silentBands = new Float32Array(BAND_COUNT);
    const view = new Float32Array(16);
    const projection = new Float32Array(16);
    const viewProjection = new Float32Array(16);
    const composerRect = new Float32Array([0.34, 0.02, 0.86, 0.20]);
    const contentRect = new Float32Array([0.27, 0.18, 0.93, 0.91]);
    let canvas = null;
    let webgl = null;
    let context2d = null;
    let backend = "idle";
    let latest = null;
    let scheduledFrame = null;
    let scheduledTimer = null;
    let fps = 30;
    let lastAcceptedSequence = 0;
    let lastAcceptedMonotonicMs = -1;
    let lastRenderAt = 0;
    let lastInputAt = 0;
    let hasInput = false;
    let historyHead = 0;
    let layoutDirty = true;
    let reducedMotion = false;
    let retired = false;
    let motionQuery = null;
    let motionHandler = null;
    let visibilityHandler = null;
    let lifecycleActive = false;
    let mainStart = 0.2;
    let safeMode = 2;
    const features = {
      rms: 0,
      peak: 0,
      bass: 0,
      mid: 0,
      treble: 0,
      beatPulse: 0,
    };
    const audioMetrics = {
      received: 0,
      accepted: 0,
      rejected: 0,
      drawn: 0,
      renderDropped: 0,
      lastAcceptedSequence: null,
      lastDrawnSequence: null,
      queueLatencyTotalMs: 0,
      queueLatencyMaxMs: 0,
      queueLatencySamples: 0,
      webglFailures: 0,
      contextLosses: 0,
      backendChanges: 0,
    };

    const canvasCount = () => {
      if (typeof document.querySelectorAll === "function") {
        return document.querySelectorAll("#" + AUDIO_CANVAS_ID).length;
      }
      return document.getElementById(AUDIO_CANVAS_ID) ? 1 : 0;
    };

    const setBackend = (next) => {
      if (backend !== next) audioMetrics.backendChanges += 1;
      backend = next;
    };

    const validUnit = (value) => Number.isFinite(value) && value >= 0 && value <= 1;
    const isValidFrame = (frame) => frame && typeof frame === "object" && !Array.isArray(frame)
      && Object.keys(frame).every((key) => allowedFrameKeys.has(key))
      && frame.type === "features" && frame.protocolVersion === 1
      && Number.isSafeInteger(frame.sequence) && frame.sequence > lastAcceptedSequence
      && Number.isFinite(frame.monotonicMs) && frame.monotonicMs > lastAcceptedMonotonicMs
      && validUnit(frame.rms) && validUnit(frame.peak) && validUnit(frame.bass)
      && validUnit(frame.mid) && validUnit(frame.treble) && typeof frame.beat === "boolean"
      && Array.isArray(frame.bands) && frame.bands.length === BAND_COUNT
      && frame.bands.every(validUnit);

    const makeCanvas = () => {
      document.getElementById(AUDIO_CANVAS_ID)?.remove();
      const next = document.createElement("canvas");
      next.id = AUDIO_CANVAS_ID;
      next.setAttribute("aria-hidden", "true");
      next.tabIndex = -1;
      next.style.setProperty("position", "fixed");
      next.style.setProperty("inset", "0");
      next.style.setProperty("width", "100%");
      next.style.setProperty("height", "100%");
      next.style.setProperty("z-index", "0");
      next.style.setProperty("pointer-events", "none");
      next.style.setProperty("user-select", "none");
      next.style.setProperty("contain", "strict");
      next.style.setProperty("opacity", "1");
      next.style.setProperty(
        "background",
        "radial-gradient(ellipse at 61% 70%, #24124f 0%, #0b0d20 46%, #03050d 100%)",
      );
      const host = document.querySelector("main.main-surface") || document.body;
      if (typeof host?.prepend === "function") host.prepend(next);
      else host?.appendChild?.(next);
      return next;
    };

    const perspectiveMatrix = (out, fovy, aspect, near, far) => {
      const f = 1 / Math.tan(fovy / 2);
      out.fill(0);
      out[0] = f / aspect;
      out[5] = f;
      out[10] = (far + near) / (near - far);
      out[11] = -1;
      out[14] = (2 * far * near) / (near - far);
      return out;
    };

    const lookAtMatrix = (out, eyeX, eyeY, eyeZ, centerX, centerY, centerZ) => {
      let z0 = eyeX - centerX;
      let z1 = eyeY - centerY;
      let z2 = eyeZ - centerZ;
      let length = Math.hypot(z0, z1, z2) || 1;
      z0 /= length;
      z1 /= length;
      z2 /= length;
      let x0 = z2;
      let x1 = 0;
      let x2 = -z0;
      length = Math.hypot(x0, x1, x2) || 1;
      x0 /= length;
      x1 /= length;
      x2 /= length;
      const y0 = z1 * x2 - z2 * x1;
      const y1 = z2 * x0 - z0 * x2;
      const y2 = z0 * x1 - z1 * x0;
      out[0] = x0;
      out[1] = y0;
      out[2] = z0;
      out[3] = 0;
      out[4] = x1;
      out[5] = y1;
      out[6] = z1;
      out[7] = 0;
      out[8] = x2;
      out[9] = y2;
      out[10] = z2;
      out[11] = 0;
      out[12] = -(x0 * eyeX + x1 * eyeY + x2 * eyeZ);
      out[13] = -(y0 * eyeX + y1 * eyeY + y2 * eyeZ);
      out[14] = -(z0 * eyeX + z1 * eyeY + z2 * eyeZ);
      out[15] = 1;
      return out;
    };

    const multiplyMatrix = (out, a, b) => {
      const a00 = a[0]; const a01 = a[1]; const a02 = a[2]; const a03 = a[3];
      const a10 = a[4]; const a11 = a[5]; const a12 = a[6]; const a13 = a[7];
      const a20 = a[8]; const a21 = a[9]; const a22 = a[10]; const a23 = a[11];
      const a30 = a[12]; const a31 = a[13]; const a32 = a[14]; const a33 = a[15];
      let b0 = b[0]; let b1 = b[1]; let b2 = b[2]; let b3 = b[3];
      out[0] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
      out[1] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
      out[2] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
      out[3] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
      b0 = b[4]; b1 = b[5]; b2 = b[6]; b3 = b[7];
      out[4] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
      out[5] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
      out[6] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
      out[7] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
      b0 = b[8]; b1 = b[9]; b2 = b[10]; b3 = b[11];
      out[8] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
      out[9] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
      out[10] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
      out[11] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
      b0 = b[12]; b1 = b[13]; b2 = b[14]; b3 = b[15];
      out[12] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
      out[13] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
      out[14] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
      out[15] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
      return out;
    };

    const updateProjection = () => {
      const aspect = Math.max(0.5, canvas.width / Math.max(1, canvas.height));
      perspectiveMatrix(projection, Math.PI * 0.25, aspect, 0.1, 80);
      lookAtMatrix(view, 0, 8.8, 14.8, 0, 0.7, -4.8);
      multiplyMatrix(viewProjection, projection, view);
    };

    const normalizedRect = (rect, width, height, target) => {
      if (!rect || !Number.isFinite(rect.left) || !Number.isFinite(rect.top)) return false;
      target[0] = clamp(rect.left / width, 0, 1);
      target[1] = clamp((height - rect.top - rect.height) / height, 0, 1);
      target[2] = clamp((rect.left + rect.width) / width, 0, 1);
      target[3] = clamp((height - rect.top) / height, 0, 1);
      return target[2] > target[0] && target[3] > target[1];
    };

    const updateQuietZones = (width, height) => {
      layoutDirty = false;
      const main = document.querySelector("main.main-surface");
      const mainRect = main?.getBoundingClientRect?.();
      if (mainRect && Number.isFinite(mainRect.left)) {
        mainStart = clamp(mainRect.left / width, 0, 0.48);
      }
      const composer = document.querySelector(".composer-surface-chrome");
      if (!normalizedRect(composer?.getBoundingClientRect?.(), width, height, composerRect)) {
        composerRect.set([Math.max(0.28, mainStart + 0.12), 0.02, 0.86, 0.20]);
      }
      const content = document.querySelector(".thread-scroll-container")
        || document.querySelector("[role='main']");
      if (!normalizedRect(content?.getBoundingClientRect?.(), width, height, contentRect)) {
        contentRect.set([Math.max(0.24, mainStart + 0.06), 0.18, 0.93, 0.91]);
      }
      const safe = document.documentElement?.getAttribute("data-dream-art-safe") || "none";
      safeMode = safe === "left" ? -1 : safe === "right" ? 1 : safe === "center" ? 0 : 2;
    };

    const resizeCanvas = () => {
      const width = typeof innerWidth === "number" && innerWidth > 0 ? innerWidth : 320;
      const height = typeof innerHeight === "number" && innerHeight > 0 ? innerHeight : 180;
      const pixelRatio = Math.min(
        1.5,
        typeof devicePixelRatio === "number" && devicePixelRatio > 0 ? devicePixelRatio : 1,
      );
      const scale = Math.min(pixelRatio, 1600 / width, 1000 / height);
      const nextWidth = Math.max(1, Math.round(width * scale));
      const nextHeight = Math.max(1, Math.round(height * scale));
      const changed = canvas.width !== nextWidth || canvas.height !== nextHeight;
      if (canvas.width !== nextWidth) canvas.width = nextWidth;
      if (canvas.height !== nextHeight) canvas.height = nextHeight;
      if (changed) {
        layoutDirty = true;
        updateProjection();
      }
      if (layoutDirty) updateQuietZones(width, height);
    };

    const cubeVertices = () => {
      const faces = [
        [[0, 0, 1], [[-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 1, 0.5], [-0.5, 1, 0.5]]],
        [[0, 0, -1], [[0.5, 0, -0.5], [-0.5, 0, -0.5], [-0.5, 1, -0.5], [0.5, 1, -0.5]]],
        [[1, 0, 0], [[0.5, 0, 0.5], [0.5, 0, -0.5], [0.5, 1, -0.5], [0.5, 1, 0.5]]],
        [[-1, 0, 0], [[-0.5, 0, -0.5], [-0.5, 0, 0.5], [-0.5, 1, 0.5], [-0.5, 1, -0.5]]],
        [[0, 1, 0], [[-0.5, 1, 0.5], [0.5, 1, 0.5], [0.5, 1, -0.5], [-0.5, 1, -0.5]]],
        [[0, -1, 0], [[-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 0, 0.5], [-0.5, 0, 0.5]]],
      ];
      const order = [0, 1, 2, 0, 2, 3];
      const values = [];
      for (const [normal, corners] of faces) {
        for (const index of order) values.push(...corners[index], ...normal);
      }
      return new Float32Array(values);
    };

    const vertexSource = [
      "#version 300 es",
      "precision highp float;",
      "layout(location=0) in vec3 aPosition;",
      "layout(location=1) in vec3 aNormal;",
      "layout(location=2) in vec4 aInstance;",
      "layout(location=3) in vec2 aMeta;",
      "uniform mat4 uViewProjection;",
      "uniform vec4 uFeatures;",
      "uniform float uTime;",
      "uniform float uMotion;",
      "uniform float uGlow;",
      "uniform float uViewportOffset;",
      "out vec3 vNormal;",
      "out float vEnergy;",
      "out float vAge;",
      "out float vPeak;",
      "out float vTop;",
      "void main(){",
      "  float wave=sin(aMeta.x*15.0+abs(aInstance.x)*0.34+uTime*0.72)*uFeatures.z*0.38*uMotion;",
      "  float detail=sin(aInstance.x*2.7+aMeta.x*22.0-uTime)*uFeatures.w*0.07*uMotion;",
      "  float shell=mix(1.0,1.11,uGlow);",
      "  vec3 local=aPosition;",
      "  local.x*=mix(0.34,0.40,aInstance.w)*shell;",
      "  local.z*=mix(0.46,0.54,aInstance.w)*shell;",
      "  local.y*=aInstance.z*mix(1.0,1.055,uGlow);",
      "  vec3 world=vec3(aInstance.x+wave+detail,-1.72,aInstance.y)+local;",
      "  gl_Position=uViewProjection*vec4(world,1.0);",
      "  gl_Position.x+=uViewportOffset*gl_Position.w;",
      "  vNormal=aNormal;",
      "  vEnergy=aInstance.w;",
      "  vAge=aMeta.x;",
      "  vPeak=aMeta.y;",
      "  vTop=aPosition.y;",
      "}",
    ].join("\n");

    const fragmentSource = [
      "#version 300 es",
      "precision highp float;",
      "in vec3 vNormal;",
      "in float vEnergy;",
      "in float vAge;",
      "in float vPeak;",
      "in float vTop;",
      "uniform vec2 uResolution;",
      "uniform float uMainStart;",
      "uniform vec4 uComposer;",
      "uniform vec4 uContent;",
      "uniform float uSafeMode;",
      "uniform float uGlobal;",
      "uniform float uGlow;",
      "out vec4 outColor;",
      "float softBox(vec2 p,vec4 r,float f){",
      "  vec2 enter=smoothstep(r.xy-vec2(f),r.xy+vec2(f),p);",
      "  vec2 leave=1.0-smoothstep(r.zw-vec2(f),r.zw+vec2(f),p);",
      "  return enter.x*enter.y*leave.x*leave.y;",
      "}",
      "void main(){",
      "  vec2 uv=gl_FragCoord.xy/max(uResolution,vec2(1.0));",
      "  float sidebar=1.0-smoothstep(max(0.0,uMainStart-0.035),uMainStart+0.035,uv.x);",
      "  float composer=softBox(uv,uComposer,0.035);",
      "  float content=softBox(uv,uContent,0.055);",
      "  float quiet=(1.0-sidebar*0.78)*(1.0-composer*0.82)*(1.0-content*0.38);",
      "  if(uSafeMode< -0.5) quiet*=mix(0.42,1.0,smoothstep(0.12,0.58,uv.x));",
      "  else if(uSafeMode>0.5&&uSafeMode<1.5) quiet*=mix(0.42,1.0,1.0-smoothstep(0.42,0.88,uv.x));",
      "  else if(abs(uSafeMode)<0.5) quiet*=1.0-(1.0-smoothstep(0.0,0.28,abs(uv.x-0.5)))*0.32;",
      "  vec3 normal=normalize(vNormal);",
      "  float light=0.30+0.70*max(dot(normal,normalize(vec3(-0.35,0.86,0.38))),0.0);",
      "  vec3 purple=vec3(0.380,0.160,0.960);",
      "  vec3 gold=vec3(1.0,0.835,0.416);",
      "  vec3 white=vec3(1.0,0.969,0.863);",
      "  vec3 base=vec3(0.016,0.020,0.052);",
      "  float tip=smoothstep(0.88,0.995,vTop);",
      "  float goldMix=smoothstep(0.68,0.98,vEnergy+vPeak*0.22)*tip;",
      "  float whiteMix=smoothstep(0.90,1.08,vPeak+vEnergy*0.20)*tip;",
      "  vec3 color=mix(purple,gold,goldMix);",
      "  color=mix(color,white,whiteMix*0.94);",
      "  color*=mix(light,1.08,0.38+uGlobal*0.34);",
      "  color*=1.0+goldMix*0.24+whiteMix*0.62;",
      "  float fog=smoothstep(0.34,1.0,vAge);",
      "  color=mix(color,base,fog*0.72);",
      "  float alpha=(0.20+vEnergy*0.64+vPeak*0.12+tip*(goldMix*0.08+whiteMix*0.14))*(1.0-fog*0.62)*quiet;",
      "  if(uGlow>0.5){ color*=0.72+uGlobal*0.38+whiteMix*0.28; alpha*=0.16+tip*(0.10+whiteMix*0.12); }",
      "  alpha=clamp(alpha,0.0,0.88);",
      "  outColor=vec4(color*alpha,alpha);",
      "}",
    ].join("\n");

    const createShader = (gl, type, source) => {
      const shader = gl.createShader(type);
      if (!shader) throw new Error("WebGL shader allocation failed");
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        throw new Error("WebGL shader compile failed");
      }
      return shader;
    };

    const disposeWebGL = () => {
      if (!webgl) return;
      webgl.dispose();
      webgl = null;
      canvas?.remove();
      canvas = null;
    };

    const initializeWebGL = () => {
      const next = makeCanvas();
      const gl = next.getContext?.("webgl2", {
        alpha: true,
        antialias: false,
        depth: true,
        stencil: false,
        premultipliedAlpha: true,
        preserveDrawingBuffer: false,
        powerPreference: "low-power",
      });
      if (!gl) {
        audioMetrics.webglFailures += 1;
        next.remove();
        return false;
      }
      let vertexShader = null;
      let fragmentShader = null;
      let program = null;
      let vertexArray = null;
      let cubeBuffer = null;
      let instanceBuffer = null;
      try {
        vertexShader = createShader(gl, gl.VERTEX_SHADER, vertexSource);
        fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
        program = gl.createProgram();
        if (!program) throw new Error("WebGL program allocation failed");
        gl.attachShader(program, vertexShader);
        gl.attachShader(program, fragmentShader);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
          throw new Error("WebGL program link failed");
        }
        gl.deleteShader(vertexShader);
        gl.deleteShader(fragmentShader);
        vertexShader = null;
        fragmentShader = null;
        vertexArray = gl.createVertexArray();
        cubeBuffer = gl.createBuffer();
        instanceBuffer = gl.createBuffer();
        if (!vertexArray || !cubeBuffer || !instanceBuffer) {
          throw new Error("WebGL buffer allocation failed");
        }
        gl.bindVertexArray(vertexArray);
        gl.bindBuffer(gl.ARRAY_BUFFER, cubeBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, cubeVertices(), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
        gl.enableVertexAttribArray(1);
        gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
        gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, instanceData.byteLength, gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(2);
        gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 24, 0);
        gl.vertexAttribDivisor(2, 1);
        gl.enableVertexAttribArray(3);
        gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 24, 16);
        gl.vertexAttribDivisor(3, 1);
        gl.bindVertexArray(null);
        const uniforms = {
          viewProjection: gl.getUniformLocation(program, "uViewProjection"),
          features: gl.getUniformLocation(program, "uFeatures"),
          time: gl.getUniformLocation(program, "uTime"),
          motion: gl.getUniformLocation(program, "uMotion"),
          glow: gl.getUniformLocation(program, "uGlow"),
          viewportOffset: gl.getUniformLocation(program, "uViewportOffset"),
          resolution: gl.getUniformLocation(program, "uResolution"),
          mainStart: gl.getUniformLocation(program, "uMainStart"),
          composer: gl.getUniformLocation(program, "uComposer"),
          content: gl.getUniformLocation(program, "uContent"),
          safeMode: gl.getUniformLocation(program, "uSafeMode"),
          global: gl.getUniformLocation(program, "uGlobal"),
        };
        const contextLost = (event) => {
          event?.preventDefault?.();
          audioMetrics.contextLosses += 1;
          if (scheduledFrame !== null && typeof cancelAnimationFrame === "function") {
            cancelAnimationFrame(scheduledFrame);
          }
          if (scheduledTimer !== null) clearTimeout(scheduledTimer);
          scheduledFrame = null;
          scheduledTimer = null;
          disposeWebGL();
          if (!initializeCanvas2d()) transitionStatic();
          else if (latest || hasResidualEnergy()) scheduleDraw();
        };
        next.addEventListener?.("webglcontextlost", contextLost);
        const dispose = () => {
          next.removeEventListener?.("webglcontextlost", contextLost);
          gl.deleteBuffer(instanceBuffer);
          gl.deleteBuffer(cubeBuffer);
          gl.deleteVertexArray(vertexArray);
          gl.deleteProgram(program);
        };
        const draw = (time) => {
          gl.viewport(0, 0, next.width, next.height);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
          gl.enable(gl.DEPTH_TEST);
          gl.depthFunc(gl.LEQUAL);
          gl.enable(gl.CULL_FACE);
          gl.cullFace(gl.BACK);
          gl.enable(gl.BLEND);
          gl.useProgram(program);
          gl.bindVertexArray(vertexArray);
          gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, instanceData);
          gl.uniformMatrix4fv(uniforms.viewProjection, false, viewProjection);
          gl.uniform4f(
            uniforms.features,
            features.rms,
            features.bass,
            features.mid,
            features.treble,
          );
          gl.uniform1f(uniforms.time, time);
          gl.uniform1f(uniforms.motion, reducedMotion ? 0 : 1);
          gl.uniform1f(uniforms.viewportOffset, mainStart);
          gl.uniform2f(uniforms.resolution, next.width, next.height);
          gl.uniform1f(uniforms.mainStart, mainStart);
          gl.uniform4fv(uniforms.composer, composerRect);
          gl.uniform4fv(uniforms.content, contentRect);
          gl.uniform1f(uniforms.safeMode, safeMode);
          gl.uniform1f(uniforms.global, features.rms + features.beatPulse);
          gl.depthMask(true);
          gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          gl.uniform1f(uniforms.glow, 0);
          gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, INSTANCE_COUNT);
          gl.depthMask(false);
          gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          gl.uniform1f(uniforms.glow, 1);
          gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, INSTANCE_COUNT);
          gl.depthMask(true);
          gl.bindVertexArray(null);
        };
        canvas = next;
        webgl = { draw, dispose };
        setBackend("webgl2");
        resizeCanvas();
        return true;
      } catch {
        audioMetrics.webglFailures += 1;
        if (vertexShader) gl.deleteShader(vertexShader);
        if (fragmentShader) gl.deleteShader(fragmentShader);
        if (instanceBuffer) gl.deleteBuffer(instanceBuffer);
        if (cubeBuffer) gl.deleteBuffer(cubeBuffer);
        if (vertexArray) gl.deleteVertexArray(vertexArray);
        if (program) gl.deleteProgram(program);
        next.remove();
        return false;
      }
    };

    const disposeCanvas2d = () => {
      canvas?.remove();
      canvas = null;
      context2d = null;
    };

    const initializeCanvas2d = () => {
      const next = makeCanvas();
      const nextContext = next.getContext?.("2d", { alpha: true });
      if (!nextContext) {
        next.remove();
        return false;
      }
      canvas = next;
      context2d = nextContext;
      setBackend("canvas2d");
      resizeCanvas();
      return true;
    };

    const maskCanvas2dRect = (left, bottom, right, top, strength) => {
      context2d.globalAlpha = strength;
      context2d.fillRect(
        left * canvas.width,
        (1 - top) * canvas.height,
        (right - left) * canvas.width,
        (top - bottom) * canvas.height,
      );
    };

    const drawCanvas2d = () => {
      context2d.clearRect(0, 0, canvas.width, canvas.height);
      context2d.globalCompositeOperation = "source-over";
      context2d.globalAlpha = 0.44;
      const width = canvas.width / BAND_COUNT;
      const baseHeight = canvas.height * (0.04 + features.rms * 0.12);
      for (let index = 0; index < BAND_COUNT; index += 1) {
        const height = Math.max(
          1,
          baseHeight + smoothedBands[index] * canvas.height * 0.42,
        );
        context2d.fillStyle = index % 2 === 0 ? "#f5c84c" : "#7b5cff";
        context2d.fillRect(
          index * width,
          canvas.height - height,
          Math.max(1, width - 1),
          height,
        );
      }
      context2d.globalCompositeOperation = "destination-out";
      context2d.fillStyle = "#000";
      maskCanvas2dRect(0, 0, mainStart, 1, 0.78);
      maskCanvas2dRect(...composerRect, 0.82);
      maskCanvas2dRect(...contentRect, 0.38);
      if (safeMode === -1) maskCanvas2dRect(0, 0, 0.58, 1, 0.32);
      else if (safeMode === 1) maskCanvas2dRect(0.42, 0, 1, 1, 0.32);
      else if (safeMode === 0) maskCanvas2dRect(0.22, 0, 0.78, 1, 0.32);
      context2d.globalCompositeOperation = "source-over";
      context2d.globalAlpha = 1;
    };

    const hasResidualEnergy = () => {
      if (
        features.rms > 0.003 || features.peak > 0.003 || features.bass > 0.003
        || features.mid > 0.003 || features.treble > 0.003 || features.beatPulse > 0.003
      ) {
        return true;
      }
      for (let index = 0; index < BAND_COUNT; index += 1) {
        if (smoothedBands[index] > 0.003) return true;
      }
      for (let index = 0; index < INSTANCE_COUNT; index += 1) {
        if (history[index] > 0.003) return true;
      }
      return false;
    };

    const transitionStatic = () => {
      disposeWebGL();
      disposeCanvas2d();
      latest = null;
      setBackend("static");
      releaseLifecycle();
    };

    const ensureLifecycle = () => {
      if (lifecycleActive) return;
      lifecycleActive = true;
      try {
        motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
        reducedMotion = Boolean(motionQuery.matches);
        motionHandler = (event) => {
          reducedMotion = Boolean(event?.matches);
          if (latest || hasResidualEnergy()) scheduleDraw();
        };
        motionQuery.addEventListener?.("change", motionHandler);
      } catch {
        motionQuery = null;
        motionHandler = null;
      }
      visibilityHandler = () => {
        if (document.hidden) {
          if (scheduledFrame !== null && typeof cancelAnimationFrame === "function") {
            cancelAnimationFrame(scheduledFrame);
          }
          if (scheduledTimer !== null) clearTimeout(scheduledTimer);
          scheduledFrame = null;
          scheduledTimer = null;
        } else if (latest || hasResidualEnergy()) {
          scheduleDraw();
        }
      };
      document.addEventListener?.("visibilitychange", visibilityHandler);
    };

    const releaseLifecycle = () => {
      if (!lifecycleActive) return;
      motionQuery?.removeEventListener?.("change", motionHandler);
      document.removeEventListener?.("visibilitychange", visibilityHandler);
      motionQuery = null;
      motionHandler = null;
      visibilityHandler = null;
      lifecycleActive = false;
      reducedMotion = false;
    };

    const smoothValue = (current, target, deltaMs, riseLimit) => {
      const tau = target > current ? 75 : 280;
      const alpha = 1 - Math.exp(-deltaMs / tau);
      const next = current + (target - current) * alpha;
      return clamp(next, current - 0.18, current + riseLimit);
    };

    const updateScene = (frame, deltaMs) => {
      const bands = frame?.bands || silentBands;
      features.rms = smoothValue(features.rms, frame?.rms || 0, deltaMs, 0.12);
      features.peak = smoothValue(features.peak, frame?.peak || 0, deltaMs, 0.14);
      features.bass = smoothValue(features.bass, frame?.bass || 0, deltaMs, 0.14);
      features.mid = smoothValue(features.mid, frame?.mid || 0, deltaMs, 0.14);
      features.treble = smoothValue(features.treble, frame?.treble || 0, deltaMs, 0.14);
      for (let index = 0; index < BAND_COUNT; index += 1) {
        smoothedBands[index] = smoothValue(
          smoothedBands[index],
          bands[index],
          deltaMs,
          0.20,
        );
      }
      const pulseLimit = reducedMotion ? 0.02 : 0.10;
      if (frame?.beat) features.beatPulse = Math.min(pulseLimit, features.beatPulse + pulseLimit * 0.8);
      else features.beatPulse *= Math.exp(-deltaMs / 180);
      historyHead = (historyHead + HISTORY_ROWS - 1) % HISTORY_ROWS;
      const rowOffset = historyHead * GRID_COLUMNS;
      for (let column = 0; column < GRID_COLUMNS; column += 1) {
        const normalized = Math.abs((column / (GRID_COLUMNS - 1)) * 2 - 1);
        const bandPosition = normalized * (BAND_COUNT - 1);
        const low = Math.floor(bandPosition);
        const high = Math.min(BAND_COUNT - 1, low + 1);
        const mix = bandPosition - low;
        history[rowOffset + column] = smoothedBands[low] * (1 - mix) + smoothedBands[high] * mix;
      }
      let offset = 0;
      for (let row = 0; row < HISTORY_ROWS; row += 1) {
        const physicalRow = (historyHead + row) % HISTORY_ROWS;
        const age = row / (HISTORY_ROWS - 1);
        const depthGain = 1 - age * 0.34;
        const z = 5.4 - row * 0.86;
        for (let column = 0; column < GRID_COLUMNS; column += 1) {
          const center = 1 - Math.abs((column / (GRID_COLUMNS - 1)) * 2 - 1);
          const energy = history[physicalRow * GRID_COLUMNS + column] * depthGain;
          const bassRidge = features.bass * Math.pow(center, 3) * (0.52 - age * 0.30);
          const shaped = clamp(energy * 0.88 + bassRidge, 0, 1);
          const peak = clamp(
            shaped * 0.78 + features.peak * 0.28
              + features.treble * (1 - center) * 0.12
              + features.beatPulse * (0.45 + center * 0.55),
            0,
            1,
          );
          instanceData[offset] = (column - (GRID_COLUMNS - 1) / 2) * 0.48;
          instanceData[offset + 1] = z;
          instanceData[offset + 2] = 0.14 + shaped * 6.6 + features.rms * 0.86;
          instanceData[offset + 3] = shaped;
          instanceData[offset + 4] = age;
          instanceData[offset + 5] = peak;
          offset += INSTANCE_STRIDE;
        }
      }
    };

    const canvasIsCurrent = () => {
      const host = document.querySelector("main.main-surface") || document.body;
      return canvas && canvas.isConnected !== false
        && document.getElementById(AUDIO_CANVAS_ID) === canvas
        && canvas.parentElement === host;
    };

    const ensureBackendCanvas = () => {
      if (backend === "webgl2" && canvasIsCurrent()) return true;
      if (backend === "canvas2d" && canvasIsCurrent()) return true;
      if (backend === "static") return false;
      if (backend === "webgl2") {
        disposeWebGL();
        if (initializeWebGL()) return true;
      } else if (backend === "canvas2d") {
        disposeCanvas2d();
        if (initializeCanvas2d()) return true;
        transitionStatic();
        return false;
      } else if (initializeWebGL()) {
        return true;
      }
      if (initializeCanvas2d()) return true;
      transitionStatic();
      return false;
    };

    const drawLatest = (timestamp) => {
      scheduledFrame = null;
      scheduledTimer = null;
      if (document.hidden || (backend !== "webgl2" && backend !== "canvas2d")) {
        return;
      }
      if (!ensureBackendCanvas()) {
        return;
      }
      const drawAt = Number.isFinite(timestamp) ? timestamp : now();
      const cadence = 1000 / (reducedMotion ? Math.min(fps, 10) : fps);
      if (lastRenderAt > 0 && drawAt - lastRenderAt < cadence - 1) {
        scheduleDraw();
        return;
      }
      let record = latest;
      latest = null;
      if (record && drawAt - record.receivedAt > STALE_FRAME_MS) {
        audioMetrics.renderDropped += 1;
        record = null;
      }
      if (!record && !hasResidualEnergy()) return;
      resizeCanvas();
      const deltaMs = lastRenderAt > 0
        ? clamp(drawAt - lastRenderAt, 8, 100) : 1000 / fps;
      const staleFor = hasInput ? Math.max(0, drawAt - lastInputAt) : Infinity;
      if (!record && staleFor >= SILENCE_DECAY_MS) {
        smoothedBands.fill(0);
        history.fill(0);
        features.rms = 0;
        features.peak = 0;
        features.bass = 0;
        features.mid = 0;
        features.treble = 0;
        features.beatPulse = 0;
      }
      updateScene(record?.frame || null, deltaMs);
      if (backend === "webgl2") webgl.draw(drawAt / 1000);
      else drawCanvas2d();
      lastRenderAt = drawAt;
      audioMetrics.drawn += 1;
      if (record) {
        const queueLatencyMs = Math.max(0, now() - record.receivedAt);
        audioMetrics.lastDrawnSequence = record.frame.sequence;
        audioMetrics.queueLatencyTotalMs += queueLatencyMs;
        audioMetrics.queueLatencyMaxMs = Math.max(audioMetrics.queueLatencyMaxMs, queueLatencyMs);
        audioMetrics.queueLatencySamples += 1;
      }
      if (latest || (staleFor < SILENCE_DECAY_MS && hasResidualEnergy())) scheduleDraw();
    };

    const scheduleDraw = () => {
      if (document.hidden || scheduledFrame !== null || scheduledTimer !== null) return;
      if (typeof requestAnimationFrame === "function") {
        scheduledFrame = requestAnimationFrame(drawLatest);
      } else {
        const effectiveFps = reducedMotion ? Math.min(fps, 10) : fps;
        scheduledTimer = setTimeout(() => drawLatest(now()), Math.round(1000 / effectiveFps));
      }
    };

    const push = (frame, config = {}) => {
      if (retired) {
        return { accepted: false, sequence: frame?.sequence ?? null, reason: "retired" };
      }
      audioMetrics.received += 1;
      if (config?.fps !== undefined && ![10, 20, 30].includes(config.fps)) {
        audioMetrics.rejected += 1;
        return { accepted: false, sequence: frame?.sequence ?? null, reason: "fps" };
      }
      if (!isValidFrame(frame)) {
        audioMetrics.rejected += 1;
        return { accepted: false, sequence: frame?.sequence ?? null, reason: "frame" };
      }
      fps = config?.fps ?? fps;
      if (backend !== "static") {
        ensureLifecycle();
        ensureBackendCanvas();
      }
      const replaced = backend !== "static" && Boolean(latest);
      if (replaced) audioMetrics.renderDropped += 1;
      lastAcceptedSequence = frame.sequence;
      lastAcceptedMonotonicMs = frame.monotonicMs;
      audioMetrics.accepted += 1;
      audioMetrics.lastAcceptedSequence = frame.sequence;
      if (backend === "static") {
        return { accepted: true, sequence: frame.sequence, replaced: false, backend };
      }
      const receivedAt = now();
      latest = { frame, receivedAt };
      lastInputAt = receivedAt;
      hasInput = true;
      scheduleDraw();
      return { accepted: true, sequence: frame.sequence, replaced, backend };
    };

    const snapshot = () => ({
        active: Boolean(canvas),
        fps,
        metrics: {
          ...audioMetrics,
          queueLatencyMeanMs: audioMetrics.queueLatencySamples
            ? audioMetrics.queueLatencyTotalMs / audioMetrics.queueLatencySamples : null,
        },
        canvas: canvas ? {
          count: canvasCount(),
          ariaHidden: canvas.getAttribute?.("aria-hidden") ?? null,
          tabIndex: canvas.tabIndex,
          pointerEvents: typeof getComputedStyle === "function"
            ? getComputedStyle(canvas).pointerEvents : canvas.style.getPropertyValue("pointer-events"),
          contain: canvas.style.getPropertyValue("contain"),
        } : null,
        renderer: {
          backend,
          reducedMotion,
          columns: GRID_COLUMNS,
          rows: HISTORY_ROWS,
          instanceCapacity: INSTANCE_COUNT,
          beatPulse: Number(features.beatPulse.toFixed(4)),
          energy: Number(features.rms.toFixed(4)),
        },
      });

    const stop = ({ retire = false } = {}) => {
      if (retire) retired = true;
      if (scheduledFrame !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(scheduledFrame);
      }
      if (scheduledTimer !== null) clearTimeout(scheduledTimer);
      scheduledFrame = null;
      scheduledTimer = null;
      latest = null;
      disposeWebGL();
      disposeCanvas2d();
      document.getElementById(AUDIO_CANVAS_ID)?.remove();
      canvas = null;
      releaseLifecycle();
      smoothedBands.fill(0);
      history.fill(0);
      instanceData.fill(0);
      features.rms = 0;
      features.peak = 0;
      features.bass = 0;
      features.mid = 0;
      features.treble = 0;
      features.beatPulse = 0;
      lastAcceptedSequence = 0;
      lastAcceptedMonotonicMs = -1;
      lastRenderAt = 0;
      lastInputAt = 0;
      hasInput = false;
      historyHead = 0;
      layoutDirty = true;
      setBackend(retired ? "retired" : "idle");
      return true;
    };

    const markLayoutDirty = () => {
      layoutDirty = true;
    };

    return { push, snapshot, stop, markLayoutDirty };
  };

  const audio = createAudioController();

  const cleanup = () => {
    const state = window[STATE_KEY];
    if (state?.installToken !== installToken) return false;
    window[DISABLED_KEY] = true;
    state.audio?.stop?.({ retire: true });
    document.documentElement?.classList.remove("codex-dream-skin");
    document.documentElement?.removeAttribute(SHELL_ATTR);
    for (const name of ART_ATTRS) document.documentElement?.removeAttribute(name);
    document.documentElement?.style.removeProperty("--dream-skin-art");
    for (const name of THEME_VARIABLES) document.documentElement?.style.removeProperty(name);
    document.querySelectorAll(".dream-skin-home").forEach((node) => node.classList.remove("dream-skin-home"));
    document.querySelectorAll(".dream-skin-home-shell").forEach((node) => node.classList.remove("dream-skin-home-shell"));
    document.querySelectorAll(".dream-skin-home-utility").forEach((node) => node.classList.remove("dream-skin-home-utility"));
    document.getElementById(STYLE_ID)?.remove();
    document.getElementById(CHROME_ID)?.remove();
    state?.observer?.disconnect();
    state?.rootObserver?.disconnect();
    state?.resizeObserver?.disconnect();
    if (state?.timer) clearInterval(state.timer);
    if (state?.scheduler?.timeout) clearTimeout(state.scheduler.timeout);
    if (state?.scheduler?.frame != null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(state.scheduler.frame);
    }
    if (analysisTimer) clearTimeout(analysisTimer);
    if (state?.resizeHandler) window.removeEventListener("resize", state.resizeHandler);
    if (state?.mediaHandler && state?.mediaQuery) {
      try { state.mediaQuery.removeEventListener("change", state.mediaHandler); } catch {}
    }
    if (state?.artUrl) URL.revokeObjectURL(state.artUrl);
    delete window[STATE_KEY];
    return true;
  };

  const scheduler = { timeout: null, frame: null, root: false, route: false, layout: false };
  const flushScheduledEnsure = () => {
    if (scheduler.frame !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(scheduler.frame);
    }
    if (scheduler.timeout) clearTimeout(scheduler.timeout);
    scheduler.frame = null;
    scheduler.timeout = null;
    const pending = { root: scheduler.root, route: scheduler.route, layout: scheduler.layout };
    scheduler.root = false;
    scheduler.route = false;
    scheduler.layout = false;
    ensure(pending);
  };
  const scheduleEnsure = ({ root = false, route = true, layout = false } = {}) => {
    scheduler.root ||= root;
    scheduler.route ||= route;
    scheduler.layout ||= layout;
    if (scheduler.timeout || scheduler.frame !== null) return;
    if (typeof requestAnimationFrame === "function") {
      scheduler.frame = requestAnimationFrame(flushScheduledEnsure);
      scheduler.timeout = setTimeout(flushScheduledEnsure, 96);
    } else {
      scheduler.timeout = setTimeout(flushScheduledEnsure, 64);
    }
  };
  const observer = new MutationObserver(() => scheduleEnsure({ route: true }));
  rootObserver = new MutationObserver(() => {
    if (samplingNativeShell) return;
    scheduleEnsure({ root: true, route: true });
  });
  const resizeHandler = () => scheduleEnsure({ route: true, layout: true });
  if (typeof ResizeObserver === "function") {
    resizeObserver = new ResizeObserver(() => scheduleEnsure({ route: true, layout: true }));
  }

  let mediaQuery = null;
  let mediaHandler = null;
  try {
    mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    mediaHandler = () => scheduleEnsure({ root: true, route: true });
  } catch {}

  window[STATE_KEY] = {
    ensure,
    cleanup,
    observer,
    rootObserver,
    resizeObserver,
    timer: null,
    scheduler,
    resizeHandler,
    mediaQuery,
    mediaHandler,
    artUrl,
    installToken,
    analysis: artAnalysis,
    artMetadata: ART_METADATA,
    metrics,
    audio,
    version: VERSION,
    themeId: THEME.id || "custom",
    revision: PAYLOAD_REVISION,
    detectShellMode,
  };
  const firstEnsureStartedAt = now();
  ensure({ layout: !previous || !document.getElementById(CHROME_ID) });
  metrics.firstEnsureMs = Number((now() - firstEnsureStartedAt).toFixed(3));
  if (previous?.artUrl && previous.artUrl !== artUrl) URL.revokeObjectURL(previous.artUrl);

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
  rootObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class", "data-theme", "data-appearance", "data-color-mode", "style"],
  });
  if (document.body) {
    rootObserver.observe(document.body, {
      attributes: true,
      attributeFilter: ["class", "data-theme", "data-appearance", "data-color-mode", "style"],
    });
  }
  const timer = setInterval(() => ensure(), 4000);
  window[STATE_KEY].timer = timer;
  window.addEventListener("resize", resizeHandler, { passive: true });
  if (mediaHandler && mediaQuery) {
    mediaQuery.addEventListener("change", mediaHandler);
  }
  const analysisPromise = artAnalysis ? Promise.resolve(null) : analyzeArt();
  window[STATE_KEY].analysisTimer = analysisTimer;
  analysisPromise.then((analysis) => {
    const state = window[STATE_KEY];
    if (!analysis || state?.installToken !== installToken || window[DISABLED_KEY]) return;
    artAnalysis = analysis;
    state.analysis = analysis;
    if (typeof THEME.artKey === "string") {
      analysisCache.set(THEME.artKey, analysis);
      while (analysisCache.size > 8) analysisCache.delete(analysisCache.keys().next().value);
    }
    ensure({ root: true, route: false, layout: false });
  }).catch(() => {});
  return {
    installed: true,
    version: VERSION,
    themeId: THEME.id || "custom",
    revision: PAYLOAD_REVISION,
    shell: resolvedShell(),
    analysis: artAnalysis,
  };
})(__DREAM_SKIN_CSS_JSON__, __DREAM_SKIN_ART_JSON__, __DREAM_SKIN_THEME_JSON__)
