import type { Fate } from '../engine/gate';
import type { Word } from '../engine/lang';
import type { Finding, Metric, Range, Verdict } from '../data/derive';
import type { Problem } from '../data/examples';

export type Lang = 'de' | 'en';

const pct = (v: number) => Math.round(v * 100);
const span = (r: Range, f: (v: number) => string) => (f(r.min) === f(r.max) ? f(r.min) : `${f(r.min)}–${f(r.max)}`);

const de = {
  locale: 'de-DE',
  title: 'Ein Modell bringt sich selbst das Programmieren bei.',
  titleTry: 'Ein Modell versucht, sich selbst das Programmieren beizubringen.',
  sub: 'Ganz ohne Datensatz. Es denkt sich Programme aus, löst die eigenen Aufgaben und lernt aus dem, was der Prüfer durchlässt.',
  code: 'Code',
  langLabel: 'Sprache',
  loading: 'Die Daten werden geladen.',
  loadError: 'Die Daten ließen sich nicht laden.',
  retry: 'Noch mal versuchen',
  infoLabel: (what: string) => `Was heißt „${what}“?`,
  hero: {
    slider: 'Alter des Modells',
    sliderHint: 'Zieh am Strang: links frisch geboren, rechts ausgelernt',
    birth: 'Geburt',
    minutes: (m: number) => `${m} Min.`,
    hours: (h: number, m: number) => (m ? `${h} Std. ${m} Min.` : `${h} Std.`),
    old: (t: string) => `${t} Training`,
    solved: (n: number, of: number) => `${n} von ${of} Aufgaben`,
    solvedInfo: (k: number) =>
      `So viele der 100 Prüfaufgaben löst das Modell in diesem Alter mit höchstens ${k} Versuchen. Gezählt wird nur, was auch bei 16 Beispielen stimmt, die es nicht gesehen hat.`,
    play: 'Von Geburt an abspielen',
    pause: 'Anhalten',
    strands: 'Die drei Strähnen',
    strandNames: { invent: 'Erfinden', solve: 'Lösen', check: 'Aussortieren' },
    strandInfo: {
      invent: 'So dick wie der Anteil der Erfindungen, die neu und brauchbar waren. Jede Strähne ist für sich skaliert.',
      solve: 'So dick wie der Anteil der Versuche an eigenen Aufgaben, die richtig waren. Jede Strähne ist für sich skaliert.',
      check: 'So dick wie der Anteil der Erfindungen, die nicht liefen oder nichts taten. Jede Strähne ist für sich skaliert.',
    },
    axis: 'gelöste Aufgaben',
  },
  task: {
    heading: 'Aufgabe',
    own: 'Deine Beispiele',
    ask: 'Welches Programm macht aus links rechts?',
    pick: 'Andere Aufgabe',
    write: 'Eigene Beispiele',
    pickTitle: 'Such dir eine Aufgabe aus',
    pickNote: 'Hell markiert ist, was das Modell im gewählten Alter in der Auswertung gelöst hat. Hier würfelt es neu, das kann anders ausgehen.',
    close: 'Schließen',
    writeTitle: 'Eigene Beispiele',
    writeNote: 'Vier Zeilen nach derselben Regel. Links 2 bis 6 Zahlen, rechts eine Zahl oder eine Liste. Geübt hat das Modell mit Zahlen von −9 bis 9.',
    input: 'Eingabe', output: 'Ergebnis',
    row: (i: number) => `Beispiel ${i}`,
    go: 'Lösen lassen',
    problems: {
      empty: 'Hier fehlt noch etwas.',
      chars: 'Bitte nur ganze Zahlen, mit Leerzeichen getrennt.',
      length: 'Bitte 2 bis 6 Zahlen.',
      range: 'Bitte nur Zahlen von −99 bis 99.',
      outLength: 'Höchstens 8 Zahlen.',
    } satisfies Record<Problem, string>,
  },
  answer: {
    attempt: (i: number, k: number) => `Versuch ${i} von ${k}`,
    attemptInfo: 'Das Modell würfelt jedes Wort nach seinen eigenen Wahrscheinlichkeiten. Darum kommt bei jedem Versuch etwas anderes heraus.',
    loading: 'Gewichte werden geladen …',
    error: 'Die Gewichte für dieses Alter ließen sich nicht laden.',
    fits: 'Passt auf alle vier Beispiele.',
    hidden: (ok: number, n: number) =>
      ok === n ? `Es stimmt auch bei den ${n} Beispielen, die es nicht gesehen hat.`
        : `Zufallstreffer: Von ${n} weiteren Beispielen stimmen nur ${ok}.`,
    none: (k: number) => `${k} Versuche, keiner passt.`,
    older: 'Etwas älter werden lassen',
    again: 'Noch mal würfeln',
    crash: 'läuft nicht',
    wrong: (n: number) => (n === 0 ? 'falsch' : `${n} von 4`),
    board: 'Welches Wort als Nächstes?',
    boardInfo: 'Alle 41 Wörter der Sprache. Je heller ein Feld, desto wahrscheinlicher hält das Modell dieses Wort an dieser Stelle.',
    boardHint: 'Tipp ein Wort im Programm an, dann siehst du, was zur Wahl stand.',
    end: 'Ende',
    chance: (word: string, p: string) => `„${word}“ mit ${p}`,
    history: 'Bisherige Versuche',
    steps: 'Schritt für Schritt',
    back: 'Zurück zu den Wörtern',
    prev: 'Schritt zurück', next: 'Nächstes Wort',
    start: 'Die Eingabe liegt auf dem Stapel.',
    fail: 'Hier bricht das Programm ab.',
    left: 'Am Ende muss genau ein Ergebnis übrig sein, hier sind es mehr.',
    tooBig: 'Das Ergebnis ist zu groß oder zu lang und zählt nicht.',
    result: 'Das ist das Ergebnis.',
    top: 'oben',
    stack: 'Stapel',
  },
  loop: {
    title: 'So übt es',
    intro: 'Die Erfindungen stammen vom Modell in diesem Alter. Geprüft und gelöst wird gerade wirklich in deinem Browser.',
    invent: 'Es denkt sich Programme aus',
    inventNote: (n: number) => `${n} Erfindungen aus dem Nichts. Tipp eine an, die übrig bleibt.`,
    capNote: (n: number) => `In diesem Alter sind höchstens ${n} Wörter erlaubt.`,
    capInfo: 'Es fängt mit zwei Wörtern an. Erst wenn es genug Aufgaben dieser Länge löst, kommt ein Wort dazu, bis höchstens zehn. Die Länge ist vorgegeben, die Wörter wählt es selbst.',
    check: 'Der Prüfer wirft den Rest raus',
    fates: {
      crash: 'läuft nicht', constant: 'immer gleich', same: 'ändert nichts',
      exam: 'steht in der Prüfung', known: 'doppelt', task: 'wird Aufgabe',
    } satisfies Record<Fate, string>,
    fateInfo: 'Der Prüfer lässt jedes Programm auf 48 Listen laufen. Übrig bleibt nur, was immer läuft, etwas verändert und neu ist. Programme, die sich dabei wie eine Prüfaufgabe verhalten, sind gesperrt, sonst würde es für den Test lernen.',
    noneLeft: 'Von diesen Erfindungen bleibt keine übrig. Stell das Modell oben älter.',
    solve: 'Es löst die eigene Aufgabe',
    solveNote: 'Nur die Beispiele sind sichtbar, nicht das Programm, aus dem sie stammen.',
    solveCount: (hit: number, n: number) => (hit ? `Nach ${n} ${n === 1 ? 'Versuch' : 'Versuchen'} gelöst.` : `${n} Versuche, keiner passt.`),
    relabel: 'Falsch ist auch zu etwas gut',
    relabelNote: 'Ein falscher Versuch, der läuft, ist die richtige Lösung für eine andere Aufgabe. Also wird die Aufgabe ausgetauscht:',
    relabelNone: 'Diesmal gab es keinen falschen Versuch, der läuft.',
    relabelFor: 'ist richtig für',
    learn: 'Dann wird geübt',
    learnNote: (known: string) => `Alles, was übrig bleibt, kommt in den Vorrat. In diesem Alter sind das ${known} verschiedene Aufgaben mit Lösung.`,
    learnRate: (p: string) => `Von seinen Versuchen an eigenen Aufgaben sitzen ${p}.`,
    learnBirth: 'Bei der Geburt ist der Vorrat noch leer.',
    learnInfo: 'Gelernt wird mit frisch gewürfelten Beispielen. Am häufigsten kommen Aufgaben dran, die es etwa jedes zweite Mal schafft. Dieser Schritt lief beim Training, nicht hier im Browser.',
    knownInfo: 'Zwei Programme gelten als gleich, wenn sie auf allen 48 Prüflisten dasselbe ausgeben. Behalten wird das kürzere.',
  },
  results: {
    title: 'Hat es geklappt?',
    lead: (own: Range, blind: number) =>
      `Am Ende löst es ${span(own, (v) => String(pct(v)))} von 100 Aufgaben. Blindes Raten mit gleich vielen Versuchen schafft ${(blind * 100).toLocaleString('de-DE', { maximumFractionDigits: 1 })}.`,
    lost: (never: number, brute: number) =>
      never ? `${never} Aufgaben hat der oben gezeigte Lauf in keinem Alter gelöst. ${brute} davon findet stures Durchprobieren.` : 'Der oben gezeigte Lauf hat jede Aufgabe in mindestens einem Alter gelöst.',
    reach: (cap: number) => (cap < 10 ? `Weit gekommen ist der gezeigte Lauf nicht: Bis zum Schluss durfte er nur Programme mit höchstens ${cap} Wörtern üben, weil er davon zu wenige löste. Viele Prüfaufgaben brauchen mehr.` : ''),
    brute: (p: number, budget: string) => `Stures Durchprobieren aller kurzen Programme löst ${p} von 100, braucht dafür aber bis zu ${budget} Versuche pro Aufgabe.`,
    chart: 'Gelöste Aufgaben über die Rechenzeit',
    chartInfo: 'Jede Linie ist ein kompletter Lauf ab Zufall. Rechenzeit zählt in Wörtern, die durchs Modell gehen; gelernte Wörter zählen dreifach.',
    metric: { solved: 'mit 32 Versuchen', pass1: 'mit einem Versuch' } satisfies Record<Metric, string>,
    metricLabel: 'Gezählt',
    arms: { selfplay: 'Selbst erfunden', random: 'Zufallsprogramme', flood: 'Zufall, 80-mal so viel', nogate: 'Ohne Filter' } as Record<string, string>,
    refs: { blind: (k: string) => `Blind geraten, ${k} Versuche`, brute: 'Durchprobieren' },
    table: 'Als Tabelle', plot: 'Als Kurve',
    seed: (s: number) => `Lauf ${s + 1}`,
    compute: 'Rechenzeit', million: 'Mio.',
    atEnd: 'am Ende',
    noArms: 'Die Vergleichsläufe fehlen in diesen Daten noch.',
    grid: 'Die 100 Prüfaufgaben',
    gridNote: 'Jedes Feld ist eine Aufgabe. Schieb das Alter, dann füllt es sich. Tipp ein Feld an, um sie oben auszuprobieren.',
    gridInfo: 'Dunkel heißt: gleich im ersten Versuch gelöst. Heller heißt: es hat mehr Versuche gebraucht. Leer heißt: nicht gelöst.',
    gridSolved: (tries: number) => (tries === 1 ? 'im ersten Versuch gelöst' : `im ${tries}. Versuch gelöst`),
    gridOpen: 'nicht gelöst',
    tryIt: 'oben ausprobieren',
    claims: 'Was vorher aufgeschrieben wurde',
    claimsInfo: 'Diese Vermutungen standen fest, bevor der erste große Lauf gestartet ist. Ein Unterschied gilt nur, wenn sich die Läufe der beiden Seiten nicht überschneiden. Bei zwei gegen zwei Läufen passiert das auch durch Zufall in einem von drei Fällen. Es ist also ein Hinweis, kein Beweis.',
    outcome: { yes: 'spricht dafür', no: 'spricht dagegen', open: 'offen', missed: 'nicht erreicht' },
  },
  finding: (f: Finding): { claim: string; result: string } => {
    const n = (r: Range) => span(r, (v) => String(pct(v)));
    const versus = (f2: { own: Range; other: Range; verdict: Verdict }, name: string) => {
      const few = f2.own.n < 2 || f2.other.n < 2;
      const gap = Math.abs(f2.own.mean - f2.other.mean) * 100;
      const g = gap.toLocaleString('de-DE', { maximumFractionDigits: 1 });
      const lead = gap < 0.05 ? 'Im Schnitt gleichauf' : f2.own.mean > f2.other.mean ? `Im Schnitt ${g} Aufgaben mehr` : `Im Schnitt ${g} Aufgaben weniger`;
      return `${n(f2.own)} gegen ${n(f2.other)} (${name}). ${lead}, ${few ? 'aber zu wenige Läufe für ein Urteil' : f2.verdict === 'open' ? 'aber die Läufe überschneiden sich' : 'die Läufe überschneiden sich nicht'}.`;
    };
    switch (f.id) {
      case 'H1':
        return { claim: 'Selbst üben bringt deutlich mehr als blind raten.', result: `${n(f.own)} von 100 gegen ${(f.blind * 100).toLocaleString('de-DE', { maximumFractionDigits: 1 })} beim Raten. Raten mit ${f.many.k.toLocaleString('de-DE')} Versuchen schafft ${Math.round(f.many.v * 100)}, erst darüber gilt es hier als deutlich${f.own.n < 2 ? ', und ein einzelner Lauf reicht nicht' : ''}. Wer nur Programme mit höchstens zwei Wörtern rät, kommt damit auf ${Math.round(f.short * 100)}; dieser Vergleich kam erst später dazu.` };
      case 'H2':
        return { claim: 'Selbst erfundene Programme sind besser als gewürfelte.', result: `${versus(f, 'gewürfelt')} Nur das selbst übende Modell lernt auch aus Fehlversuchen; was davon den Unterschied macht, trennt der Vergleich nicht.` };
      case 'H3':
        return { claim: 'Auch gegen 80-mal so viele gewürfelte Programme.', result: versus(f, '80-mal so viel') };
      case 'H4':
        return { claim: 'Ohne Filter und Längengrenze wird es schlechter.', result: versus(f, 'ohne Filter') };
      case 'H5': {
        const s = (r: Range) => span(r, String);
        return { claim: 'Weiterlernen während der Prüfung hilft bei ungelösten Aufgaben.', result: `Von ${f.score.failed} ungelösten schafft es ${s(f.score.learn)} dazu. Ohne Weiterlernen sind es ${s(f.score.frozen)}. Geprüft an einem einzigen trainierten Modell.` };
      }
    }
  },
  dreams: {
    title: 'Es lernt noch während der Prüfung',
    note: 'Bei Aufgaben, die das fertige Modell nicht schafft, darf es an den eigenen Fehlversuchen weiterlernen, nur mit den vier gezeigten Beispielen. Zum Vergleich läuft dasselbe Modell mit eingefrorenen Gewichten.',
    recorded: 'Aufgezeichnet, läuft nicht im Browser',
    learn: 'lernt weiter', frozen: 'eingefroren',
    total: (score: { learn: Range; frozen: Range; failed: number }) =>
      `Von ${score.failed} ungelösten Aufgaben schafft es ${span(score.learn, String)} dazu, eingefroren ${span(score.frozen, String)}.`,
    pick: 'Aufgabe',
    round: (r: number) => `Runde ${r}`,
    near: 'Trefferquote des besten Versuchs',
    nearInfo: 'Wie viele Stellen der vier Ergebnisse beim besten Versuch der Runde schon stimmen.',
    best: 'Bester Versuch',
    solvedAt: (s: string) => `Gelöst nach ${s} Versuchen.`,
    fluke: (s: string) => `Passt nach ${s} Versuchen auf die vier Beispiele, stimmt aber bei weiteren nicht.`,
    unsolved: (s: string) => `Nach ${s} Versuchen nicht gelöst.`,
  },
  notes: {
    title: 'Für alle, die es genau wissen wollen',
    items: (p: { params: string; k: number; seeds: number; hero: number; near: number; clean: number }) => [
      ['Modell', `Transformer mit ${p.params} Gewichten, von Null an trainiert, auf einer CPU. Hier im Browser läuft es in reinem TypeScript, auf 8 Bit gerundet und gegen die PyTorch-Version geprüft.`],
      ['Sprache', '41 Wörter, die auf einem Stapel arbeiten. Höchstens 10 Wörter pro Programm, Ergebnisse von −99 bis 99.'],
      ['Prüfung', '100 Aufgaben, von Hand geschrieben und vor dem ersten Lauf eingefroren. Gesperrt ist in jedem Lauf, was auf allen 48 Prüflisten dasselbe ausgibt wie eine davon. ' + (p.near ? `Bei ${p.near} Aufgaben übte der gezeigte Lauf trotzdem ein fast gleiches Programm, das nur bei seltenen Eingaben abweicht. Ohne diese Aufgaben löst er ${pct(p.clean)} %.` : 'Fast gleiche Programme kamen im gezeigten Lauf nicht vor.')],
      ['Gezeigter Lauf', `Oben siehst du Lauf ${p.hero + 1}${p.seeds > 1 ? ` von ${p.seeds} Läufen; die anderen stehen in der Kurve` : ', den einzigen in diesen Daten'}.`],
    ] as [string, string][],
    limitsTitle: 'Grenzen',
    limits: [
      'Die Sprache ist klein. Was hier klappt, klappt noch lange nicht mit Python.',
      'Die Wörter der Sprache sind vorgegeben, zum Beispiel „sort“. Lernen muss es, sie zusammenzusetzen.',
      'Vier Beispiele lassen manchmal mehrere Regeln zu. Dann kann eine passende Antwort trotzdem falsch sein.',
    ],
    papersTitle: 'Darauf baut es auf',
    name: 'Braid heißt Flechtwerk: Erfinden, Lösen und Aussortieren greifen ineinander. Das Bild stammt von Münchhausen, der sich am eigenen Haar aus dem Sumpf zog.',
  },
  words: {
    '0': 'legt 0 auf den Stapel', '1': 'legt 1 auf den Stapel', '2': 'legt 2 auf den Stapel', '3': 'legt 3 auf den Stapel',
    '4': 'legt 4 auf den Stapel', '5': 'legt 5 auf den Stapel', '10': 'legt 10 auf den Stapel',
    dup: 'verdoppelt das Oberste', swap: 'tauscht die obersten zwei', over: 'holt eine Kopie des Zweiten nach oben', drop: 'wirft das Oberste weg',
    '+': 'zählt zusammen', '-': 'zieht ab', '*': 'nimmt mal', '/': 'teilt und rundet ab', '%': 'Rest beim Teilen',
    lo: 'nimmt jeweils das Kleinere', hi: 'nimmt jeweils das Größere',
    '<': 'kleiner? 1 für ja, 0 für nein', '>': 'größer? 1 für ja, 0 für nein', '=': 'gleich? 1 für ja, 0 für nein',
    keep: 'behält, wo in der Maske keine 0 steht', rev: 'dreht die Liste um', sort: 'sortiert die Liste', uniq: 'streicht Doppelte',
    take: 'nimmt die ersten n', skip: 'lässt die ersten n weg', join: 'hängt zwei Listen aneinander',
    sum: 'zählt die Liste zusammen', prod: 'multipliziert die Liste durch', max: 'größte Zahl', min: 'kleinste Zahl', len: 'zählt die Einträge',
    head: 'erste Zahl', last: 'letzte Zahl', 'scan+': 'laufende Summe', scanhi: 'größte Zahl bis hierher',
    delta: 'Abstände zwischen Nachbarn', iota: 'macht aus n die Liste 0 bis n−1', box: 'macht aus einer Zahl eine Liste', at: 'holt die Zahl an Stelle n',
  } satisfies Record<Word, string>,
};

export type Strings = Omit<typeof de, 'locale'> & { locale: string };

const en: Strings = {
  locale: 'en-GB',
  title: 'A model teaches itself to write programs.',
  titleTry: 'A model tries to teach itself to write programs.',
  sub: 'It gets no dataset at all. It makes up programs, solves its own tasks and learns from what the checker lets through.',
  code: 'Code',
  langLabel: 'Language',
  loading: 'Loading the data.',
  loadError: 'The data could not be loaded.',
  retry: 'Try again',
  infoLabel: (what) => `What does “${what}” mean?`,
  hero: {
    slider: 'Age of the model',
    sliderHint: 'Pull the braid: newborn on the left, fully trained on the right',
    birth: 'Birth',
    minutes: (m) => `${m} min`,
    hours: (h, m) => (m ? `${h} h ${m} min` : `${h} h`),
    old: (t) => `${t} of training`,
    solved: (n, of) => `${n} of ${of} tasks`,
    solvedInfo: (k) => `How many of the 100 test tasks the model solves at this age within ${k} attempts. Only counted when the answer also holds on 16 examples it has not seen.`,
    play: 'Play from birth',
    pause: 'Pause',
    strands: 'The three strands',
    strandNames: { invent: 'Inventing', solve: 'Solving', check: 'Rejecting' },
    strandInfo: {
      invent: 'As thick as the share of inventions that were new and usable. Each strand has its own scale.',
      solve: 'As thick as the share of attempts on its own tasks that were right. Each strand has its own scale.',
      check: 'As thick as the share of inventions that did not run or did nothing. Each strand has its own scale.',
    },
    axis: 'tasks solved',
  },
  task: {
    heading: 'Task', own: 'Your examples', ask: 'Which program turns left into right?',
    pick: 'Another task', write: 'Your own examples', pickTitle: 'Pick a task',
    pickNote: 'Highlighted tasks were solved at this age in the evaluation. Here the model rolls the dice again, so the outcome can differ.',
    close: 'Close', writeTitle: 'Your own examples',
    writeNote: 'Four rows that follow the same rule. 2 to 6 numbers on the left, one number or a list on the right. The model practised with numbers from −9 to 9.',
    input: 'Input', output: 'Result', row: (i) => `Example ${i}`, go: 'Let it solve this',
    problems: {
      empty: 'Something is missing here.', chars: 'Whole numbers only, separated by spaces.', length: 'Please give 2 to 6 numbers.',
      range: 'Only numbers from −99 to 99.', outLength: 'At most 8 numbers.',
    },
  },
  answer: {
    attempt: (i, k) => `Attempt ${i} of ${k}`,
    attemptInfo: 'The model draws every word according to its own probabilities, so each attempt comes out differently.',
    loading: 'Loading weights …', error: 'The weights for this age could not be loaded.',
    fits: 'Fits all four examples.',
    hidden: (ok, n) => (ok === n ? `It also holds on the ${n} examples it has not seen.` : `A lucky hit: only ${ok} of ${n} further examples hold.`),
    none: (k) => `${k} attempts, none of them fits.`,
    older: 'Let it grow a little older', again: 'Roll again', crash: 'does not run',
    wrong: (n) => (n === 0 ? 'wrong' : `${n} of 4`),
    board: 'Which word comes next?',
    boardInfo: 'All 41 words of the language. The brighter a field, the more likely the model thinks this word is at this position.',
    boardHint: 'Tap a word in the program to see what else was possible.',
    end: 'End', chance: (word, p) => `“${word}” at ${p}`, history: 'Attempts so far',
    steps: 'Step by step', back: 'Back to the words', prev: 'Step back', next: 'Next word',
    start: 'The input is on the stack.', fail: 'The program breaks here.',
    left: 'Exactly one result must be left at the end, here there are more.',
    tooBig: 'The result is too large or too long and does not count.',
    result: 'This is the result.', top: 'top', stack: 'Stack',
  },
  loop: {
    title: 'How it practises',
    intro: 'The inventions come from the model at this age. Checking and solving really happen in your browser right now.',
    invent: 'It makes up programs',
    inventNote: (n) => `${n} inventions out of nothing. Tap one that survives.`,
    capNote: (n) => `At this age, at most ${n} words are allowed.`,
    capInfo: 'It starts with two words. Only when it solves enough tasks of that length is one more word allowed, up to ten. The length is set for it, the words are its own choice.',
    check: 'The checker throws out the rest',
    fates: { crash: 'does not run', constant: 'always the same', same: 'changes nothing', exam: 'is on the test', known: 'duplicate', task: 'becomes a task' },
    fateInfo: 'The checker runs every program on 48 lists. Only what always runs, changes something and is new survives. Programs that behave like a test task there are banned, or it would learn the test.',
    noneLeft: 'None of these inventions survives. Make the model older above.',
    solve: 'It solves its own task',
    solveNote: 'It sees only the examples, not the program they came from.',
    solveCount: (hit, n) => (hit ? `Solved after ${n} ${n === 1 ? 'attempt' : 'attempts'}.` : `${n} attempts, none of them fits.`),
    relabel: 'Wrong answers are still good for something',
    relabelNote: 'A wrong attempt that runs is the right answer to a different task. So the task is swapped:',
    relabelNone: 'This time there was no wrong attempt that runs.',
    relabelFor: 'is right for',
    learn: 'Then it practises',
    learnNote: (known) => `Everything that survives goes into the store. At this age that is ${known} different tasks with a solution.`,
    learnRate: (p) => `Of its attempts on its own tasks, ${p} are right.`,
    learnBirth: 'At birth the store is still empty.',
    learnInfo: 'It learns with freshly drawn examples. Tasks it gets right about every second time come up most. This step ran during training, not here in the browser.',
    knownInfo: 'Two programs count as equal when they give the same output on all 48 test lists. The shorter one is kept.',
  },
  results: {
    title: 'Did it work?',
    lead: (own, blind) => `In the end it solves ${span(own, (v) => String(pct(v)))} of 100 tasks. Blind guessing with as many attempts gets ${(blind * 100).toLocaleString('en-GB', { maximumFractionDigits: 1 })}.`,
    lost: (never, brute) => (never ? `The run shown above did not solve ${never} tasks at any age. Plain search finds ${brute} of them.` : 'The run shown above solved every task at some age.'),
    reach: (cap) => (cap < 10 ? `The run shown did not get far: to the end it could only practise programs of at most ${cap} words, because it solved too few of them. Many test tasks need more.` : ''),
    brute: (p, budget) => `Plain search through all short programs solves ${p} of 100, but needs up to ${budget} tries per task.`,
    chart: 'Tasks solved over compute',
    chartInfo: 'Each line is a complete run from random weights. Compute is counted in words passing through the model; learned words count three times.',
    metric: { solved: 'with 32 attempts', pass1: 'with one attempt' }, metricLabel: 'Counted',
    arms: { selfplay: 'Self-invented', random: 'Random programs', flood: 'Random, 80 times as many', nogate: 'No filter' },
    refs: { blind: (k) => `Blind guessing, ${k} attempts`, brute: 'Plain search' },
    table: 'As a table', plot: 'As a chart', seed: (s) => `Run ${s + 1}`, compute: 'Compute', million: 'M', atEnd: 'at the end',
    noArms: 'The comparison runs are not in this data yet.',
    grid: 'The 100 test tasks',
    gridNote: 'Each field is a task. Move the age and it fills up. Tap a field to try that task above.',
    gridInfo: 'Dark means solved on the first attempt. Lighter means it took more attempts. Empty means not solved.',
    gridSolved: (tries) => (tries === 1 ? 'solved on the first attempt' : `solved on attempt ${tries}`),
    gridOpen: 'not solved', tryIt: 'try it above',
    claims: 'What was written down beforehand',
    claimsInfo: 'These guesses were fixed before the first full run started. A difference only counts when the runs of both sides do not overlap. With two runs against two, that also happens by chance in one of three cases, so it is a hint, not proof.',
    outcome: { yes: 'speaks for it', no: 'speaks against it', open: 'open', missed: 'not reached' },
  },
  finding: (f) => {
    const n = (r: Range) => span(r, (v) => String(pct(v)));
    const versus = (f2: { own: Range; other: Range; verdict: Verdict }, name: string) => {
      const few = f2.own.n < 2 || f2.other.n < 2;
      const gap = Math.abs(f2.own.mean - f2.other.mean) * 100;
      const g = gap.toLocaleString('en-GB', { maximumFractionDigits: 1 });
      const lead = gap < 0.05 ? 'Level on average' : f2.own.mean > f2.other.mean ? `${g} more tasks on average` : `${g} fewer tasks on average`;
      return `${n(f2.own)} against ${n(f2.other)} (${name}). ${lead}, ${few ? 'but too few runs to judge' : f2.verdict === 'open' ? 'but the runs overlap' : 'and the runs do not overlap'}.`;
    };
    switch (f.id) {
      case 'H1':
        return { claim: 'Practising alone gets well past blind guessing.', result: `${n(f.own)} of 100 against ${(f.blind * 100).toLocaleString('en-GB', { maximumFractionDigits: 1 })} for guessing. Guessing with ${f.many.k.toLocaleString('en-GB')} attempts gets ${Math.round(f.many.v * 100)}; only more than that counts as well past here${f.own.n < 2 ? ', and one run is not enough' : ''}. Guessing only programs of at most two words gets ${Math.round(f.short * 100)}; that comparison was added later.` };
      case 'H2':
        return { claim: 'Self-invented programs beat random ones.', result: `${versus(f, 'random')} Only the self-taught model also learns from failed attempts; the comparison does not separate the two.` };
      case 'H3':
        return { claim: 'Even against 80 times as many random ones.', result: versus(f, '80 times as many') };
      case 'H4':
        return { claim: 'Without the filter and the length limit it gets worse.', result: versus(f, 'no filter') };
      case 'H5': {
        const s = (r: Range) => span(r, String);
        return { claim: 'Learning during the test helps with unsolved tasks.', result: `Of ${f.score.failed} unsolved tasks it solves ${s(f.score.learn)} more. Without learning it is ${s(f.score.frozen)}. Tested on a single trained model.` };
      }
    }
  },
  dreams: {
    title: 'It keeps learning during the test',
    note: 'On tasks the finished model fails, it may keep learning from its own wrong attempts, using only the four examples shown. For comparison, the same model runs with frozen weights.',
    recorded: 'Recorded, not running in the browser', learn: 'keeps learning', frozen: 'frozen',
    total: (s) => `Of ${s.failed} unsolved tasks it solves ${span(s.learn, String)} more, frozen ${span(s.frozen, String)}.`,
    pick: 'Task', round: (r) => `Round ${r}`, near: 'Match of the best attempt',
    nearInfo: 'How many positions of the four results are already right in the best attempt of the round.',
    best: 'Best attempt', solvedAt: (s) => `Solved after ${s} attempts.`,
    fluke: (s) => `Fits the four examples after ${s} attempts, but fails on others.`,
    unsolved: (s) => `Not solved after ${s} attempts.`,
  },
  notes: {
    title: 'For those who want the details',
    items: (p) => [
      ['Model', `A transformer with ${p.params} weights, trained from scratch on a CPU. In the browser it runs in plain TypeScript, rounded to 8 bits and checked against the PyTorch version.`],
      ['Language', '41 words working on a stack. At most 10 words per program, results from −99 to 99.'],
      ['Test', '100 tasks written by hand and frozen before the first run. Every run bans whatever gives the same output as one of them on all 48 test lists. ' + (p.near ? `For ${p.near} tasks the run shown still practised a nearly equal program that differs only on rare inputs. Without those tasks it solves ${pct(p.clean)} %.` : 'No nearly equal programs came up in the run shown.')],
      ['Run shown', `Above you see run ${p.hero + 1}${p.seeds > 1 ? ` of ${p.seeds} runs; the others are in the chart` : ', the only one in this data'}.`],
    ],
    limitsTitle: 'Limits',
    limits: [
      'The language is small. That it works here does not mean it works for Python.',
      'The words of the language are given, “sort” for example. What it has to learn is putting them together.',
      'Four examples sometimes allow several rules. Then an answer that fits can still be wrong.',
    ],
    papersTitle: 'What it builds on',
    name: 'Inventing, solving and checking are braided into one loop. The picture is Baron Münchhausen, who pulled himself out of a swamp by his own hair.',
  },
  words: {
    '0': 'puts 0 on the stack', '1': 'puts 1 on the stack', '2': 'puts 2 on the stack', '3': 'puts 3 on the stack', '4': 'puts 4 on the stack', '5': 'puts 5 on the stack', '10': 'puts 10 on the stack',
    dup: 'copies the top item', swap: 'swaps the top two', over: 'copies the second item to the top', drop: 'throws the top item away',
    '+': 'adds', '-': 'subtracts', '*': 'multiplies', '/': 'divides and rounds down', '%': 'remainder of a division',
    lo: 'the smaller of each pair', hi: 'the larger of each pair', '<': 'smaller? 1 for yes, 0 for no', '>': 'larger? 1 for yes, 0 for no', '=': 'equal? 1 for yes, 0 for no',
    keep: 'keeps items where the mask is not 0', rev: 'reverses the list', sort: 'sorts the list', uniq: 'removes duplicates',
    take: 'takes the first n', skip: 'leaves out the first n', join: 'joins two lists', sum: 'adds up the list', prod: 'multiplies the list',
    max: 'largest number', min: 'smallest number', len: 'counts the items', head: 'first number', last: 'last number',
    'scan+': 'running total', scanhi: 'largest number so far', delta: 'steps between neighbours', iota: 'turns n into the list 0 to n−1', box: 'turns a number into a list', at: 'gets the number at position n',
  },
};

export const STRINGS: Record<Lang, Strings> = { de, en };
