# Randumb Gun Game V1.0

Type any weapon, up to 20 words, and Claude invents it: name, stats, special move, sound and its own drawing. Then use it on waves of angry fairground prizes. There is no limit on how many weapons you build.

- `index.html`, `style.css`: the page
- `weapons.js`: the AI prompt, checks on the answer, weapon drawing, starter weapons
- `game.js`: arena, enemies, rack, input

The AI runs through claude.ai's artifact `sample` capability, so weapons are built by Claude only when the game is published there. Opened as a local file, it offers a simple non-AI "parts bin" generator instead.

## Categories

| Category | Reload | Movement |
|---|---|---|
| Pistol | Fast | Normal |
| Autofire | Normal | Normal |
| Heavy | Slow | Normal |
| Sniper | Normal | Slow |
| Minigun | None: one-time bullets per run | Slow |
| RPG | Very slow | Normal |
| Staff | Slow to very fast | Normal to very fast |
| Gauntlet | Normal | Very fast |
| Bomb | Slow | Normal |
| Nuke | Very slow | Very slow |
| Melee | Never: endless ammo | Very fast |

Rarity runs D, C, B, A, S, SS, Z and reflects how niche and creative the idea is, not its power. The rules are in `CATS` and `RARITY_RULES` in `weapons.js`.

Weapons are saved in the browser's local storage.
