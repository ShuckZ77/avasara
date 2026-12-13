# Task files

One file per build step. Give your agent exactly one, with this prompt:

```
Read AGENTS.md, docs/progress.md and docs/tasks/day-NN.md.
Reply with a plan of 5 lines or fewer, then wait for my OK.
```

Every task file has the same parts: **Goal, Read, Files, Rules, Tests, Done when, You check.**
If the agent hits its limit mid-task, it writes the Handoff block in `docs/progress.md` first; the next agent (any platform) starts from there.

Template for new task files (phases P1 to P10):

```markdown
# <id>: <title>
**Goal:** one sentence a user would notice.
**Read:** the module docs this touches.
**Files:** paths to create or change.
**Rules:** anything beyond AGENTS.md.
**Tests:** unit cases to add.
**Done when:** checkable outcomes.
**You check:** 2 to 4 manual clicks.
```
