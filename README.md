# DogCode

Learn Python step by step by coding a robotic dog. Students write real Python in a browser-based coding environment and watch a four-legged robot dog carry out their program in a 3D simulator.

## What's in it

- **Coding environment:** Monaco editor (the editor from VS Code) with Python highlighting and autocomplete for the dog's commands, a console with simulated timestamps, red underlines on the line that caused an error, and Run / Stop / Reset with playback speed.
- **Boolean's hardware:** a power button (Challenge 1 starts switched off; click the button on Boolean's back to switch it on or off at any time), a lidar, camera lenses, a five-light battery gauge, speaker grilles and color lights, all on the 3D model. Click any part, or its name under *Explore Boolean's parts* in Challenge 1, to see what it does and its Python command. Reading the lidar shows a red beam; using the camera shows its field of view.
- **3D simulator:** Babylon.js scenes (robotics lab, obstacle course, warehouse) and an original robot dog model with jointed legs that trot, turn, sit and stand. Follow, overview and top cameras, plus live telemetry.
- **10 challenges** for grades 6–12, each a self-paced lesson (see below):
  1. Meet Boolean: your first lines of Python, one guided step at a time
  2. Status report: commands that answer, and variables
  3. Drive to the dock: arguments and units
  4. Navigate the lab: turning in degrees
  5. Security patrol: `for` loops
  6. Lidar safety stop: `if` / `else` and sensors
  7. Precision approach: `while` loops
  8. Find the ball: `while not`, and using the camera's answers
  9. Loading bay run: functions and parameters
  10. Delivery route: lists and tuples
- **How a lesson works:** each challenge teaches first (*Learn*: explained examples that students can run without changing their own code), then sets the job (*Your challenge*), gives three hints that go from a nudge to the idea to partly finished code, and ends with a recap and an optional extra. No example is the answer.
- **Meet Boolean:** Challenge 1 is for students who have never coded. It teaches eight small steps in order, each with what to do and why it worked, including breaking the code on purpose to meet a first error message. A 5-step tour opens on a student's first visit; the **Tour** button replays it.
- **Confidence boosters:**
  - *Error coach:* a plain-English "How to fix it" note beside each Python error (missing colons, indentation, typos with "Did you mean…?", joining text and numbers, collisions, endless loops).
  - *Insert buttons* in the Reference drop each example into the editor with the right indentation.
  - *Predict, then run:* one quick question about the starter code before a challenge's first run, with feedback afterwards.
  - *Badges* for each challenge, and a printable certificate (`certificate.html`) after all ten.
  - *Restore starter* puts a challenge's starter code back.
- **Sandbox** scene with no objectives.
- **Reference** panel with every command for Boolean and a Python basics section, with search.
- **Open / Save .py** so students can hand in work.
- **Teacher key** (`answers.html`): objectives, model solutions, hints, takeaways and extras for every challenge, printable. It isn't linked from the student page; share the address with teachers directly.

Progress and code are saved in the student's browser.

## DogCodeBlocks

`blocks.html` is a block-based version for students who are new to coding (grades 6–8). They build programs from Blockly blocks, see the Python each block makes, and then type Python themselves. It uses the same simulator, console, objectives and badges as DogCode.

- **8 challenges:** six built with blocks, then two typed in Python, each a self-paced lesson in the same shape as DogCode's (Learn, Your challenge, three hints, recap, extra):
  1. Wake up, Boolean: your first program, one guided step at a time
  2. Charge up: numbers in blocks
  3. Turn the corner: turning left and right
  4. Square patrol: repeat loops
  5. Safety stop: if / else with the lidar
  6. Walk until close: repeat until
  7. Python: your first lines (the Turn the corner route, typed)
  8. Python: patrol with barks (a `for` loop, typed)
- **Block examples:** lessons show pictures of blocks that students can run without changing their own, with a *See it in Python* view of each.
- **Walkthrough:** a short tour of the page opens on a student's first visit. The **Tour** button replays it.
- **Block menus along the bottom** open upward, so students can see their code while they pick a block.
- **Live Python panel** below the blocks, with line numbers that match error messages. The line that caused an error is highlighted.
- **Open in Python** copies the blocks' Python into DogCode's Free play and opens DogCode. Students who already have their own code in Free play are asked before it is replaced.
- **Save .py** downloads the Python the blocks make.
- **Teacher key** (`blocks-answers.html`): objectives, each solution as blocks and as Python, hints, takeaways and extras. Not linked from the student page.
- **Certificate:** `certificate.html?blocks` after all eight challenges.

DogCode and DogCodeBlocks link to each other in the top bar. Blocks progress is saved separately (`dogblocks1:` in localStorage). Challenges are in `blocks-missions.js`; the blocks, their Python and the block editor are in `blocks.js`. Blockly 11.2.1 loads from unpkg. Add `?selftest` to `blocks.html` to check every challenge's solution and starter.

## The dog's commands

| Command | What it does |
|---|---|
| `dog.walk(meters)` | Walk forward (negative walks backward). Stops with an error on a collision. |
| `dog.turn(degrees)` | Turn on the spot; positive is left, negative is right. |
| `dog.stand()` / `dog.sit()` | Change pose. The dog must be standing to move. |
| `dog.bark()` | Bark on the speaker. |
| `dog.led(color)` | Head light: off, red, green, blue, yellow, white or purple. |
| `dog.distance()` | Lidar: meters to the nearest obstacle ahead (max 5.0). |
| `dog.camera.sees(name)` | `True` if an object of that kind is in view. |
| `dog.camera.angle(name)` | Degrees to turn to face it, or `None`. |
| `dog.camera.range(name)` | Metres to it, or `None`. |
| `dog.imu.heading()` | Degrees turned since the start, 0–359. |
| `dog.position()` | `(x, y)` in meters. |
| `dog.battery()` | Battery percent (walking uses 2% per meter). |
| `dog.charge()` | Charge to 100% while standing on a charging dock. |
| `time.sleep(seconds)` | Wait, in simulated time. |

## How it works

- `site/` is a static site with no build step. Libraries load from CDNs at pinned versions: Babylon.js 7.31.0, Monaco 0.45.0, Pyodide 0.26.4.
- `worker.js` runs the student's Python in Pyodide together with a 2D kinematic simulation (collisions, lidar ray casts, camera field of view). It returns a timeline of poses and events. A run that takes longer than 15 seconds of real time is stopped.
- `sim3d.js` builds the scene and robot and replays the timeline, animating a trotting gait with two-link leg inverse kinematics.
- `missions.js` holds the scenes, challenges, objective checks and command reference. `app.js` is the coding environment.

## Run locally

Serve the `site` folder with any static file server, for example:

```bash
python3 -m http.server 8000 --directory site
```

Then open http://localhost:8000. Add `?selftest` to the URL to check that every challenge's solution passes and no starter code does.

## Deploy

Netlify publishes the `site/` folder (see `netlify.toml`).
