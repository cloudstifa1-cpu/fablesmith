# FableSmith — what's missing

What other writing apps have that FableSmith doesn't yet, in the order to do it.
Compared with: Scrivener 3, Google Docs / Word, Vellum, Atticus, Final Draft, Plottr, Novelcrafter,
Sudowrite, ProWritingAid; covers with Canva and BookBrush; picture books with Book Creator, BookBildr
and Amazon KDP Kids' Book Creator.

**How to use this file:** work from the top down. When something is built, move its line to "Done" at the
bottom with the date. When a comparison finds something new that's missing, add it here, with which app
has it.

## 0. Broken, fix first (from the 2026-12-25 evaluation, worst first)
1. [x] Steady typing never saved, and words typed just before closing were lost. Fixed 2026-12-25.
2. [x] Two windows on one chapter overwrote each other. Fixed 2026-12-25.
3. [x] Restoring a backup on the website erased newer books. Fixed 2026-12-25: they go to the Trash, newer words to Version history.
4. [x] Pasting ran paragraphs together. Fixed 2026-12-25 (checked in Chromium and the iPhone's WebKit); bold, lists and tables come too.
5. [x] Website, signed out: backups were blocked yet called saved. Fixed 2026-12-25 (Raven: a backup needs no account; Word and
   ebook files still do).
6. [x] Opening a Word file lost pictures, underline and more. Fixed 2026-12-25; it also names what it couldn't bring.
7. [x] Website on phones: the Commands button covered page arrows and words. Fixed 2026-12-25: it is in the ⋯ menu.
8. [x] Name links guessed wrong on everyday words. Fixed 2026-12-25: "Will you go?" is left alone, and "Not this one" is remembered.
- [x] The same vault entry open in two windows overwrote each other. Fixed 2026-12-25 (the words not kept go to the Trash).

## 1. Safety net (do first)
Every feature should have an automatic check, so a change in one place can't quietly break another.
- (all features have checks as of 2026-12-07)

## 2. Before selling
- [ ] **Taking payment** (the planned $10 one-time unlock). Waiting on a Google Play developer account
  ($25 one time), set up by someone who can verify their identity. Once it exists: build the unlock with
  Google Play billing.
- Signing key: the key and its password are in this private repo. **Raven decided (2026-12-07) to leave
  them as they are**: only she can see the repo, and buyers get the app, not the code. Look at it again
  only if the code itself is ever shared or sold. (The builder already refuses to make a new key.)

## 2b. Polish for professional writers (looked over 2026-12-25)
Screens checked on a computer and a phone. All six fixed 2026-12-25 (test: "Looks finished on a computer").
1. [x] The name is spelled two ways: "Fablesmith" (top bar, page title) and "FableSmith". Pick one everywhere.
2. [x] Writing page on a computer: 10 tool buttons wrap into two rows, and some are unclear ("[x] 0", icon-only buttons). Make one tidy row with words or clear tips, the rest under ⋯ (Word, Scrivener, Ulysses).
3. [x] A "Page 2" line shows above the first words of chapter 1. It reads like a mistake.
4. [x] Page view's title page has only the title, small and plain. Add the author, subtitle and a book-style layout (Vellum, Atticus).
5. [x] The book page is bare: no cover, author or word goal at the top, and the "Continue writing" card doesn't line up with the chapter list (Scrivener, Atticus, Plottr).
6. [x] Sliders and fold-out arrows in the cover maker (and other panels) are the browser's plain blue ones, not FableSmith's own look.

## 3. Writing features (most useful to writers first)
1. [x] (2026-12-26) Spell check that knows vault names (characters, places), and "ignore this word" that's remembered (ProWritingAid, Word).
2. [x] (2026-12-26) AI that works without the writer's own key (Sudowrite, Novelcrafter). On the website, for signed-in adults, inside the free allowance (10 a day each, 40 in all). The phone and desktop apps still need the writer's own key.
3. [ ] Grammar and style checking while typing (ProWritingAid, Grammarly, Word Editor).
4. [x] (2026-12-26) AI that drafts a scene from its scene card or beat (Sudowrite Story Engine, Novelcrafter).
5. [x] (2026-12-26) Split screen: two chapters, or a chapter and a vault entry, side by side (Scrivener).
6. [x] (2026-12-26) Print PDF: no lone first or last lines at page breaks (only the Word file does this now), and checks against Amazon KDP / IngramSpark interior rules (Vellum, Atticus).
7. [x] (2026-12-26) Dialogue checks for each character (ProWritingAid).
8. [ ] Audiobook as MP3, and recording it on the desktop app (Windows' own voice).
9. [ ] Talk to type on the desktop app.
10. [ ] Shared reading links: comments back from readers, a password or end date, pictures in the shared book (Google Docs, BookFunnel).
11. [ ] Writing together in real time, and comments from other people (Google Docs, Final Draft). Needs a server; the biggest job on this list.
12. [x] (2026-12-26) Screenplay production: call sheets, day-out-of-days, cast ID numbers, locked A pages, budgets (Movie Magic, StudioBinder).
13. [x] (2026-12-26; Safari only: with spaced paragraphs a page can still break a line off while typing) Real book pages while typing: footnotes, pictures and drop caps exactly as printed, so every page break matches Page view (Word, Atticus). Plain chapters match now.
14. [ ] Automatic online backup on the website, for people with an account; the phone and desktop apps have it (Google Docs saves online by itself).
    Uses the site's storage: ask Raven before building it (Raven, 2026-12-25).
15. [x] (2026-12-25) Underline, strikethrough, centering and tables (Word, Google Docs).
16. [x] (2026-12-25) Curly quotes as you type (Word, Scrivener, Atticus).

## 4. Cover maker
1. [x] (2026-12-26) Drag and resize each piece of text (Canva, BookBrush). Now the words follow one of four layouts.
2. [x] (2026-12-26) Ready-made cover templates by genre (Canva, BookBrush).
3. [x] (2026-12-26) Back cover extras: author photo and bio, publisher logo on the spine.
4. [x] (2026-12-26) More fonts (we have nine) and text effects: outline, curved words, gradient letters (Canva).
5. [x] (2026-12-26) Picture tools: remove the background (plain backgrounds only; a busy one needs a big AI library, ask Raven), filters, more than one picture (Canva).
6. [x] (2026-12-26) Hardcover and IngramSpark cover sizes (BookBrush). Now Amazon KDP paperback and ebook only.
7. [x] (2026-12-26) 3D book mockups and ad pictures of the cover (BookBrush); the cover on the book's library card.
8. [x] (2026-12-26) Stock photo library (Canva).

## 5. Picture books
1. [x] (2026-12-26) Words over a picture: choose the box color, no box, or a shadow; move the words anywhere (Canva, Book Creator).
2. [x] (2026-12-26) A fold guide on two-page pictures, to keep words and faces out of the middle (KDP Kids' Book Creator).
3. [x] (2026-12-26) Ready-made page layouts, e.g. picture on top, words below (Canva, BookBildr).
4. [x] (2026-12-26) Crop and move a picture inside its frame (Canva, Book Creator).
5. [x] (2026-12-26) Words wrapping around a picture beside them (Word, Book Creator).
6. [x] (2026-12-26) Fixed-layout ebook for picture books (Kindle Kids' Book Creator). Our ebook flows the text.
7. [x] (2026-12-26) Word file: words over a smaller picture (Word shows them under it), and two-page pictures landing on a left-hand page (Word can't force that; words over a spread go only on the left page).

## Done
- 2026-12-24: typing on real book pages side to side, with the book's own page breaks and numbers; any paper color.
- 2026-12-24: typing on pages that turn side to side; paper color (cream, tan, soft gray, black, white) for writing, Page view, ebooks and PDFs.
- 2026-12-10: installs from the browser on iPhone and Android (Add to Home Screen), works offline, from the website on Cloudflare.
- 2026-12-07: checks for version history, find and replace, opening files, query letters, submissions, articles, and an editor's Word copy coming back (`tests/features.test.js`).
- 2026-12-05: `app.js` split into 9 parts in `app/`; the flaky "Talk to type" check fixed (10 of 10 passes); read-back no longer turns the microphone back on after Stop; writing page fits a 360 px phone; no dim gray text in dark mode.
- 2026-12-04: picture books (pictures on the writing page, sizes, whole page, to the edges, two facing pages, words over a picture, print bleed, picture-book page sizes); cover maker.
- 2026-12-03: real tests in this repo and a phone/computer sync test, run before every build.
