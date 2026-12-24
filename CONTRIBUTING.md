# Contributing

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the file layout, how a
chart and machine flow through the modules, and the naming conventions.

## Setup

```sh
bun install
bun run prepare      # installs the git hooks (lefthook)
```

[gitleaks](https://github.com/gitleaks/gitleaks) runs from the image
`.github/gitleaks/Dockerfile` pins, so Docker has to be running. It scans
the staged changes on every commit and the whole history on every push, and CI
scans the whole history again on every pull request.

## Overrides and the TypeDoc patch

`package.json` forces `minimatch`, `qs` and `katex` past what TypeDoc, Stryker
and markdownlint declare, so `bun audit` stays clean. Each is a pinned
`devDependency` that `overrides` points at with `$name`.

`test/overrides.test.ts` fails once an override stops earning its place: when
every installed package asks for a range that already accepts the pinned version.
That comes with the Dependabot bump that makes the override removable, so there's
no ticket to remember. When it fails, delete the override and its `devDependency`,
then run `bun audit`. `katex` is the exception and the test skips it:
`micromark-extension-math`, which markdownlint reaches, asks for `^0.16.0`, and
its maintainers [won't prioritise a change](https://github.com/micromark/micromark-extension-math/issues/16).

The `minimatch` override is a major TypeDoc doesn't ask for, so `patches/` carries
the matching TypeDoc fix. A TypeDoc bump drops the patch: keep
`test/typedoc-glob.test.ts` green, or carry the patch forward. Once TypeDoc
ships the fix itself ([TypeDoc pull request 3151](https://github.com/TypeStrong/typedoc/pull/3151)),
drop the patch, that test and the override together.

## Workflow

- The failing test comes first, then the least code that makes it pass, then
  the refactor.
- **Unit tests only, deliberately.** Every exported function is pure —
  strings and parsed values in, values or a thrown error out, no file I/O,
  no network, no other layer that could fail independently. There's nothing
  here an integration or end-to-end test would catch that a unit test
  doesn't already, so `test/*.test.ts` is the whole runtime suite.
  `test-d/*.test-d.ts` is a second, narrower kind: [tsd](https://github.com/tsdjs/tsd)
  assertions on the primary exports' TSDoc `@example` usage, proving a
  signature change breaking a documented example is caught by the compiler
  — see `lint:types-d` below.
- One logical change per commit. Commits follow
  [Conventional Commits](https://www.conventionalcommits.org/), linted by
  commitlint on every commit and, again, on the pull request title (a squash
  merge makes that title the commit that lands on `main`, and
  [release-please](https://github.com/googleapis/release-please) reads it to
  decide the next version — `feat:` a minor, `fix:` a patch, a
  `BREAKING CHANGE:` footer a major, and a pull request of only
  `docs:`/`chore:` releases nothing).
- `bun run check` before you push. The pre-push hook runs all of it except
  `lint:schema`, plus a gitleaks scan of the whole history. A stale generated
  schema gets through the hook, and CI also runs jobs that neither one does,
  such as Semgrep, LTeX and mutation testing.
- Work lands through a pull request. Nothing is pushed directly to `main`.
- Releases are cut by a release pull request that release-please keeps open.
  It merges itself once green, and `release.yml` then tags it and publishes to
  npm. Don't edit the version or `CHANGELOG.md` by hand.
- Dependabot pull requests merge themselves once green.
  `dependabot-auto-merge.yml` arms that with the `RELEASE_TOKEN` Actions
  secret, which its `pull_request_target` trigger can read. If the secret is
  empty or expired, the `auto-merge` job fails and nothing merges.
- To force a version when nothing releasable has landed, put a
  `Release-As: x.y.z` footer on a commit that changes a file. release-please
  skips a commit here if it's empty or only touches the `exclude-paths` in
  `release-please-config.json`.

## Commands

- `bun run check` — lint, the schema check, type checks and tests, in one
  command
- `bun test test/rows.test.ts` — one file, when iterating
- `bun run build` — emit `dist/` via [tsdown](https://tsdown.dev)
- `bun run docs` — build the [TypeDoc](https://typedoc.org) site into
  `docs-site/` (gitignored; deployed by the `pages` job in
  `.github/workflows/ci.yml` on push to `main`, not part of `bun run check`)
- `bun run schema` — regenerate `schema/config.schema.json` from the
  `Config` type; `lint:schema` (part of `check`) fails if this would produce
  a diff, so run it after touching `Config`'s shape and commit the result
- `bun run lint:types-d` — build, then check `test-d/*.test-d.ts` against
  `dist/`'s emitted types with [tsd](https://github.com/tsdjs/tsd). tsd
  reads a package's top-level `types`/`main` field to find its own test
  file (`<name>.test-d.ts`) or fall back to a `test-d/` directory, but its
  `.d.ts`-suffix assumption doesn't match this package's `.d.mts` output —
  confirmed it silently type-checks the typings file against itself and
  reports success either way if you drop `--files`, so don't
- `bun run lint:fix` — Biome, writing its own fixes
- `bun run lint:prose:advice` — the full Vale read, including style advice
  the error-level `lint:prose` doesn't fail on
- Grammar/spelling (LTeX) only runs in CI and over LSP in the editor — see
  `rules/markdown.md` in `dotfiles` for why it's not in a hook here

## Pull requests

- [ ] `bun run check` passes locally
- [ ] The README is still true
- [ ] Every exported function/type keeps its TSDoc comment
- [ ] The commits (and the pull request title) read as Conventional Commits

## Dead code

[Knip](https://knip.dev) runs twice. `bun run knip` fails on an unused file,
export or dependency, in the pre-push hook and in CI. `bun run knip:production`
leaves the tests out, so it also lists code that only a test reaches. It runs
in CI only and never fails on a finding. Read a finding before you delete
anything: an export a test imports may still be used inside its own file.
