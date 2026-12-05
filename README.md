# Vem låter så? – djur med Kotten

A Skolappar app for förskolan (3–5 years): animals on the farm, in the Swedish forest and by the pond –
their names, the sounds they make, where they live and what their babies are called. Nothing needs to be
read: Kotten says every task with recorded lines (voice omni) and everything is shown with pictures.

Plain HTML, CSS and JavaScript from Skolappar's "grund" starter, no build step and no packages. Open
`index.html` through any static web server.

## The games

1. **Lyssna** – a board of six animals (a new mix each round). Tap one and it says its name and its
   sound ("Det här är en ko. Kon säger muuu!"). When every animal has been heard, Kotten cheers.
2. **Vem låter så?** – Kotten makes a sound ("Kuckeliku! Vem låter så?"); the child taps the animal, or
   drags it onto the big ear. Level 1 has two animals to choose from, level 2 three, level 3 four.
3. **Vem bor var?** – a place (the farm, the forest, the pond) and animals to choose from; the right one
   jumps into the picture.
4. **Vem är mamma?** – a baby animal (kalv, lamm, ankunge, kattunge, valp); the child finds its mother,
   who comes to the baby.

Rounds of five tasks (six animals on the board), then a celebration with the round's animals and
"En gång till?". A wrong try: the animal wiggles, Kotten says "Nästan!" (in "Vem låter så?" the sound is
played again); after two tries Kotten shows the answer. No timer, no score to lose. A round that went well
makes the next one a step harder (more choices), a hard one a step easier.

## Lpfö 18 (förskolan has no centralt innehåll, so `curriculum.json` is `[]`)

- Utveckla sitt intresse för och sin förståelse av naturen och samspelet mellan människor, djur och
  natur: djuren på bondgården, i skogen och vid dammen, var de bor och vad deras ungar heter.
- Utveckla sin förmåga att lyssna: höra ett läte och koppla det till rätt djur.
- Utveckla sitt ordförråd: djurens namn, deras läten och ungarnas namn.

## Files

- `index.html`, `style.css` – the page; the top-left 80 × 80 px stay empty for Skolappar's Kotten button.
- `app.js` – the engine (from the starter): rounds, feedback, recorded speech, tap and drag, progress and
  the adult's "I dag" summary kept on the device only (`localStorage`, key `vemlaterso`).
- `tasks.js` – the content: animals, places, babies, and how a round is made.
- `ljud/` – the recorded lines (`lines.json` has the texts), made with Shipholm's `speak`, voice omni.
  The animal sounds are imitated by the voice, as in a picture book; no animal recordings are used.
- `bilder/` – the animals from Shipholm's `draw` (ko, katt and mus reused from Rimkotten, the forest from
  Kottens städar); the farm and the pond drawn by hand in the same style; Kotten from skolappar.org.

Play data via `window.skolappar?.event(...)`: `round_start`, `level` (Lyssna 1, Vem låter så? 2–4,
Vem bor var? 5–6, Vem är mamma? 7–8), `hint`, `round_done` with the percent right at the first try,
`sound_off`.
