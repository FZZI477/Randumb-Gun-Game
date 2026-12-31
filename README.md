# Randumb Gun Game

Type any weapon, up to 20 words, and Claude invents it: name, stats, special move, sound and its own drawing. Then use it on waves of angry fairground prizes. There is no limit on how many weapons you build.

- `index.html`, `style.css`: the page
- `weapons.js`: the AI prompt, checks on the answer, weapon drawing, starter weapons
- `game.js`: arena, enemies, rack, input

The AI runs through claude.ai's artifact `sample` capability, so weapons are built by Claude only when the game is published there. Opened as a local file, it offers a simple non-AI "parts bin" generator instead.

Weapons are saved in the browser's local storage.
