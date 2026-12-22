// DogCodeBlocks challenges: six block challenges, then two typed-Python challenges that bridge to DogCode.
// Block starters and solutions are Blockly workspace JSON, built with the small helpers below.
// Load after missions.js; blocks.html copies DOGCODE.BLOCKS over DOGCODE before app.js runs.

(function () {
  const D = window.DOGCODE;

  // ---------- block JSON helpers ----------
  const num = (n) => ({ shadow: { type: "math_number", fields: { NUM: n } } });
  const B = (type, fields, inputs, extraState) => ({ type, ...(fields && { fields }), ...(inputs && { inputs }), ...(extraState && { extraState }) });
  const chain = (list) => list.reduceRight((next, b) => (next ? { ...b, next: { block: next } } : b), null);
  const stack = (list) => (list.length ? { block: chain(list) } : undefined);
  const program = (...stmts) => JSON.stringify({ blocks: { languageVersion: 0, blocks: stmts.length ? [{ ...chain(stmts), x: 24, y: 24 }] : [] } });

  const walk = (m) => B("dog_walk", null, { METERS: num(m) });
  const turn = (d) => B("dog_turn", null, { DEGREES: num(d) });
  const stand = () => B("dog_stand"), sit = () => B("dog_sit"), bark = () => B("dog_bark"), charge = () => B("dog_charge");
  const led = (c) => B("dog_led", { COLOR: c });
  const say = (t) => B("text_print", null, { TEXT: { shadow: { type: "text", fields: { TEXT: t } } } });
  const sayValue = (block) => B("text_print", null, { TEXT: { block } });
  const distance = () => B("dog_distance");
  const compare = (op, a, n) => B("logic_compare", { OP: op }, { A: { block: a }, B: num(n) });
  const repeat = (n, ...body) => B("controls_repeat_ext", null, { TIMES: num(n), ...(body.length && { DO: stack(body) }) });
  const until = (cond, ...body) => B("controls_whileUntil", { MODE: "UNTIL" }, { BOOL: { block: cond }, ...(body.length && { DO: stack(body) }) });
  const ifElse = (cond, yes, no) => B("controls_if", null, { IF0: { block: cond }, DO0: stack(yes), ELSE: stack(no) }, { hasElse: true });

  const box = (kind, x, y, w, d, h) => ({ kind, shape: "box", x, y, w, d, h });
  const has = (re) => (r, code) => re.test(code);
  const noBump = (r) => !r.events.some((e) => e.kind === "bump");
  const visited = (...names) => (r) => names.every((n) => r.visited.includes(n));
  const count = (r, kind) => r.events.filter((e) => e.kind === kind).length;

  const PATROL = { start: { x: 2, y: 1.5, h: 0 }, zones: [{ name: "A", label: "A", x: 3.5, y: 1.5, r: 0.25 }, { name: "B", label: "B", x: 3.5, y: 3, r: 0.25 }, { name: "C", label: "C", x: 2, y: 3, r: 0.25 }] };
  const backHome = (r) => Math.hypot(r.final.x - 2, r.final.y - 1.5) <= 0.25;

  const MISSIONS = [
    {
      id: "wake", title: "Wake up, Boolean", scene: "lab", concept: "blocks run in order", badge: "Wake Up",
      tour: true,
      start: { x: 1.5, y: 3, h: 0, pose: "sit" },
      brief: `<p>This is <b>Boolean</b>, your robot dog. Boolean is sitting in the robotics lab, waiting for a program.</p>
<p>Click a menu under the block area, like <b>Move</b> or <b>Actions</b>. Drag blocks out and snap them together under each other. Press <b>Run</b> and Boolean does each block in turn, <b>from top to bottom</b>.</p>
<p>Watch the <b>Python</b> panel below your blocks: every block is one line of real Python code. That's the language you'll type by the end of this course.</p>
<p class="aside"><b>How big is the floor?</b> Robots measure in <b>meters</b> (m). One meter is a little more than 3 feet, or about one big step. The dark lines on the floor make big squares: <b>1 big square = 1 meter</b>. The faint lines cut each square in half, so they show 0.5 m.</p>`,
      objectives: [
        { text: "Make Boolean stand up", test: (r) => r.final.pose === "stand" },
        { text: "Turn the head light <b>green</b>", test: (r) => r.final.led === "green" },
        { text: "Make Boolean bark", test: (r) => count(r, "bark") >= 1 },
        { text: "Print <code>Boolean online</code> in the console", test: (r) => /boolean online/i.test(r.stdout) },
      ],
      hints: [
        "The 'stand up' block is already there. Find 'head light' and 'bark' in the Actions menu and snap them underneath.",
        "The print block is in Actions too. Click its text and type: Boolean online",
      ],
      starter: program(stand()),
      solution: program(stand(), led("green"), bark(), say("Boolean online")),
    },
    {
      id: "dock", title: "Charge up", scene: "lab", concept: "numbers in blocks", badge: "Charged",
      start: { x: 1, y: 3, h: 0, battery: 18 },
      objects: [{ kind: "dock", x: 4, y: 3 }], zones: [{ name: "dock", label: "Dock", x: 4, y: 3, r: 0.25 }],
      brief: `<p>Boolean's battery is low: only one gauge light on its back is on. Walk Boolean onto the charging dock and charge it up.</p>
<p>The number in a <b>walk</b> block is how many <b>meters</b> to walk. Click it to change it. Remember: <b>1 big floor square = 1 meter</b>.</p>
<p>Once Boolean is on the dock, the <b>charge battery</b> block fills it to 100%.</p>`,
      objectives: [
        { text: "Stop on the charging dock", test: (r) => Math.hypot(r.final.x - 4, r.final.y - 3) <= 0.25 },
        { text: "Charge Boolean to 100%", test: (r) => r.final.battery === 100 && r.events.some((e) => e.kind === "charge") },
      ],
      hints: ["Use the Top camera view. Count the big squares from Boolean to the dock.", "Walk 3 meters, then add 'charge battery' from the Actions menu."],
      starter: program(walk(1)),
      solution: program(walk(3), charge()),
    },
    {
      id: "corner", title: "Turn the corner", scene: "lab", concept: "turning left and right", badge: "Navigator",
      start: { x: 1, y: 1, h: 0 },
      zones: [{ name: "B", label: "Bay B", x: 3, y: 4, r: 0.3 }],
      brief: `<p>The <b>turn</b> block turns Boolean on the spot by a number of <b>degrees</b>. A quarter turn is 90°.</p>
<p><b>Positive numbers turn left</b> and negative numbers turn right: <code>90</code> turns left, <code>-90</code> turns right.</p>
<p>Get Boolean to Bay B without bumping into anything.</p>`,
      objectives: [
        { text: "Reach Bay B", test: visited("B") },
        { text: "No collisions", test: noBump },
      ],
      hints: ["Walk 2 m, turn left, then walk to the bay.", "walk 2, turn 90, walk 3."],
      starter: program(walk(2)),
      solution: program(walk(2), turn(90), walk(3)),
    },
    {
      id: "patrol", title: "Square patrol", scene: "lab", concept: "repeat loops", badge: "Loops",
      ...PATROL,
      brief: `<p>Boolean is on security duty. The patrol route is a square: four sides, all the same.</p>
<p>Instead of dragging the same blocks four times, put them inside a <b>repeat</b> block from the Loops menu. The blocks inside run again and again.</p>
<p>Look at the Python: a repeat block becomes a <code>for</code> loop, and the lines inside it are pushed to the right (<b>indented</b>).</p>`,
      objectives: [
        { text: "Visit checkpoints A, B and C", test: visited("A", "B", "C") },
        { text: "Finish back where you started", test: backHome },
        { text: "Use a <b>repeat</b> block", test: has(/\bfor\s+\w+\s+in\s+range\(/) },
      ],
      hints: ["Each side of the square is 1.5 m.", "Repeat 4 times: walk 1.5, then turn 90."],
      starter: program(repeat(1, walk(1.5))),
      solution: program(repeat(4, walk(1.5), turn(90))),
    },
    {
      id: "safety", title: "Safety stop", scene: "course", concept: "if / else with the lidar", badge: "Decisions",
      start: { x: 1, y: 3, h: 0 },
      obstacles: [box("barrier", 6, 3, 0.2, 2.2, 0.6)],
      brief: `<p>Boolean's <b>lidar</b> measures how far it is to whatever is straight ahead. Find <b>lidar distance</b> in the Sensors menu.</p>
<p>An <b>if / else</b> block lets Boolean decide: <i>if</i> the way is clear, take a small step, <i>else</i> bark a warning.</p>
<p>Pretend you don't know how far away the barrier is. Let the sensor decide, and repeat the decision many times.</p>
<p class="aside"><b>Name check:</b> <code>distance &gt; 0.5</code> is either <b>True</b> or <b>False</b>. A True/False value is called a <b>boolean</b>, which is where Boolean gets its name.</p>`,
      objectives: [
        { text: "Get within 0.5 m of the barrier", test: (r) => r.final.x >= 4.9 },
        { text: "Never touch the barrier", test: noBump },
        { text: "Bark when the way is blocked", test: (r) => count(r, "bark") >= 1 },
        { text: "Use an <b>if</b> block with the lidar", test: (r, code) => /\bif\b[^\n]*distance\(\)/.test(code) },
      ],
      hints: [
        "The Decisions menu has an 'if / else' block with a comparison already in it: lidar distance > 0.5.",
        "Put the if / else inside 'repeat 20 times'. If: walk 0.25. Else: bark.",
      ],
      starter: program(sayValue(distance())),
      solution: program(repeat(20, ifElse(compare("GT", distance(), 0.5), [walk(0.25)], [bark()]))),
    },
    {
      id: "approach", title: "Walk until close", scene: "course", concept: "repeat until", badge: "Sensors",
      start: { x: 1, y: 3, h: 0 },
      obstacles: [box("crate", 8.2, 3, 0.6, 0.6, 0.6)],
      brief: `<p>Sometimes you don't know how many times to repeat. <b>Repeat until</b> keeps going until its condition becomes true, so Boolean can walk in small steps <i>until</i> the crate is close.</p>
<p>Blocks under the loop (not inside it) run once the loop has finished.</p>
<p>In Python, <i>repeat until</i> becomes a <code>while</code> loop: "while not close yet, keep walking".</p>`,
      objectives: [
        { text: "Stop within 0.4 m of the crate", test: (r) => r.final.x >= 7.2 },
        { text: "Never touch the crate", test: noBump },
        { text: "Sit down when you arrive", test: (r) => r.final.pose === "sit" },
        { text: "Use a <b>repeat until</b> block", test: has(/\bwhile\b/) },
      ],
      hints: [
        "Repeat until: lidar distance < 0.3. Inside: walk 0.1.",
        "Snap 'sit down' under the loop, not inside it.",
      ],
      starter: program(walk(1)),
      solution: program(until(compare("LT", distance(), 0.3), walk(0.1)), sit()),
    },
    {
      id: "py-first", title: "Python: your first lines", scene: "lab", concept: "typing Python", badge: "Python",
      python: true,
      start: { x: 1, y: 1, h: 0 },
      zones: [{ name: "B", label: "Bay B", x: 3, y: 4, r: 0.3 }],
      brief: `<p>No blocks this time: you type the Python yourself. It's the same Bay B route as <b>Turn the corner</b>.</p>
<p>Each block you used is one line here. The walk block is <code>dog.walk(2)</code>: Boolean is called <code>dog</code>, the command comes after the dot, and the number goes in the parentheses.</p>
<p>Text you print goes inside quotes: <code>print("Arrived")</code>. Spelling, parentheses and quotes all matter, and the console tells you if Python can't read a line.</p>`,
      objectives: [
        { text: "Reach Bay B", test: visited("B") },
        { text: "No collisions", test: noBump },
        { text: 'Print <code>Arrived</code> when you get there', test: (r) => /arrived/i.test(r.stdout) },
      ],
      hints: ["The turn block was dog.turn(90). Put it on its own line under dog.walk(2).", 'dog.walk(2), dog.turn(90), dog.walk(3), then print("Arrived"): one per line.'],
      starter: `# Python: your first lines
# Lines that start with # are notes. Python skips them.

dog.walk(2)

# Your turn. Type one command per line:
#   turn left 90 degrees, walk 3 meters,
#   then print("Arrived")
`,
      solution: `dog.walk(2)\ndog.turn(90)\ndog.walk(3)\nprint("Arrived")\n`,
      predict: { q: "What will Boolean do when you run the starter code?", options: ["Walk 2 m and stop", "Walk all the way to Bay B", "Nothing: it's only notes"], answer: 0, explain: "Python skips the # notes but runs dog.walk(2), so Boolean walks 2 meters and stops." },
    },
    {
      id: "py-patrol", title: "Python: patrol with barks", scene: "lab", concept: "for loops in Python", badge: "Python Loops",
      python: true,
      ...PATROL,
      brief: `<p>Here's the Python your <b>repeat</b> block made in Square patrol, with only one repeat. Finish the patrol in Python, and bark at every corner.</p>
<pre>for count in range(4):
    dog.walk(1.5)</pre>
<p><code>range(4)</code> means "4 times". The colon <code>:</code> at the end of the <code>for</code> line and the <b>4 spaces</b> at the start of the lines underneath are how Python knows what's inside the loop.</p>
<p>When you finish, carry on in <a href="./">DogCode</a>, where every challenge is in Python.</p>`,
      objectives: [
        { text: "Visit checkpoints A, B and C", test: visited("A", "B", "C") },
        { text: "Finish back where you started", test: backHome },
        { text: "Bark at every corner (4 barks)", test: (r) => count(r, "bark") >= 4 },
        { text: "Use a <code>for</code> loop", test: has(/\bfor\s+\w+\s+in\s+range\(/) },
      ],
      hints: ["Change range(1) to range(4).", "Inside the loop, under dog.walk(1.5), add dog.turn(90) and dog.bark(), each starting with 4 spaces."],
      starter: `for count in range(1):\n    dog.walk(1.5)\n`,
      solution: `for count in range(4):\n    dog.walk(1.5)\n    dog.turn(90)\n    dog.bark()\n`,
      predict: { q: "How many times will dog.walk(1.5) run?", options: ["0 times", "1 time", "4 times"], answer: 1, explain: "range(1) repeats once. range(4) would repeat four times." },
    },
  ];

  const SANDBOX = {
    ...D.SANDBOX,
    brief: `<p>No objectives here: build anything you like. Try a light show, a patrol around the cones, or walking until the lidar spots something.</p>`,
    starter: program(repeat(3, led("red"), B("dog_wait", null, { SECONDS: num(0.5) }), led("green"), B("dog_wait", null, { SECONDS: num(0.5) })), bark()),
  };

  // The walkthrough a student sees on their first visit; the Tour button replays it.
  const TOUR = [
    { title: "Welcome to DogCodeBlocks", body: `<p>Meet <b>Boolean</b>, a robot dog. You tell Boolean what to do by snapping blocks together, and later by typing Python.</p><p>This short tour shows you where everything is.</p>` },
    { target: "#panel-mission", title: "Your challenge", body: "Each challenge gives Boolean a job and teaches you one new idea. Read this first." },
    { target: "#objectives", title: "Objectives", body: "This is your checklist. Press <b>Run</b> to check your work. Finish every objective to earn a badge." },
    { target: "#hint-box", title: "Hints", body: "Stuck? Get one hint at a time. Try it yourself first." },
    { target: ".blocklyToolboxDiv", title: "Block menus", body: "All your blocks are in these menus. Click one, like <b>Move</b>, and its blocks slide up. Some menus have more blocks than fit, so <b>scroll sideways</b> to see them all." },
    { target: "#blockly", title: "Build your program here", body: "Drag blocks into this space and snap them together. Boolean does them <b>from top to bottom</b>. Drag a block to the <b>trash can</b> to delete it. Your blocks save by themselves in this browser." },
    { target: "#py-pane", title: "Your blocks in Python", body: "Your blocks make real Python code, and you can watch it change here. Challenges 7 and 8 are typed in Python. <b>Open in Python</b> copies this code to DogCode, where you can type your own." },
    { target: ".run-controls", title: "Run, Stop and Reset", body: "<b>Run</b> starts your program. <b>Stop</b> ends it early. <b>Reset</b> puts Boolean back at the start. The menu at the end changes the speed." },
    { target: ".viewport", title: "The 3D simulator", body: "Watch Boolean here. <b>Drag</b> to look around and <b>scroll</b> to zoom. You can also click a part of Boolean to find out what it does." },
    { target: ".view-toolbar", title: "Camera views", body: "<b>Top</b> looks straight down like a map. Use it to count floor squares: <b>1 big square = 1 meter</b>, a little more than 3 feet." },
    { target: ".console", title: "Console", body: "Messages from your program show up here. If something goes wrong, you'll see what happened and how to fix it." },
    { target: "#tab-reference", title: "Reference", body: "Look up any Python command Boolean knows, with an example. It helps most in the Python challenges." },
    { target: "#tab-missions", title: "All challenges and badges", body: "Jump to any challenge, see your badges, and print a certificate when you finish all 8." },
    { target: ".file-controls", title: "Save your work", body: "<b>Save .py</b> downloads your code so you can turn it in. <b>Python version</b> opens DogCode, where every challenge is typed. <b>Tour</b> shows you this walkthrough again." },
    { title: "You're ready!", body: `<p>Start with Challenge 1. The <b>stand up</b> block is already there for you.</p><ol><li>Click the <b>Actions</b> menu.</li><li>Drag out a block and snap it under <b>stand up</b>.</li><li>Press <b>Run</b> and watch Boolean.</li></ol>` },
  ];

  D.BLOCKS = {
    MISSIONS, SANDBOX, TOUR,
    API: D.API.filter((a) => !/camera|imu|position/.test(a.sig)),
    storePrefix: "dogblocks1:",
    certificate: "certificate.html?blocks",
    pythonSandbox: D.MISSIONS.length, // index of Free play in DogCode's challenge list
    pythonSandboxStarter: D.SANDBOX.starter,
  };
})();
