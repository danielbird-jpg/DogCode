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

  const { head, ex, parts, TURNS, EXPLORE } = D.lesson;
  // A picture of blocks, drawn by blocks.js, and a worked example students can run or read as Python.
  const pic = (json) => `<div class="ex-blocks" data-blocks='${json}' role="img" aria-label="Picture of blocks"></div>`;
  const exb = (...stmts) => `<div class="example">${pic(program(...stmts))}<button class="btn btn-sm" data-example>▶ Run this example</button><details class="ex-py"><summary>See it in Python</summary><pre></pre></details></div>`;
  const battery = () => B("dog_battery");

  // Same lesson shape as DogCode's challenges: see MISSIONS in missions.js.
  const MISSIONS = [
    {
      id: "wake", title: "Wake up, Boolean", scene: "lab", concept: "your first program", badge: "Wake Up",
      tour: true, steps: true,
      start: { x: 1.5, y: 3, h: 0, pose: "sit", power: "off" },
      brief: `<p>This is <b>Boolean</b>, your robot dog. Boolean only does what your program says, so let's build one out of blocks.</p>
<p>Never coded before? Good. Take <b>one step at a time</b>. Each step shows you what to do, then explains why it worked.</p>
${EXPLORE}`,
      objectives: [
        { text: "Switch Boolean on", ui: ["power"],
          how: `<p>Boolean is asleep. In the 3D view, click the <b>glowing red ring</b> on Boolean's back.</p>`,
          why: `<p>The ring turned green and the battery lights came on. A robot can't follow a program while it's off.</p>` },
        { text: "Run your first program", test: (r) => !r.error && r.final.pose === "stand",
          how: `<p>One block is already there for you:</p>${pic(program(stand()))}<p>Press the green <b>Run</b> button and watch Boolean.</p>`,
          why: `<p>A <b>program</b> is a list of instructions. Each block is one instruction, and <b>Run</b> tells Boolean to follow them.</p>` },
        { text: "Make Boolean bark", test: (r) => count(r, "bark") >= 1,
          how: `<p>Click the <b>Actions</b> menu under the block area. Drag out this block and snap it <b>under</b> stand up:</p>${pic(program(bark()))}<p>Then press <b>Run</b>. Turn your sound on!</p>`,
          why: `<p>Snapped blocks run <b>in order, from top to bottom</b>. Boolean stood up first and barked second, because that's how you stacked them.</p>` },
        { text: "Turn the head light green", test: (r) => r.final.led === "green",
          how: `<p>Find this one in <b>Actions</b> too. Snap it on the end and press <b>Run</b>:</p>${pic(program(led("green")))}`,
          why: `<p>There's only one way to bark, but a light can be many colors. So this block has a little menu where you choose the <b>detail</b>.</p>` },
        { text: "Send a message", test: (r) => r.stdout.trim() !== "" && r.stdout.trim() !== "Hello",
          how: `<p>Add a <b>print</b> block from <b>Actions</b>. Click the word inside it and type your own message, like <b>Boolean online</b>:</p>${pic(program(say("Boolean online")))}<p>Press <b>Run</b>, then look at the <b>Console</b>.</p>`,
          why: `<p><b>Print</b> means "show this in the console". Now look at the <b>Python</b> panel: every block you add writes one line of real Python code. That's the language you'll type by the end of this course.</p>` },
        { text: "Break it on purpose", test: (r) => /is sitting/.test(r.error || ""),
          how: `<p>Yes, really. Drag a <b>walk</b> block from the <b>Move</b> menu and snap it <b>above</b> stand up, at the very top:</p>${pic(program(walk(1), stand()))}<p>Press <b>Run</b> and read what the console says.</p>`,
          why: `<p>Boolean can't walk while sitting, so the program stopped and told you why. The line with the problem is marked in the Python panel. Nothing got damaged.</p><p>Professional programmers see errors every day. An error is a clue, not a grade.</p>` },
        { text: "Fix it and make it yours", test: (r, code) => !r.error && /dog\.stand\(\)[\s\S]*dog\.walk\(/.test(code) && !["off", "green"].includes(r.final.led),
          how: `<ol><li>Grab <b>stand up</b> and pull it away from walk. The blocks under it come along.</li><li>Drag <b>walk</b> to the bottom of that stack and snap it on.</li><li>Click <b>green</b> on the head light and pick a new color.</li></ol><p>Press <b>Run</b>.</p>`,
          why: `<p>You used the same blocks in a new order, and now they work. In programming, <b>order matters</b>. You found a problem and fixed it, and that's what programmers do.</p>` },
      ],
      hints: [
        "Blocks click together when the top of one is close to the bottom of another. If a block is floating by itself, drag it closer.",
        "To move one block out of a stack, drag it: everything under it comes too. Put the blocks underneath back where you want them. To delete a block, drag it to the trash can.",
        "The finished stack has five blocks:\nstand up\nbark\nhead light ____\nprint ____\nwalk 1 meters",
      ],
      recap: ["A program is a list of instructions.", "Blocks run from top to bottom, and the order matters.", "Some blocks need a detail, like a color or a message.", "Errors are clues that tell you where to look."],
      extra: "Make a light show: three head light blocks in different colors, with a <b>wait</b> block between each one.",
      starter: program(stand()),
      solution: program(stand(), bark(), led("blue"), say("Boolean online"), walk(1)),
      // the runs a student makes on the way to the solution, used by the self-test
      earlierRuns: [program(stand(), bark(), led("green"), say("Boolean online")), program(walk(1), stand())],
    },
    {
      id: "dock", title: "Charge up", scene: "lab", concept: "numbers in blocks", badge: "Charged",
      start: { x: 1, y: 3, h: 0, battery: 18 },
      objects: [{ kind: "dock", x: 4, y: 3 }], zones: [{ name: "dock", label: "Dock", x: 4, y: 3, r: 0.25 }],
      brief: `<p>Boolean's battery is low: only one gauge light on its back is on. Get Boolean onto the charging dock and charge it up.</p>
${head("Learn: how far?")}
<p>A <b>walk</b> block needs a number: how many <b>meters</b> to walk. Click the number to change it. Decimals like 1.5 are fine.</p>
${exb(walk(0.5))}
<p><b>How long is a meter?</b> A little more than 3 feet, or one big step. On the floor, <b>1 big square = 1 meter</b>. The faint lines mark half meters.</p>
<p>In Python, the number goes inside the parentheses: <code>dog.walk(0.5)</code>.</p>
${head("Your challenge")}
<p>Count the squares and walk to the dock in one go. Then use the <b>charge battery</b> block from the Actions menu. Charging only works on the dock.</p>`,
      objectives: [
        { text: "Switch the camera to <b>Top</b> and count the squares to the dock", ui: ["cam-top"] },
        { text: "Stop on the charging dock", test: (r) => Math.hypot(r.final.x - 4, r.final.y - 3) <= 0.25 },
        { text: "Charge Boolean to 100%", test: (r) => r.final.battery === 100 && r.events.some((e) => e.kind === "charge") },
      ],
      hints: [
        "Run the starter blocks first. How many squares did Boolean cover, and how many are left?",
        "Change the number in the walk block that's already there. Then snap 'charge battery' underneath it.",
        "walk ____ meters\n____ battery",
      ],
      recap: ["The number in a block changes how much it does.", "1 big floor square is 1 meter.", "Charging works only after Boolean arrives, so it goes last."],
      extra: "What does walking <b>-1</b> meters do? Guess first, then add it at the end and find out.",
      starter: program(walk(1)),
      solution: program(walk(3), charge()),
    },
    {
      id: "corner", title: "Turn the corner", scene: "lab", concept: "turning left and right", badge: "Navigator",
      start: { x: 1, y: 1, h: 0 },
      zones: [{ name: "B", label: "Bay B", x: 3, y: 4, r: 0.3 }],
      brief: `<p>Bay B isn't straight ahead, so walking alone won't get Boolean there. Boolean has to turn a corner.</p>
${head("Learn: turning")}
<p>A <b>turn</b> block spins Boolean on the spot. The number is how far to turn, in <b>degrees</b>. A quarter turn, like the corner of a page, is 90.</p>
${TURNS.replace(/turn\((-?\d+)\)/g, "$1°").replace(/turn (-?\d+)/g, "$1 degrees")}
<p><b>Positive turns left. Negative turns right.</b> Left and right are always <b>Boolean's</b>, not yours. Imagine standing behind Boolean, looking the same way.</p>
${exb(walk(1), turn(180), walk(1))}
<p>Turning never moves Boolean to a new square, and walking never changes direction. You need both.</p>
${head("Your challenge")}
<p>Get Boolean to Bay B without bumping into anything. The first walk is done for you. Use the <b>Top</b> camera to plan the rest, like a map.</p>`,
      objectives: [
        { text: "Reach Bay B", test: visited("B") },
        { text: "No collisions", test: noBump },
      ],
      hints: [
        "Run the starter block and stop there. From where Boolean is now, is Bay B to its left or its right?",
        "Boolean needs a quarter turn to the left, then another walk. Count the squares from the corner to the bay.",
        "walk 2 meters\nturn ____ degrees\nwalk ____ meters",
      ],
      recap: ["90 is a quarter turn left, and -90 is a quarter turn right.", "Directions are from the robot's point of view.", "Run after each new block, so you know which one to fix."],
      extra: "Can you get Boolean back to where it started, using only walk and turn blocks?",
      starter: program(walk(2)),
      solution: program(walk(2), turn(90), walk(3)),
    },
    {
      id: "patrol", title: "Square patrol", scene: "lab", concept: "repeat loops", badge: "Loops",
      ...PATROL,
      brief: `<p>Boolean is on security duty, walking a square around the lab. A square has four sides that are all the same, so why drag out the same blocks four times?</p>
${head("Learn: repeat")}
<p>A <b>repeat</b> block, from the Loops menu, wraps around other blocks. Everything <b>inside</b> it runs again and again. This is called a <b>loop</b>.</p>
${exb(repeat(3, bark()), say("Done"))}
<ul><li><b>Bark</b> is inside the loop, so it happens 3 times.</li><li><b>Print</b> is under the loop, not inside it, so it happens once, at the end.</li></ul>
<p>Open <b>See it in Python</b> above. The repeat block becomes a <code>for</code> line, and the lines inside the loop are pushed to the right. That's called <b>indentation</b>.</p>
${head("Your challenge")}
<p>Patrol the square: visit A, B and C, and finish where you started. Each side is <b>1.5 meters</b>. The starter blocks walk one side. What else does Boolean do at every corner?</p>`,
      objectives: [
        { text: "Visit checkpoints A, B and C", test: visited("A", "B", "C") },
        { text: "Finish back where you started", test: backHome },
        { text: "Use a <b>repeat</b> block", test: has(/\bfor\s+\w+\s+in\s+range\(/) },
      ],
      hints: [
        "Say one side of the square out loud: walk, then...? Those are the two things to repeat.",
        "Put a quarter turn inside the repeat block, under the walk. Then change how many times it repeats.",
        "repeat ____ times\n    walk 1.5 meters\n    turn ____ degrees",
      ],
      recap: ["A loop repeats the blocks inside it.", "Blocks under the loop run once, after it finishes.", "In Python, the lines inside a loop are indented."],
      extra: "Try a triangle: 3 sides, turning 120 degrees each time. Can you work out a hexagon, with 6 sides?",
      starter: program(repeat(1, walk(1.5))),
      solution: program(repeat(4, walk(1.5), turn(90))),
    },
    {
      id: "safety", title: "Safety stop", scene: "course", concept: "making decisions with if / else", badge: "Decisions",
      start: { x: 1, y: 3, h: 0 },
      obstacles: [box("barrier", 6, 3, 0.2, 2.2, 0.6)],
      brief: `<p>So far you've told Boolean exactly how far to go. Real robots don't always know what's ahead, so they <b>check</b> and then <b>decide</b>.</p>
${head("Learn: true or false?")}
<p>The <b>lidar distance</b> block, in the Sensors menu, says how many meters away the next obstacle is. Compare it with a number and the answer is <b>True</b> or <b>False</b>:</p>
<ul><li><b>lidar distance &gt; 3</b> asks "is it <b>more than</b> 3 meters away?"</li><li><b>lidar distance &lt; 3</b> asks "is it <b>less than</b> 3 meters away?"</li></ul>
<p class="aside"><b>Name check:</b> a True/False value is called a <b>boolean</b>. That's where Boolean gets its name.</p>
${head("Learn: if and else")}
<p>In this example Boolean checks before every step. The light is green while the barrier is far away and red when it's close.</p>
${exb(repeat(6, ifElse(compare("GT", distance(), 3), [led("green")], [led("red")]), walk(0.5)))}
<ul><li><b>if</b>: when the answer is True, run these blocks.</li><li><b>else</b>: when it's False, run these instead.</li><li><b>walk</b> is under the if / else but still inside the repeat, so it happens every time.</li></ul>
${head("Your challenge")}
<p>Stop safely in front of the barrier, <b>without</b> working out how far away it is. Over and over, Boolean should check the lidar:</p>
<ul><li>More than 0.5 meters of space? Take a small step (0.25 meters).</li><li>Otherwise? Bark a warning and stay put.</li></ul>
<p>Build it in two parts: make the if / else first and run it once. Then put it inside a repeat block, about 20 times.</p>`,
      objectives: [
        { text: "Get within 0.5 m of the barrier", test: (r) => r.final.x >= 4.9 },
        { text: "Never touch the barrier", test: noBump },
        { text: "Bark when the way is blocked", test: (r) => count(r, "bark") >= 1 },
        { text: "Use an <b>if</b> block with the lidar", test: (r, code) => /\bif\b[^\n]*distance\(\)/.test(code) },
      ],
      hints: [
        "Say the rule in plain words first: “If there's more than 0.5 meters, step. Otherwise, bark.”",
        "The Decisions menu has an 'if / else' block with a lidar question already in it. Put a walk block in the first gap and a bark block in the 'else' gap.",
        "repeat 20 times\n    if lidar distance > 0.5\n        walk ____ meters\n    else\n        ____",
      ],
      recap: ["A comparison is either True or False.", "<b>if</b> runs when it's True, and <b>else</b> runs when it's False.", "Inside a loop, Boolean makes a fresh decision every time."],
      extra: "Turn the light red when Boolean barks and green when it walks.",
      starter: program(sayValue(distance())),
      solution: program(repeat(20, ifElse(compare("GT", distance(), 0.5), [walk(0.25)], [bark()]))),
    },
    {
      id: "approach", title: "Walk until close", scene: "course", concept: "repeat until", badge: "Sensors",
      start: { x: 1, y: 3, h: 0 },
      obstacles: [box("crate", 8.2, 3, 0.6, 0.6, 0.6)],
      brief: `<p>In the last challenge you guessed that 20 repeats would be enough. What if you didn't have to guess?</p>
${head("Learn: repeat until")}
<p>A <b>repeat</b> block runs a set number of times. A <b>repeat until</b> block keeps going <b>until something becomes true</b>. Here Boolean walks until its battery drops below 97%:</p>
${exb(until(compare("LT", battery(), 97), walk(0.5)), say("Time for a rest"))}
<ol><li>Boolean checks: is the battery below 97 yet?</li><li>If not, it runs the blocks inside, then checks again.</li><li>Once it is, the loop ends and the blocks underneath run.</li></ol>
<p><b>Watch out:</b> something inside the loop has to change the answer. Here, walking uses battery. If nothing changes, the loop never ends, and you'll need the <b>Stop</b> button.</p>
<p>In Python this is a <code>while not</code> loop: keep going <b>while</b> it's <b>not</b> true yet.</p>
${head("Your challenge")}
<p>Walk up to the crate in small steps and stop close to it without touching. Then sit down. You don't know how far away the crate is, so let the lidar tell Boolean when to stop.</p>`,
      objectives: [
        { text: "Stop within 0.4 m of the crate", test: (r) => r.final.x >= 7.2 },
        { text: "Never touch the crate", test: noBump },
        { text: "Sit down when you arrive", test: (r) => r.final.pose === "sit" },
        { text: "Use a <b>repeat until</b> block", test: has(/\bwhile\b/) },
      ],
      hints: [
        "Finish this sentence: “Keep walking until the lidar distance is less than...”",
        "The Loops menu has a 'repeat until' block with a lidar question already in it. Use small steps of about 0.1 meters so Boolean doesn't overshoot. Sitting comes after the loop, so it goes under it, not inside.",
        "repeat until lidar distance < 0.3\n    walk ____ meters\n____ down",
      ],
      recap: ["Use <b>repeat</b> when you know how many times, and <b>repeat until</b> when you don't.", "The question is checked before every repeat.", "Something in the loop must change, or it never ends."],
      extra: "Make Boolean slow down: big steps while the crate is far away, then a second loop with tiny steps when it's close.",
      starter: program(walk(1)),
      solution: program(until(compare("LT", distance(), 0.3), walk(0.1)), sit()),
    },
    {
      id: "py-first", title: "Python: your first lines", scene: "lab", concept: "typing Python", badge: "Python",
      python: true,
      start: { x: 1, y: 1, h: 0 },
      zones: [{ name: "B", label: "Bay B", x: 3, y: 4, r: 0.3 }],
      brief: `<p>No blocks this time: <b>you</b> type the Python. You already know what the commands do, because your blocks have been writing them all along.</p>
${head("Learn: from blocks to Python")}
<p>Each block is one line. Here are three you've used:</p>
${ex(`dog.bark()\ndog.led("blue")\nprint("Good dog")`)}
<p>Commands for Boolean always follow the same pattern:</p>
${parts([["dog", "<b>who</b>: Boolean's name in code"], [".", "“do this:”"], ["led", "<b>the action</b>"], ['("blue")', "<b>the detail</b>, in parentheses. If there's no detail, leave them empty: <code>()</code>"]])}
<ul><li><b>Words</b> need quotes: <code>"blue"</code></li><li><b>Numbers</b> don't: <code>dog.walk(2)</code></li></ul>
${head("Learn: when Python complains")}
<p>Blocks can't be misspelled, but typing can. Everyone makes these slips:</p>
<ul><li>A missing quote or parenthesis</li><li>A spelling mistake, like <code>dog.wlak(2)</code></li><li>A capital letter, like <code>Dog.walk(2)</code></li></ul>
<p>The console shows the line number and how to fix it. Read it, fix that line, and run again.</p>
${head("Your challenge")}
<p>It's the same Bay B route as <b>Turn the corner</b>, typed in Python. When Boolean arrives, print <b>Arrived</b>. Press Run after each new line.</p>`,
      objectives: [
        { text: "Reach Bay B", test: visited("B") },
        { text: "No collisions", test: noBump },
        { text: 'Print <code>Arrived</code> when you get there', test: (r) => /arrived/i.test(r.stdout) },
      ],
      hints: [
        "Remember your blocks from Turn the corner: walk, turn, walk. Each one is now a line that starts with dog.",
        "Turning left a quarter turn is 90. The number goes inside the parentheses, with no quotes. The word you print does need quotes.",
        "dog.walk(2)\ndog.turn(____)\ndog.____(3)\nprint(\"____\")",
      ],
      recap: ["Every block you've used is one line of Python.", "The pattern is <code>dog.action(detail)</code>.", "Words need quotes. Numbers don't.", "When there's an error, go to the line it names."],
      extra: "Make Boolean celebrate when it arrives: change the light, bark, and spin all the way around with <code>dog.turn(360)</code>.",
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
      brief: `<p>Time to type a loop yourself. The starter code is the Python your <b>repeat</b> block made in Square patrol, but it only repeats once.</p>
${head("Learn: a loop in Python")}
${ex(`for count in range(3):\n    dog.led("red")\n    time.sleep(0.5)\n    dog.led("blue")\n    time.sleep(0.5)\nprint("Show's over")`)}
${parts([["for", "“repeat”"], ["count", "a variable that counts the turns: 0, 1, 2. You can ignore it for now"], ["range(3)", "how many times"], [":", "“here's what to repeat”. It's easy to forget!"], ["4 spaces", "these lines are <b>inside</b> the loop, like blocks inside the repeat block"]])}
<p>The <code>print</code> line has no spaces in front, so it's <b>outside</b> the loop and runs once, at the end. The Tab key types 4 spaces for you.</p>
${head("Your challenge")}
<p>Finish the square patrol in Python, and <b>bark at every corner</b>. Think about what needs to be inside the loop, and how many times it should repeat.</p>`,
      objectives: [
        { text: "Visit checkpoints A, B and C", test: visited("A", "B", "C") },
        { text: "Finish back where you started", test: backHome },
        { text: "Bark at every corner (4 barks)", test: (r) => count(r, "bark") >= 4 },
        { text: "Use a <code>for</code> loop", test: has(/\bfor\s+\w+\s+in\s+range\(/) },
      ],
      hints: [
        "What happens at each corner? Boolean walks a side, then does two more things before the next one.",
        "Add the turn and the bark under dog.walk(1.5). Start each with the same 4 spaces, so they're inside the loop. Then change the number in range.",
        "for count in range(____):\n    dog.walk(1.5)\n    dog.turn(____)\n    dog.____()",
      ],
      recap: ["<code>range(4)</code> means four times.", "The colon starts the loop.", "The 4 spaces show what's inside it."],
      extra: "You're ready for <a href=\"./\">DogCode</a>, where every challenge is typed in Python. Start with Challenge 2: you already know most of Challenge 1.",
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
    { title: "Welcome to DogCodeBlocks", body: `<p>Meet <b>Boolean</b>, a robot dog. You'll tell Boolean what to do by snapping blocks together, and later by typing Python.</p><p>You don't need to know anything yet. Here's what you'll use. It takes about a minute.</p>` },
    { target: "#panel-mission", title: "Your instructions", body: "Read this side first. It teaches you what you need, then tells you what to do. Stuck? There are <b>hints</b> at the bottom." },
    { target: ".blocklyToolboxDiv", title: "Block menus", body: "All your blocks are in these menus. Click one, like <b>Actions</b>, and its blocks slide up. Some menus have more blocks than fit, so <b>scroll sideways</b> to see them all." },
    { target: "#blockly", title: "Build here", body: "Drag blocks into this space and snap them together. Drag a block to the <b>trash can</b> to delete it. Your blocks save by themselves in this browser." },
    { target: "#editor", title: "Type here", body: "In this challenge you type Python instead of using blocks. Your code saves by itself in this browser." },
    { target: "#py-pane", title: "Your blocks in Python", body: "Your blocks write real Python code. You can just watch it for now. You'll be typing it yourself by Challenge 7." },
    { target: ".run-controls", title: "Run it", body: "<b>Run</b> makes Boolean follow your program. <b>Stop</b> ends it early, and <b>Reset</b> puts Boolean back at the start." },
    { target: ".viewport", title: "Watch Boolean", body: "<b>Drag</b> to look around and <b>scroll</b> to zoom. The ring on Boolean's back is the <b>power button</b>: red means off, and green means on." },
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
