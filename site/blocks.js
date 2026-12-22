// Boolean's blocks for Blockly, their Python, and the block editor app.js uses on blocks.html.
// Load after the Blockly scripts and before app.js.

(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const { pythonGenerator: py, Order } = window.python;
  py.INDENT = "    "; // match the 4 spaces students will type in DogCode
  py.quote_ = (s) => JSON.stringify(s); // "double quotes", as DogCode's examples use

  const MOVE = 200, ACT = 290, SENSE = 30;
  const stmt = (type, message0, colour, args0, tooltip) => ({ type, message0, args0, colour, tooltip, previousStatement: null, nextStatement: null, inputsInline: true });
  const numIn = (name) => [{ type: "input_value", name, check: "Number" }];
  Blockly.common.defineBlocksWithJsonArray([
    stmt("dog_walk", "walk %1 meters", MOVE, numIn("METERS"), "Walk forward. Negative numbers walk backward."),
    stmt("dog_turn", "turn %1 degrees", MOVE, numIn("DEGREES"), "Turn on the spot. Positive turns left, negative turns right."),
    stmt("dog_stand", "stand up", MOVE, [], "Boolean must be standing to walk or turn."),
    stmt("dog_sit", "sit down", MOVE, [], "Sit down."),
    stmt("dog_bark", "bark", ACT, [], "Bark on the speaker."),
    stmt("dog_led", "head light %1", ACT, [{ type: "field_dropdown", name: "COLOR", options: ["green", "red", "blue", "yellow", "white", "purple", "off"].map((c) => [c, c]) }], "Set the head light color."),
    stmt("dog_wait", "wait %1 seconds", ACT, numIn("SECONDS"), "Wait before the next block."),
    stmt("dog_charge", "charge battery", ACT, [], "Charge to 100%. Only works on the charging dock."),
    { type: "dog_distance", message0: "lidar distance", output: "Number", colour: SENSE, tooltip: "Meters to the nearest obstacle straight ahead, up to 5." },
    { type: "dog_battery", message0: "battery %", output: "Number", colour: SENSE, tooltip: "Battery level in percent." },
  ]);

  const arg = (b, name) => py.valueToCode(b, name, Order.NONE) || "0";
  const lines = {
    dog_walk: (b) => `dog.walk(${arg(b, "METERS")})`,
    dog_turn: (b) => `dog.turn(${arg(b, "DEGREES")})`,
    dog_stand: () => "dog.stand()",
    dog_sit: () => "dog.sit()",
    dog_bark: () => "dog.bark()",
    dog_led: (b) => `dog.led(${py.quote_(b.getFieldValue("COLOR"))})`,
    dog_wait: (b) => `time.sleep(${arg(b, "SECONDS")})`,
    dog_charge: () => "dog.charge()",
  };
  for (const [type, f] of Object.entries(lines)) py.forBlock[type] = (b) => f(b) + "\n";
  py.forBlock.dog_distance = () => ["dog.distance()", Order.FUNCTION_CALL];
  py.forBlock.dog_battery = () => ["dog.battery()", Order.FUNCTION_CALL];

  const num = (n) => ({ shadow: { type: "math_number", fields: { NUM: n } } });
  const block = (type, extra) => ({ kind: "block", type, ...extra });
  const TOOLBOX = {
    kind: "categoryToolbox",
    contents: [
      { kind: "category", name: "Move", colour: MOVE, contents: [block("dog_walk", { inputs: { METERS: num(1) } }), block("dog_turn", { inputs: { DEGREES: num(90) } }), block("dog_stand"), block("dog_sit")] },
      { kind: "category", name: "Actions", colour: ACT, contents: [block("dog_bark"), block("dog_led"), block("text_print", { inputs: { TEXT: { shadow: { type: "text", fields: { TEXT: "Hello" } } } } }), block("dog_wait", { inputs: { SECONDS: num(1) } }), block("dog_charge")] },
      { kind: "category", name: "Sensors", colour: SENSE, contents: [block("dog_distance"), block("dog_battery"), block("logic_compare", { fields: { OP: "GT" } }), block("math_number"), block("math_arithmetic")] },
      { kind: "category", name: "Loops", colour: 120, contents: [block("controls_repeat_ext", { inputs: { TIMES: num(4) } }), block("controls_whileUntil", { fields: { MODE: "UNTIL" }, inputs: { BOOL: { block: { type: "logic_compare", fields: { OP: "LT" }, inputs: { A: { block: { type: "dog_distance" } }, B: num(0.3) } } } } })] },
      { kind: "category", name: "Decisions", colour: 210, contents: [block("controls_if", { extraState: { hasElse: true }, inputs: { IF0: { block: { type: "logic_compare", fields: { OP: "GT" }, inputs: { A: { block: { type: "dog_distance" } }, B: num(0.5) } } } } }), block("controls_if"), block("logic_compare"), block("logic_operation"), block("logic_negate")] },
    ],
  };

  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  const theme = Blockly.Theme.defineTheme("dogcode", {
    base: Blockly.Themes.Classic,
    componentStyles: dark
      ? { workspaceBackgroundColour: "#0f151c", toolboxBackgroundColour: "#131920", toolboxForegroundColour: "#e6edf3", flyoutBackgroundColour: "#1a2129", flyoutForegroundColour: "#e6edf3", flyoutOpacity: 0.95, scrollbarColour: "#2a333d", insertionMarkerColour: "#ffffff" }
      : { workspaceBackgroundColour: "#f6f8fa", toolboxBackgroundColour: "#ffffff", flyoutBackgroundColour: "#eef1f4", flyoutOpacity: 0.95, scrollbarColour: "#c4ccd4" },
  });
  const OPTIONS = { theme, renderer: "zelos", sounds: false, media: "https://unpkg.com/blockly@11.2.1/media/" };

  const parse = (json) => { try { return JSON.parse(json); } catch { return {}; } };
  const toPython = (ws) => py.workspaceToCode(ws);

  let ws = null, errLine = 0, errCode = "";
  const api = (window.DOGBLOCKS = {
    onChange: null,
    get: () => JSON.stringify(Blockly.serialization.workspaces.save(ws)),
    set(json) { Blockly.serialization.workspaces.load(parse(json), ws); ws.scroll(0, 0); errLine = 0; render(); },
    python: () => toPython(ws),
    // Python for saved blocks, without drawing them (self-test, teacher key)
    toPython(json) {
      const w = new Blockly.Workspace();
      Blockly.serialization.workspaces.load(parse(json), w);
      const code = toPython(w);
      w.dispose();
      return code;
    },
    markError(line) { errLine = line || 0; errCode = api.python(); render(); $("py-preview").querySelector(".err")?.scrollIntoView({ block: "nearest" }); },
    clearMarks() { if (errLine) { errLine = 0; render(); } },
    // Block challenges show the blocks and their Python; Python challenges show the text editor.
    show(blocks) {
      $("blockly").hidden = $("py-pane").hidden = !blocks;
      $("editor").hidden = blocks;
      $("file-tab").textContent = blocks ? "Blocks" : "main.py";
      if (blocks) Blockly.svgResize(ws);
    },
    // A read-only picture of saved blocks, sized to fit (lessons and teacher key).
    view(el, json) {
      const w = Blockly.inject(el, { ...OPTIONS, readOnly: true, scrollbars: false, zoom: { startScale: 0.7 } });
      Blockly.serialization.workspaces.load(parse(json), w);
      const box = w.getBlocksBoundingBox();
      w.setScale(Math.min(0.7, (el.clientWidth - 24) / (box.right - box.left)));
      el.style.height = `${Math.ceil((box.bottom - box.top) * w.scale) + 24}px`;
      Blockly.svgResize(w);
      w.scroll(12 - box.left * w.scale, 12 - box.top * w.scale);
      return w;
    },
  });

  // Live Python preview, with line numbers that match the console's error messages.
  function render() {
    const code = api.python().replace(/\n+$/, "");
    $("py-preview").innerHTML = code
      ? code.split("\n").map((l, i) => `<span class="${i + 1 === errLine ? "err" : ""}">${esc(l) || " "}</span>`).join("")
      : `<span class="empty"># Drag blocks into the block area to write Python</span>`;
  }

  // Send the Python to DogCode's Free play, where it can be edited as text.
  function openInPython() {
    const D = window.DOGCODE, key = "dogcode2:code:sandbox";
    const code = `# Made with DogCodeBlocks\n${api.python()}`;
    try {
      const old = JSON.parse(localStorage.getItem(key) || "null");
      if (old && old !== code && !old.startsWith("# Made with DogCodeBlocks") && old.trim() !== D.pythonSandboxStarter.trim() &&
        !confirm("This replaces the code you had in DogCode's Free play. Continue?")) return;
      localStorage.setItem(key, JSON.stringify(code));
      localStorage.setItem("dogcode2:current", JSON.stringify(D.pythonSandbox));
    } catch { /* storage unavailable: DogCode opens without the code */ }
    window.open("./", "_blank");
  }

  if ($("blockly")) {
    ws = Blockly.inject($("blockly"), {
      ...OPTIONS, toolbox: TOOLBOX, trashcan: true,
      horizontalLayout: true, toolboxPosition: "end", // menus open upward from the bottom, so they don't cover the code
      zoom: { controls: true, wheel: false, startScale: 0.8 },
      move: { scrollbars: true, drag: true, wheel: true },
    });
    ws.addChangeListener((e) => {
      if (e.isUiEvent) return;
      if (api.python() !== errCode) errLine = 0; // moving a block without changing the program keeps the highlight
      render();
      api.onChange?.();
    });
    new ResizeObserver(() => Blockly.svgResize(ws)).observe($("blockly"));
    $("open-python").onclick = openInPython;
    render();
  }
})();
