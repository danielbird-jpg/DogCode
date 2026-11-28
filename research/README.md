# Research scripts

Two small helpers for reading minified JavaScript and unpacking Brython bundles. They aren't part of the DogCode site.

## `ctx.py`: show matches in context

Prints each regex match in a large minified file with surrounding characters, so you can read the code around it.

```bash
python3 -I ctx.py <file> <regex> <chars-of-context> <max-matches>
python3 -I ctx.py main.chunk.js 'navigator\.usb' 250 2
```

## `unvfs.py`: unpack a Brython bundle

Brython can ship Python modules as a JavaScript file containing `var scripts = {...}`. This writes each module back out as a `.py` file.

```bash
python3 -I unvfs.py <bundle.brython.js> <output-dir>
```
