// Scenes, challenges and the API reference. Coordinates are metres from the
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
  const printed = (re) => (r) => re.test(r.stdout);
  const noCrash = (r) => !r.error;
  const noBump = (r) => !r.events.some((e) => e.kind === "bump");
  const visited = (...names) => (r) => names.every((n) => r.visited.includes(n));
  const count = (r, kind) => r.events.filter((e) => e.kind === kind).length;

  const MISSIONS = [
    {
      id: "meet", title: "Meet Boolean", scene: "lab", concept: "the platform, print() and commands",
      start: { x: 1.5, y: 3, h: 0, pose: "sit", power: "off" },
      tour: true,
      objects: [{ kind: "ball", x: 4.5, y: 2.2, r: 0.1 }],
      brief: `<p>This is <b>Boolean</b>, your robot dog. Boolean is sitting in the robotics lab, <b>switched off</b>. Find the glowing red power button on its back and click it to start Boolean up. Click it again whenever you want to switch Boolean off.</p>
<div class="spec">
  <h3>Boolean: spec sheet</h3>
  <p class="muted">Click a part on Boolean in the 3D view, or a name below, to see what it does.</p>
  <dl>
    <dt><button data-inspect="power">Power button</button></dt><dd>On Boolean's back. Click it to switch Boolean on or off. Red ring: off. Green ring: on.</dd>
    <dt><button data-inspect="legs">Legs</button></dt><dd>Walks up to 0.6 m/s, turns 120°/s, sits and stands</dd>
    <dt><button data-inspect="lidar">Lidar</button></dt><dd>Measures the distance to obstacles straight ahead: <code>dog.distance()</code></dd>
    <dt><button data-inspect="camera">Camera</button></dt><dd>Recognises objects like balls and cones: <code>dog.camera</code></dd>
    <dt><button data-inspect="body">IMU</button></dt><dd>Inside the body. Knows how far Boolean has turned: <code>dog.imu.heading()</code></dd>
    <dt><button data-inspect="battery">Battery</button></dt><dd>Five gauge lights on the back, 20% each: <code>dog.battery()</code></dd>
    <dt><button data-inspect="led">Head light</button></dt><dd>Colour lights on the face and sides: <code>dog.led()</code></dd>
    <dt><button data-inspect="speaker">Speaker</button></dt><dd>Grilles on each side: <code>dog.bark()</code></dd>
  </dl>
</div>
<p>In your code, Boolean is called <code>dog</code>. Every command starts with <code>dog.</code>, for example <code>dog.stand()</code>. Python runs your lines in order, from top to bottom.</p>
<p>New here? Press <b>Take the tour</b> first: it shows you where everything is.</p>`,
      objectives: [
        { text: "Take the platform tour", ui: ["tour"] },
        { text: "Switch Boolean on with the <b>power button</b> on its back", ui: ["power"] },
        { text: "Inspect three of Boolean's parts: click them in the 3D view or in the spec sheet", uiSome: { keys: ["inspect-power", "inspect-legs", "inspect-lidar", "inspect-camera", "inspect-body", "inspect-battery", "inspect-led", "inspect-speaker"], n: 3 } },
        { text: "Look around: switch the camera to <b>Overview</b> and then <b>Top</b>", ui: ["cam-overview", "cam-top"] },
        { text: "Open the <b>Reference</b> tab and search for <code>battery</code>", ui: ["ref-battery"] },
        { text: 'Boot message: print <code>Boolean online</code>', test: printed(/boolean online/i) },
        { text: "Make Boolean stand up, turn the head light green, and bark", test: (r) => r.final.pose === "stand" && r.final.led === "green" && count(r, "bark") >= 1 },
        { text: "Print Boolean's battery level with <code>dog.battery()</code>", test: (r, code) => /print\([^\n]*dog\.battery\(\)/.test(code) && /\b100\b/.test(r.stdout) },
      ],
      hints: [
        "Text goes inside quotes: print(\"Boolean online\")",
        "Put each command on its own line: dog.stand(), then dog.led(\"green\"), then dog.bark().",
        "print(dog.battery()) prints the battery level. You can add a label: print(\"Battery:\", dog.battery())",
      ],
      starter: `# Challenge 1: Meet Boolean
# Lines starting with # are comments. Python skips them,
# so they're a good place for notes.

# First, switch Boolean on: click the glowing red power
# button on its back in the 3D view.

# Then press Run (or Ctrl/Cmd + Enter) to try this program:
print("Hello from DogCode")

# Your turn. Work through the objectives on the left:
#   1. Change the message above to: Boolean online
#   2. Make Boolean stand up:          dog.stand()
#   3. Turn the head light green:      dog.led("green")
#   4. Make Boolean bark:              dog.bark()
#   5. Print the battery level:        print(dog.battery())
`,
      solution: `print("Boolean online")\ndog.stand()\ndog.led("green")\ndog.bark()\nprint("Battery:", dog.battery())\n`,
    },
    {
      id: "status", title: "Status report", scene: "lab", concept: "variables and f-strings",
      brief: `<p>A <b>variable</b> stores a value under a name so you can use it later. Sensors return values you can store: <code>battery = dog.battery()</code>.</p>
<p>An <b>f-string</b> puts variables inside text: <code>print(f"Battery: {battery}%")</code>.</p>`,
      objectives: [
        { text: "Store the robot's name (text) in a variable called <code>name</code>", test: has(/^\s*name\s*=\s*["'][^"']+["']/m) },
        { text: "Store <code>dog.battery()</code> in a variable called <code>battery</code>", test: has(/^\s*battery\s*=\s*dog\.battery\(\)/m) },
        { text: "Print one status line that includes the name and the battery level", test: (r, code) => { const m = code.match(/^\s*name\s*=\s*["']([^"']+)["']/m); return !!m && r.stdout.split("\n").some((l) => l.includes(m[1]) && /100/.test(l)); } },
      ],
      hints: ["The name is already stored for you: name = \"Boolean\".", "Then battery = dog.battery() and print(f\"{name} battery: {battery}%\")."],
      starter: `name = "Boolean"\nprint(name)\n`,
      solution: `name = "Boolean"\nbattery = dog.battery()\nprint(f"{name} battery: {battery}%")\n`,
    },
    {
      id: "dock", title: "Drive to the dock", scene: "lab", concept: "arguments and units",
      start: { x: 1, y: 3, h: 0, battery: 18 },
      objects: [{ kind: "dock", x: 4, y: 3 }], zones: [{ name: "dock", label: "Dock", x: 4, y: 3, r: 0.25 }],
      brief: `<p>Boolean's battery is low: only one gauge light is on (18%). Get Boolean to the charging dock and top it up.</p>
<p><code>dog.walk(meters)</code> walks forward. The number in the brackets is an <b>argument</b>, measured in metres, and decimals like <code>1.5</code> are fine. The floor grid lines are 1 m apart (the faint ones are every 0.5 m).</p>
<p>Once Boolean is on the dock, <code>dog.charge()</code> charges it to 100%. Watch the battery gauge on its back.</p>`,
      objectives: [
        { text: "Stop on the charging dock", test: (r) => Math.hypot(r.final.x - 4, r.final.y - 3) <= 0.25 },
        { text: "Use a single <code>dog.walk()</code> command", test: (r, code) => (code.match(/dog\.walk\(/g) || []).length === 1 },
        { text: "Charge Boolean to 100% with <code>dog.charge()</code>", test: (r) => r.final.battery === 100 && r.events.some((e) => e.kind === "charge") },
      ],
      hints: ["Count the grid squares between Boolean and the dock.", "Boolean starts at x = 1 m and the dock is at x = 4 m. After walking, add dog.charge() on the next line."],
      starter: `dog.walk(1)\n`,
      solution: `dog.walk(3)\ndog.charge()\n`,
    },
    {
      id: "turns", title: "Navigate the lab", scene: "lab", concept: "turning in degrees",
      start: { x: 1, y: 1, h: 0 },
      zones: [{ name: "B", label: "Bay B", x: 3, y: 4, r: 0.3 }],
      brief: `<p><code>dog.turn(degrees)</code> turns on the spot. <b>Positive turns left</b> (counter-clockwise) and negative turns right: <code>dog.turn(90)</code> is a quarter turn left, <code>dog.turn(-90)</code> a quarter turn right.</p>`,
      objectives: [
        { text: "Reach Bay B", test: visited("B") },
        { text: "No collisions", test: noBump },
      ],
      hints: ["Walk 2 m east, turn left 90°, then walk north.", "dog.walk(2), dog.turn(90), dog.walk(3)"],
      starter: `dog.walk(2)\n`,
      solution: `dog.walk(2)\ndog.turn(90)\ndog.walk(3)\n`,
    },
    {
      id: "patrol", title: "Security patrol", scene: "lab", concept: "for loops",
      start: { x: 2, y: 1.5, h: 0 },
      zones: [{ name: "A", label: "A", x: 3.5, y: 1.5, r: 0.25 }, { name: "B", label: "B", x: 3.5, y: 3, r: 0.25 }, { name: "C", label: "C", x: 2, y: 3, r: 0.25 }],
      brief: `<p>A <b>for loop</b> repeats the indented lines underneath it:</p>
<pre>for i in range(4):
    dog.walk(1)</pre>
<p>Patrol routes repeat the same moves over and over, which is exactly what loops are for.</p>`,
      objectives: [
        { text: "Visit checkpoints A, B and C", test: visited("A", "B", "C") },
        { text: "Finish back where you started", test: (r) => Math.hypot(r.final.x - 2, r.final.y - 1.5) <= 0.25 },
        { text: "Use a <code>for</code> loop", test: has(/\bfor\s+\w+\s+in\s+range\(/) },
      ],
      hints: ["The patrol is a 1.5 m square.", "Inside a loop that runs 4 times: dog.walk(1.5) then dog.turn(90)."],
      starter: `for i in range(1):\n    dog.walk(1.5)\n`,
      solution: `for i in range(4):\n    dog.walk(1.5)\n    dog.turn(90)\n`,
    },
    {
      id: "lidar", title: "Lidar safety stop", scene: "course", concept: "if / else and sensors",
      start: { x: 1, y: 3, h: 0 },
      obstacles: [box("barrier", 6, 3, 0.2, 2.2, 0.6)],
      brief: `<p><code>dog.distance()</code> reads the <b>lidar</b>: the distance in metres to whatever is straight ahead.</p>
<p>An <b>if</b> statement lets the robot decide:</p>
<pre>if dog.distance() > 0.5:
    dog.walk(0.25)
else:
    dog.bark()</pre>
<p>Pretend you don't know how far away the barrier is: let the sensor decide.</p>
<p class="aside"><b>Name check:</b> <code>dog.distance() &gt; 0.5</code> is either <code>True</code> or <code>False</code>. A True/False value is called a <b>boolean</b>, which is where Boolean gets its name.</p>`,
      objectives: [
        { text: "Get within 0.5 m of the barrier", test: (r) => r.final.x >= 4.9 },
        { text: "Never touch the barrier", test: noBump },
        { text: "Bark when the way is blocked", test: (r) => count(r, "bark") >= 1 },
        { text: "Use <code>if</code> with <code>dog.distance()</code>", test: (r, code) => /\bif\b[^\n]*distance\(\)/.test(code) },
      ],
      hints: ["Put the if/else inside a for loop that repeats about 20 times.", "for i in range(20): then the if/else indented underneath."],
      starter: `print(dog.distance())\n`,
      solution: `for i in range(20):\n    if dog.distance() > 0.5:\n        dog.walk(0.25)\n    else:\n        dog.bark()\n`,
    },
    {
      id: "approach", title: "Precision approach", scene: "course", concept: "while loops",
      start: { x: 1, y: 3, h: 0 },
      obstacles: [box("crate", 8.2, 3, 0.6, 0.6, 0.6)],
      brief: `<p>A <b>while loop</b> keeps repeating <i>as long as</i> its condition is true, so you don't need to know how many steps it will take:</p>
<pre>while dog.distance() > 0.3:
    dog.walk(0.1)</pre>
<p>Code after the loop (not indented) runs once the loop finishes.</p>`,
      objectives: [
        { text: "Stop within 0.4 m of the crate", test: (r) => r.final.x >= 7.2 },
        { text: "Never touch the crate", test: noBump },
        { text: "Sit down when you arrive", test: (r) => r.final.pose === "sit" },
        { text: "Use a <code>while</code> loop", test: has(/\bwhile\b/) },
      ],
      hints: ["while dog.distance() > 0.3: with dog.walk(0.1) indented underneath.", "Put dog.sit() after the loop, not indented."],
      starter: `# walk until the crate is close\n`,
      solution: `while dog.distance() > 0.3:\n    dog.walk(0.1)\ndog.sit()\n`,
    },
    {
      id: "fetch", title: "Find the ball", scene: "warehouse", concept: "camera, conditions and return values",
      start: { x: 5, y: 3.5, h: 180 },
      objects: [{ kind: "ball", x: 8, y: 3.5, r: 0.1 }], zones: [{ name: "ball", label: "Ball", x: 8, y: 3.5, r: 0.45 }],
      brief: `<p>The <b>camera</b> recognises objects. <code>dog.camera.sees("ball")</code> is <code>True</code> when the ball is in view. Once it's visible:</p>
<ul><li><code>dog.camera.angle("ball")</code> gives how many degrees to turn to face it</li><li><code>dog.camera.range("ball")</code> gives the distance to it in metres</li></ul>
<p>The ball is somewhere in this aisle, and Boolean is facing the wrong way.</p>`,
      objectives: [
        { text: "Turn until the camera sees the ball", test: has(/camera\.sees\(\s*["']ball["']\s*\)/) },
        { text: "Walk up to the ball", test: visited("ball") },
        { text: "No collisions", test: noBump },
      ],
      hints: ["while not dog.camera.sees(\"ball\"): dog.turn(15)", "Then dog.turn(dog.camera.angle(\"ball\")) and dog.walk(dog.camera.range(\"ball\") - 0.3)."],
      starter: `print(dog.camera.sees("ball"))\n`,
      solution: `while not dog.camera.sees("ball"):\n    dog.turn(15)\ndog.turn(dog.camera.angle("ball"))\ndog.walk(dog.camera.range("ball") - 0.3)\n`,
    },
    {
      id: "loading", title: "Loading bay run", scene: "warehouse", concept: "functions",
      start: { x: 1, y: 3.5, h: 0 },
      zones: [{ name: "bay", label: "Loading bay", x: 11, y: 7, r: 0.4 }],
      brief: `<p>A <b>function</b> gives a name to a group of commands so you can reuse it. Parameters let you pass in values:</p>
<pre>def leg(meters, degrees):
    dog.walk(meters)
    dog.turn(degrees)</pre>
<p>Now <code>leg(2, 90)</code> walks 2 m then turns left 90°.</p>`,
      objectives: [
        { text: "Reach the loading bay", test: visited("bay") },
        { text: "No collisions", test: noBump },
        { text: "Define a function with <code>def</code> and call it at least twice", test: (r, code) => { const m = code.match(/def\s+(\w+)\s*\(/); return !!m && (code.match(new RegExp("\\b" + m[1] + "\\s*\\(", "g")) || []).length >= 3; } },
      ],
      hints: ["Route: 7 m east, turn left, 3.5 m north, turn right, 3 m east.", "leg(7, 90), leg(3.5, -90), leg(3, 0)"],
      starter: `def leg(meters, degrees):\n    # walk, then turn\n    pass\n\nleg(7, 90)\n`,
      solution: `def leg(meters, degrees):\n    dog.walk(meters)\n    dog.turn(degrees)\n\nleg(7, 90)\nleg(3.5, -90)\nleg(3, 0)\n`,
    },
    {
      id: "delivery", title: "Delivery route", scene: "warehouse", concept: "lists and tuples",
      start: { x: 1, y: 6.7, h: 0 },
      zones: [{ name: "P1", label: "P1", x: 4, y: 6.7, r: 0.3 }, { name: "P2", label: "P2", x: 8, y: 6.7, r: 0.3 }, { name: "P3", label: "P3", x: 8, y: 3.5, r: 0.3 }],
      brief: `<p>A <b>list</b> stores several values in order. Each item here is a <b>tuple</b> of two numbers: how far to walk, then how far to turn.</p>
<pre>route = [(3, 0), (4, -90)]
for meters, degrees in route:
    dog.walk(meters)
    dog.turn(degrees)</pre>
<p>Change the route by editing data instead of rewriting code.</p>`,
      objectives: [
        { text: "Visit P1, then P2, then P3", test: (r) => r.visited.filter((n) => /^P\d$/.test(n)).join() === "P1,P2,P3" },
        { text: "No collisions", test: noBump },
        { text: "Store the route in a list and loop through it", test: (r, code) => /=\s*\[/.test(code) && /\bfor\b/.test(code) },
      ],
      hints: ["P1 is 3 m ahead, P2 is 4 m further, then P3 is 3.2 m to the right.", "route = [(3, 0), (4, -90), (3.2, 0)]"],
      starter: `route = [(3, 0)]\n`,
      solution: `route = [(3, 0), (4, -90), (3.2, 0)]\nfor meters, degrees in route:\n    dog.walk(meters)\n    dog.turn(degrees)\n`,
    },
  ];

  // Badge earned for each challenge, and a quick "predict, then run" question about its starter code.
  // predict.answer is the index of the correct option.
  const EXTRAS = {
    meet: { badge: "Boot Up", predict: { q: "What will happen when you run the starter program?", options: ["The console shows: Hello from DogCode", "Boolean stands up and walks forward", "Boolean barks"], answer: 0, explain: "print() only writes text to the console. To move Boolean you need commands that start with dog." } },
    status: { badge: "Variables", predict: { q: "What will the console show?", options: ["name", "Boolean", "An error"], answer: 1, explain: "name is a variable, so print() shows the value stored in it, not the word name." } },
    dock: { badge: "Units", predict: { q: "Where will Boolean stop?", options: ["Exactly on the dock", "1 metre forward, short of the dock", "It won't move"], answer: 1, explain: "dog.walk(1) walks exactly 1 metre. The dock is 3 metres away, so the argument needs to be 3." } },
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
    { sig: "dog.walk(meters)", doc: "Walk forward this many metres. Negative numbers walk backward (at half speed). Stops with an error if it bumps into something.", ex: "dog.walk(1.5)" },
    { sig: "dog.turn(degrees)", doc: "Turn on the spot. Positive turns left (counter-clockwise), negative turns right.", ex: "dog.turn(-90)" },
    { sig: "dog.stand()", doc: "Stand up. Boolean must be standing to walk or turn.", ex: "dog.stand()" },
    { sig: "dog.sit()", doc: "Sit down.", ex: "dog.sit()" },
    { sig: "dog.bark()", doc: "Play a bark on the speaker.", ex: "dog.bark()" },
    { sig: "dog.led(color)", doc: 'Set the head light: "off", "red", "green", "blue", "yellow", "white" or "purple".', ex: 'dog.led("blue")' },
    { sig: "dog.distance()", doc: "Lidar reading: metres to the nearest obstacle straight ahead, up to 5.0.", ex: "d = dog.distance()" },
    { sig: "dog.camera.sees(name)", doc: 'True if the camera can see an object of that kind: "ball", "cone", "crate", "barrel", "shelf", "bench" or "barrier".', ex: 'dog.camera.sees("ball")' },
    { sig: "dog.camera.angle(name)", doc: "Degrees to turn to face the nearest visible object of that kind (positive is left), or None if it isn't visible.", ex: 'dog.turn(dog.camera.angle("ball"))' },
    { sig: "dog.camera.range(name)", doc: "Distance in metres to the nearest visible object of that kind, or None.", ex: 'dog.camera.range("ball")' },
    { sig: "dog.imu.heading()", doc: "Degrees turned since the start of the program, 0 to 359. Turning left increases it.", ex: "print(dog.imu.heading())" },
    { sig: "dog.position()", doc: "Current (x, y) position in metres, measured from the scene's corner.", ex: "x, y = dog.position()" },
    { sig: "dog.battery()", doc: "Battery level in percent. Walking uses 2% per metre. The five gauge lights on Boolean's back show it too.", ex: "print(dog.battery())" },
    { sig: "dog.charge()", doc: "Charge the battery to 100%. Only works while Boolean is standing on a charging dock.", ex: "dog.charge()" },
    { sig: "time.sleep(seconds)", doc: "Wait. Time is simulated, so waiting doesn't slow your computer.", ex: "time.sleep(1)" },
  ];

  window.DOGCODE = { SCENES, MISSIONS, SANDBOX, API, sceneFor };
})();
