# 3D model workspace (Sculta + Three.js)

When asked to make or change a 3D model from a description:

1. Write or edit the source in `models/<name>.sculta` (kebab-case or snake_case name). Units are metres, Z is up, the front faces -Y. Use the `sculta` skill (`.claude/skills/sculta/SKILL.md`) for the language.
2. Iterate with the `sculta` MCP server (`eval` with `strict: true`, `out: ["output/<name>.png"]`, `scene: true`), or with `npm run build -- <name>`.
3. A model is done when every part reports `WT=ok NM=0` and the PNG preview has been looked at. Never use `--no-strict`.
4. Export with `npm run build -- <name>`. This writes `output/<name>.glb`, `output/<name>.png` and `output/<name>-iso.png`, and updates `output/models.json`.
5. Keep parts as separate named parts with their own `mat(...)`. Prefix helper meshes with `_`. Don't boolean-merge parts just to export them together, because `--scene` already exports every part.
6. Preview with `npm run serve`, then open http://localhost:5173/viewer/?model=<name>.
