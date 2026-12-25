import type { Bracket, Finding, RaceResult, Range } from '../data/derive';
import type { Problem } from '../data/examples';
import type { Word } from '../engine/lang';
import { WORDS_DE, WORDS_EN } from './wordHelp';

export type Lang = 'de' | 'en';

const pct = (v: number) => String(Math.round(v * 100));
const span = (r: Range) => (pct(r.min) === pct(r.max) ? pct(r.min) : `${pct(r.min)}–${pct(r.max)}`);
const number = (locale: string) => (v: number, digits = 0) => v.toLocaleString(locale, { maximumFractionDigits: digits });
const times = (n: (v: number, d?: number) => string, f: number) => n(f, f < 10 ? 1 : 0);
/** "3 more on average" in whole tasks, or null when level. */
const lead = (own: Range, other: Range) => {
  const gap = (own.mean - other.mean) * 100;
  return Math.abs(gap) < 0.05 ? null : gap;
};

const n = number('de-DE');
const de = {
  locale: 'de-DE',
  n,
  title: 'Ein Modell bringt sich selbst das Programmieren bei.',
  titleTry: 'Ein Modell versucht, sich selbst das Programmieren beizubringen.',
  sub: 'Kein Mensch hat ihm je ein Programm gezeigt. Mach es am Zopf älter und lass es gegen stures Durchprobieren antreten.',
  code: 'Code',
  langLabel: 'Sprache',
  loading: 'Die Daten werden geladen.',
  loadError: 'Die Daten ließen sich nicht laden.',
  retry: 'Noch mal versuchen',
  infoLabel: (what: string) => `Was heißt „${what}“?`,
  hero: {
    slider: 'Alter des Modells',
    birth: 'Neugeboren',
    minutes: (m: number) => `${m} Min.`,
    hours: (h: number, m: number) => (m ? `${h} Std. ${m} Min.` : `${h} Std.`),
    old: (t: string) => `${t} geübt`,
    solved: (k: number, of: number) => `${k} von ${of} Aufgaben`,
    solvedInfo: (opened: number) =>
      `So viele der 100 Prüfaufgaben löst das Modell in diesem Alter, wenn es höchstens ${opened} Stellen absuchen darf. Gezählt wird nur, was auch bei 16 Beispielen stimmt, die es nicht gesehen hat.`,
    play: 'Von Geburt an abspielen',
    pause: 'Anhalten',
    strands: 'Die drei Strähnen',
    strandNames: { invent: 'Erfinden', search: 'Suchen', shorten: 'Abkürzen' },
    strandInfo: {
      invent: 'So dick wie die Zahl der neuen Aufgaben pro Runde, gewürfelt oder selbst erfunden. Jede Strähne ist für sich skaliert.',
      search: 'So dick wie der Anteil der eigenen Aufgaben, die es beim Suchen löst. Jede Strähne ist für sich skaliert.',
      shorten: 'So dick wie die Zahl der Lösungen, die es pro Runde durch kürzere ersetzt. Jede Strähne ist für sich skaliert.',
    },
    blind: (k: number) => `stures Durchprobieren: ${k}`,
  },
  task: {
    own: 'Deine Beispiele',
    ask: 'Gesucht: ein Programm, das aus links rechts macht',
    pick: 'Andere Aufgabe',
    write: 'Eigene Beispiele',
    pickTitle: 'Such dir eine Aufgabe aus',
    pickNote: 'Gelb markiert ist, was das Modell im gewählten Alter in der Auswertung gelöst hat.',
    close: 'Schließen',
    writeTitle: 'Eigene Beispiele',
    writeNote: 'Vier Zeilen nach derselben Regel. Links 2 bis 6 Zahlen, rechts eine Zahl oder eine Liste. Geübt hat das Modell mit Zahlen von −9 bis 9.',
    input: 'Eingabe', output: 'Ergebnis',
    row: (i: number) => `Beispiel ${i}`,
    go: 'Suchen lassen',
    problems: {
      empty: 'Hier fehlt noch etwas.',
      chars: 'Bitte nur ganze Zahlen, mit Leerzeichen getrennt.',
      length: 'Bitte 2 bis 6 Zahlen.',
      range: 'Bitte nur Zahlen von −99 bis 99.',
      outLength: 'Höchstens 8 Zahlen.',
    } satisfies Record<Problem, string>,
  },
  race: {
    model: 'Das Modell',
    blind: 'Stures Durchprobieren',
    places: (k: number): string => (k === 1 ? 'Stelle abgesucht' : 'Stellen abgesucht'),
    placesInfo: 'Eine Stelle ist ein Zwischenstand auf dem Weg zum Programm. Dort werden alle 41 Wörter der Sprache ausprobiert. Beide Seiten laufen im selben Takt: Stelle für Stelle.',
    loomInfo: 'Jede Spalte ist ein Schritt, jeder Punkt darin eines der 41 Wörter. Jeder Faden ist ein Weg, den die Suche gerade wirklich gegangen ist. Der Zopf ist die Lösung.',
    loom: (who: string, k: number, prog: string | null) => `${who}: ${k} Wege abgesucht. ${prog ? `Gefunden: ${prog}` : 'Noch nichts gefunden.'}`,
    loading: 'Gewichte werden geladen …',
    waiting: 'wartet auf das Modell …',
    searching: 'sucht …',
    none: (k: number) => `Nach ${n(k)} Stellen aufgehört, nichts gefunden.`,
    error: 'Die Gewichte für dieses Alter ließen sich nicht laden.',
    blindError: 'Die Suche ist abgebrochen.',
    right: (k: number) => `Stimmt auch bei ${k} Beispielen, die es nicht gesehen hat.`,
    fits: 'Passt auf alle vier Beispiele.',
    fluke: 'Zufallstreffer: passt auf die vier Beispiele, auf weitere nicht.',
    result: (r: RaceResult, newborn: boolean): string => {
      const places = (k: number) => `${n(k)} ${k === 1 ? 'Stelle' : 'Stellen'}`;
      switch (r.id) {
        case 'less': return `Das Modell kommt mit ${places(r.model)} aus. Stures Durchprobieren braucht ${n(r.blind)}, das ${times(n, r.factor)}-Fache.`;
        case 'more': return `Hier ist das Modell langsamer: ${places(r.model)}. Stures Durchprobieren braucht nur ${n(r.blind)}.`;
        case 'equal': return newborn ? `Gleichstand bei ${places(r.model)}. Neugeboren sucht das Modell genauso blind.` : `Gleichstand: Beide brauchen ${places(r.model)}.`;
        case 'onlyModel': return `Das Modell braucht ${places(r.model)}. Stures Durchprobieren hat nach ${n(r.blind)} noch keine richtige Lösung.`;
        case 'onlyBlind': return `Das Modell findet nach ${places(r.model)} keine richtige Lösung.${newborn ? ' Es sucht noch genauso blind.' : ''} Stures Durchprobieren findet sie nach ${n(r.blind)}.`;
        case 'neither': return `Beide finden keine richtige Lösung, das Modell nach ${places(r.model)}, stures Durchprobieren nach ${n(r.blind)}.`;
      }
    },
    again: 'Rennen wiederholen',
    longer: (k: number) => `Modell bis ${n(k)} Stellen suchen lassen`,
    older: 'Älter machen',
  },
  look: {
    title: 'Was das Modell gerade sieht',
    info: 'Es schaut nie auf den Namen der Aufgabe. Es sieht nur, was bei den vier Beispielen auf dem Stapel liegt und was herauskommen soll. Danach bewertet es alle 41 Wörter.',
    place: (i: number, of: number) => `Stelle ${n(i)} von ${n(of)}`,
    step: (i: number, of: number) => `Schritt ${i} von ${of}`,
    path: 'Lösungsweg', all: 'Alle Stellen', mode: 'Ansicht',
    prev: 'Zurück', next: 'Weiter',
    stack: 'liegt auf dem Stapel', goal: 'soll werden',
    empty: 'leer',
    begin: 'Anfang: Die Eingabe liegt auf dem Stapel.',
    did: (word: string, help: string) => `„${word}“ ${help}.`,
    board: 'Welches Wort als Nächstes?',
    boardInfo: 'Je heller ein Feld, desto mehr hält das Modell von diesem Wort. Neugeboren sind alle Felder gleich hell.',
    rates: (word: string, p: string, help: string) => `„${word}“ bekommt ${p}: ${help}.`,
    done: 'Fertig. Bei allen vier Beispielen liegt genau das gewünschte Ergebnis da.',
    wait: 'Sobald die Suche läuft, siehst du hier jeden Blick des Modells.',
  },
  loop: {
    title: 'So bringt es sich etwas bei',
    intro: 'Am Anfang stehen gewürfelte Programme. Was sie ausrechnen, ist die Aufgabe, das Programm ist die Lösung. Ab da sucht es selbst weiter.',
    short: 'Es kürzt die eigenen Lösungen ab',
    shortNote: 'Zu jeder Übungsaufgabe kennt es schon ein Programm. Trotzdem sucht es noch einmal und behält den kürzeren Weg. Das hier sind echte Funde aus dem Training, die größten zuerst.',
    words: (k: number) => (k === 1 ? '1 Wort' : `${k} Wörter`),
    found: (i: number, of: number, when: string) => `Fund ${i} von ${of}, nach ${when} Training`,
    nextShort: 'Nächster Fund', showLong: 'Langen Weg zeigen', cut: 'Abkürzen',
    proof: 'Gerade hier ausgerechnet: Beide liefern dasselbe.',
    proofInfo: 'Im Training gelten zwei Programme als gleich, wenn sie auf 48 festen Listen dasselbe ausgeben. Hier siehst du drei weitere Listen.',
    noShort: 'In diesen Daten gibt es keine Abkürzungen.',
    detour: 'Jeder Umweg beantwortet eine andere Frage',
    detourNote: (task: string) => `Gesucht war oben „${task}“. Auf dem Weg lagen diese Programme. Sie sind falsch für die Aufgabe, aber richtig für eine andere. So hat es im Training neue Aufgaben samt Lösung bekommen.`,
    detourNone: 'Bei der Suche oben lag nichts Brauchbares am Weg. Nimm eine andere Aufgabe oder ein jüngeres Modell.',
    detourFor: 'ist die Antwort auf',
    learn: 'Dann übt es die Wege',
    learnNote: 'Aus jeder Lösung lernt es Schritt für Schritt: Bei diesem Zwischenstand war dieses Wort richtig. Danach sucht es wieder, hoffentlich ein Stück gezielter.',
    stats: { known: 'Aufgaben mit Lösung', shortened: 'mal abgekürzt', len: 'Wörter pro Lösung im Schnitt' },
    knownInfo: 'So viele verschiedene Aufgaben hat es bis zu diesem Alter: gewürfelt, selbst erfunden oder beim Suchen gefunden. Aufgaben, die auf den 48 festen Listen einer Prüfaufgabe gleichen, sind gesperrt.',
    shortenedInfo: 'So oft hat es bis zu diesem Alter eine bekannte Lösung durch eine kürzere ersetzt.',
    lenInfo: 'Durchschnitt über alle Lösungen, die es in diesem Alter kennt. Der Wert steigt, wenn es längere Aufgaben dazunimmt, und fällt, wenn es abkürzt.',
  },
  results: {
    title: 'Hat es geklappt?',
    lead: (own: Range, opened: number, blind: number) =>
      `Mit ${opened} Stellen pro Aufgabe löst das ausgelernte Modell ${span(own)} von 100 Aufgaben. Stures Durchprobieren schafft damit ${pct(blind)}.`,
    noOwn: 'In diesen Daten fehlt der Hauptlauf noch.',
    single: 'Bisher ist das ein einziger Lauf. Für ein Urteil reicht das nicht.',
    time: 'Gelöste Aufgaben über die Trainingszeit',
    timeInfo: 'Jede Linie ist ein kompletter Lauf ab Zufall. Die gestrichelten Linien zeigen, was stures Durchprobieren mit mehr oder weniger Arbeit löst.',
    timeAxis: 'Trainingszeit',
    work: 'Wie viel Arbeit steckt dahinter?',
    workInfo: 'Nach rechts wird die Arbeit pro Aufgabe jeweils zehnmal so groß. Je weiter links und je höher eine Linie liegt, desto gezielter wird gesucht. Gezählt sind abgesuchte Stellen, nicht Sekunden: Ein Blick des Modells kostet mehr Rechenzeit als eine blinde Stelle.',
    workAxis: 'Stellen pro Aufgabe',
    workMissing: (opened: number) => `Fürs Modell liegt hier nur die Messung mit ${opened} Stellen vor.`,
    arms: { braid: 'Lernt aus der Suche', nosearch: 'Übt nur Zufallsprogramme', noinvent: 'Ohne eigene Erfindungen' } as Record<string, string>,
    blind: 'Durchprobieren',
    blindRef: (k: number) => `Durchprobieren, ${n(k)} Stellen`,
    table: 'Als Tabelle', plot: 'Als Kurve',
    nth: (i: number) => `Lauf ${i}`,
    noArms: 'Der Vergleichslauf ohne Suche fehlt in diesen Daten noch.',
    claims: 'Was sich daraus sagen lässt',
    claimsInfo: 'Ein Ja oder Nein gibt es nur, wenn sich die Läufe der beiden Seiten nicht überschneiden. Bei wenigen Läufen ist auch das ein Hinweis, kein Beweis.',
    outcome: { ahead: 'ja', behind: 'nein', open: 'offen' },
    grid: 'Die 100 Prüfaufgaben',
    gridNote: 'Jedes Feld ist eine Aufgabe. Verschieb das Alter und schau, was dazukommt. Tipp ein Feld an, dann läuft das Rennen oben damit.',
    gridInfo: (wide: boolean) => `Dunkel heißt: schnell gelöst. Hell heißt: gelöst, aber nach vielen Stellen. Leer heißt: nicht gelöst.${wide ? ' In der Auswertung sucht das Modell acht Stellen auf einmal ab, oben immer nur eine. Darum kann es dort anders ausgehen.' : ''}`,
    gridSolved: 'gelöst', gridOpen: 'nicht gelöst',
    gridBlind: (k: number | null) => (k === null ? 'Durchprobieren schafft sie auch mit dem größten Budget nicht.' : `Durchprobieren schafft sie mit höchstens ${n(k)} Stellen.`),
    tryIt: 'oben ausprobieren',
  },
  finding: (f: Finding): { claim: string; result: string } => {
    switch (f.id) {
      case 'blind':
        return {
          claim: 'Löst es mehr als stures Durchprobieren mit gleich viel Arbeit?',
          result: `${span(f.own)} von 100 gegen ${pct(f.blind)}. ${f.own.n < 2 ? (f.verdict === 'behind' ? 'Der einzige Lauf liegt nicht darüber.' : 'Der einzige Lauf liegt darüber, aber einer reicht nicht für ein Ja.') : f.verdict === 'ahead' ? `Alle ${f.own.n} Läufe liegen darüber.` : f.verdict === 'behind' ? 'Kein Lauf liegt darüber.' : 'Nicht jeder Lauf liegt darüber.'}`,
        };
      case 'work':
        return { claim: 'Spart es dem Suchen Arbeit?', result: `${f.weakest * 100 < 0.5 ? 'Der schwächste Lauf löst nichts.' : `Der schwächste Lauf löst ${pct(f.weakest)} Aufgaben.`} ${bracketDe(f.bracket)}` };
      case 'arm': {
        const gap = lead(f.own, f.other);
        const few = f.own.n < 2 || f.other.n < 2;
        const name = f.arm === 'nosearch' ? 'mit Zufallsprogrammen' : f.arm === 'noinvent' ? 'ohne eigene Erfindungen' : f.arm;
        return {
          claim: f.arm === 'nosearch' ? 'Hilft es, aus der eigenen Suche zu lernen?' : f.arm === 'noinvent' ? 'Helfen eigene Erfindungen?' : `Besser als „${f.arm}“?`,
          result: `${span(f.own)} gegen ${span(f.other)} ${name}. ${gap === null ? 'Im Schnitt gleichauf' : `Im Schnitt ${n(Math.abs(gap), 1)} ${gap > 0 ? 'mehr' : 'weniger'}`}, ${few ? 'aber es sind zu wenige Läufe für ein Urteil' : f.verdict === 'open' ? 'aber die Läufe überschneiden sich' : 'und die Läufe überschneiden sich nicht'}.${f.arm === 'nosearch' ? ' Diesem Vergleich fehlen Suche und eigene Erfindungen zugleich.' : ''}`,
        };
      }
    }
  },
  before: {
    title: 'Der erste Anlauf ging schief',
    text: (o: { solved: string; goal: number; stuck: number; longer: number }) =>
      `In der ersten Version schrieb das Modell ganze Programme blind hin und löste ${o.solved} von 100 Aufgaben. Das Ziel von ${o.goal} war vorher festgelegt und wurde verfehlt.`,
    why: (stuck: number, longer: number) =>
      `Es blieb bei Programmen mit ${stuck} Wörtern hängen, dabei waren ${longer} der Aufgaben mit vier oder mehr Wörtern geschrieben. Deshalb schaut es jetzt nach jedem Wort, was herausgekommen ist, statt bis zum Ende zu raten.`,
    first: (i: number) => `Erste Version, Lauf ${i}`, now: (i: number) => `Jetzt, Lauf ${i}`,
    goal: (k: number) => `Ziel: ${k}`,
    note: (attempts: number, opened: number) => `Dieselben 100 Aufgaben, aber anderes Maß: damals ${attempts} geschriebene Programme pro Aufgabe, heute ${opened} abgesuchte Stellen. Ein fairer Zweikampf ist das nicht.`,
  },
  notes: {
    title: 'Für alle, die es genau wissen wollen',
    items: (p: { params: string; layers: number; dim: number; minutes: string; runs: number; opened: number }) => [
      ['Modell', `Transformer mit ${p.params} Gewichten (${p.layers} ${p.layers === 1 ? 'Schicht' : 'Schichten'}, Breite ${p.dim}), ab Zufall trainiert, auf einem Prozessorkern, ${p.minutes} Rechenzeit pro Lauf. Hier im Browser läuft es in reinem TypeScript, auf 8 Bit gerundet und gegen die PyTorch-Version geprüft.`],
      ['Suche', 'Bestensuche über Zwischenstände. Als Nächstes kommt immer die Stelle dran, deren Weg das Modell am wahrscheinlichsten findet. Schon gesehene Zwischenstände fallen weg. Ohne Modell ist dieselbe Suche eine Breitensuche; das ist der Gegner im Rennen.'],
      ['Lernen', 'Vorhersage des nächsten Wortes aus dem Zwischenstand. Lösungen und Umwege aus der Suche kommen in den Vorrat, je Verhalten bleibt nur das kürzeste Programm.'],
      ['Sprache', '41 Wörter, die auf einem Stapel arbeiten. Höchstens 10 Wörter pro Programm, Ergebnisse von −99 bis 99.'],
      ['Prüfung', '100 Aufgaben, von Hand geschrieben und vor dem ersten Training eingefroren. Programme, die eine davon lösen, kommen nicht ins Training, auch nicht als Endstück eines längeren. Ausnahme: Aufgaben mit ein oder zwei Wörtern dürfen als Endstück vorkommen, sonst wären die Wörter selbst nicht lernbar.'],
      ['Gezeigter Lauf', p.runs > 1 ? `Oben siehst du Lauf 1 von ${p.runs}. Die anderen stehen in den Kurven.` : 'Oben siehst du den einzigen Lauf in diesen Daten.'],
    ] as [string, string][],
    limitsTitle: 'Grenzen',
    limits: [
      'Die Sprache ist klein. Was hier klappt, klappt noch lange nicht mit Python.',
      'Die Wörter sind vorgegeben, zum Beispiel „sort“. Lernen muss es, sie zusammenzusetzen.',
      'Gezählt werden abgesuchte Stellen, nicht Sekunden. Jeder Blick des Modells kostet zusätzliche Rechenzeit.',
      'Vier Beispiele lassen manchmal mehrere Regeln zu. Dann kann eine passende Antwort trotzdem falsch sein.',
    ],
    papersTitle: 'Darauf baut es auf',
    name: 'Braid heißt Zopf: Erfinden, Suchen und Abkürzen greifen ineinander. Das Bild stammt von Münchhausen, der sich am eigenen Haar aus dem Sumpf zog.',
  },
  words: WORDS_DE as Record<Word, string>,
};

function bracketDe({ over, upTo }: Bracket): string {
  if (over === null) return `Dafür braucht stures Durchprobieren höchstens ${n(upTo ?? 0)} Stellen, also keine Ersparnis.`;
  if (upTo === null) return `So viel schafft stures Durchprobieren selbst mit ${n(over)} Stellen nicht.`;
  return `Dafür braucht stures Durchprobieren mehr als ${n(over)} und höchstens ${n(upTo)} Stellen.`;
}

export type Strings = typeof de;

const e = number('en-GB');
const en: Strings = {
  locale: 'en-GB',
  n: e,
  title: 'A model teaches itself to write programs.',
  titleTry: 'A model tries to teach itself to write programs.',
  sub: 'No human ever showed it a program. Pull the braid to make it older and race it against plain trial and error.',
  code: 'Code',
  langLabel: 'Language',
  loading: 'Loading the data.',
  loadError: 'The data could not be loaded.',
  retry: 'Try again',
  infoLabel: (what) => `What does “${what}” mean?`,
  hero: {
    slider: 'Age of the model',
    birth: 'Newborn',
    minutes: (m) => `${m} min`,
    hours: (h, m) => (m ? `${h} h ${m} min` : `${h} h`),
    old: (t) => `${t} of practice`,
    solved: (k, of) => `${k} of ${of} tasks`,
    solvedInfo: (opened) => `How many of the 100 test tasks the model solves at this age when it may search at most ${opened} places. Only counted when the answer also holds on 16 examples it has not seen.`,
    play: 'Play from birth', pause: 'Pause',
    strands: 'The three strands',
    strandNames: { invent: 'Inventing', search: 'Searching', shorten: 'Shortening' },
    strandInfo: {
      invent: 'As thick as the number of new tasks per round, random or self-invented. Each strand has its own scale.',
      search: 'As thick as the share of its own tasks it solves by searching. Each strand has its own scale.',
      shorten: 'As thick as the number of solutions it replaces with shorter ones per round. Each strand has its own scale.',
    },
    blind: (k) => `trial and error: ${k}`,
  },
  task: {
    own: 'Your examples', ask: 'Wanted: a program that turns left into right',
    pick: 'Another task', write: 'Your own examples', pickTitle: 'Pick a task',
    pickNote: 'Yellow marks what the model solved at this age in the evaluation.',
    close: 'Close', writeTitle: 'Your own examples',
    writeNote: 'Four rows that follow the same rule. 2 to 6 numbers on the left, one number or a list on the right. The model practised with numbers from −9 to 9.',
    input: 'Input', output: 'Result', row: (i) => `Example ${i}`, go: 'Start the search',
    problems: {
      empty: 'Something is missing here.', chars: 'Whole numbers only, separated by spaces.', length: 'Please give 2 to 6 numbers.',
      range: 'Only numbers from −99 to 99.', outLength: 'At most 8 numbers.',
    },
  },
  race: {
    model: 'The model', blind: 'Trial and error',
    places: (k) => (k === 1 ? 'place searched' : 'places searched'),
    placesInfo: 'A place is an intermediate state on the way to a program. All 41 words of the language are tried there. Both sides run in step, place by place.',
    loomInfo: 'Each column is a step, each dot in it one of the 41 words. Each thread is a path the search really took just now. The braid is the solution.',
    loom: (who, k, prog) => `${who}: ${k} paths searched. ${prog ? `Found: ${prog}` : 'Nothing found yet.'}`,
    loading: 'Loading weights …', waiting: 'waiting for the model …', searching: 'searching …',
    none: (k) => `Stopped after ${e(k)} places, nothing found.`,
    error: 'The weights for this age could not be loaded.', blindError: 'The search broke off.',
    right: (k) => `Also holds on ${k} examples it has not seen.`,
    fits: 'Fits all four examples.',
    fluke: 'A lucky hit: fits the four examples but not further ones.',
    result: (r, newborn) => {
      const places = (k: number) => `${e(k)} ${k === 1 ? 'place' : 'places'}`;
      switch (r.id) {
        case 'less': return `The model gets by with ${places(r.model)}. Trial and error needs ${e(r.blind)}, ${times(e, r.factor)} times as many.`;
        case 'more': return `Here the model is slower: ${places(r.model)}. Trial and error needs only ${e(r.blind)}.`;
        case 'equal': return newborn ? `A tie at ${places(r.model)}. A newborn model searches just as blindly.` : `A tie: both need ${places(r.model)}.`;
        case 'onlyModel': return `The model needs ${places(r.model)}. Trial and error has no right answer after ${e(r.blind)}.`;
        case 'onlyBlind': return `The model has no right answer after ${places(r.model)}.${newborn ? ' It still searches just as blindly.' : ''} Trial and error finds it after ${e(r.blind)}.`;
        case 'neither': return `Neither finds a right answer, the model after ${places(r.model)}, trial and error after ${e(r.blind)}.`;
      }
    },
    again: 'Run the race again', longer: (k) => `Let the model search up to ${e(k)} places`, older: 'Make it older',
  },
  look: {
    title: 'What the model sees right now',
    info: 'It never sees the name of the task. It only sees what is on the stack for the four examples and what should come out. Then it rates all 41 words.',
    place: (i, of) => `Place ${e(i)} of ${e(of)}`, step: (i, of) => `Step ${i} of ${of}`,
    path: 'Solution', all: 'All places', mode: 'View', prev: 'Back', next: 'Next',
    stack: 'on the stack', goal: 'wanted', empty: 'empty',
    begin: 'Start: the input is on the stack.',
    did: (word, help) => `“${word}” ${help}.`,
    board: 'Which word comes next?',
    boardInfo: 'The brighter a field, the more the model thinks of this word. For a newborn, all fields are equally bright.',
    rates: (word, p, help) => `“${word}” gets ${p}: ${help}.`,
    done: 'Done. All four examples end in exactly the wanted result.',
    wait: 'Once the search runs, you can see every look of the model here.',
  },
  loop: {
    title: 'How it teaches itself',
    intro: 'It starts from random programs. What they compute is the task, the program is the solution. From there it searches on by itself.',
    short: 'It shortens its own solutions',
    shortNote: 'For every practice task it already knows one program. It searches again anyway and keeps the shorter path. These are real finds from training, the largest first.',
    words: (k) => (k === 1 ? '1 word' : `${k} words`),
    found: (i, of, when) => `Find ${i} of ${of}, after ${when} of training`,
    nextShort: 'Next find', showLong: 'Show the long path', cut: 'Shorten',
    proof: 'Computed here just now: both give the same.',
    proofInfo: 'In training, two programs count as equal when they give the same output on 48 fixed lists. Here you see three more lists.',
    noShort: 'There are no shortcuts in this data.',
    detour: 'Every detour answers a different question',
    detourNote: (task) => `Above, the search was for “${task}”. These programs lay on the way. They are wrong for that task but right for another one. In training, this is how it got new tasks together with a solution.`,
    detourNone: 'The search above came across nothing useful. Pick another task or a younger model.',
    detourFor: 'is the answer to',
    learn: 'Then it practises the paths',
    learnNote: 'It learns from every solution step by step: in this state, this word was right. Then it searches again, hopefully a little more to the point.',
    stats: { known: 'tasks with a solution', shortened: 'times shortened', len: 'words per solution on average' },
    knownInfo: 'So many different tasks it has up to this age: random, self-invented or found while searching. Tasks that match a test task on the 48 fixed lists are banned.',
    shortenedInfo: 'How often it has replaced a known solution with a shorter one up to this age.',
    lenInfo: 'Average over all solutions it knows at this age. It rises when longer tasks are added and falls when solutions get shorter.',
  },
  results: {
    title: 'Did it work?',
    lead: (own, opened, blind) => `With ${opened} places per task, the fully trained model solves ${span(own)} of 100 tasks. Trial and error gets ${pct(blind)} with the same work.`,
    noOwn: 'The main run is not in this data yet.',
    single: 'So far this is a single run. That is not enough for a verdict.',
    time: 'Tasks solved over training time',
    timeInfo: 'Each line is a complete run from random weights. The dashed lines show what trial and error solves with more or less work.',
    timeAxis: 'Training time',
    work: 'How much work does it take?',
    workInfo: 'Each step to the right means ten times the work per task. The further left and the higher a line, the more focused the search. Counted are places searched, not seconds: one look of the model takes more computing time than one blind place.',
    workAxis: 'Places per task',
    workMissing: (opened) => `For the model there is only the measurement with ${opened} places here.`,
    arms: { braid: 'Learns from searching', nosearch: 'Practises random programs only', noinvent: 'Without its own inventions' },
    blind: 'Trial and error', blindRef: (k) => `Trial and error, ${e(k)} places`,
    table: 'As a table', plot: 'As a chart', nth: (i) => `Run ${i}`,
    noArms: 'The comparison run without searching is not in this data yet.',
    claims: 'What this shows and what it does not',
    claimsInfo: 'A yes or no is only given when the runs of both sides do not overlap. With few runs, even that is a hint, not proof.',
    outcome: { ahead: 'yes', behind: 'no', open: 'open' },
    grid: 'The 100 test tasks',
    gridNote: 'Each field is a task. Move the age and see what is added. Tap a field to run the race above with it.',
    gridInfo: (wide) => `Dark means solved quickly. Light means solved, but after many places. Empty means not solved.${wide ? ' In the evaluation the model searches eight places at a time, above always one. The outcome there can differ.' : ''}`,
    gridSolved: 'solved', gridOpen: 'not solved',
    gridBlind: (k) => (k === null ? 'Trial and error does not solve it even with the largest budget.' : `Trial and error solves it within ${e(k)} places.`),
    tryIt: 'try it above',
  },
  finding: (f) => {
    switch (f.id) {
      case 'blind':
        return {
          claim: 'Does it solve more than trial and error with the same work?',
          result: `${span(f.own)} of 100 against ${pct(f.blind)}. ${f.own.n < 2 ? (f.verdict === 'behind' ? 'The only run is not above it.' : 'The only run is above it, but one is not enough for a yes.') : f.verdict === 'ahead' ? `All ${f.own.n} runs are above it.` : f.verdict === 'behind' ? 'No run is above it.' : 'Not every run is above it.'}`,
        };
      case 'work':
        return { claim: 'Does it save the search work?', result: `${f.weakest * 100 < 0.5 ? 'The weakest run solves nothing.' : `The weakest run solves ${pct(f.weakest)} tasks.`} ${bracketEn(f.bracket)}` };
      case 'arm': {
        const gap = lead(f.own, f.other);
        const few = f.own.n < 2 || f.other.n < 2;
        const name = f.arm === 'nosearch' ? 'with random programs' : f.arm === 'noinvent' ? 'without its own inventions' : f.arm;
        return {
          claim: f.arm === 'nosearch' ? 'Does it help to learn from its own search?' : f.arm === 'noinvent' ? 'Do its own inventions help?' : `Better than “${f.arm}”?`,
          result: `${span(f.own)} against ${span(f.other)} ${name}. ${gap === null ? 'Level on average' : `${e(Math.abs(gap), 1)} ${gap > 0 ? 'more' : 'fewer'} on average`}, ${few ? 'but there are too few runs to judge' : f.verdict === 'open' ? 'but the runs overlap' : 'and the runs do not overlap'}.${f.arm === 'nosearch' ? ' That comparison lacks both the search and its own inventions.' : ''}`,
        };
      }
    }
  },
  before: {
    title: 'The first attempt failed',
    text: (o) => `In the first version the model wrote whole programs blind and solved ${o.solved} of 100 tasks. The goal of ${o.goal} was set beforehand and was missed.`,
    why: (stuck, longer) => `It got stuck at programs of ${stuck} words, while ${longer} of the tasks were written with four words or more. So now it looks at the outcome after every word instead of guessing to the end.`,
    first: (i) => `First version, run ${i}`, now: (i) => `Now, run ${i}`, goal: (k) => `Goal: ${k}`,
    note: (attempts, opened) => `The same 100 tasks, but a different measure: ${attempts} written programs per task then, ${opened} places searched now. This is not a fair duel.`,
  },
  notes: {
    title: 'For those who want the details',
    items: (p) => [
      ['Model', `A transformer with ${p.params} weights (${p.layers} ${p.layers === 1 ? 'layer' : 'layers'}, width ${p.dim}), trained from random weights on one CPU core, ${p.minutes} of computing time per run. In the browser it runs in plain TypeScript, rounded to 8 bits and checked against the PyTorch version.`],
      ['Search', 'Best-first search over intermediate states. The next place is always the one whose path the model finds most likely. States seen before are dropped. Without a model the same search is a breadth-first search; that is the opponent in the race.'],
      ['Learning', 'Predicting the next word from the state. Solutions and detours from the search go into the store, and only the shortest program per behaviour is kept.'],
      ['Language', '41 words working on a stack. At most 10 words per program, results from −99 to 99.'],
      ['Test', '100 tasks written by hand and frozen before the first training. Programs that solve one of them are kept out of training, also as the ending of a longer one. Exception: tasks of one or two words may appear as an ending, or the words themselves could not be learned.'],
      ['Run shown', p.runs > 1 ? `Above you see run 1 of ${p.runs}. The others are in the charts.` : 'Above you see the only run in this data.'],
    ],
    limitsTitle: 'Limits',
    limits: [
      'The language is small. That it works here does not mean it works for Python.',
      'The words are given, “sort” for example. What it has to learn is putting them together.',
      'Counted are places searched, not seconds. Every look of the model costs extra computing time.',
      'Four examples sometimes allow several rules. Then an answer that fits can still be wrong.',
    ],
    papersTitle: 'What it builds on',
    name: 'Inventing, searching and shortening are braided into one loop. The picture is Baron Münchhausen, who pulled himself out of a swamp by his own hair.',
  },
  words: WORDS_EN,
};

function bracketEn({ over, upTo }: Bracket): string {
  if (over === null) return `Trial and error needs at most ${e(upTo ?? 0)} places for that, so nothing is saved.`;
  if (upTo === null) return `Trial and error does not get there even with ${e(over)} places.`;
  return `Trial and error needs more than ${e(over)} and at most ${e(upTo)} places for that.`;
}

export const STRINGS: Record<Lang, Strings> = { de, en };
