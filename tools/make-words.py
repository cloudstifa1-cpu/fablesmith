#!/usr/bin/env python3
"""Makes lib/words-en.js, the spell checker's word list, from SCOWL (free; license in lib/words-en-LICENSE.txt).
Usage: npm pack dictionary-en wordlist-english, unpack both, then
  python3 tools/make-words.py DICTIONARY-EN/package WORDLIST-ENGLISH/package lib/words-en.js
Only needed to change the list; the made file is kept in the repo."""
import json, re, sys
dic, wl, out = sys.argv[1:4]
# --- American words with their endings (Hunspell .dic + .aff)
rules = {}
for line in open(dic + '/index.aff', encoding='utf-8'):
    p = line.split()
    if len(p) >= 5 and p[0] in ('PFX', 'SFX'):
        rules.setdefault(p[1], (p[0], []))[1].append((p[2].replace('0', ''), p[3].split('/')[0].replace('0', ''), p[4]))
def apply(w, flag):
    kind, rs = rules[flag]
    for strip, add, cond in rs:
        if kind == 'SFX' and w.endswith(strip) and (cond == '.' or re.search('(?:' + cond + ')$', w)): yield w[:len(w) - len(strip)] + add
        if kind == 'PFX' and w.startswith(strip) and (cond == '.' or re.match(cond, w)): yield add + w[len(strip):]
us, quiet = set(), set()
for line in open(dic + '/index.dic', encoding='utf-8').read().split('\n')[1:]:
    w, _, flags = line.strip().partition('/')
    if not w: continue
    if 'c' in flags or 'n' in flags and not w.isalpha(): continue
    got = {w}
    for f in flags:
        if f in rules and rules[f][0] == 'PFX': got |= set(apply(w, f))
    for f in flags:
        if f in rules and rules[f][0] == 'SFX':
            for g in list(got if f else ()):  got |= set(apply(g, f)) if g in {w} | {x for q in flags if q in rules and rules[q][0] == 'PFX' for x in apply(w, q)} else set()
    us |= got
    if '!' in flags: quiet |= got
# --- how common each word is, and which are British
def level(kind, n): return json.load(open('%s/%s-words-%d.json' % (wl, kind, n)))
rank, uk = {}, set()
SIZES = [10, 20, 35, 40, 50, 55, 60]
for kind in ('english', 'american', 'british', 'australian', 'canadian'):
    for n in SIZES:
        for w in level(kind, n):
            r = 0 if n <= 20 else 1 if n <= 35 else 2
            rank[w] = min(rank.get(w, 9), r)
common = {w for n in SIZES for w in level('english', n)}
american = {w for n in SIZES for w in level('american', n)}
british = {w for n in SIZES for k in ('british', 'australian', 'canadian') for w in level(k, n)}
EXTRA = """gonna wanna gotta kinda sorta dunno lemme gimme ain't y'all o'er e'er ne'er 'twas 'tis 'em 'cause 'til 'round c'mon ma'am d'you y'know could've should've would've might've must've there'd there'll that'd that'll it'd who'd who'll who've what'll how'd why'd when'd where'd
nah yeah yep nope uh um hmm hm huh ugh ah aha aah argh eh er oh ooh oops ow ouch phew pfft psst shh tsk whoa wow yay yikes mm mmm heh hah gah bah brr
okay alright backstory storyline worldbuilding protagonist antagonist prologue epilogue
greatsword longsword shortsword broadsword spellbook spellcaster shapeshifter shapeshifters shapeshifting werewolf werewolves elven elvish dwarven orc orcs goblin goblins warlock warlocks mage mages druid druids archmage necromancer necromancers necromancy runes sigil sigils lich wyvern wyverns wyrm
vambrace vambraces pauldron pauldrons greaves gauntlet gauntlets halberd halberds portcullis bailey barkeep barkeeps innkeeper innkeepers tavernkeeper swordsman swordsmen swordswoman bowstring fletching fletchings waterskin waterskins bedroll bedrolls saddlebag saddlebags cobblestone cobblestones torchlight torchlit lamplight lamplit candlelit moonlit starlit firelight
smartphone smartphones selfie selfies livestream podcast podcasts wifi website websites online email emails blog texted texting voicemail""".split()
FORMAL = set("alright".split())
words = {}
def put(w, r, region):
    w = w.replace('’', "'")
    if not re.fullmatch(r"'?[A-Za-zÀ-ɏ]+(?:'[A-Za-zÀ-ɏ]+)*'?", w) or w.endswith("'s") and w.lower() not in ("it's", "he's", "she's", "that's", "what's", "there's", "here's", "who's", "where's", "how's", "let's", "when's", "why's"): return
    if len(w) == 1 and w not in ('a', 'I', 'O'): return
    old = words.get(w)
    if old: r = min(r, old[0]); region = 0 if region != old[1] else region
    words[w] = (r, region)
for w in us: put(w, rank.get(w, 2), 1 if w in american and w not in british and w not in common else 0)
for w in common: put(w, rank[w], 0)
for w in american - common - british: put(w, rank[w], 1)
for w in british - common - american: put(w, rank[w], 2) if w not in us else None
for w in british & american: put(w, rank[w], 0)
for w in EXTRA: put(w, 1, 0)
for w in list(words):
    if "'" in w and words[w][0] < 3: words[w] = (0, words[w][1]) # don't, I'm
# British spellings American novels print too.
for w in 'grey greys greyed greying greyer greyest greyish theatre theatres towards backwards forwards upwards downwards afterwards leapt dreamt learnt burnt spelt whilst amongst'.split(): words[w] = (rank.get(w, 2), 0)
for w in quiet: 
    if w in words: words[w] = (3, words[w][1])
plain = str.maketrans('àáâäçèéêëíîïñóôöùúûü', 'aaaaceeeeiiinooouuuu')
for w in list(words):
    p = w.translate(plain)
    if p != w and p not in words: words[p] = words[w]
# --- each word: how many letters it shares with the one before (as a character), the rest, then a tag 0-; = common*3+region
prev, parts = '', []
for w in sorted(words):
    n = 0
    while n < min(len(w), len(prev), 60) and w[n] == prev[n]: n += 1
    parts.append(chr(48 + n) + w[n:] + chr(48 + words[w][0] * 3 + words[w][1])); prev = w
data = ''.join(parts)
open(out, 'w', encoding='utf-8').write('/* The spell checker\'s words, made by tools/make-words.py from SCOWL. License: words-en-LICENSE.txt */\nself.WORDS_EN = ' + json.dumps(data, ensure_ascii=False) + ';\n')
print(len(words), 'words', len(data), 'characters')
