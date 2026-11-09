# Repository agent instructions

## Tooling

- This repository's tool versions and development tasks are managed by `mise`.
- Run named project tasks from the repository root with `mise run <task>`. Use
  `mise tasks` to see the available tasks.
- When invoking a managed tool directly, run it through `mise exec --` instead
  of relying on a globally installed executable. For example:
  `mise exec -- pnpm --dir frontend test` and `mise exec -- uv run pytest`.
- If a configured tool is not installed, run `mise install`. Do not install a
  global replacement or substitute `npm` or `yarn` for the pinned `pnpm`.
- Prefer the tasks already defined in `mise.toml`, such as
  `mise run frontend-test`, `mise run frontend-build`, and `mise run pytest`.


## Repository exploration

* Search before reading.
* Prefer `rg` for text search and file discovery.
* Use `ast-grep` for structural/code-pattern searches.
* Read only the relevant portions of large files.
* Refine broad searches instead of dumping large outputs into context.
