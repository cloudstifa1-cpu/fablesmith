# Fablesmith (writer app) — rules and map for Claude

Read this first in any new chat. Update "Done" and "Next" at the end of every work session.
Raven works from an Android phone (2 GB RAM, Android 12) by voice and doesn't write code. Claude writes, tests, pushes.

## What it is
Fablesmith (writer app): Word/Google Docs-like writing app with a word-linking vault, screenplay and scenes; Android APK, web, and Windows/Mac desktop builds.

## Rules
- Add features, never remove existing ones (unless Raven says so).
- Every feature gets tests.
- Edit only the parts that need changing; don't reread whole files.
- Text bright and high contrast.
- Built-in AI assistant in every app.
- Avoid passwords; no paid services without warning Raven first with the cost.
- Code stays private. Keep this repo private.

## How builds work
Push to `main` → GitHub Actions runs the tests and builds the APK, then puts it on the **"latest" release** (Releases → latest → download the APK on the phone). Desktop (Windows/Mac) builds go to the "desktop-latest" release.
Run `python3 .github/basic_checks.py` before pushing.

## Tests
- `tests/` uses Node's built-in test runner and Playwright (Chromium). Run: `cd tests && npm test` (in Claude's cloud workspace Playwright is already installed).
- `app.test.js`: the app's features (copied from the website repo's `tests/fable.test.js`; when a feature's test is added there, add it here too). `sync.test.js`: phone/computer sync with two pretend devices.
- The APK and desktop builds run these first; a failure stops the build.

## Done
- See README / blueprint files.
- 2026-12-03: real tests in this repo, sync test, tests run before every build.

## Next
- Pick from `GAPS.md` (code problems first: tests for the untested features, split `app.js`, move the signing key to GitHub secrets).
