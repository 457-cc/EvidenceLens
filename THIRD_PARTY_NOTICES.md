# Third-party materials

## Demo paper

`examples/sources/lost-in-the-middle_2307.03172.pdf`

- Title: *Lost in the Middle: How Language Models Use Long Contexts*
- Authors: Nelson F. Liu, Kevin Lin, John Hewitt, Ashwin Paranjape, Michele Bevilacqua, Fabio Petroni, Percy Liang
- Identifier: arXiv:2307.03172v3 [cs.CL], 20 Nov 2023
- Source: https://arxiv.org/abs/2307.03172
- License: arXiv.org perpetual non-exclusive distribution license (see arXiv record)

The paper is included only as an unmodified local demo/benchmark corpus. Copyright remains with its authors; it is not covered by EvidenceLens' MIT license. If you republish this repository, check arXiv's terms or replace it with a download step (`https://arxiv.org/pdf/2307.03172`).

## Python dependency

`pypdf` is used for local PDF text extraction and is licensed separately under its BSD license. It is declared in `requirements.txt` / `pyproject.toml`, not vendored.

## Original materials

The plugin icon, code, Chinese synthetic learning-note demo, and project documents were created for this work. The Chinese demo is explicitly synthetic and must not be cited as an external research source.

## research-writing-skill (v0.6 integration)

- Project: **alfonso0512/research-writing-skill** — AI Research Writing Skill / 科研论文写作助手
- Source: https://github.com/alfonso0512/research-writing-skill
- Pinned commit: `71ccc6a126547304bbb0af122e58becc4cda2a9c`
- Upstream version: 3.0.0
- License: **MIT** (copyright 2026 research-writing-skill contributors; full license retained at `skills/research-writing/LICENSE`)
- Included: `skills/research-writing/SKILL.md`, `README.md`, `LICENSE`, `CHANGELOG.md`, `references/prompts/*.md` (30 templates), `scripts/*.py` — copied without modification from the pinned commit (repository `.git`, promotional QR code assets and deployment docs from the upstream repository were not copied).
- EvidenceLens additions: `writing_assist.js` metadata/adapter, variable rendering, DSH model execution, research-integrity guardrail and tool registration. These adapters are original EvidenceLens code, not upstream code.
- Upstream README notes inspiration from awesome-ai-research-writing; see upstream notices for details. EvidenceLens is not affiliated with or endorsed by the upstream author.
