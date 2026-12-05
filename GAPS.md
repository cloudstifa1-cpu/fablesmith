# FableSmith — gaps (from the honest review, 2026-12-03)

Compared with Scrivener 3, Google Docs / Word, Vellum, Atticus, Final Draft, Plottr, Novelcrafter, Sudowrite and ProWritingAid.
Cross items out as they are built. Pick next steps from here.

## Code problems (fix first)
- [x] ~~The app repo has no real tests.~~ Done 2026-12-03: `tests/app.test.js` (15 checks copied from the website's `fable.test.js`, the app's own parts) and `tests/sync.test.js` run before every APK and desktop build; a failure stops the build.
- [x] ~~Sync between phone and computer untested.~~ Done 2026-12-03: `tests/sync.test.js` (two pretend devices: newest wins, Version history keeps replaced words, both-changed chapters, Trash, a later edit beats a delete, vault, settings, damaged file).
- [ ] Still untested: version history screen (restore), find & replace, import, query letters, submissions tracker, articles, Word comments / tracked changes.
- [x] (done 2026-12-05: split into the 9 parts in `app/`, joined by `tools/join-app.sh`) `app.js` is one 6,000-line file. Two chats working at once collide in it, and every fix costs more to read. Split it into parts (library, writing page, vault, exports, menus).
- [ ] The APK signing key and its fallback password (`ravenswriter` in `android/build.sh`) are in the repo. Move the key and password into GitHub secrets. Keep a safe copy of the key: losing it means the app can't be updated on phones (or Google Play).
  - 2026-12-05: the builder now stops instead of making a new key, and uses the secrets `WRITER_KEYSTORE_B64` (the keystore as base64) and `WRITER_KS_PASS` when they exist. Claude chats can't set GitHub secrets (blocked); Raven has to add them in the repo's Settings → Secrets and variables → Actions. After that, delete `android/writer-release.keystore` and the fallback password. Keep a copy of the key somewhere safe: GitHub secrets can't be read back.

- [x] (fixed 2026-12-05: the test now waits for listening to restart; passed 10 of 10) The "Talk to type" test sometimes times out (on GitHub and when tests run two at a time), stopping the APK build until it's re-run. Make it wait for the right thing instead of a fixed time.

## Missing features
- [ ] Built-in AI that works without the member's own key (Sudowrite, Novelcrafter). Could use the site's free Cloudflare Workers AI allowance.
- [ ] AI that drafts prose from a scene card or beat (Sudowrite Story Engine, Novelcrafter).
- [ ] Grammar and style checking while typing (ProWritingAid, Grammarly, Word Editor).
- [ ] A name dictionary so spell check stops flagging vault names, and "ignore this one" memory (ProWritingAid, Word).
- [ ] Per-character dialogue analysis (ProWritingAid).
- [ ] Split screen: two chapters, or a chapter and a vault entry / research file, side by side (Scrivener).
- [ ] Writing together in real time, and comments from other people (Google Docs, Final Draft).
- [ ] Reader comments back from a shared reading link; password or end date on a link; pictures in shared books (Google Docs, BookFunnel).
- [ ] Print PDF: widow/orphan control (only the Word file has it) and checks against KDP/IngramSpark interior rules (Vellum, Atticus).
- [ ] Audiobook as MP3, and recording on the desktop app (Windows' voice).
- [ ] Talk to type on the desktop app.
- [ ] Screenplay production: call sheets, day-out-of-days (SW/WF), cast ID numbers, locked A pages, budgets (Movie Magic, StudioBinder).

## Cover maker (built 2026-12-04) — compared with Canva and BookBrush
- [ ] Move and resize each piece of text by dragging (Canva, BookBrush); now the words follow one of four layouts.
- [ ] Ready-made cover templates by genre (Canva, BookBrush).
- [ ] Many more fonts (Canva has thousands; we have nine) and text effects: outline, curved words, gradient letters (Canva).
- [ ] 3D book mockups and ad/social pictures of the cover (BookBrush).
- [ ] Stock photo library (Canva).
- [ ] Picture tools: remove the background, filters, more than one picture on the cover (Canva).
- [ ] Back cover extras: author photo and bio, publisher logo on the spine.
- [ ] Hardcover and IngramSpark cover sizes (BookBrush); now Amazon KDP paperback and ebook only.
- [ ] Shown on a 3D or flat mockup in the book's own library card.

## Picture books (compared with Book Creator, Canva, BookBildr and Amazon KDP Kids' Book Creator, Dec 2026)
Done 2026-12-04: pictures show on the writing page; sizes Small / Medium / Large / Whole page; a whole-page picture gets its own page; square, tall and wide picture-book page sizes.
- [x] Full-bleed pictures that run off the page edge (0.125" bleed for print) — done 2026-12-04 (Whole page, to the edges + Page setup → Print bleed).
- [x] Words on top of a picture, in a light box — done 2026-12-04 (Caption words: over the picture, top or bottom).
- [ ] Words over the picture: choose the box color, no box, or a text shadow; move the words anywhere (Canva, Book Creator).
- [ ] Words over a smaller (not edge-to-edge) picture in the Word file; Word shows them as a caption under it (Word can, with a floating text box).
- [x] Two-page spreads: one picture across both facing pages — done 2026-12-04 (Two facing pages, to the edges; starts on a left-hand page).
- [ ] Two-page spreads in the Word file land on whichever pages come next (Word can't force a left-hand page); words over a spread go only on the left page.
- [ ] Keep words and faces out of the middle fold of a spread (a fold guide on the preview) (KDP Kids' Book Creator).
- [ ] Picture beside the words, with the words wrapping around it (Word, Book Creator).
- [ ] Ready-made page layouts (picture top / words bottom, etc.) (Canva, BookBildr).
- [ ] Crop and move the picture inside its frame (Canva, Book Creator).
- [ ] Fixed-layout ebook for picture books (Kindle Kids' Book Creator); our ebook flows the text.
