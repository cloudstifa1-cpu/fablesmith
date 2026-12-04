# FableSmith — gaps (from the honest review, 2026-12-03)

Compared with Scrivener 3, Google Docs / Word, Vellum, Atticus, Final Draft, Plottr, Novelcrafter, Sudowrite and ProWritingAid.
Cross items out as they are built. Pick next steps from here.

## Code problems (fix first)
- [ ] The app repo has no real tests. Its build only checks that the code parses, so a broken app can still ship as an APK. The 19 real tests live in the website repo (`tests/fable.test.js`) and only run there. Copy them here and run them before the APK build.
- [ ] Untested features: sync between phone and computer (newest-change-wins merge — the biggest data-loss risk), version history, find & replace, import, query letters, submissions tracker, articles, Word comments / tracked changes.
- [ ] `app.js` is one 6,000-line file. Two chats working at once collide in it, and every fix costs more to read. Split it into parts (library, writing page, vault, exports, menus).
- [ ] The APK signing key and its fallback password (`ravenswriter` in `android/build.sh`) are in the repo. Move the key and password into GitHub secrets. Keep a safe copy of the key: losing it means the app can't be updated on phones (or Google Play).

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
