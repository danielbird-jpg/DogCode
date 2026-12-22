// Scenes, challenges and the API reference. Coordinates are meters from the
// scene's south-west corner; headings are degrees counter-clockwise from east.
// A challenge's objectives each have test(r, code) -> true when met, where
// r = { stdout, events, error, visited, final: { x, y, h, heading, pose, led, t, battery } }.

(function () {
  const box = (kind, x, y, w, d, h) => ({ kind, shape: "box", x, y, w, d, h });
  const circle = (kind, x, y, r) => ({ kind, shape: "circle", x, y, r });

  const THEMES = {
    lab: { floor: "#c7ccd2", grid: "#9aa2ab", edge: "#2bd4ff", wall: "#e8ebee", apron: "#3a4048", sky: "#1b2129" },
    course: { floor: "#3d434a", grid: "#5b636c", edge: "#f2c94c", wall: "#d9dce0", apron: "#262a2f", sky: "#151a20", floorRough: 0.9 },
    warehouse: { floor: "#a7a49e", grid: "#8c8a85", edge: "#f2c94c", wall: "#c9ccd0", apron: "#2c2f33", sky: "#171b20" },
  };

  const SCENES = {
    lab: {
      name: "Robotics Lab", size: [8, 6], theme: THEMES.lab,
      obstacles: [box("bench", 4.6, 5.4, 2.6, 0.7, 0.9), box("bench", 7.4, 2.4, 0.7, 2.2, 0.9), box("crate", 0.6, 5.4, 0.6, 0.6, 0.5)],
      objects: [],
    },
    course: {
      name: "Obstacle Course", size: [10, 6], theme: THEMES.course,
      obstacles: [circle("cone", 2.5, 0.8, 0.18), circle("cone", 4.5, 0.8, 0.18), circle("cone", 2.5, 5.2, 0.18), circle("cone", 4.5, 5.2, 0.18), circle("barrel", 8.8, 0.8, 0.3), circle("barrel", 8.8, 5.2, 0.3)],
      objects: [],
    },
    warehouse: {
      name: "Warehouse", size: [12, 8], theme: THEMES.warehouse,
      obstacles: [box("shelf", 4, 2, 5, 0.8, 2.1), box("shelf", 4, 5, 5, 0.8, 2.1), box("shelf", 9.5, 4, 0.8, 4.8, 2.1), box("crate", 11.3, 0.7, 0.6, 0.6, 0.6), box("crate", 0.6, 0.6, 0.6, 0.6, 0.6)],
      objects: [],
    },
  };

  const has = (re) => (r, code) => re.test(code);
  const noBump = (r) => !r.events.some((e) => e.kind === "bump");
  const visited = (...names) => (r) => names.every((n) => r.visited.includes(n));
  const count = (r, kind) => r.events.filter((e) => e.kind === kind).length;

  // ---------- lesson building blocks ----------
  const html = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const head = (s) => `<h2 class="panel-heading">${s}</h2>`;
  // A worked example with a button that runs it without touching the student's own code.
  const ex = (code) => `<div class="example"><pre>${html(code)}</pre><button class="btn btn-sm" data-example>▶ Run this example</button></div>`;
  // What each piece of a line means: [[piece, meaning], ...]
  const parts = (rows) => `<dl class="parts">${rows.map(([a, b]) => `<dt><code>${html(a)}</code></dt><dd>${b}</dd>`).join("")}</dl>`;

  const TURNS = `<svg class="diagram" viewBox="0 0 260 170" role="img" aria-label="Seen from above, with Boolean facing up: turn 90 faces left, turn -90 faces right, turn 180 faces back">
  <g fill="none" stroke="var(--accent)" stroke-width="2"><path d="M130 62v-34m-5 7 5-8 5 8"/><path d="M107 85h-34m7-5-8 5 8 5"/><path d="M153 85h34m-7-5 8 5-8 5"/><path d="M130 108v30m-5-7 5 8 5-8" stroke-dasharray="4 3"/></g>
  <rect x="119" y="68" width="22" height="34" rx="6" fill="var(--surface-3)" stroke="var(--muted)"/><circle cx="130" cy="74" r="4" fill="var(--accent)"/>
  <g fill="var(--text)" font-size="11.5" font-family="var(--mono)" text-anchor="middle"><text x="130" y="18">facing</text><text x="36" y="80">turn(90)</text><text x="36" y="96">left</text><text x="224" y="80">turn(-90)</text><text x="224" y="96">right</text><text x="130" y="158">turn(180) back</text></g></svg>`;

  const EXPLORE = `<details class="spec"><summary>Explore Boolean's parts (optional)</summary>
  <p class="muted">Click a part on Boolean in the 3D view, or a name below, to see what it does.</p>
  <dl>
    <dt><button data-inspect="power">Power button</button></dt><dd>Switches Boolean on and off</dd>
    <dt><button data-inspect="legs">Legs</button></dt><dd>Walk, turn, sit and stand</dd>
    <dt><button data-inspect="led">Head light</button></dt><dd>Shines in six colors</dd>
    <dt><button data-inspect="speaker">Speaker</button></dt><dd>Barks</dd>
    <dt><button data-inspect="battery">Battery</button></dt><dd>Five lights, 20% each</dd>
    <dt><button data-inspect="lidar">Lidar</button></dt><dd>Measures how far away things are</dd>
    <dt><button data-inspect="camera">Camera</button></dt><dd>Recognizes objects</dd>
    <dt><button data-inspect="body">IMU</button></dt><dd>Knows which way Boolean has turned</dd>
  </dl>
</details>`;

  // A challenge's brief teaches first (Learn), then sets the job (Your challenge). Its examples never
  // meet the objectives themselves. hints go nudge -> idea -> partly finished code. recap and extra
  // show once the challenge is done. Challenge 1 has steps: its objectives are taught and ticked one
  // at a time, in order, and stay ticked.
  const MISSIONS = [
    {
      id: "meet", title: "Meet Boolean", scene: "lab", concept: "your first lines of Python",
      start: { x: 1.5, y: 3, h: 0, pose: "sit", power: "off" },
      tour: true, steps: true,
      objects: [{ kind: "ball", x: 4.5, y: 2.2, r: 0.1 }],
      brief: `<p>This is <b>Boolean</b>, your robot dog. Boolean only does what your code says, so let's write some.</p>
<p>Never coded before? Good. Take <b>one step at a time</b>. Each step shows you what to do, then explains why it worked.</p>
${EXPLORE}`,
      objectives: [
        { text: "Switch Boolean on", ui: ["power"],
          how: `<p>Boolean is asleep. In the 3D view, click the <b>glowing red ring</b> on Boolean's back.</p>`,
          why: `<p>The ring turned green and the battery lights came on. A robot can't follow code while it's off. Click the ring again any time to switch Boolean off.</p>` },
        { text: "Run your first program", test: (r) => !r.error,
          how: `<p>One line of code is already in the editor:</p><pre>print("Hello from DogCode")</pre><p>Press the green <b>Run</b> button, then look at the <b>Console</b> under the code.</p>`,
          why: `<p>A program is a list of instructions. <b>Run</b> tells the computer to follow them. This program has one instruction, <code>print</code>, which means "show this in the console".</p>` },
        { text: "Change the message", test: (r) => r.stdout.split("\n").some((l) => l.trim() && l.trim() !== "Hello from DogCode"),
          how: `<p>Change <b>only the words between the quote marks</b> to say <code>Boolean online</code>. Keep both quote marks. Then press <b>Run</b>.</p>`,
          why: `${parts([["print", "the instruction: show something"], ["( )", "hold what to show"], ['" "', "mark where your words start and stop"]])}<p>Python shows whatever is between the quotes, exactly as you typed it.</p>` },
        { text: "Make Boolean stand up", test: (r) => r.final.pose === "stand",
          how: `<p>Click at the end of line 1 and press <b>Enter</b> to start a new line. Type this, then press <b>Run</b>:</p><pre>dog.stand()</pre><p>Type it yourself instead of copying. Your fingers learn too.</p>`,
          why: `${parts([["dog", "<b>who</b>: Boolean's name in code"], [".", "“do this:”"], ["stand", "<b>the action</b>"], ["()", "“now!” Without them, nothing happens"]])}<p>Every command for Boolean follows this pattern: <b>who, dot, action, parentheses</b>.</p>` },
        { text: "Make Boolean bark", test: (r) => r.events.some((e) => e.kind === "bark"),
          how: `<p>Use the same pattern on a new line. The action is <code>bark</code>. Can you work out the whole line before you peek?</p><details><summary>Show me</summary><pre>dog.bark()</pre></details><p>Press <b>Run</b> and turn your sound on.</p>`,
          why: `<p>Each line is one instruction, and Python follows them <b>in order, from top to bottom</b>. Boolean stood up first and barked second, because that's the order you wrote.</p>` },
        { text: "Turn the head light green", test: (r) => r.final.led === "green",
          how: `<p>This command needs one more detail: which color? The detail goes <b>inside the parentheses</b>. Add a new line and press <b>Run</b>:</p><pre>dog.led("green")</pre>`,
          why: `<p><code>dog.stand()</code> had empty parentheses because there's only one way to stand. A light can be many colors, so you have to say which one.</p><p>Why the quotes? <code>green</code> is a <b>word</b>, and words need quotes in Python. LED is the kind of light Boolean has.</p>` },
        { text: "Break it on purpose", test: (r) => /SyntaxError/.test(r.error || ""),
          how: `<p>Yes, really. Delete the <b>last quote mark</b> on line 1 and press <b>Run</b>. Read what the console says.</p>`,
          why: `<p>You just made your first error message. Python told you <b>which line</b> to look at, and "How to fix it" said what was missing. Nothing got damaged.</p><p>Professional programmers see errors every day. An error is a clue, not a grade.</p>` },
        { text: "Fix it and make it yours", test: (r) => !r.error && !["off", "green"].includes(r.final.led) && r.stdout.trim() !== "",
          how: `<p>Put the quote mark back. Then make the program your own:</p><ul><li>Write any message you like.</li><li>Pick a new light color: <code>"red"</code>, <code>"blue"</code>, <code>"yellow"</code>, <code>"white"</code> or <code>"purple"</code>.</li></ul><p>Press <b>Run</b>.</p>`,
          why: `<p>You found the problem, fixed it, and changed the program to do what <b>you</b> wanted. That's what programming is.</p>` },
      ],
      hints: [
        "Check the line you just typed, one character at a time: dog, a dot, the action, then ( ).",
        "Capital letters matter. dog.stand() works, but Dog.Stand() doesn't. Each command needs its own line.",
        "The finished program has four lines, like this:\nprint(\"____\")\ndog.stand()\ndog.____()\ndog.led(\"____\")",
      ],
      recap: ["A program is a list of instructions that run from top to bottom.", "Commands follow a pattern: <code>dog.action()</code>.", "Details go inside the parentheses, and words need quotes.", "Errors are clues that tell you where to look."],
      extra: "Try putting <code>dog.bark()</code> on three lines in a row, with a different light color before each one.",
      starter: `print("Hello from DogCode")\n`,
      solution: `print("Boolean online")\ndog.stand()\ndog.bark()\ndog.led("blue")\n`,
      // the runs a student makes on the way to the solution, used by the self-test
      earlierRuns: [`print("Boolean online")\ndog.stand()\ndog.bark()\ndog.led("green")\n`, `print("Boolean online)\ndog.stand()\n`],
      // untouched starter code from before the steps were added
      stale: (code) => /^# (Mission|Challenge) 1: Meet Boolean/.test(code) && code.includes('print("Hello from DogCode")') && !/^\s*dog\./m.test(code),
    },
    {
      id: "status", title: "Status report", scene: "lab", concept: "asking questions and variables",
      brief: `<p>Before any job, engineers ask a robot for a status report. Today you'll ask Boolean a question and remember the answer.</p>
${head("Learn: commands that answer")}
<p><code>dog.stand()</code> <b>tells</b> Boolean to do something. <code>dog.battery()</code> <b>asks</b> Boolean something, and an answer comes back: a number from 0 to 100.</p>
<p>To see the answer, put the question inside <code>print</code>:</p>
<pre>print(dog.battery())</pre>
<p>Python works from the <b>inside out</b>. First it asks for the battery, then it prints the answer. No quotes here: quotes would print the words instead of asking.</p>
${head("Learn: variables")}
<p>A <b>variable</b> is a labeled box that remembers something for later.</p>
${ex(`treats = 3\nprint(treats)\nprint("Treats left:", treats)`)}
${parts([["treats", "the label you choose for the box"], ["=", "“put this in the box” (not “equals”)"], ["3", "what goes in the box"], [",", "lets <code>print</code> show several things on one line"]])}
<p>Use the label <b>without quotes</b> to get what's in the box.</p>
${head("Your challenge")}
<p>The robot's name is already in a box called <code>name</code>. Make a second box called <code>battery</code>, put Boolean's battery level in it, then print one line that shows both.</p>`,
      objectives: [
        { text: "Open the <b>Reference</b> tab and search for <code>battery</code>", ui: ["ref-battery"] },
        { text: "Keep the robot's name in a variable called <code>name</code>", test: has(/^\s*name\s*=\s*["'][^"']+["']/m) },
        { text: "Store <code>dog.battery()</code> in a variable called <code>battery</code>", test: has(/^\s*battery\s*=\s*dog\.battery\(\)/m) },
        { text: "Print one line that shows the name and the battery level", test: (r, code) => { const m = code.match(/^\s*name\s*=\s*["']([^"']+)["']/m); return !!m && r.stdout.split("\n").some((l) => l.includes(m[1]) && /100/.test(l)); } },
      ],
      hints: [
        "Look at the treats example. Which line puts something in a box, and which line shows it?",
        "You need two new lines: one that stores the battery level, and one print with two things separated by a comma.",
        "battery = dog.____()\nprint(name, ____)",
      ],
      recap: ["Some commands do things. Others give back an answer.", "<code>=</code> stores a value in a variable.", "A variable's name has no quotes. Words you want shown exactly do."],
      extra: "Programmers often use an <b>f-string</b>, which drops variables into a sentence: <code>print(f\"{name} is at {battery}%\")</code>. The <code>f</code> goes before the quotes and each variable goes in <code>{ }</code>.",
      starter: `# Lines that start with # are notes for people. Python skips them.\nname = "Boolean"\nprint(name)\n`,
      solution: `name = "Boolean"\nbattery = dog.battery()\nprint(name, "battery:", battery)\n`,
      stale: (code) => code.trim() === `name = "Boolean"\nprint(name)`,
    },
    {
      id: "dock", title: "Drive to the dock", scene: "lab", concept: "numbers inside the parentheses",
      start: { x: 1, y: 3, h: 0, battery: 18 },
      objects: [{ kind: "dock", x: 4, y: 3 }], zones: [{ name: "dock", label: "Dock", x: 4, y: 3, r: 0.25 }],
      brief: `<p>Boolean's battery is low: only one gauge light is on (18%). Get Boolean to the charging dock and top it up.</p>
${head("Learn: how far?")}
<p><code>dog.walk()</code> needs a detail: how far to walk. That detail is called an <b>argument</b>.</p>
${ex(`dog.walk(0.5)`)}
${parts([["dog.walk", "who and what action"], ["0.5", "the argument: how many <b>meters</b> to walk"]])}
<p>It's a number, not a word, so it has <b>no quotes</b>. Decimals like <code>1.5</code> are fine.</p>
<p><b>How long is a meter?</b> A little more than 3 feet, or one big step. On the floor, 1 big square = 1 meter. The faint lines mark half meters.</p>
${head("Your challenge")}
<p>Count the squares, walk to the dock in one go, then use <code>dog.charge()</code> to fill the battery. Charging only works on the dock. Watch the gauge on Boolean's back.</p>`,
      objectives: [
        { text: "Switch the camera to <b>Top</b> and count the squares to the dock", ui: ["cam-top"] },
        { text: "Stop on the charging dock", test: (r) => Math.hypot(r.final.x - 4, r.final.y - 3) <= 0.25 },
        { text: "Use a single <code>dog.walk()</code> command", test: (r, code) => (code.match(/dog\.walk\(/g) || []).length === 1 },
        { text: "Charge Boolean to 100% with <code>dog.charge()</code>", test: (r) => r.final.battery === 100 && r.events.some((e) => e.kind === "charge") },
      ],
      hints: [
        "Run the starter code first. How many squares did Boolean cover, and how many are left?",
        "Change the number that's already there instead of adding more walks. Then add the charge command on a new line.",
        "dog.walk(____)\ndog.____()",
      ],
      recap: ["An argument is a detail you give a command.", "Numbers don't need quotes.", "Order matters: charging works only after Boolean arrives."],
      extra: "What does <code>dog.walk(-1)</code> do? Guess first, then add it after charging.",
      starter: `dog.walk(1)\n`,
      solution: `dog.walk(3)\ndog.charge()\n`,
    },
    {
      id: "turns", title: "Navigate the lab", scene: "lab", concept: "turning in degrees",
      start: { x: 1, y: 1, h: 0 },
      zones: [{ name: "B", label: "Bay B", x: 3, y: 4, r: 0.3 }],
      brief: `<p>Bay B isn't straight ahead, so walking alone won't get Boolean there. Boolean has to turn a corner.</p>
${head("Learn: turning")}
<p><code>dog.turn()</code> spins Boolean on the spot. The argument is how far to turn, in <b>degrees</b>. A quarter turn, like the corner of a page, is 90.</p>
${TURNS}
<p><b>Positive turns left. Negative turns right.</b> Left and right are always <b>Boolean's</b>, not yours. Imagine standing behind Boolean, looking the same way.</p>
${ex(`dog.walk(1)\ndog.turn(180)\ndog.walk(1)`)}
<p>Turning never moves Boolean to a new square, and walking never changes direction. You need both.</p>
${head("Your challenge")}
<p>Get Boolean to Bay B. The starter code walks the first part. Use the <b>Top</b> camera to plan the rest, like a map.</p>`,
      objectives: [
        { text: "Reach Bay B", test: visited("B") },
        { text: "No collisions", test: noBump },
      ],
      hints: [
        "Run the starter code and stop there. From where Boolean is now, is Bay B to its left or its right?",
        "Boolean needs a quarter turn to the left, then another walk. Count the squares from the corner to the bay.",
        "dog.walk(2)\ndog.turn(____)\ndog.walk(____)",
      ],
      recap: ["<code>dog.turn(90)</code> is a quarter turn left, and <code>dog.turn(-90)</code> is a quarter turn right.", "Directions are from the robot's point of view.", "Run your code after each new line, so you know which line to fix."],
      extra: "Can you get Boolean back to where it started, using only walks and turns?",
      starter: `dog.walk(2)\n`,
      solution: `dog.walk(2)\ndog.turn(90)\ndog.walk(3)\n`,
    },
    {
      id: "patrol", title: "Security patrol", scene: "lab", concept: "repeating with for loops",
      start: { x: 2, y: 1.5, h: 0 },
      zones: [{ name: "A", label: "A", x: 3.5, y: 1.5, r: 0.25 }, { name: "B", label: "B", x: 3.5, y: 3, r: 0.25 }, { name: "C", label: "C", x: 2, y: 3, r: 0.25 }],
      brief: `<p>Boolean is on security duty, walking a square around the lab. A square has four sides that are all the same, so why write the same code four times?</p>
${head("Learn: for loops")}
<p>To bark three times you could write <code>dog.bark()</code> on three lines. A <b>loop</b> does it with one:</p>
${ex(`for i in range(3):\n    dog.bark()\nprint("Done")`)}
${parts([["for", "“repeat”"], ["i", "a variable that counts the turns: 0, 1, 2. You can ignore it for now"], ["range(3)", "how many times"], [":", "“here's what to repeat”"], ["4 spaces", "these lines are <b>inside</b> the loop"]])}
<p><code>print("Done")</code> has no spaces in front, so it's <b>outside</b> the loop and runs once, at the end. Those spaces are called <b>indentation</b>, and Python cares about them. The Tab key adds four.</p>
${head("Your challenge")}
<p>Patrol the square: visit A, B and C, and finish where you started. Each side is <b>1.5 m</b>. The starter code walks one side. What else does Boolean do at every corner?</p>`,
      objectives: [
        { text: "Visit checkpoints A, B and C", test: visited("A", "B", "C") },
        { text: "Finish back where you started", test: (r) => Math.hypot(r.final.x - 2, r.final.y - 1.5) <= 0.25 },
        { text: "Use a <code>for</code> loop", test: has(/\bfor\s+\w+\s+in\s+range\(/) },
      ],
      hints: [
        "Say one side of the square out loud: walk, then...? Those are the two things to repeat.",
        "Put a quarter turn inside the loop, under the walk, with the same 4 spaces. Then change how many times it repeats.",
        "for i in range(____):\n    dog.walk(1.5)\n    dog.____(90)",
      ],
      recap: ["A <code>for</code> loop repeats the indented lines.", "<code>range(4)</code> means four times.", "The colon starts the loop, and indentation shows what's inside it."],
      extra: "Add <code>print(i)</code> inside the loop to watch it count. Then try a triangle: 3 sides, turning 120 each time.",
      starter: `for i in range(1):\n    dog.walk(1.5)\n`,
      solution: `for i in range(4):\n    dog.walk(1.5)\n    dog.turn(90)\n`,
    },
    {
      id: "lidar", title: "Lidar safety stop", scene: "course", concept: "making decisions with if and else",
      start: { x: 1, y: 3, h: 0 },
      obstacles: [box("barrier", 6, 3, 0.2, 2.2, 0.6)],
      brief: `<p>So far you've told Boolean exactly how far to go. Real robots don't always know what's ahead, so they <b>check</b> and then <b>decide</b>.</p>
${head("Learn: true or false?")}
<p><code>dog.distance()</code> asks the <b>lidar</b> how many meters away the next obstacle is. Compare that number and Python answers <code>True</code> or <code>False</code>:</p>
${parts([["dog.distance() > 3", "is it <b>more than</b> 3 meters away?"], ["dog.distance() < 3", "is it <b>less than</b> 3 meters away?"]])}
<p class="aside"><b>Name check:</b> a True/False value is called a <b>boolean</b>. That's where Boolean gets its name.</p>
${head("Learn: if and else")}
<p>In this example Boolean checks before every step. The light is green while the barrier is far away and red when it's close.</p>
${ex(`for i in range(6):\n    if dog.distance() > 3:\n        dog.led("green")\n    else:\n        dog.led("red")\n    dog.walk(0.5)`)}
${parts([["if ... :", "when it's True, do the lines inside"], ["else:", "when it's False, do these lines instead"], ["8 spaces", "inside the <code>if</code>, which is inside the loop"], ["4 spaces", "inside the loop only, so it happens every time"]])}
${head("Your challenge")}
<p>Stop safely in front of the barrier, <b>without</b> working out how far away it is. Over and over, Boolean should check the lidar:</p>
<ul><li>More than 0.5 m of space? Take a small step (0.25 m).</li><li>Otherwise? Bark a warning and stay put.</li></ul>
<p>Build it in two parts: write the <code>if</code> and <code>else</code> first and run it once. Then put it inside a loop that repeats about 20 times.</p>`,
      objectives: [
        { text: "Get within 0.5 m of the barrier", test: (r) => r.final.x >= 4.9 },
        { text: "Never touch the barrier", test: noBump },
        { text: "Bark when the way is blocked", test: (r) => count(r, "bark") >= 1 },
        { text: "Use <code>if</code> with <code>dog.distance()</code>", test: (r, code) => /\bif\b[^\n]*distance\(\)/.test(code) },
      ],
      hints: [
        "Say the rule in plain words first: “If there's more than 0.5 m, step. Otherwise, bark.” Each part becomes a line of code.",
        "To put code inside a loop, add the for line above it. Then select the lines underneath and press Tab to move them all in by 4 spaces.",
        "for i in range(20):\n    if dog.distance() > ____:\n        dog.walk(____)\n    else:\n        dog.____()",
      ],
      recap: ["A comparison gives <code>True</code> or <code>False</code>.", "<code>if</code> runs when it's True, and <code>else</code> runs when it's False.", "An <code>if</code> inside a loop makes a fresh decision every time."],
      extra: "Turn the light red when Boolean barks and green when it walks.",
      starter: `print(dog.distance())\n`,
      solution: `for i in range(20):\n    if dog.distance() > 0.5:\n        dog.walk(0.25)\n    else:\n        dog.bark()\n`,
    },
    {
      id: "approach", title: "Precision approach", scene: "course", concept: "repeating with while loops",
      start: { x: 1, y: 3, h: 0 },
      obstacles: [box("crate", 8.2, 3, 0.6, 0.6, 0.6)],
      brief: `<p>In the last challenge you guessed that 20 repeats would be enough. What if you didn't have to guess?</p>
${head("Learn: while loops")}
<p>A <code>for</code> loop repeats a <b>set number of times</b>. A <code>while</code> loop repeats <b>as long as something is true</b>. Here Boolean walks until its battery drops to 96%:</p>
${ex(`while dog.battery() > 96:\n    dog.walk(0.5)\nprint("Time for a rest")`)}
<ol><li>Python checks the question: is the battery above 96?</li><li>If it's True, it runs the indented lines, then goes back to step 1.</li><li>If it's False, it leaves the loop and carries on below.</li></ol>
<p><b>Watch out:</b> something inside the loop has to change the answer. Here, walking uses battery. If nothing changes, the loop never ends, and you'll need the <b>Stop</b> button.</p>
${head("Your challenge")}
<p>Walk up to the crate in small steps and stop close to it without touching. Then sit down. You don't know how far away the crate is, so let the lidar tell you when to stop.</p>
<p>Think about which sensor to ask, what number is "close enough", and how small each step should be.</p>`,
      objectives: [
        { text: "Stop within 0.4 m of the crate", test: (r) => r.final.x >= 7.2 },
        { text: "Never touch the crate", test: noBump },
        { text: "Sit down when you arrive", test: (r) => r.final.pose === "sit" },
        { text: "Use a <code>while</code> loop", test: has(/\bwhile\b/) },
      ],
      hints: [
        "Finish this sentence: “Keep walking while the distance is more than...”",
        "Use dog.distance() where the example used dog.battery(). Stop at about 0.3 m, with steps of about 0.1 m so Boolean doesn't overshoot. Sitting comes after the loop, so it isn't indented.",
        "while dog.distance() > ____:\n    dog.walk(____)\ndog.____()",
      ],
      recap: ["Use <code>for</code> when you know how many times, and <code>while</code> when you don't.", "The question is checked before every repeat.", "Something in the loop must change, or it never ends."],
      extra: "Make Boolean slow down: big steps while the crate is far away, then a second loop with tiny steps when it's close.",
      starter: `# walk until the crate is close\n`,
      solution: `while dog.distance() > 0.3:\n    dog.walk(0.1)\ndog.sit()\n`,
    },
    {
      id: "fetch", title: "Find the ball", scene: "warehouse", concept: "using the camera's answers",
      start: { x: 5, y: 3.5, h: 180 },
      objects: [{ kind: "ball", x: 8, y: 3.5, r: 0.1 }], zones: [{ name: "ball", label: "Ball", x: 8, y: 3.5, r: 0.45 }],
      brief: `<p>There's a ball in this aisle, and Boolean is facing the wrong way. Your code will search for it, face it and walk to it.</p>
${head("Learn: three camera questions")}
${parts([['dog.camera.sees("ball")', "can you see one? <code>True</code> or <code>False</code>"], ['dog.camera.angle("ball")', "how many degrees to turn to face it"], ['dog.camera.range("ball")', "how many meters away it is"]])}
<p>Ask for the angle and range only <b>after</b> Boolean can see the object. Before that there's no answer to give.</p>
${head("Learn: not")}
<p><code>not</code> flips True and False. So <code>while not</code> means "keep going <b>until</b>". Here Boolean turns until it spots a shelf:</p>
${ex(`while not dog.camera.sees("shelf"):\n    dog.turn(15)\nprint("Found a shelf!")`)}
<p>Read it aloud: "While the camera does <b>not</b> see a shelf, turn a little."</p>
${head("Learn: use an answer")}
<p>Store an answer in a variable, then use it as an argument. You can do math with it too. This walks up to the wall and stops 1 meter short:</p>
${ex(`gap = dog.distance()\nprint("The wall is", gap, "m away")\ndog.walk(gap - 1)`)}
${head("Your challenge")}
<ol><li>Turn a little at a time until the camera sees the <b>ball</b>.</li><li>Ask for its angle, and turn that much to face it.</li><li>Ask for its range, and walk there, stopping <b>0.3 m</b> short so Boolean doesn't step on it.</li></ol>
<p>Do one part at a time, and press Run after each.</p>`,
      objectives: [
        { text: "Turn until the camera sees the ball", test: has(/camera\.sees\(\s*["']ball["']\s*\)/) },
        { text: "Walk up to the ball", test: visited("ball") },
        { text: "No collisions", test: noBump },
      ],
      hints: [
        "Part 1 is the shelf example, looking for something else. Get that working before you start part 2.",
        "For parts 2 and 3, store each answer in a variable, then give it to a command: an angle goes to dog.turn(), and a distance goes to dog.walk().",
        "while not dog.camera.sees(\"____\"):\n    dog.turn(15)\nangle = dog.camera.angle(\"ball\")\ndog.turn(____)\ndistance = dog.camera.range(\"ball\")\ndog.walk(____ - 0.3)",
      ],
      recap: ["<code>while not</code> means “keep going until”.", "An answer from one command can be the argument for another.", "Big jobs get easier in small parts, tested one at a time."],
      extra: "Celebrate when Boolean arrives: flash the light, bark, and spin with <code>dog.turn(360)</code>.",
      starter: `print(dog.camera.sees("ball"))\n`,
      solution: `while not dog.camera.sees("ball"):\n    dog.turn(15)\nangle = dog.camera.angle("ball")\ndog.turn(angle)\ndistance = dog.camera.range("ball")\ndog.walk(distance - 0.3)\n`,
    },
    {
      id: "loading", title: "Loading bay run", scene: "warehouse", concept: "making your own commands",
      start: { x: 1, y: 3.5, h: 0 },
      zones: [{ name: "bay", label: "Loading bay", x: 11, y: 7, r: 0.4 }],
      brief: `<p>You've used commands other people made, like <code>dog.walk()</code>. Now you'll make your own.</p>
${head("Learn: functions")}
<p>A <b>function</b> is a group of lines with a name. Write it once, then use it whenever you like:</p>
${ex(`def celebrate():\n    dog.led("purple")\n    dog.turn(360)\n    dog.bark()\n\ncelebrate()\ncelebrate()`)}
${parts([["def", "“define”: here comes a new command"], ["celebrate()", "the name you choose"], ["4 spaces", "the lines that belong to it"], ["celebrate()", "without <code>def</code>, this <b>uses</b> it. That's named <b>calling</b> the function"]])}
<p>Defining a function doesn't run it. Nothing happens until you call it.</p>
${head("Learn: parameters")}
<p>A <b>parameter</b> is a blank that gets filled in on each call, so one function can do slightly different things:</p>
${ex(`def flash(color, seconds):\n    dog.led(color)\n    time.sleep(seconds)\n\nflash("red", 1)\nflash("blue", 0.5)`)}
<p>On the first call, <code>color</code> is <code>"red"</code> and <code>seconds</code> is <code>1</code>. The order matters.</p>
${head("Your challenge")}
<p>Each part, or <b>leg</b>, of the trip to the loading bay is a walk followed by a turn. Finish the <code>leg</code> function, then call it once for each leg:</p>
<ol><li>Walk 7 m, then turn left.</li><li>Walk 3.5 m, then turn right.</li><li>Walk 3 m, and don't turn.</li></ol>
<p><code>pass</code> is a placeholder that means "nothing here yet". Replace it with your two lines.</p>`,
      objectives: [
        { text: "Reach the loading bay", test: visited("bay") },
        { text: "No collisions", test: noBump },
        { text: "Define a function with <code>def</code> and call it at least twice", test: (r, code) => { const m = code.match(/def\s+(\w+)\s*\(/); return !!m && (code.match(new RegExp("\\b" + m[1] + "\\s*\\(", "g")) || []).length >= 3; } },
      ],
      hints: [
        "Look inside flash(). How does it use the words color and seconds? Your function has meters and degrees to use in the same way.",
        "Inside leg, walk using meters, then turn using degrees. Then add two more calls under leg(7, 90). A right turn is negative, and no turn is 0.",
        "def leg(meters, degrees):\n    dog.walk(____)\n    dog.turn(____)\n\nleg(7, 90)\nleg(3.5, ____)\nleg(____, 0)",
      ],
      recap: ["<code>def</code> makes a new command. Calling it runs it.", "Parameters are blanks that each call fills in.", "Functions save you from writing the same lines again and again."],
      extra: "Write a function that makes Boolean celebrate, and call it when you reach the bay.",
      starter: `def leg(meters, degrees):\n    # walk, then turn\n    pass\n\nleg(7, 90)\n`,
      solution: `def leg(meters, degrees):\n    dog.walk(meters)\n    dog.turn(degrees)\n\nleg(7, 90)\nleg(3.5, -90)\nleg(3, 0)\n`,
    },
    {
      id: "delivery", title: "Delivery route", scene: "warehouse", concept: "keeping data in lists",
      start: { x: 1, y: 6.7, h: 0 },
      zones: [{ name: "P1", label: "P1", x: 4, y: 6.7, r: 0.3 }, { name: "P2", label: "P2", x: 8, y: 6.7, r: 0.3 }, { name: "P3", label: "P3", x: 8, y: 3.5, r: 0.3 }],
      brief: `<p>Delivery routes change every day. If the route is stored as a <b>list</b>, you can change the list and leave the code alone.</p>
${head("Learn: lists")}
<p>A <b>list</b> keeps many values in order, inside square brackets <code>[ ]</code>. A <code>for</code> loop can visit each one:</p>
${ex(`colors = ["red", "yellow", "green"]\nfor color in colors:\n    dog.led(color)\n    dog.bark()`)}
<p>This time there's no <code>range</code>. The loop runs once for <b>each item</b>, and <code>color</code> holds the current one: first <code>"red"</code>, then <code>"yellow"</code>, then <code>"green"</code>.</p>
${head("Learn: pairs in a list")}
<p>An item can be a pair of values in parentheses, called a <b>tuple</b>. Give the loop two names and it unpacks each pair for you:</p>
${ex(`lights = [("red", 1), ("blue", 0.5)]\nfor color, seconds in lights:\n    dog.led(color)\n    time.sleep(seconds)`)}
${head("Your challenge")}
<p>Visit P1, P2 and P3 in order. Each stop is a pair: <b>how far to walk</b>, then <b>how far to turn</b>.</p>
<ul><li>P1 is 3 m ahead, with no turn. That pair is already in the list.</li><li>P2 is 4 m further. Turn right when you get there.</li><li>P3 is 3.2 m after that turn, with no turn at the end.</li></ul>
<p>Add the two missing pairs, then write a loop that walks and turns for each one.</p>`,
      objectives: [
        { text: "Visit P1, then P2, then P3", test: (r) => r.visited.filter((n) => /^P\d$/.test(n)).join() === "P1,P2,P3" },
        { text: "No collisions", test: noBump },
        { text: "Store the route in a list and loop through it", test: (r, code) => /=\s*\[/.test(code) && /\bfor\b/.test(code) },
      ],
      hints: [
        "Finish the list first. Then print(route) to check it before you write the loop.",
        "Pairs are separated by commas, inside the square brackets. Your loop looks like the lights example, with meters and degrees as the two names.",
        "route = [(3, 0), (4, ____), (3.2, 0)]\nfor meters, degrees in route:\n    dog.walk(____)\n    dog.turn(____)",
      ],
      recap: ["A list keeps values in order.", "<code>for item in list</code> visits every item.", "Changing the data changes what the program does, without new code."],
      extra: "Add more pairs to bring Boolean back to the start. The loop doesn't need to change at all.",
      starter: `route = [(3, 0)]\n`,
      solution: `route = [(3, 0), (4, -90), (3.2, 0)]\nfor meters, degrees in route:\n    dog.walk(meters)\n    dog.turn(degrees)\n`,
    },
  ];

  // Badge earned for each challenge, and a quick "predict, then run" question about its starter code.
  // predict.answer is the index of the correct option.
  const EXTRAS = {
    meet: { badge: "Boot Up", predict: { q: "What will happen when you run the starter program?", options: ["The console shows: Hello from DogCode", "Boolean stands up and walks forward", "Boolean barks"], answer: 0, explain: "print() only writes text to the console. To move Boolean you need commands that start with dog." } },
    status: { badge: "Variables", predict: { q: "What will the console show?", options: ["name", "Boolean", "An error"], answer: 1, explain: "name is a variable, so print() shows the value stored in it, not the word name." } },
    dock: { badge: "Units", predict: { q: "Where will Boolean stop?", options: ["Exactly on the dock", "1 meter forward, short of the dock", "It won't move"], answer: 1, explain: "dog.walk(1) walks exactly 1 meter. The dock is 3 meters away, so the argument needs to be 3." } },
    turns: { badge: "Navigator", predict: { q: "After the starter program runs, which way will Boolean face?", options: ["The same way it started", "Towards Bay B", "Back the way it came"], answer: 0, explain: "walk() never changes direction. Only dog.turn() does." } },
    patrol: { badge: "Loops", predict: { q: "How many times will dog.walk(1.5) run?", options: ["0 times", "1 time", "4 times"], answer: 1, explain: "range(1) repeats once. range(4) would repeat four times." } },
    lidar: { badge: "Conditions", predict: { q: "What does dog.distance() measure?", options: ["How far Boolean has walked so far", "How far it is to the obstacle straight ahead", "How far it is to the nearest ball"], answer: 1, explain: "The lidar points forward and measures the distance to whatever is in front of Boolean." } },
    approach: { badge: "While Loops", predict: { q: "The starter code is only a comment. What happens when you run it?", options: ["Boolean walks to the crate", "Nothing: Python skips comments", "An error"], answer: 1, explain: "Lines starting with # are notes for people. Python ignores them, so the program does nothing." } },
    fetch: { badge: "Computer Vision", predict: { q: "Boolean is facing away from the ball. What will the starter print?", options: ["True", "False", "ball"], answer: 1, explain: "The camera only sees what's in front of Boolean, so sees(\"ball\") returns False until Boolean turns around." } },
    loading: { badge: "Functions", predict: { q: "leg(7, 90) runs, but the function's body is just pass. What does Boolean do?", options: ["Walks 7 m and turns left", "Nothing: pass does nothing", "An error"], answer: 1, explain: "pass is a placeholder that does nothing. Calling the function runs its body, which is empty." } },
    delivery: { badge: "Lists", predict: { q: "How many items are in the starter's route list?", options: ["1", "2", "3"], answer: 0, explain: "(3, 0) is a single item: a tuple that holds two numbers." } },
  };
  for (const m of MISSIONS) Object.assign(m, EXTRAS[m.id]);

  const SANDBOX = {
    id: "sandbox", title: "Free play", scene: "lab", concept: "sandbox",
    start: { x: 1.5, y: 1.5, h: 0 },
    obstacles: [circle("cone", 4, 2, 0.18), circle("cone", 5.5, 3.5, 0.18), box("crate", 3, 4, 0.6, 0.6, 0.5)],
    objects: [{ kind: "ball", x: 6, y: 1.2, r: 0.1 }, { kind: "dock", x: 1.5, y: 1.5 }],
    brief: `<p>No objectives here: experiment with any command. Try making Boolean find the ball, patrol around the cones, or dance with the lights.</p>`,
    objectives: [], hints: [],
    starter: `print("Sandbox ready")\nprint("Lidar:", dog.distance(), "m")\n\nfor color in ["red", "yellow", "green"]:\n    dog.led(color)\n    time.sleep(0.5)\n`,
    solution: "",
  };

  // Scene used to simulate and draw a challenge: base scene plus challenge extras.
  function sceneFor(m) {
    const base = SCENES[m.scene];
    return {
      name: base.name, size: base.size, theme: base.theme,
      start: m.start || { x: 1, y: 1, h: 0 },
      obstacles: [...base.obstacles, ...(m.obstacles || [])],
      objects: [...base.objects, ...(m.objects || [])],
      zones: m.zones || [],
    };
  }

  const API = [
    { sig: "dog.walk(meters)", doc: "Walk forward this many meters. Negative numbers walk backward (at half speed). Stops with an error if it bumps into something.", ex: "dog.walk(1.5)" },
    { sig: "dog.turn(degrees)", doc: "Turn on the spot. Positive turns left (counter-clockwise), negative turns right.", ex: "dog.turn(-90)" },
    { sig: "dog.stand()", doc: "Stand up. Boolean must be standing to walk or turn.", ex: "dog.stand()" },
    { sig: "dog.sit()", doc: "Sit down.", ex: "dog.sit()" },
    { sig: "dog.bark()", doc: "Play a bark on the speaker.", ex: "dog.bark()" },
    { sig: "dog.led(color)", doc: 'Set the head light: "off", "red", "green", "blue", "yellow", "white" or "purple".', ex: 'dog.led("blue")' },
    { sig: "dog.distance()", doc: "Lidar reading: meters to the nearest obstacle straight ahead, up to 5.0.", ex: "d = dog.distance()" },
    { sig: "dog.camera.sees(name)", doc: 'True if the camera can see an object of that kind: "ball", "cone", "crate", "barrel", "shelf", "bench" or "barrier".', ex: 'dog.camera.sees("ball")' },
    { sig: "dog.camera.angle(name)", doc: "Degrees to turn to face the nearest visible object of that kind (positive is left), or None if it isn't visible.", ex: 'dog.turn(dog.camera.angle("ball"))' },
    { sig: "dog.camera.range(name)", doc: "Distance in meters to the nearest visible object of that kind, or None.", ex: 'dog.camera.range("ball")' },
    { sig: "dog.imu.heading()", doc: "Degrees turned since the start of the program, 0 to 359. Turning left increases it.", ex: "print(dog.imu.heading())" },
    { sig: "dog.position()", doc: "Current (x, y) position in meters, measured from the scene's corner.", ex: "x, y = dog.position()" },
    { sig: "dog.battery()", doc: "Battery level in percent. Walking uses 2% per meter. The five gauge lights on Boolean's back show it too.", ex: "print(dog.battery())" },
    { sig: "dog.charge()", doc: "Charge the battery to 100%. Only works while Boolean is standing on a charging dock.", ex: "dog.charge()" },
    { sig: "time.sleep(seconds)", doc: "Wait. Time is simulated, so waiting doesn't slow your computer.", ex: "time.sleep(1)" },
  ];

  // Python itself, shown above Boolean's commands in the Reference.
  const BASICS = [
    { sig: 'print("text")', doc: "Show something in the console. Words need quotes. Separate several things with commas.", ex: 'print("Hello", 3)' },
    { sig: "# comment", doc: "A note for people. Python skips everything after the # on that line.", ex: "# turn toward the dock" },
    { sig: "name = value", doc: "Variable: store a value under a name so you can use it later. No quotes around the name.", ex: "steps = 4" },
    { sig: "+  -  *  /", doc: "Math: add, subtract, multiply and divide.", ex: "side = 6 / 4" },
    { sig: "<  >  ==  !=", doc: "Compare two values: less than, more than, equal, not equal. The answer is True or False.", ex: "print(5 > 3)" },
    { sig: "for i in range(4):", doc: "For loop: repeat the indented lines a set number of times. i counts 0, 1, 2, 3.", ex: "for i in range(4):\n    dog.bark()" },
    { sig: "while condition:", doc: "While loop: repeat the indented lines as long as the condition is True. Something inside must change it, or the loop never ends.", ex: "while dog.distance() > 1:\n    dog.walk(0.2)" },
    { sig: "if condition:  /  else:", doc: "Decision: run the first indented lines when the condition is True, and the lines under else when it's False.", ex: 'if dog.distance() > 1:\n    dog.led("green")\nelse:\n    dog.led("red")' },
    { sig: "not", doc: "Flip True and False. while not means keep going until.", ex: 'print(not dog.camera.sees("ball"))' },
    { sig: "def name():", doc: "Function: make your own command from the indented lines. Call it by name to run it. Put parameters in the parentheses to pass in values.", ex: 'def cheer(color):\n    dog.led(color)\n    dog.bark()\n\ncheer("blue")' },
    { sig: "[a, b, c]", doc: "List: keep several values in order. A for loop can visit each one.", ex: 'for color in ["red", "green"]:\n    dog.led(color)' },
    { sig: 'f"text {variable}"', doc: "F-string: drop variables into a sentence. The f goes before the quotes.", ex: 'print(f"Battery: {dog.battery()}%")' },
  ];

  window.DOGCODE = { SCENES, MISSIONS, SANDBOX, API, BASICS, sceneFor, lesson: { head, ex, parts, TURNS, EXPLORE } };
})();
