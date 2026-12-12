# Authoring a scenario

One YAML file per scenario, named after its `id` (for example `s02-some-title.yaml`).
The schema is `src/engine/scenario-schema.ts`; read its comments for every field.
After editing, run:

```bash
npm run scenarios:check
```

It prints each file as `ok` or `FAIL` with the exact path of every problem. No code changes are needed to add a scenario.

## Rules (data policy)

- Retell a real incident from 2025 or 2026, from published reporting. Cite it in `ground_truth.sources` and in each real inject's `source.url`.
- Rename the victim organisation. Its people, alerts and emails are simulated: mark those injects `provenance: simulated`.
- Ground truth is what the reporting concluded. If it named no actor, the actor is "Unattributed". Never invent an attribution.
- Defang every IOC (`hxxps://`, `[.]`, `[@]`). The validator rejects any live `http(s)://` in inject content.
- Simulated infrastructure (the victim's own logs) uses `.example` domains and the documentation IP ranges 192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24.

## Writing good key judgments

- Mix true and false statements so the list doesn't give the answer away.
- `outcome` is what happened; `target_probability` is what a strong analyst should say from the injects alone. Explain the gap in `rationale`.
- Separate the steps people blur: received the lure, clicked, credential captured, attacker gained access, data left.

## Red herrings

Each needs a `lesson` and, ideally, a deterministic `fell_for_if` rule:
a key-judgment threshold (`{ judgment: kj5, above: 0.4 }`) or phrases that show the player repeated the misleading claim (`{ draft_mentions: [...] }`).
