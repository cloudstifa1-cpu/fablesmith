# Fablesmith (writer app) — rules and map for Claude

Read this first in any new chat. Update "Done" and "Next" at the end of every work session.
Raven works from an Android phone (2 GB RAM, Android 12) by voice and doesn't write code. Claude writes, tests, pushes.

## What it is
Fablesmith: Word/Google Docs-like writing app with a word-linking vault, screenplay and scenes; Android APK, web, and Windows/Mac desktop builds.

## Repos (3)
- `cloudstifa1-cpu/fablesmith` (this one, private; renamed from `writer-app` on 2026-12-05): the code; builds the APK and desktop versions.
- `cloudstifa1-cpu/ravens-immortal-art-studios` (private): the website; runs a copy in its `fablesmith/` folder, copied from here.
- `cloudstifa1-cpu/writer-download` (public, on purpose; don't rename it): the download page. Installed apps check its `version.json` for updates, so put each new APK/desktop build there and raise its version numbers.
- Don't rename the browser database `writer-app` (in `db.js`, `sync.js`) or the Android package `com.ravensimmortalart.writer`: people's books and updates depend on them.

## app.js is made from parts (2026-12-05)
- The app's main code is split into `app/01-core.js` … `app/09-sync-and-start.js` (by section: core/helpers/router, library, writing page, editor tools, page layout and Page view, search/vault/details, publishing tools, scenes/timeline/vault entries, sync/updates/startup).
- **Edit the part, never app.js**, then run `bash tools/join-app.sh` to rebuild app.js. `basic_checks.py` fails if app.js doesn't match the parts.
- The parts are pieces of one function, so only the joined app.js runs. The website copies app.js as before.
- To find code: `grep -n "name" app/*.js`, then read only that part.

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
**Desktop builds are by hand only (2026-12-06):** Mac minutes count 10× on GitHub. Build them only when releasing a desktop version: `gh workflow run desktop.yml -R cloudstifa1-cpu/fablesmith`, or Actions → Desktop builds → Run workflow.

## Tests
- `tests/` uses Node's built-in test runner and Playwright (Chromium). Run: `cd tests && npm test` (in Claude's cloud workspace Playwright is already installed).
- `app.test.js`: the app's features (copied from the website repo's `tests/fable.test.js`; when a feature's test is added there, add it here too). `sync.test.js`: phone/computer sync with two pretend devices. `features.test.js`: version history, find and replace, opening files, query letters, submissions, articles, editor's Word copy. `cover.test.js`: cover maker. `pages.test.js`: side-to-side writing and paper color.
- The APK and desktop builds run these first; a failure stops the build.

## Done
- See README / blueprint files.
- 2026-12-03: real tests in this repo, sync test, tests run before every build.
- 2026-12-04: Cover maker (`cover.js`, Book menu → Cover maker, route `#/cover/<book>`, saved as `book.coverDesign`): ebook 1600×2560 or the whole KDP paperback cover (back, spine, front, 0.125" bleed, 300 DPI, sized like Cover size; `countPages` in app.js is shared). Pictures: upload, vault, AI (website: `window.FABLE_IMAGINE` → free `/api/imagine`; else own OpenRouter key). AI writes the back-cover words and describes a picture (own key). Four layouts, nine fonts (six new in `fonts/`, SIL OFL), guide lines on the preview only. Downloads: ebook JPEG, paperback PDF (`pdfFromJpeg`, one page at the full size), front JPEG; "use as the ebook cover". Tests: `tests/cover.test.js`. Gaps in GAPS.md.

- 2026-12-04: Picture books (`format.js` `PIC_SIZES`, `OVER`, `picParts`, `picLine`; `rich.js` `setPictures`; paginator `afterWhole`, `bl` bleed; `docx.js` `pictureXml` edge anchor): pictures show on the writing page; sizes Small/Medium/Large/Whole page/Whole page, to the edges; caption words under or over the picture (top/bottom); Page setup → Print bleed (+0.125" wide, +0.25" tall in Page view and PDF); square/tall/wide picture-book page sizes. Tests in `app.test.js` (two Picture books tests).

- 2026-12-04: Two facing pages (`PIC_SIZES.spread`): left half on an even page, right half on the next (a blank page first if needed), to the edges, bleed aware; Word: two pinned halves (`srcRect`); ebook: one page. Test in `app.test.js`.

- 2026-12-05: app.js split into `app/` parts; Talk to type: test waits for listening to restart, and read-back no longer turns the microphone back on if the writer stopped it (Stop bar `.voice-reading`, mic button, leaving the page); writing page fits 360 px (Page view and Find fold into ⋯ below 480 px, `.fold-narrow`); dark-mode small text as bright as the main text (`--muted`). Tests for each.

- 2026-12-07: GAPS.md rewritten in priority order; checks for the seven untested features (`tests/features.test.js`).
- 2026-12-10: installs from the browser (iPhone and Android): iPhone home-screen tags + `icons/apple-touch-icon.png`, manifest `id`/description/any orientation. The installable web version lives on the website at ravensimmortalartstdio.com/fablesmith/ (Cloudflare), with an offline copy and an install tip there (website repo: `fablesmith/sw.js`, `site.js`).
- 2026-12-24: Writing page can turn side to side (Options → Writing page; setting `writeFlip`: true = screen-size pages, `'book'` = real book pages; `sidePages` and `bookLook` in `app/04-editor-tools.js`): the same text box flowed into screen-size CSS columns; real pages take their size, font and chapter opening from `paginator`, so they break where Page view does; `ta.turnTo(rect)` turns to a spot, use it wherever code would scroll the window. Paper color (Options → Paper color; setting `paperColor`, `html[data-paper]`, `--pg`/`--pg-fg`; `PAPER_COLORS`, or any `#rrggbb` mixed with sliders, `paperInfo` picks black or white words): writing page, Page view, ebook preview, ebook file; PDF asks color or white. Tests: `tests/pages.test.js`. The website's copy has these too.
- 2026-12-24: GitHub builds work again (they were refused 2026-12-07 to 2026-12-24: account payment/spending limit). If that happens again, build the APK in Claude's workspace: put Google's build-tools 35.0.0 and platform android-34 in `/home/claude/sdk`, then `ANDROID_HOME=/home/claude/sdk bash android/build.sh OUT.apk` (same signing key, so it updates). Run the tests first. GitHub's tests use Playwright 1.56's older Chromium: a failure only there is worth repeating with that version.
- 2026-12-24: Page view and PDF wait for the italic fonts before measuring (page breaks could land wrong in chapters with italics); the real-pages test in `pages.test.js` covers it.

- 2026-12-25: looks finished for professional writers: one spelling "Fablesmith" (website too); computer toolbar on one row (Find is an icon, the Describe later button shows only with reminders: `.ph-label`); no "Page 2" line on a chapter's first page; title page with rule and author (falls back to the Settings author, `savedAuthor`); book page top `.book-head` (cover, title, author, size, Continue writing); sliders and fold-out arrows styled. Test: "Looks finished" in `app.test.js` (and the website's `fable.test.js`).
- 2026-12-25: writing can't be lost while saving (`autosave`, `chapterSaver`, `rescueUnsaved` in `app/01-core.js`): saves at least every 2 s (`SAVE_MAX`); a closing page leaves its unsaved words in localStorage (`writer-unsaved:…`) and the next start puts them back. `DB.updateChapter({ body, base })` refuses when the stored words aren't `base`; the writer picks and the others go to Version history. Any new chapter editor must use `chapterSaver` (vault entries: `entrySaver`). Restoring a backup (`DB.importAll`) puts whatever it replaces in the Trash or Version history. `download()` returns false when the website's account box held the file. Tests: `tests/saving.test.js`.
- 2026-12-25: words come in and go out whole. Marks inside a line are found in one place, `Fmt.spans` (**bold**, _italic_, __underline__, ~~crossed out~~); `Fmt.marked` turns pieces back into marks, `Fmt.toggle` switches them. `>< ` = centered line; `| a | b |` lines = a table (Format → Table, `editTable`). Pasting: `fromHtml` in `rich.js`. Word files in: `fromDocx` (pictures become vault entries via `importPictures`; `missed` = what was left out). Curly quotes: `curlyFor`, setting `curlyQuotes`. Tests: `tests/words.test.js`. `BROWSER=webkit` runs tests in the iPhone's engine. In tests wait with `until()` for anything saved: `waitForFunction` doesn't wait for async checks.
- 2026-12-25: name links: `EVERYDAY` words in `links.js` (Will, Rose, Mark…) get no guessed plural and don't link at a sentence start before words like "you" or "my"; "Not this one" on a linked name saves the spot (`Links.phrase`) in the entry's `skip`, listed in the entry to undo.
- 2026-12-26: spell check that knows the vault (`spell.js`; words in `lib/words-en.js`, made by `tools/make-words.py` from SCOWL, loaded only when needed). Marks words in Revise mode (`fs-sw`), books and screenplays; tap one = `spellCard`; ⋯ → Spelling… or F7 = `spellList` (chapter or whole book, undo). Settings: `spell:words` (words said to be right), `spellUK`, `spellCheck` (false = the browser's own). Not English → left to the browser. Tests: `tests/spell.test.js`.
- 2026-12-26: free AI on the website (`FABLE_FREE_AI` in the site's `site.js` → `/api/write`; `FableAI.free()`), used when there is no own key; AI drafts a scene from its card (`aiDraftScene`); split screen (computer: tabs over the right side, `openSplit`, setting `split:<book>`); "Who says what" in the Revision report (`Report.lines`, `Report.voices`). Tests: `tests/tools.test.js`.
- 2026-12-26: print and picture books. Page breaks keep two lines together and never leave a heading at the bottom (`turnPage` and the cut rules in `paginator`; typing on real pages uses CSS `widows`/`orphans: 2`, plus `whole()` in `sidePages`: browsers split three lines 2 + 1). Check for printing (`printReport`, KDP and IngramSpark numbers). Picture line settings: look, spot, crop, side, size `half` (`picParts`, `picLine`, `picLineOf`, `picKey`; cropped pictures are cut in `loadPictures`); one dialog adds or changes a picture (`insertPicture`). Fold guide only in Page view (`opts.guides`). Fixed-layout ebook: `exportFixedEpub` → `Books.fixed`. Word: words on pictures = text boxes (`wordsBox`), spreads = their own section on an even page. Tests: `tests/print.test.js`.
- 2026-12-26: cover maker tools (`covertools.js` + `cover.js`): drag and size words (`D.move`, shares of the front; spots in `G.boxes`), ready-made looks (`CoverTools.LOOKS`), 19 fonts, title outline/two colors/curve (in `put`), filters, frames, more pictures (`D.pics`), plain-background removal, back-cover photo and bio, spine logo, hardcover and IngramSpark (sizes typed in from the printer; no PDF on a guess, `G.typed`), ad pictures in 3D (`adPicture`), free photos (CC0 and public domain only: Openverse, 10 searches a day per person, then Wikimedia Commons), cover on the library card (`cardCover`, small copy in `details.thumb`). A new font needs `FONTS`, `style.css`, `sw.js` and its license in `fonts/`. Tests: `tests/covertools.test.js`.
- 2026-12-26: screenplay production, part two (`app/07b-production.js`, sums in `production.js`): locked pages (`production.lock`: where each page began + the words it was measured with; `Production.lockedStarts` finds those places in the script now, `lockedPage`/`nextPage` in `scriptPaginator` give 12A, 12B, 12-13); print only the changed pages; deleted lines mark the line after them; Cast tab (numbers, day out of days), dates with days off, Call sheets, Budget. Tests: `tests/production.test.js`.
- 2026-12-26: typing on real pages matches print with drop caps, small capitals, footnotes and pictures: `tidy()` in `sidePages` marks each block (`data-drop`, `data-pic`, `data-open` when the cursor is in a note or picture line) and `L.figure(b)` in `paginator` measures the same figure the finished page gets. Footnotes are `.rb-fn` spans (`rich.js`), numbered by CSS. Test: "Real book pages with a big first letter" in `pages.test.js`.

## Next
- Work down `GAPS.md` from the top (rewritten 2026-12-07 in priority order). Section 0 (bugs) is all fixed; next is section 3 from the top (first unticked line). The signing key stays as it is (Raven's decision).

## Saving usage (Raven, 2026-12-06)
- **Checks before a push:** run only the test file(s) for what changed. Run the full set once at the end of a work session and before a release.
- **One commit per finished task.** Put notes, GAPS.md and rule changes in the same commit as the code. No notes-only pushes.
- **Don't wait on GitHub builds** or download and send the APK unless Raven asks for it.
- **One chat per repo at a time.** Two chats on one repo collide and push twice.
- Open only the files you need. Search with grep and read only that part.
