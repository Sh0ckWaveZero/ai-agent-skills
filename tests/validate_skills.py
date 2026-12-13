"""Validate skill metadata, code fences, local resources, and README inventory.

Run from any directory: python3 tests/validate_skills.py
This checks document structure, not agent behavior or external integrations.
"""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
skills = sorted((ROOT / "skills").glob("*/*/SKILL.md"))
errors = []
inventory = {}
if not skills:
    raise SystemExit("No skills found")
for skill in skills:
    text = skill.read_text()
    frontmatter = re.match(r"\A---\n(.*?)\n---\n", text, re.S)
    if not frontmatter:
        errors.append(f"{skill}: missing frontmatter")
        continue
    fields = dict(re.findall(r"^([a-z-]+): (.+)$", frontmatter[1], re.M))
    name = fields.get("name")
    if name != skill.parent.name or name in inventory:
        errors.append(f"{skill}: mismatched or duplicate name")
    mode = "user" if fields.get("disable-model-invocation") == "true" else "model"
    inventory[skill.parent.name] = (skill.parent.relative_to(ROOT).as_posix(), mode)
    if not fields.get("description"):
        errors.append(f"{skill}: missing description")
    if fields.get("disable-model-invocation", "false") not in {"true", "false"}:
        errors.append(f"{skill}: invalid invocation setting")
    for target in re.findall(r"\]\(([^)]+)\)", text):
        if "://" not in target and not target.startswith("#"):
            resolved = (skill.parent / target.split("#")[0]).resolve()
            if not resolved.exists() or not resolved.is_relative_to(skill.parent.resolve()):
                errors.append(f"{skill}: missing or nonportable resource {target}")

readmes = [ROOT / "README.md", ROOT / "README.th.md"]
for document in [*readmes, *ROOT.glob("skills/**/*.md"), *ROOT.glob("tests/*.md")]:
    text = document.read_text()
    if sum(line.lstrip().startswith("```") for line in text.splitlines()) % 2:
        errors.append(f"{document}: unbalanced code fences")
    for target in re.findall(r"\]\(([^)]+)\)", text):
        if "://" not in target and not target.startswith("#"):
            if not (document.parent / target.split("#")[0]).exists():
                errors.append(f"{document}: missing link {target}")

for readme_path in readmes:
    readme = readme_path.read_text()
    rows = re.findall(r"^\|\s*\[`([^`]+)`\]\((skills/[^)]+)\)\s*\|\s*([^|]+)\|", readme, re.M)
    seen = set()
    for name, path, mode in rows:
        if name in seen or inventory.get(name) != (path.rstrip("/"), mode.strip()):
            errors.append(f"{readme_path.name}: duplicate or incorrect skill entry for {name}")
        seen.add(name)
    for name in sorted(inventory.keys() - seen):
        errors.append(f"{readme_path.name} missing {name}")
if errors:
    raise SystemExit("\n".join(errors))
print(f"PASS: {len(skills)} skills; metadata, fences, local resources, README inventory")
