(function () {
  const { MISSIONS, SANDBOX, API, BASICS, sceneFor, storePrefix = "dogcode2:", certificate = "certificate.html" } = window.DOGCODE;
  const BLOCKS = window.DOGBLOCKS; // block editor, only on blocks.html
  const ALL = [...MISSIONS, SANDBOX];
  const $ = (id) => document.getElementById(id);
  const MONACO = "https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.45.0/min";
  const RUN_TIMEOUT_MS = 15000;
  const store = {
    get(k, d) { try { const v = localStorage.getItem(storePrefix + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(storePrefix + k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const fmtTime = (t) => `${String(Math.floor(t / 60)).padStart(2, "0")}:${(t % 60).toFixed(1).padStart(4, "0")}`;

  let current = 0;
  let done = new Set(store.get("done", []));
  let running = false;
  let hintsShown = 0;

  // ---------- editor (Monaco, with a plain textarea fallback) ----------
  const editor = {
    impl: null,
    get() { return this.impl ? this.impl.getValue() : $("code-fallback")?.value ?? ""; },
    set(v) { if (this.impl) this.impl.setValue(v); else if ($("code-fallback")) $("code-fallback").value = v; },
    markError(line, msg) {
      if (!this.impl || !line) return;
      const model = this.impl.getModel();
      monaco.editor.setModelMarkers(model, "dogcode", [{ startLineNumber: line, endLineNumber: line, startColumn: 1, endColumn: model.getLineMaxColumn(line), message: msg, severity: monaco.MarkerSeverity.Error }]);
      this.impl.revealLineInCenter(line);
    },
    clearMarks() { if (this.impl) monaco.editor.setModelMarkers(this.impl.getModel(), "dogcode", []); },
  };

  function fallbackEditor() {
    $("editor").innerHTML = `<label for="code-fallback" class="sr-only">Python code</label><textarea id="code-fallback" spellcheck="false" autocapitalize="off"></textarea>`;
    const ta = $("code-fallback");
    ta.addEventListener("keydown", (e) => {
      if (e.key === "Tab" && !e.shiftKey) { e.preventDefault(); ta.setRangeText("    ", ta.selectionStart, ta.selectionEnd, "end"); }
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); run(); }
    });
    ta.addEventListener("input", saveCode);
  }

  const dark = () => matchMedia("(prefers-color-scheme: dark)").matches;
  function initMonaco() {
    return new Promise((resolve) => {
      if (!window.require) { fallbackEditor(); return resolve(); }
      window.MonacoEnvironment = {
        getWorkerUrl: () => `data:text/javascript;charset=utf-8,${encodeURIComponent(`self.MonacoEnvironment={baseUrl:"${MONACO}/"};importScripts("${MONACO}/vs/base/worker/workerMain.js");`)}`,
      };
      require.config({ paths: { vs: MONACO + "/vs" } });
      const timer = setTimeout(() => { fallbackEditor(); resolve(); }, 12000);
      require(["vs/editor/editor.main"], () => {
        clearTimeout(timer);
        if (editor.impl || $("code-fallback")) return resolve();
        monaco.editor.defineTheme("dogcode-dark", { base: "vs-dark", inherit: true, rules: [], colors: { "editor.background": "#0f151c", "editorGutter.background": "#0f151c", "editor.lineHighlightBackground": "#16202a" } });
        monaco.editor.defineTheme("dogcode-light", { base: "vs", inherit: true, rules: [], colors: { "editor.background": "#f6f8fa", "editorGutter.background": "#f6f8fa" } });
        editor.impl = monaco.editor.create($("editor"), {
          value: "", language: "python", theme: dark() ? "dogcode-dark" : "dogcode-light", automaticLayout: true,
          fontFamily: "JetBrains Mono, Menlo, monospace", fontSize: 13.5, lineHeight: 22, minimap: { enabled: false },
          scrollBeyondLastLine: false, tabSize: 4, insertSpaces: true, padding: { top: 10 }, renderLineHighlight: "line",
        });
        matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => monaco.editor.setTheme(dark() ? "dogcode-dark" : "dogcode-light"));
        editor.impl.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => run());
        editor.impl.onDidChangeModelContent(() => { saveCode(); editor.clearMarks(); });
        registerCompletions();
        resolve();
      }, () => { clearTimeout(timer); fallbackEditor(); resolve(); });
    });
  }

  // Autocomplete for the dog's commands.
  function registerCompletions() {
    const groups = { "dog.": [], "dog.camera.": [], "dog.imu.": [], "time.": [] };
    for (const a of API) {
      const m = a.sig.match(/^(.*\.)(\w+)\((.*)\)$/);
      if (m && groups[m[1]]) groups[m[1]].push({ name: m[2], args: m[3], doc: a.doc, sig: a.sig });
    }
    groups["dog."].push({ name: "camera", args: null, doc: "The front camera.", sig: "dog.camera" }, { name: "imu", args: null, doc: "Inertial measurement unit.", sig: "dog.imu" });
    monaco.languages.registerCompletionItemProvider("python", {
      triggerCharacters: ["."],
      provideCompletionItems(model, pos) {
        const before = model.getValueInRange({ startLineNumber: pos.lineNumber, startColumn: 1, endLineNumber: pos.lineNumber, endColumn: pos.column });
        const prefix = Object.keys(groups).sort((a, b) => b.length - a.length).find((p) => new RegExp("(^|[^\\w.])" + p.replace(/\./g, "\\.") + "\\w*$").test(before));
        if (!prefix) return { suggestions: [] };
        const word = model.getWordUntilPosition(pos);
        const range = { startLineNumber: pos.lineNumber, endLineNumber: pos.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
        return {
          suggestions: groups[prefix].map((g) => ({
            label: g.name, kind: g.args === null ? monaco.languages.CompletionItemKind.Module : monaco.languages.CompletionItemKind.Method,
            insertText: g.args === null ? g.name : g.args ? `${g.name}($0)` : `${g.name}()`,
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            detail: g.sig, documentation: g.doc, range,
          })),
        };
      },
    });
  }

  // Block challenges keep their blocks as the source and run the Python made from them.
  const usesBlocks = (m) => !!BLOCKS && !m.python;
  const ed = () => (usesBlocks(ALL[current]) ? BLOCKS : editor);
  const pythonOf = (m, src) => (usesBlocks(m) ? BLOCKS.toPython(src) : src);

  function saveCode() {
    store.set("code:" + ALL[current].id, ed().get());
    $("save-state").textContent = "Saved in this browser";
  }

  // ---------- Python worker ----------
  let worker, workerReady, runId = 0, pending = null;
  function startWorker() {
    worker = new Worker("worker.js");
    $("loading").textContent = "Loading Python runtime…";
    workerReady = new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => {
        if (data.type === "ready") { $("loading").textContent = ""; resolve(); }
        else if (data.type === "loadError") { $("loading").textContent = "Python failed to load. Check your connection and reload."; reject(data.error); }
        else if (data.type === "result" && pending && data.id === pending.id) { clearTimeout(pending.timer); const p = pending; pending = null; p.resolve(data); }
      };
    });
  }
  function simulate(code, scene) {
    return workerReady.then(() => new Promise((resolve) => {
      const id = ++runId;
      const timer = setTimeout(() => {
        pending = null; worker.terminate(); startWorker();
        resolve({ frames: [], events: [], visited: [], final: null, error: "Your program ran for too long without moving the robot. Check for a loop that never ends (for example a while loop whose condition never changes)." });
      }, RUN_TIMEOUT_MS);
      pending = { id, resolve, timer };
      worker.postMessage({ id, code, scene });
    }));
  }

  // ---------- console ----------
  function log(text, cls = "", t = null) {
    const line = document.createElement("div");
    if (t !== null) { const ts = document.createElement("span"); ts.className = "ts"; ts.textContent = fmtTime(t); line.append(ts); }
    const body = document.createElement("span"); body.className = cls; body.textContent = text;
    line.append(body);
    $("console").append(line);
    $("console").scrollTop = $("console").scrollHeight;
  }

  // For messages built by this app only (never student output): allows simple formatting.
  function logHtml(html, cls) {
    const line = document.createElement("div");
    line.className = cls; line.innerHTML = html;
    $("console").append(line);
    $("console").scrollTop = $("console").scrollHeight;
  }

  let audio;
  function barkSound() {
    try {
      audio = audio || new AudioContext();
      const now = audio.currentTime;
      for (const [start, f] of [[0, 520], [0.13, 440]]) {
        const o = audio.createOscillator(), g = audio.createGain();
        o.type = "square"; o.frequency.setValueAtTime(f, now + start); o.frequency.exponentialRampToValueAtTime(f * 0.6, now + start + 0.1);
        g.gain.setValueAtTime(0.0001, now + start); g.gain.exponentialRampToValueAtTime(0.08, now + start + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, now + start + 0.11);
        o.connect(g).connect(audio.destination); o.start(now + start); o.stop(now + start + 0.12);
      }
    } catch { /* audio unavailable */ }
  }
  let toastTimer;
  function toast(text) {
    $("toast").textContent = text; $("toast").hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => ($("toast").hidden = true), 1200);
  }

  // ---------- 3D viewer ----------
  const viewer = new DogSim.Viewer($("view"));
  viewer.onState = (st) => {
    $("hud-t").textContent = fmtTime(st.t || 0);
    $("hud-x").textContent = st.x.toFixed(2);
    $("hud-y").textContent = st.y.toFixed(2);
    const start = ALL[current].start?.h ?? 0;
    $("hud-h").textContent = `${Math.round((st.h - start + 720) % 360) % 360}°`;
    $("hud-pose").textContent = st.pose;
    $("hud-b").textContent = `${st.battery ?? 100}%`;
  };
  document.querySelectorAll(".view-toolbar button").forEach((b) => (b.onclick = () => {
    viewer.setView(b.dataset.view);
    document.querySelectorAll(".view-toolbar button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    markUi("cam-" + b.dataset.view);
  }));

  // ---------- Boolean's parts: click one in 3D (or in the spec sheet) to learn what it does ----------
  const PARTS = {
    power: { name: "Power button", text: "Click the button on Boolean's back to switch it on or off. The ring glows red when it's off and green when it's on.", code: "" },
    lidar: { name: "Lidar", text: "Spins a laser to measure the distance to the nearest obstacle straight ahead, up to 5 m. Watch for the red beam when your code reads it.", code: "dog.distance()" },
    camera: { name: "Camera", text: "Two lenses that recognize objects like balls, cones and crates up to 6 m away, within a 60° view. The lenses flash when they spot something.", code: 'dog.camera.sees("ball")' },
    led: { name: "Head light", text: "Color lights on the face and both sides: red, green, blue, yellow, white or purple.", code: 'dog.led("blue")' },
    speaker: { name: "Speaker", text: "The grilles on each side play sounds.", code: "dog.bark()" },
    battery: { name: "Battery gauge", text: "Five lights show the charge left: each one is 20%. Walking uses power; the charging dock fills it back up.", code: "dog.battery()" },
    legs: { name: "Legs and motors", text: "Each leg has three motors: two at the hip and one at the knee. You give a command; Boolean works out the steps.", code: "dog.walk(1)" },
    body: { name: "Body and IMU", text: "Inside the body is the computer and the IMU (inertial measurement unit), which tracks how far Boolean has turned.", code: "dog.imu.heading()" },
  };
  let calloutPart = null;
  function openCallout(part) {
    const info = PARTS[part];
    if (!info) return;
    calloutPart = part;
    $("callout-title").textContent = info.name;
    $("callout-text").textContent = info.text;
    $("callout-code").textContent = info.code;
    $("callout-code").hidden = !info.code;
    $("callout-power").hidden = part !== "power";
    showPower();
    $("callout").hidden = false;
    markUi("inspect-" + part);
    placeCallout();
  }
  function closeCallout() { calloutPart = null; $("callout").hidden = true; }
  function placeCallout() {
    if (!calloutPart) return;
    const pos = viewer.partScreenPos(calloutPart), box = $("callout"), view = $("view");
    if (pos && pos.visible) {
      const x = Math.min(Math.max(8, pos.x + 16), view.clientWidth - box.offsetWidth - 8);
      const y = Math.min(Math.max(8, pos.y - box.offsetHeight / 2), view.clientHeight - box.offsetHeight - 8);
      box.style.left = `${x}px`; box.style.top = `${y}px`;
    }
    requestAnimationFrame(placeCallout); // follow Boolean while it moves
  }
  viewer.onPartClick = openCallout;
  $("callout-close").onclick = closeCallout;
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && calloutPart) closeCallout(); });
  // spec-sheet buttons open the same callouts, so keyboard users can inspect parts too
  $("mission-brief").addEventListener("click", (e) => { const b = e.target.closest("[data-inspect]"); if (b) openCallout(b.dataset.inspect); });

  // ---------- power ----------
  // Challenge 1 starts switched off until a student has powered Boolean on once. After that every
  // challenge opens switched on, and the button on Boolean's back switches it off and on at any time.
  const startsOff = (m) => m.start?.power === "off" && !uiDone.has("power");
  function loadScene(m) {
    viewer.load(sceneFor(m), { powered: viewer.powered !== false }); // openMission sets the starting state; run/reset keep it
    showPower();
  }
  // Keyboard route to the same switch, in the power button's pop-up.
  function showPower() { $("callout-power").textContent = viewer.powered ? "Switch off" : "Switch on"; }
  viewer.onPowerOn = () => {
    markUi("power"); markUi("inspect-power");
    showPower();
    log("[system] Boolean is powered on. All systems ready.", "ok");
    toast("Boolean is on");
  };
  viewer.onPowerOff = () => {
    if (running) stop();
    showPower();
    log("[system] Boolean is powered off.", "warn");
    toast("Boolean is off");
  };
  $("callout-power").onclick = () => viewer.togglePower();

  // ---------- interface objectives (ticked by using the platform, not by code) ----------
  const uiDone = new Set(store.get("ui", []));
  function markUi(key) {
    if (uiDone.has(key)) return;
    uiDone.add(key); store.set("ui", [...uiDone]);
    refreshObjectives();
    if (ALL[current].steps) showNewestStep();
  }

  // ---------- challenges UI ----------
  function missionLabel(m, i) { return m === SANDBOX ? "Sandbox" : `Challenge ${i + 1}`; }

  const badgeSvg = (n) => `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 3l18 10.5v21L24 45 6 34.5v-21z" fill="var(--accent)" opacity=".18"/><path d="M24 3l18 10.5v21L24 45 6 34.5v-21z" fill="none" stroke="var(--accent)" stroke-width="2.5"/><text x="24" y="29" text-anchor="middle" font-size="14" font-weight="700" fill="var(--text)" font-family="IBM Plex Sans, sans-serif">${n}</text></svg>`;

  function renderBadges() {
    const earned = MISSIONS.filter((m) => done.has(m.id)).length;
    $("badges").innerHTML = MISSIONS.map((m, i) => `<li class="${done.has(m.id) ? "earned" : ""}">${badgeSvg(i + 1)}${esc(m.badge)}<span class="sr-only">: ${done.has(m.id) ? "earned" : "not earned yet"}</span></li>`).join("");
    $("badge-count").textContent = `${earned} of ${MISSIONS.length} earned`;
    $("cert-locked").hidden = earned === MISSIONS.length;
    $("cert-ready").hidden = earned !== MISSIONS.length;
    $("cert-locked").textContent = `Complete all ${MISSIONS.length} challenges to unlock your certificate.`;
  }
  $("cert-name").value = store.get("certName", "");
  $("cert-name").oninput = (e) => store.set("certName", e.target.value.slice(0, 60));
  $("cert-print").onclick = () => window.open(certificate, "_blank", "noopener");

  function renderMissionPicker() {
    renderBadges();
    $("mission-select").innerHTML = ALL.map((m, i) => `<option value="${i}">${done.has(m.id) ? "✓ " : ""}${missionLabel(m, i)}: ${esc(m.title)}</option>`).join("");
    $("mission-select").value = String(current);
    $("mission-list").innerHTML = ALL.map((m, i) => `<li><button data-i="${i}" class="${done.has(m.id) ? "done" : ""}" aria-current="${i === current}">
      <span class="num" aria-label="${done.has(m.id) ? "Completed" : "Not completed"}">${done.has(m.id) ? "✓" : m === SANDBOX ? "∞" : i + 1}</span>
      <span>${esc(m.title)}</span><span class="sub">${esc(m === SANDBOX ? "Open scene, no objectives" : `${DOGCODE.SCENES[m.scene].name} · ${m.concept}`)}</span></button></li>`).join("");
  }

  // The last run of the open challenge: { r, code }, or null before the first run.
  let lastRun = null;

  const isUi = (o) => !!(o.ui || o.uiSome); // ticked by using the interface rather than by code

  // Guided challenges (steps: true) teach one objective at a time. A step counts only once the steps
  // before it are done, then stays ticked. Adds the steps this run completes to ui; returns how many.
  const stepKey = (m, i) => `step:${m.id}:${i}`;
  function tickSteps(m, run, ui) {
    let added = 0;
    for (const [i, o] of m.objectives.entries()) {
      if (isUi(o)) { if (objectiveStates(m, null, ui)[i]) continue; break; }
      if (ui.has(stepKey(m, i))) continue;
      if (!o.test(run.r, run.code)) break;
      ui.add(stepKey(m, i)); added++;
    }
    return added;
  }

  // true = met, false = checked and not met, null = not checked yet
  function objectiveStates(m, run = lastRun, ui = uiDone) {
    return m.objectives.map((o, i) => {
      if (m.steps && !isUi(o)) return ui.has(stepKey(m, i)) ? true : null;
      if (o.ui) return o.ui.every((k) => ui.has(k)) ? true : null;
      if (o.uiSome) return o.uiSome.keys.filter((k) => ui.has(k)).length >= o.uiSome.n ? true : null;
      if (!run) return null;
      try { return !!o.test(run.r, run.code); } catch { return false; }
    });
  }

  // Steps: finished ones explain why they worked, the current one says what to do, later ones wait.
  function renderSteps(m, states) {
    const now = states.findIndex((s) => s !== true), newest = (now < 0 ? states.length : now) - 1;
    $("objectives").innerHTML = m.objectives.map((o, i) => {
      const pass = states[i] === true;
      const body = pass ? `<details class="why"${i === newest ? " open" : ""}><summary>Why it worked</summary>${o.why}</details>` : i === now ? `<div class="how">${o.how}</div>` : "";
      return `<li class="step ${pass ? "pass" : i === now ? "now" : "later"}"${i === now ? ' aria-current="step"' : ""}><span class="mark" aria-hidden="true">${pass ? "✓" : i + 1}</span><div class="obj-text"><span class="step-title">${o.text}${pass ? `<span class="sr-only">: done</span>` : ""}</span>${body}</div></li>`;
    }).join("");
    drawBlocks();
  }
  // Draw the block pictures in a lesson (blocks.html). Ones in a hidden tab wait until it opens.
  let pictures = [];
  function drawBlocks() {
    if (!BLOCKS) return;
    pictures = pictures.filter((w) => w.getInjectionDiv().isConnected || w.dispose());
    for (const el of document.querySelectorAll("[data-blocks]:empty")) {
      if (!el.clientWidth) continue;
      pictures.push(BLOCKS.view(el, el.dataset.blocks));
      const pre = el.parentElement.querySelector(".ex-py pre");
      if (pre) pre.textContent = BLOCKS.toPython(el.dataset.blocks).trim();
    }
  }
  // The Python in a lesson's example, whether it is shown as text or as blocks.
  const exampleCode = (el) => { const x = el.firstElementChild; return x.dataset.blocks ? BLOCKS.toPython(x.dataset.blocks) : x.textContent; };

  // Bring the step just finished, and the one after it, into view in the side panel.
  function showNewestStep() {
    const panel = $("panel-mission"), el = [...$("objectives").querySelectorAll(".pass")].pop();
    if (el && panel.scrollHeight > panel.clientHeight) panel.scrollTop += el.getBoundingClientRect().top - panel.getBoundingClientRect().top - 12;
  }

  // What the challenge taught, once it has been completed.
  function renderRecap(m) {
    let el = $("recap");
    if (!el) { el = document.createElement("div"); el.id = "recap"; el.className = "recap"; $("complete").after(el); }
    el.hidden = !(m.recap && done.has(m.id));
    if (!el.hidden) el.innerHTML = `<h3>What you learned</h3><ul>${m.recap.map((r) => `<li>${r}</li>`).join("")}</ul><h3>Want more?</h3><p>${m.extra}</p>`;
  }

  function renderObjectives(states) {
    const m = ALL[current];
    if (m.steps) return renderSteps(m, states);
    $("objectives").innerHTML = m.objectives.length
      ? m.objectives.map((o, i) => {
          const state = states[i] === true ? "pass" : states[i] === false ? "fail" : "";
          const chip = m.objectives.some(isUi) ? `<span class="chip">${isUi(o) ? "Interface" : "Code"}</span>` : "";
          return `<li class="${state}"><span class="mark" aria-hidden="true">${state === "pass" ? "✓" : state === "fail" ? "✕" : ""}</span><span class="obj-text">${o.text}${state ? `<span class="sr-only">: ${state === "pass" ? "done" : "not yet"}</span>` : ""}</span>${chip}</li>`;
        }).join("")
      : `<li><span>Free play: there's nothing to complete here.</span></li>`;
  }

  function refreshObjectives() {
    const m = ALL[current];
    const states = objectiveStates(m);
    renderObjectives(states);
    const complete = m.objectives.length && states.every((s) => s === true) && lastRun && !lastRun.r.error;
    if (complete && $("complete").hidden) {
      log("✓ All objectives complete.", "ok");
      if (m.badge && !done.has(m.id)) { log(`★ Badge earned: ${m.badge}`, "ok"); toast(`Badge earned: ${m.badge}`); }
      done.add(m.id); store.set("done", [...done]);
      $("complete").hidden = false;
      $("next-mission").hidden = current >= MISSIONS.length - 1;
      renderMissionPicker();
      renderRecap(m);
    }
    return states;
  }

  function openMission(i) {
    if (running) stop();
    current = i; store.set("current", i);
    const m = ALL[i];
    $("mission-meta").textContent = m === SANDBOX ? "Sandbox" : `${missionLabel(m, i)} · ${m.concept}`;
    $("mission-title").textContent = m.title;
    $("mission-brief").innerHTML = m.brief;
    drawBlocks();
    $("tour-btn").hidden = !m.tour;
    lastRun = null;
    $("complete").hidden = true;
    refreshObjectives();
    renderRecap(m);
    document.querySelector("#panel-mission > .panel-heading").textContent = m.steps ? "Your steps" : "Objectives";
    $("panel-mission").scrollTop = 0;
    hintsShown = 0; $("hints").innerHTML = "";
    $("hint-box").hidden = !m.hints.length;
    $("hint-btn").disabled = false;
    $("hint-btn").textContent = "Show a hint";
    if (BLOCKS) { BLOCKS.show(usesBlocks(m)); document.body.classList.toggle("blocks-mode", usesBlocks(m)); }
    const saved = store.get("code:" + m.id, m.starter);
    ed().set(m.stale?.(saved) ? m.starter : saved); // an old starter nobody edited gives way to the new one
    ed().clearMarks();
    $("save-state").textContent = "";
    $("console").innerHTML = "";
    const scene = sceneFor(m);
    $("scene-name").textContent = scene.name;
    closeCallout();
    viewer.powered = !startsOff(m);
    loadScene(m);
    renderMissionPicker();
  }

  $("hint-btn").onclick = () => {
    const m = ALL[current];
    if (hintsShown < m.hints.length) {
      const li = document.createElement("li"); li.textContent = m.hints[hintsShown++]; $("hints").append(li);
    }
    $("hint-btn").disabled = hintsShown >= m.hints.length;
    $("hint-btn").textContent = hintsShown >= m.hints.length ? "No more hints" : "Show another hint";
  };

  const resultFor = (r) => ({ ...r, stdout: r.events.filter((e) => e.kind === "print").map((e) => e.text).join("\n") });

  // ---------- error coach: a plain-English explanation next to Python's message ----------
  function editDistance(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      // swapped neighbouring letters (pritn / print) count as one typo
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  function closest(word, candidates) {
    let best = null, bestD = Infinity;
    for (const c of candidates) {
      const dd = c.toLowerCase() === word.toLowerCase() ? 0.5 : editDistance(word, c);
      if (dd < bestD) { best = c; bestD = dd; }
    }
    return bestD <= Math.max(1, Math.floor(word.length / 3)) ? best : null;
  }
  const DOG_ATTRS = ["walk", "turn", "stand", "sit", "bark", "led", "distance", "camera", "imu", "position", "battery", "charge"];

  function coach(err, code) {
    const lineNo = +(err.match(/line (\d+)/) || [])[1];
    const lineText = (code.split("\n")[lineNo - 1] || "").trim();
    const msg = err.replace(/^main\.py, line \d+: /, "");
    const block = lineText.match(/^(for|while|if|elif|else|def)\b/);
    let m;
    if (/expected ':'/.test(msg) || (block && /SyntaxError/.test(msg) && !lineText.endsWith(":")))
      return `Lines that start with ${block ? `<b>${block[1]}</b>` : "for, while, if, else or def"} must end with a colon <code>:</code>. Add one at the end of line ${lineNo}.`;
    if (/expected an indented block/.test(msg))
      return `The line after a colon needs to be indented, so Python knows it belongs inside. Put 4 spaces (or press Tab) at the start of the line after line ${lineNo - 1 || lineNo}.`;
    if (/unexpected indent/.test(msg))
      return `Line ${lineNo} starts with spaces, but it isn't inside a loop, if or function. Delete the spaces at the start of the line.`;
    if (/unindent does not match|inconsistent use of tabs/.test(msg))
      return `The indentation on line ${lineNo} doesn't line up with the lines above. Use exactly 4 spaces for each level.`;
    if (/unterminated string|EOL while scanning/.test(msg))
      return `A quote is missing on line ${lineNo}. Text must start and end with the same quote mark, like <code>"hello"</code>.`;
    if ((m = msg.match(/'([(\[{])' was never closed/)))
      return `A bracket <code>${m[1]}</code> on line ${lineNo} has no closing partner. Every <code>(</code> needs a <code>)</code>.`;
    if (/Missing parentheses in call to 'print'/.test(msg))
      return `In Python 3, print needs parentheses: <code>print("hello")</code>.`;
    if (/Maybe you meant '==' /.test(msg))
      return `To <i>compare</i> two values use <code>==</code> (two equals signs). A single <code>=</code> stores a value in a variable.`;
    if ((m = msg.match(/NameError: name '(\w+)' is not defined/))) {
      const known = ["dog", "print", "time", "range", "True", "False", "None", "len", "int", "str", "round", "abs", ...new Set(code.match(/\b[A-Za-z_]\w*(?=\s*=[^=])/g) || []), ...new Set((code.match(/def\s+(\w+)/g) || []).map((d) => d.slice(4).trim()))];
      const guess = closest(m[1], known.filter((k) => k !== m[1]));
      return guess
        ? `Python doesn't know the word <code>${m[1]}</code>. Did you mean <code>${guess}</code>? Spelling and capital letters matter.`
        : `Python doesn't know the word <code>${m[1]}</code>. Check the spelling, or create it first (for example <code>${m[1]} = 0</code>). Text needs quotes around it.`;
    }
    if ((m = msg.match(/'(\w+)' object has no attribute '(\w+)'/))) {
      const list = m[1] === "Dog" ? DOG_ATTRS : m[1] === "Camera" ? ["sees", "angle", "range"] : m[1] === "IMU" ? ["heading"] : [];
      const guess = closest(m[2], list);
      return `${m[1] === "Dog" ? "Boolean" : `The ${m[1].toLowerCase()}`} doesn't have a command called <code>${m[2]}</code>.${guess ? ` Did you mean <code>${guess}</code>?` : ""} Open the <b>Reference</b> tab to see every command.`;
    }
    if ((m = msg.match(/(\w+)\(\) missing \d+ required positional argument: '(\w+)'/)))
      return `<code>${m[1]}()</code> needs a value in its parentheses (${m[2]}), for example <code>dog.${m[1]}(1)</code>.`;
    if (/takes \d+ positional arguments? but \d+ were given/.test(msg))
      return `A command on line ${lineNo} was given too many values in its parentheses. Check the Reference tab for how to use it.`;
    if (/can only concatenate str|unsupported operand type\(s\) for \+: 'int' and 'str'|unsupported operand type\(s\) for \+: 'float' and 'str'/.test(msg))
      return `You can't join text and a number with <code>+</code>. Use a comma instead, <code>print("Battery:", level)</code>, or an f-string, <code>print(f"Battery: {level}")</code>.`;
    if (/Collision!/.test(msg))
      return `Boolean walked into something. Try a shorter distance, turn first, or check <code>dog.distance()</code> before walking.`;
    if (/Battery empty/.test(msg))
      return `Boolean's battery ran out. Check <code>dog.battery()</code> before long walks, and charge on the dock with <code>dog.charge()</code>.`;
    if (/only works when Boolean is standing on the charging dock/.test(msg))
      return `Walk Boolean onto the charging dock first, then call <code>dog.charge()</code>.`;
    if (/is sitting/.test(msg))
      return usesBlocks(ALL[current]) ? `Boolean can't walk or turn while sitting. Put the <b>stand up</b> block first.` : `Add <code>dog.stand()</code> before any walking or turning.`;
    if (/ran for too long|reached 10 minutes/.test(msg))
      return `Check your <code>while</code> loops: the condition must become False at some point, usually because Boolean moves or a variable changes inside the loop.`;
    if (/ZeroDivisionError/.test(msg)) return `You divided by zero, which has no answer. Check the number after the <code>/</code>.`;
    if (/SyntaxError/.test(msg)) return `Python couldn't read line ${lineNo}. Look for a missing bracket, quote, colon or comma.`;
    return null;
  }

  // ---------- run / stop ----------
  function setRunning(on) {
    running = on;
    $("run").disabled = on; $("stop").disabled = !on;
  }

  // ---------- predict, then run ----------
  // Asked once per challenge, before the first run of the untouched starter code. Resolves to the
  // chosen option index, or null if skipped.
  function askPrediction(m) {
    return new Promise((resolve) => {
      const back = document.createElement("div"); back.className = "predict-backdrop";
      const pop = document.createElement("div"); pop.className = "predict-pop";
      pop.setAttribute("role", "dialog"); pop.setAttribute("aria-modal", "true"); pop.setAttribute("aria-labelledby", "predict-title");
      pop.innerHTML = `<p class="tour-count">Predict, then run</p><h2 id="predict-title">${esc(m.predict.q)}</h2>
        <pre><code>${esc(pythonOf(m, m.starter).trim())}</code></pre>
        <fieldset><legend class="sr-only">Your prediction</legend>${m.predict.options.map((o, i) => `<label><input type="radio" name="predict" value="${i}"><span>${esc(o)}</span></label>`).join("")}</fieldset>
        <div class="tour-actions"><button class="btn btn-ghost" data-p="skip">Skip</button><span></span><button class="btn btn-run" data-p="go" disabled>Run and check</button></div>`;
      document.body.append(back, pop);
      const opener = document.activeElement;
      const close = (val) => { back.remove(); pop.remove(); document.removeEventListener("keydown", onKey, true); opener?.focus?.(); resolve(val); };
      const onKey = (e) => {
        if (e.key === "Escape") { e.preventDefault(); close(null); }
        else if (e.key === "Tab") {
          const f = [...pop.querySelectorAll("input, button:not(:disabled)")];
          const i = f.indexOf(document.activeElement);
          e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
        }
      };
      document.addEventListener("keydown", onKey, true);
      pop.addEventListener("change", () => (pop.querySelector('[data-p="go"]').disabled = false));
      pop.addEventListener("click", (e) => {
        const a = e.target.closest("[data-p]")?.dataset.p;
        if (a === "skip") close(null);
        if (a === "go") close(+pop.querySelector("input:checked").value);
      });
      pop.querySelector("input").focus();
    });
  }

  // Runs the student's program, or a lesson's example, which leaves their code and objectives alone.
  async function run(example) {
    if (running) return;
    const m = ALL[current], src = ed().get(), code = example ?? pythonOf(m, src);
    if (!viewer.powered) {
      log("Boolean is switched off.", "warn");
      logHtml(`<span class="coach-label">How to fix it</span> Click the glowing red <b>power button</b> on Boolean's back in the 3D view, then press Run again.`, "coach");
      toast("Boolean is off");
      return;
    }
    let prediction = null;
    if (example === undefined && m.predict && !store.get("predicted:" + m.id, false) && src.trim() === m.starter.trim()) {
      prediction = await askPrediction(m);
      store.set("predicted:" + m.id, true);
      if (running) return;
    }
    $("console").innerHTML = "";
    if (example === undefined) {
      saveCode();
      ed().clearMarks();
      lastRun = null;
      $("complete").hidden = true;
      refreshObjectives();
    }
    setRunning(true);
    log(example === undefined ? "Running main.py…" : "Running the example…", "sys");
    loadScene(m);
    const raw = await simulate(code, sceneFor(m));
    if (!running) return; // stopped while simulating
    const r = resultFor(raw);
    const finish = () => {
      setRunning(false);
      if (example !== undefined) {
        log(r.error || "Example finished. Your own code hasn't changed.", r.error ? "err" : "sys");
        return;
      }
      if (r.error) {
        log(r.error, "err");
        const tip = coach(r.error, code);
        if (tip) logHtml(`<span class="coach-label">How to fix it</span> ${tip}`, "coach");
        const line = +(r.error.match(/line (\d+)/) || [])[1];
        ed().markError(line, r.error.replace(/^main\.py, line \d+: /, "") + (tip ? "\n\nHow to fix it: " + tip.replace(/<[^>]+>/g, "") : ""));
      } else {
        log(`Program finished in ${fmtTime(r.final.t)} of simulated time.`, "sys");
      }
      if (prediction !== null) {
        const right = prediction === m.predict.answer;
        logHtml(`<b>${right ? "✓ Your prediction was right." : "✕ Not quite."}</b> ${right ? "" : `The answer was: <i>${esc(m.predict.options[m.predict.answer])}</i>. `}${esc(m.predict.explain)}`, "predict-result " + (right ? "ok" : "warn"));
      }
      if (!m.objectives.length) return;
      lastRun = { r, code };
      const ticked = m.steps ? tickSteps(m, lastRun, uiDone) : 0;
      if (ticked) store.set("ui", [...uiDone]);
      const states = refreshObjectives();
      if (m.steps) {
        const next = m.objectives[states.findIndex((s) => s !== true)];
        if (next) log(ticked ? `✓ Nice work! Next step: ${next.text}` : `Not there yet. You're on this step: ${next.text}`, ticked ? "ok" : "warn");
        if (ticked) showNewestStep();
        return;
      }
      if ($("complete").hidden) {
        const left = states.filter((s) => s !== true).length;
        log(`${states.length - left} of ${states.length} objectives complete.${m.objectives.some((o, i) => isUi(o) && states[i] !== true) ? " Some objectives tick when you use the interface: see the list on the left." : ""}`, "warn");
      }
    };
    if (!r.frames.length) return finish();
    viewer.play(raw, +$("speed").value, {
      event(ev) {
        if (ev.kind === "print") log(ev.text, "", ev.t);
        else if (ev.kind === "bark") { log("[speaker] Boolean: Woof!", "sys", ev.t); barkSound(); toast("Woof!"); }
        else if (ev.kind === "zone") { const z = (sceneFor(m).zones.find((z) => z.name === ev.name) || {}); log(`[nav] Reached ${z.label || ev.name}`, "ok", ev.t); }
        else if (ev.kind === "bump") { log(`[safety] Contact with ${ev.what}. Motors stopped.`, "warn", ev.t); toast("Collision!"); }
      },
      done: finish,
    });
  }

  function stop() {
    if (pending) { clearTimeout(pending.timer); pending.resolve({ frames: [], events: [], visited: [], final: null, error: null }); pending = null; worker.terminate(); startWorker(); }
    viewer.stop();
    setRunning(false);
    log("Stopped.", "warn");
  }

  $("restore").onclick = () => {
    if (ed().get().trim() !== ALL[current].starter.trim() && !confirm("Replace your code with the starter code? Your current code will be lost unless you save it first.")) return;
    ed().set(ALL[current].starter);
    saveCode();
  };
  $("run").onclick = () => run();
  $("stop").onclick = stop;
  $("reset").onclick = () => { if (running) stop(); loadScene(ALL[current]); };
  $("clear-console").onclick = () => ($("console").innerHTML = "");
  $("mission-select").onchange = (e) => openMission(+e.target.value);
  $("mission-list").onclick = (e) => { const b = e.target.closest("button"); if (b) { openMission(+b.dataset.i); selectTab("tab-mission"); } };
  $("next-mission").onclick = () => openMission(current + 1);
  document.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && (!editor.impl || usesBlocks(ALL[current]))) { e.preventDefault(); run(); } });

  // ---------- tabs ----------
  function selectTab(id) {
    document.querySelectorAll('[role="tab"]').forEach((t) => {
      const on = t.id === id;
      t.setAttribute("aria-selected", String(on));
      $(t.getAttribute("aria-controls")).hidden = !on;
    });
    drawBlocks();
  }
  document.querySelectorAll('[role="tab"]').forEach((t) => (t.onclick = () => selectTab(t.id)));

  // ---------- lesson examples ----------
  $("mission-brief").addEventListener("click", (e) => {
    const b = e.target.closest("[data-example]");
    if (b) run(exampleCode(b.parentElement));
  });

  // ---------- reference ----------
  function renderReference(q = "") {
    const s = q.trim().toLowerCase();
    const section = (title, list) => {
      const items = list.filter((a) => !s || (a.sig + a.doc).toLowerCase().includes(s));
      return items.length ? `<div class="ref-head">${title}</div>` + items.map((a) => `<dt>${esc(a.sig)}</dt><dd>${esc(a.doc)}<div class="ref-ex"><code>${esc(a.ex)}</code><button class="btn btn-sm" data-insert="${esc(a.ex)}" aria-label="Insert ${esc(a.ex)} into the editor">Insert</button></div></dd>`).join("") : "";
    };
    $("reference").innerHTML = section("Boolean's commands", API) + section("Python basics", BASICS) || `<dd class="muted">No commands match "${esc(q)}".</dd>`;
  }
  // Insert an example on new lines below the cursor, matching the current line's indentation.
  $("reference").addEventListener("click", (e) => {
    const b = e.target.closest("[data-insert]");
    if (!b) return;
    let text = b.dataset.insert;
    if (editor.impl) {
      const ed = editor.impl, model = ed.getModel(), pos = ed.getPosition() || { lineNumber: model.getLineCount(), column: 1 };
      const cur = model.getLineContent(pos.lineNumber);
      const indent = cur.match(/^\s*/)[0] + (cur.trim().endsWith(":") ? "    " : "");
      const insertAt = { lineNumber: pos.lineNumber, column: model.getLineMaxColumn(pos.lineNumber) };
      const blank = cur.trim() === "";
      text = text.replace(/\n(?=.)/g, "\n" + indent);
      ed.executeEdits("reference", [{ range: new monaco.Range(insertAt.lineNumber, blank ? 1 : insertAt.column, insertAt.lineNumber, insertAt.column), text: blank ? indent + text : "\n" + indent + text }]);
      const line = (blank ? pos.lineNumber : pos.lineNumber + 1) + text.split("\n").length - 1;
      ed.setPosition({ lineNumber: line, column: model.getLineMaxColumn(line) });
      ed.focus();
    } else {
      const ta = $("code-fallback");
      ta.setRangeText((ta.value && !ta.value.endsWith("\n") ? "\n" : "") + text + "\n", ta.selectionEnd, ta.selectionEnd, "end");
      saveCode(); ta.focus();
    }
    b.textContent = "Inserted ✓";
    setTimeout(() => (b.textContent = "Insert"), 1200);
  });
  $("ref-search").oninput = (e) => {
    renderReference(e.target.value);
    if (/batt/i.test(e.target.value)) markUi("ref-battery");
  };

  // ---------- files ----------
  $("save-file").onclick = () => {
    const blob = new Blob([pythonOf(ALL[current], ed().get())], { type: "text/x-python" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `dogcode-${ALL[current].id}.py`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $("open-file").onclick = () => $("file-input").click();
  $("file-input").onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > 200000) { log("That file is too large to be a DogCode program.", "err"); return; }
    if (usesBlocks(ALL[current])) { log("Block challenges can't open .py files. Open it in a Python challenge, or in DogCode.", "err"); e.target.value = ""; return; }
    editor.set(await f.text());
    saveCode();
    log(`Opened ${f.name}`, "sys");
    e.target.value = "";
  };

  // ---------- guided tour ----------
  const TOUR = window.DOGCODE.TOUR || [
    { title: "Meet Boolean", body: `<p>Boolean is a robot dog, and you're going to program it in <b>Python</b>, a language used by real engineers.</p><p>You don't need to know anything yet. Here are the four things you'll use. It takes less than a minute.</p>` },
    { target: "#panel-mission", title: "1. Your instructions", body: "Read this side first. It teaches you what you need, then tells you what to do. Stuck? There are <b>hints</b> at the bottom, and the <b>Reference</b> tab explains every command." },
    { target: "#editor", title: "2. Your code", body: "This is where you type Python. Everything you write saves by itself in this browser." },
    { target: ".run-controls", title: "3. Run it", body: "<b>Run</b> makes Boolean follow your code. <b>Stop</b> ends it early, and <b>Reset</b> puts Boolean back at the start. Messages from your program show up in the <b>Console</b> under your code." },
    { target: ".viewport", title: "4. Watch Boolean", body: "<b>Drag</b> to look around and <b>scroll</b> to zoom. The <b>red ring</b> on Boolean's back is the power button. That's your first step, so go ahead and find it!" },
  ];
  let tour = null;

  function startTour() {
    endTour();
    if (running) stop();
    selectTab("tab-mission");
    const shade = document.createElement("div"); shade.className = "tour-shade";
    const spot = document.createElement("div"); spot.className = "tour-spot";
    const pop = document.createElement("div"); pop.className = "tour-pop";
    pop.setAttribute("role", "dialog"); pop.setAttribute("aria-modal", "true"); pop.setAttribute("aria-labelledby", "tour-title");
    document.body.append(shade, spot, pop);
    // skip steps for parts this challenge doesn't show (for example the blocks, in a Python challenge)
    const steps = TOUR.filter((s) => !s.target || document.querySelector(s.target)?.getClientRects().length);
    tour = { steps, i: 0, shade, spot, pop, opener: document.activeElement };
    pop.addEventListener("click", (e) => {
      const a = e.target.closest("[data-tour]")?.dataset.tour;
      if (a === "next") tourStep(tour.i + 1);
      else if (a === "back") tourStep(tour.i - 1);
      else if (a === "skip") endTour();
    });
    tourStep(0);
  }

  function tourStep(i) {
    if (!tour) return;
    if (i >= tour.steps.length) { markUi("tour"); store.set("tourSeen", true); endTour(); return; }
    tour.i = Math.max(0, i);
    const s = tour.steps[tour.i], last = tour.i === tour.steps.length - 1;
    tour.pop.innerHTML = `<p class="tour-count">${tour.i + 1} of ${tour.steps.length}</p><h2 id="tour-title">${s.title}</h2><div class="tour-body">${s.body}</div>
      <div class="tour-actions"><button class="btn btn-ghost" data-tour="skip">Skip tour</button><span></span>
      ${tour.i ? `<button class="btn" data-tour="back">Back</button>` : ""}<button class="btn btn-run" data-tour="next">${last ? "Start coding" : "Next"}</button></div>`;
    placeTour();
    tour.pop.querySelector('[data-tour="next"]').focus();
  }

  function placeTour() {
    if (!tour) return;
    const s = tour.steps[tour.i], el = s.target && document.querySelector(s.target);
    const pop = tour.pop, vw = innerWidth, vh = innerHeight, gap = 14;
    if (!el) {
      tour.spot.hidden = true; tour.shade.classList.add("dim");
      pop.style.left = `${Math.max(16, (vw - pop.offsetWidth) / 2)}px`;
      pop.style.top = `${Math.max(16, (vh - pop.offsetHeight) / 2)}px`;
      return;
    }
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
    // the desktop layout never scrolls the page itself; undo any page scroll scrollIntoView caused
    if (getComputedStyle(document.body).overflow === "hidden") document.scrollingElement.scrollTop = 0;
    const r = el.getBoundingClientRect(), pad = 6;
    tour.spot.hidden = false; tour.shade.classList.remove("dim");
    Object.assign(tour.spot.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
    const pw = pop.offsetWidth, ph = pop.offsetHeight;
    let left, top;
    if (r.right + gap + pw <= vw - 8) { left = r.right + gap; top = r.top; }
    else if (r.left - gap - pw >= 8) { left = r.left - gap - pw; top = r.top; }
    else if (r.bottom + gap + ph <= vh - 8) { left = r.left; top = r.bottom + gap; }
    else if (r.top - gap - ph >= 8) { left = r.left; top = r.top - gap - ph; }
    else { left = (vw - pw) / 2; top = vh - ph - 16; } // target fills the screen: dock the card at the bottom
    pop.style.left = `${Math.min(Math.max(8, left), vw - pw - 8)}px`;
    pop.style.top = `${Math.min(Math.max(8, top), vh - ph - 8)}px`;
  }

  function endTour() {
    if (!tour) return;
    tour.shade.remove(); tour.spot.remove(); tour.pop.remove();
    const opener = tour.opener; tour = null;
    $("panel-mission").scrollTop = 0; // the tour scrolls down to the hints; start the challenge from the top
    store.set("tourSeen", true);
    opener?.focus?.();
  }

  addEventListener("resize", placeTour);
  document.addEventListener("keydown", (e) => {
    if (!tour) return;
    if (e.key === "Escape") endTour();
    else if (e.key === "ArrowRight") tourStep(tour.i + 1);
    else if (e.key === "ArrowLeft") tourStep(tour.i - 1);
    else if (e.key === "Tab") { // keep keyboard focus inside the tour card
      const f = [...tour.pop.querySelectorAll("button")];
      const i = f.indexOf(document.activeElement);
      e.preventDefault();
      f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    }
  });
  $("tour-btn").onclick = startTour;
  $("tour-top").onclick = startTour;

  // ---------- full screen ----------
  // Embedded in another page (a Google Site, say) there is little room, and browsers may not keep
  // saved work, so offer the same page in its own tab.
  if (window.self !== window.top) {
    const a = document.createElement("a");
    a.id = "full-screen"; a.className = "btn btn-run"; a.textContent = "Full screen ↗";
    a.href = location.href; a.target = "_blank"; a.rel = "noopener";
    a.title = "Open in its own tab: more room, and your work saves reliably";
    document.querySelector(".file-controls").prepend(a);
  }

  // ---------- start ----------
  renderReference();
  startWorker();
  if (BLOCKS) BLOCKS.onChange = saveCode;
  initMonaco().then(() => {
    openMission(Math.min(+store.get("current", 0) || 0, ALL.length - 1));
    if (location.search.includes("selftest")) selfTest();
    else if (ALL[current].tour && !store.get("tourSeen", false)) setTimeout(startTour, 600); // first visit
  });

  // Open with ?selftest: every solution must meet all objectives; no starter may.
  async function selfTest() {
    const fails = [];
    for (const m of MISSIONS) {
      for (const [label, code, want] of [["solution", m.solution, true], ["starter", m.starter, false]]) {
        const r = resultFor(await simulate(pythonOf(m, code), sceneFor(m)));
        // a finished solution assumes every interface step was done; a starter assumes none were
        const ui = new Set(want ? m.objectives.flatMap((o) => o.ui || o.uiSome?.keys || []) : []);
        for (const c of (want && m.earlierRuns) || []) tickSteps(m, { r: resultFor(await simulate(pythonOf(m, c), sceneFor(m))), code: pythonOf(m, c) }, ui);
        if (m.steps) tickSteps(m, { r, code: pythonOf(m, code) }, ui);
        const states = objectiveStates(m, { r, code: pythonOf(m, code) }, ui);
        const ok = !r.error && states.every((s) => s === true);
        if (ok !== want) fails.push(`${m.id} ${label}: ${want ? "should pass" : "should not pass"}${r.error ? ` (${r.error})` : ""} ${want ? JSON.stringify(states) : ""}`);
      }
    }
    // every lesson example must run cleanly, and must not complete the challenge by itself
    for (const m of MISSIONS) {
      const brief = document.createElement("div"); brief.innerHTML = m.brief;
      for (const [n, el] of [...brief.querySelectorAll(".example")].entries()) {
        const code = exampleCode(el), r = resultFor(await simulate(code, sceneFor(m)));
        if (r.error) fails.push(`${m.id} example ${n + 1}: ${r.error}`);
        const ui = new Set(m.objectives.flatMap((o) => o.ui || []));
        if (objectiveStates(m, { r, code }, ui).every((s) => s === true)) fails.push(`${m.id} example ${n + 1} is the answer`);
      }
    }
    const sb = resultFor(await simulate(pythonOf(SANDBOX, SANDBOX.starter), sceneFor(SANDBOX)));
    if (sb.error) fails.push("sandbox starter errors: " + sb.error);
    const msg = fails.length ? "SELFTEST FAIL\n" + fails.join("\n") : `SELFTEST PASS (${MISSIONS.length} challenges + sandbox)`;
    console.log(msg);
    log(msg, fails.length ? "err" : "ok");
  }
})();
