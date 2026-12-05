// THE CONTENT OF THE APP: the animals and four games, each a round of short tasks. app.js is the engine.
//
// Every line a child hears is a recorded file in ljud/<id>.mp3 (made with Shipholm's speak, voice omni;
// the texts are in ljud/lines.json). Nothing here needs to be read by the child: the text is for adults.

export const APP = {
  title: 'Vem låter så? – djur med Kotten',
  storageKey: 'vemlaterso',
  roundLength: 5,   // tasks in a quiz round
  boardSize: 6,     // animals to listen to in a "Lyssna" round
};

// The animals. home: where it lives (gard = bondgården, skog = skogen, damm = vid dammen).
// sound: what Kotten says in "Vem låter så?" (null: the moose is quiet, it is only in the other games).
export const ANIMALS = {
  ko:    { name: 'kon',     alt: 'En ko',     home: 'gard', sound: 'Muuu!' },
  gris:  { name: 'grisen',  alt: 'En gris',   home: 'gard', sound: 'Nöff, nöff!' },
  far:   { name: 'fåret',   alt: 'Ett får',   home: 'gard', sound: 'Bääää!' },
  hast:  { name: 'hästen',  alt: 'En häst',   home: 'gard', sound: 'Ihihihi!' },
  tupp:  { name: 'tuppen',  alt: 'En tupp',   home: 'gard', sound: 'Kuckeliku!' },
  katt:  { name: 'katten',  alt: 'En katt',   home: 'gard', sound: 'Mjau!' },
  hund:  { name: 'hunden',  alt: 'En hund',   home: 'gard', sound: 'Vov, vov!' },
  mus:   { name: 'musen',   alt: 'En mus',    home: null,   sound: 'Pip, pip!' },
  anka:  { name: 'ankan',   alt: 'En anka',   home: 'damm', sound: 'Kvack, kvack!' },
  groda: { name: 'grodan',  alt: 'En groda',  home: 'damm', sound: 'Kväk, kväk!' },
  uggla: { name: 'ugglan',  alt: 'En uggla',  home: 'skog', sound: 'Uhu, uhu!' },
  alg:   { name: 'älgen',   alt: 'En älg',    home: 'skog', sound: null },
};

export const PLACES = {
  gard: { alt: 'Bondgården: en röd lada och ett staket' },
  skog: { alt: 'Skogen: granar och mossa' },
  damm: { alt: 'Dammen: vatten med näckrosblad och vass' },
};

// Baby animals: the baby's picture, and its mother among the animals.
// small: the baby is shown with its mother's picture, drawn smaller (a kitten, a puppy).
export const BABIES = [
  { id: 'kalv',     img: 'kalv',    mother: 'ko',   alt: 'En kalv' },
  { id: 'lamm',     img: 'lamm',    mother: 'far',  alt: 'Ett lamm' },
  { id: 'ankunge',  img: 'ankunge', mother: 'anka', alt: 'En ankunge' },
  { id: 'kattunge', img: 'katt',    mother: 'katt', alt: 'En kattunge', small: true },
  { id: 'valp',     img: 'hund',    mother: 'hund', alt: 'En valp', small: true },
];

const shuffle = (list) => list.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
const animal = (id) => ({ id, img: id, alt: ANIMALS[id].alt });

// What the start screen and the adult view call each game.
export const GAMES = {
  lyssna: 'Lyssna på djuren',
  ljud:   'Vem låter så?',
  bor:    'Vem bor var?',
  ungar:  'Vem är mamma?',
};

// "Lyssna": a board of animals to tap and hear; the round is over when every one has been heard.
export function makeBoard() {
  const ids = Object.keys(ANIMALS);
  // always a mix: at least one from the forest or the pond
  let pick = shuffle(ids).slice(0, APP.boardSize);
  if (!pick.some((id) => ANIMALS[id].home === 'skog' || ANIMALS[id].home === 'damm')) pick[0] = shuffle(['uggla', 'alg', 'anka', 'groda'])[0];
  return pick;
}

// The quiz games: a list of tasks. Level 1 has two choices, level 2 three, level 3 four.
export function makeRound(game, level) {
  const n = APP.roundLength;
  const choices = Math.min(4, level + 1);
  if (game === 'ljud') {
    const ids = shuffle(Object.keys(ANIMALS).filter((id) => ANIMALS[id].sound)).slice(0, n);
    return ids.map((id) => {
      // "kvack" and "kväk" are close: the duck and the frog are never choices together
      const close = { anka: 'groda', groda: 'anka' }[id];
      const others = shuffle(Object.keys(ANIMALS).filter((x) => x !== id && x !== close)).slice(0, choices - 1);
      return {
        kind: 'sound', answer: id, sound: `q-${id}`, praise: `e-${id}`, retry: 'lyssna-igen',
        text: `${ANIMALS[id].sound} Vem låter så?`,
        options: shuffle([id, ...others]).map(animal),
      };
    });
  }
  if (game === 'bor') {
    // every place at least once, then random places; one right animal and others from elsewhere
    const places = shuffle(['gard', 'skog', 'damm']);
    const list = [...places, ...shuffle(['gard', 'skog', 'damm']).slice(0, n - 3)];
    const used = new Set();
    return list.map((place) => {
      const here = shuffle(Object.keys(ANIMALS).filter((id) => ANIMALS[id].home === place));
      const id = here.find((x) => !used.has(x)) || here[0];
      used.add(id);
      // the others come from the other places, one from each
      const others = shuffle(['gard', 'skog', 'damm'].filter((h) => h !== place)).slice(0, Math.min(choices, 3) - 1)
        .map((h) => shuffle(Object.keys(ANIMALS).filter((x) => ANIMALS[x].home === h))[0]);
      return {
        kind: 'place', place, picture: place, pictureAlt: PLACES[place].alt, answer: id,
        sound: `p-${place}`, praise: `r-${place}`, retry: 'nastan',
        text: { gard: 'Vem bor på bondgården?', skog: 'Vem bor i skogen?', damm: 'Vem bor vid dammen?' }[place],
        options: shuffle([id, ...others]).map(animal),
      };
    });
  }
  // ungar: every baby once, in random order
  return shuffle(BABIES).slice(0, n).map((baby) => {
    const others = shuffle(Object.keys(ANIMALS).filter((x) => x !== baby.mother && x !== 'mus')).slice(0, Math.min(choices, 3) - 1);
    return {
      kind: 'baby', picture: baby.img, small: !!baby.small, pictureAlt: baby.alt, answer: baby.mother,
      sound: `b-${baby.id}`, praise: `m-${baby.id}`, retry: 'nastan',
      text: `${baby.alt}. Vem är mamma?`,
      options: shuffle([baby.mother, ...others]).map(animal),
    };
  });
}
