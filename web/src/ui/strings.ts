import type { AskGoals, Finding, Goals, Level, RaceResult, Range, Shown, Verdict } from '../data/derive';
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
  title: 'Ein Modell lernt programmieren. Ganz von null.',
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
    minutes: (m: number) => (m < 1 ? 'unter 1 Min.' : `${m} Min.`),
    hours: (h: number, m: number) => (m ? `${h} Std. ${m} Min.` : `${h} Std.`),
    old: (t: string) => `${t} geübt`,
    solved: (k: number, of: number) => `${k} von ${of} Aufgaben`,
    solvedInfo: (opened: number) =>
      `So viele der 100 Prüfaufgaben löst das Modell in diesem Alter, wenn es höchstens ${opened} Stellen absuchen darf. Gezählt wird nur, was auch bei 16 Beispielen stimmt, die es nicht gesehen hat.`,
    play: 'Von Geburt an abspielen',
    pause: 'Anhalten',
    sameAsBlind: 'genau so viele schafft stures Durchprobieren',
    strands: 'Die drei Strähnen',
    strandNames: { collect: 'Sammeln', search: 'Suchen', shorten: 'Abkürzen' },
    strandInfo: {
      collect: 'So dick wie die Zahl der neuen Aufgaben pro Runde, gewürfelt oder als Umweg beim Suchen gefunden. Jede Strähne ist für sich skaliert.',
      search: 'So dick wie der Anteil der eigenen Aufgaben, die es beim Suchen löst. Jede Strähne ist für sich skaliert.',
      shorten: 'So dick wie die Zahl der Lösungen, die es pro Runde durch kürzere ersetzt. Jede Strähne ist für sich skaliert.',
    },
    blind: (k: number) => `stures Durchprobieren: ${k}`,
  },
  task: {
    own: 'Deine Beispiele',
    ask: 'Gesucht: ein Programm, das aus links rechts macht',
    easy: 'Zum Einstieg eine Aufgabe, die das Modell gut kann. Viele andere gehen schlechter aus.',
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
    average: (own: number, blind: number, opened: number): string =>
      `${own > blind ? 'Im Schnitt ist der Abstand viel kleiner' : 'Das ist eine Ausnahme'}: Mit ${opened} Stellen löst das Modell ${pct(own)} von 100 Aufgaben, Durchprobieren ${pct(blind)}.`,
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
    under: (p: string) => `weniger als ${p}`,
    rates: (word: string, p: string, help: string) => `„${word}“ bekommt ${p}. Es ${help}.`,
    done: 'Fertig. Bei allen vier Beispielen liegt genau das gewünschte Ergebnis da.',
    wait: 'Sobald die Suche läuft, siehst du hier jeden Blick des Modells.',
  },
  asking: {
    title: 'Es fragt zurück',
    intro: 'Auf vier Beispiele passen oft mehrere Programme. Statt zu raten, sucht es die Liste, bei der sich seine Kandidaten am stärksten uneinig sind, und fragt dich.',
    rule: 'Die Regel kennst nur du:',
    chosen: 'Eine Aufgabe, bei der die Rückfrage hilft. Bei vielen anderen ändert sie nichts.',
    yours: 'deine Antwort',
    other: 'Nächstes Beispiel', reset: 'Antworten löschen',
    collecting: 'Sammelt alle Programme, die passen …',
    count: (k: number, ways: number, shown: number): string =>
      `${n(k)} Programme passen auf alles bisher. ${ways < 2 ? 'Bei dieser Liste liefern manche gar kein Ergebnis. Stimmt die Antwort der anderen?' : `Hier sagen sie ${n(ways)} verschiedene Dinge.`}${ways > shown ? ` Das sind die ${n(shown)}, an die es am meisten glaubt.` : ''}`,
    info: (opened: number) => `Das fertig trainierte Modell sucht hier weiter, wenn schon ein Programm passt, bis es ${n(opened)} Stellen abgesucht hat. Dann rechnen alle Kandidaten 64 zufällige Listen durch. Gefragt wird nach der Liste, deren Antwort am meisten verrät.`,
    question: 'Was soll herauskommen bei',
    says: (k: number) => (k === 1 ? 'sagt' : `sagen ${n(k)} Programme, zum Beispiel`),
    none: 'Etwas anderes', type: 'Dann sag es ihm: eine Zahl oder eine Liste', send: 'Antworten',
    agree: (k: number) => (k === 1 ? 'Ein Programm ist übrig. Keine Fragen mehr.' : `${n(k)} Programme sind übrig, und sie sind sich einig. Keine Fragen mehr.`),
    right: (k: number) => `Stimmt auch bei ${k} Beispielen, die es nicht gesehen hat.`,
    wrong: (asked: number): string => (asked ? 'Passt zu allem, was es weiß, aber nicht zu den Beispielen, die es nicht gesehen hat. Vielleicht war eine Antwort anders gemeint, oder das richtige Programm war nicht dabei.' : 'Passt auf die vier Beispiele, auf weitere nicht. Das richtige Programm war vermutlich nicht unter den Kandidaten.'),
    before: 'Ohne Rückfrage hätte es geantwortet:',
    beforeWrong: '. Das wäre falsch gewesen.',
    lost: 'Keiner der Kandidaten kommt auf diese Antwort. Wenn sie stimmt, war das richtige Programm nicht dabei.',
    nothing: (k: number) => `Nach ${n(k)} Stellen passt kein einziges Programm. Dann gibt es auch nichts zu fragen.`,
    chart: 'Was bringt eine Frage?',
    chartInfo: (opened: number) => `Gemessen an den 100 Prüfaufgaben mit ${n(opened)} Stellen pro Aufgabe. Die Antworten kamen vom richtigen Programm, nicht von einem Menschen.`,
    axis: 'Höchstens so viele Fragen',
    chosenLine: 'Modell, Frage selbst gewählt', randomLine: 'Modell, Frage ausgelost', blindLine: 'Durchprobieren, Frage gewählt',
    result: (none: Range, one: Range, random: Range, blind: number) =>
      `Eine selbst gewählte Frage bringt das Modell von ${span(none)} auf ${span(one)} von 100. Mit einer ausgelosten sind es ${span(random)}, stures Durchprobieren kommt mit einer gewählten auf ${pct(blind)}.`,
    later: (k: number, chosen: Range, random: Range) => `Nach ${n(k)} Fragen schrumpft der Vorsprung gegen das Auslosen: ${span(chosen)} gegen ${span(random)}.`,
    control: (r: Range) => `Das Vergleichsmodell, das nur Zufallsprogramme geübt hat, kommt mit einer gewählten Frage auf ${span(r)}.`,
    goals: (g: AskGoals): string => {
      const w = (ok: boolean) => (ok ? 'erreicht' : 'verfehlt');
      return `Drei Ziele standen vorher fest: besser als eine ausgeloste Frage (${w(g.random)}), besser als Durchprobieren mit Frage (${w(g.blind)}), und eine Frage bringt mehr als vier zusätzliche Beispiele, also mehr als ${pct(g.bar)} (${w(g.examples)}). Ein Ziel gilt nur, wenn beide Läufe es schaffen.`;
    },
    fair: 'Jede Antwort ist zusätzliches Wissen. Mit den Zahlen ohne Rückfrage weiter unten ist das deshalb nicht direkt vergleichbar.',
  },
  loop: {
    title: 'So übt es',
    intro: 'Am Anfang stehen gewürfelte Programme. Was sie ausrechnen, ist die Aufgabe, das Programm ist die Lösung. Dazu kommt, was es beim Suchen selbst findet.',
    helped: (v: Verdict): string => (v === 'ahead' ? 'Aus der eigenen Suche zu lernen hat im Vergleich etwas gebracht. Die Zahlen stehen weiter unten.'
      : v === 'behind' ? 'Aus der eigenen Suche zu lernen hat nicht geholfen: Wer nur mit Zufallsprogrammen übt, löst mehr. Die Zahlen stehen weiter unten.'
        : 'Aus der eigenen Suche zu lernen hat nicht messbar geholfen: Nur mit Zufallsprogrammen zu üben bringt ungefähr gleich viel. Die Zahlen stehen weiter unten.'),
    short: 'Es kürzt die eigenen Lösungen ab',
    shortNote: 'Zu jeder Übungsaufgabe kennt es schon ein Programm. Trotzdem sucht es noch einmal und behält den kürzeren Weg. Das hier ist eine Auswahl echter Funde aus dem Training, die größten zuerst.',
    words: (k: number) => (k === 1 ? '1 Wort' : `${k} Wörter`),
    found: (i: number, of: number, when: string) => `Fund ${i} von ${of}, Trainingszeit: ${when}`,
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
    knownInfo: 'So viele verschiedene Aufgaben hat es bis zu diesem Alter: gewürfelt oder als Umweg beim Suchen gefunden. Aufgaben, die auf den 48 festen Listen einer Prüfaufgabe gleichen, sind gesperrt.',
    shortenedInfo: 'So oft hat es bis zu diesem Alter eine bekannte Lösung durch eine kürzere ersetzt.',
    lenInfo: 'Durchschnitt über alle Lösungen, die es in diesem Alter kennt. Der Wert steigt, wenn es längere Aufgaben dazunimmt, und fällt, wenn es abkürzt.',
  },
  results: {
    title: 'Hat es geklappt?',
    lead: (own: Range, opened: number, blind: number) =>
      `Mit ${opened} Stellen pro Aufgabe löst das ausgelernte Modell ${span(own)} von 100 Aufgaben. Stures Durchprobieren schafft damit ${pct(blind)}.`,
    goals: (g: Goals): string => {
      if (!g.total) return '';
      const word = (k: number) => ['keins', 'eins', 'zwei', 'drei'][k] ?? n(k);
      const close = g.narrow === 0 ? '' : g.missed === 1 ? ', aber knapp' : g.narrow === 1 ? ', eines davon knapp' : `, ${word(g.narrow)} davon knapp`;
      if (g.total > 1 && g.missed === g.total) return `Alle ${word(g.total)} vorher gesetzten Ziele hat es verfehlt${close}.`;
      if (g.total > 1 && g.met === g.total) return `Alle ${word(g.total)} vorher gesetzten Ziele hat es erreicht.`;
      const open = g.total - g.met - g.missed;
      return `Vorher gesetzte Ziele: ${word(g.met)} erreicht, ${word(g.missed)} verfehlt${close}${open ? `, ${word(open)} noch offen` : ''}.`;
    },
    noOwn: 'In diesen Daten fehlt der Hauptlauf noch.',
    single: 'Bisher ist das ein einziger Lauf. Für ein Urteil reicht das nicht.',
    time: 'Gelöste Aufgaben über die Trainingszeit',
    timeInfo: 'Jede Linie ist ein kompletter Lauf ab Zufall. Die gestrichelten Linien zeigen, was stures Durchprobieren mit mehr oder weniger Arbeit löst.',
    timeAxis: 'Trainingszeit',
    work: 'Wie viel Arbeit steckt dahinter?',
    workInfo: 'Nach rechts wird die Arbeit pro Aufgabe jeweils zehnmal so groß. Je weiter links und je höher eine Linie liegt, desto gezielter wird gesucht. Gezählt sind abgesuchte Stellen, nicht Sekunden: Ein Blick des Modells kostet mehr Rechenzeit als eine blinde Stelle.',
    workAxis: 'Stellen pro Aufgabe',
    shown: 'Gezeigte Beispiele', examples: (k: Shown) => `${k} Beispiele`,
    work4: 'Das ist die vorher festgelegte Messung. Vier Beispiele sind sichtbar, und das erste Programm, das auf alle vier passt, zählt als Antwort.',
    work8: 'Hier sind acht Beispiele sichtbar. Das Netz sieht weiter nur vier davon. Die anderen vier werfen Programme raus, die bloß zufällig passen, und die Suche geht weiter. Stures Durchprobieren bekommt dieselben acht.',
    after: 'Diese Messung kam erst dazu, als die Ergebnisse mit vier Beispielen bekannt waren. Sie ist nachträglich ausprobiert und ersetzt die festgelegte Messung nicht.',
    levels: (l: Level[]): string => {
      const at = (v: Verdict) => l.filter((x) => x.verdict === v).map((x) => `bei ${n(x.opened)} Stellen (${span(x.own)} gegen ${pct(x.blind)})`).join(', ').replace(/, (?!.*, )/, ' und ');
      return [
        at('ahead') && `Das Modell liegt vorn ${at('ahead')}.`,
        at('open') && `Kein klarer Unterschied ${at('open')}.`,
        at('behind') && `Stures Durchprobieren liegt vorn ${at('behind')}.`,
      ].filter(Boolean).join(' ');
    },
    workMissing: (opened: number) => `Fürs Modell liegt hier nur die Messung mit ${opened} Stellen vor.`,
    arms: { braid: 'Lernt aus der Suche', nosearch: 'Übt nur Zufallsprogramme' } as Record<string, string>,
    blind: 'Durchprobieren',
    blindRef: (k: number) => `Durchprobieren, ${n(k)} Stellen`,
    table: 'Als Tabelle', plot: 'Als Kurve',
    nth: (i: number) => `Lauf ${i}`,
    noArms: 'Der Vergleichslauf ohne Suche fehlt in diesen Daten noch.',
    claims: 'Was sich daraus sagen lässt',
    claimsFor: (k: number) => `Alles hier ist mit ${k} gezeigten Beispielen gemessen.`,
    claimsInfo: 'Vor den Läufen festgelegt waren die Ziele gegen Durchprobieren mit mehr Arbeit und gegen reines Üben mit Zufallsprogrammen. Ein Ja gibt es nur, wenn jeder Lauf vorn liegt. Bei wenigen Läufen ist auch das ein Hinweis, kein Beweis.',
    outcome: { ahead: 'ja', behind: 'nein', open: 'nicht belegt' },
    grid: 'Die 100 Prüfaufgaben',
    gridNote: 'Jedes Feld ist eine Aufgabe. Verschieb das Alter und schau, was sich ändert. Tipp ein Feld an, dann läuft das Rennen oben damit.',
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
          result: `${span(f.own)} von 100 gegen ${pct(f.blind)}. ${f.own.n < 2 ? (f.verdict === 'behind' ? 'Der einzige Lauf liegt nicht darüber.' : 'Der einzige Lauf liegt darüber, aber einer reicht nicht für ein Ja.') : f.verdict === 'ahead' ? `${f.own.n === 2 ? 'Beide' : `Alle ${f.own.n}`} Läufe liegen darüber.` : f.verdict === 'behind' ? 'Kein Lauf liegt darüber.' : 'Nicht jeder Lauf liegt darüber.'} Ein vorher gesetztes Ziel war das nicht.`,
        };
      case 'goal':
        return {
          claim: `Löst es mehr als stures Durchprobieren mit ${n(f.factor)}-mal so viel Arbeit?`,
          result: `${span(f.own)} gegen ${pct(f.blind)} mit ${n(f.opened)} Stellen. ${f.verdict === 'ahead' ? 'Jeder Lauf liegt darüber, das vorher gesetzte Ziel ist erreicht.' : f.verdict === 'open' ? 'Der einzige Lauf liegt darüber, aber einer reicht nicht für ein Ja.' : `${f.own.max > f.blind ? 'Nicht jeder' : 'Kein'} Lauf liegt darüber, das vorher gesetzte Ziel ist verfehlt.`}`,
        };
      case 'arm': {
        const gap = lead(f.own, f.other);
        const few = f.own.n < 2 || f.other.n < 2;
        const name = f.arm === 'nosearch' ? 'nur mit Zufallsprogrammen' : f.arm;
        return {
          claim: f.arm === 'nosearch' ? 'Hilft es, aus der eigenen Suche zu lernen?' : `Besser als „${f.arm}“?`,
          result: `${span(f.own)} gegen ${span(f.other)} ${name}. ${gap === null ? 'Im Schnitt gleichauf' : `Im Schnitt ${n(Math.abs(gap), 1)} ${gap > 0 ? 'mehr' : 'weniger'}`}, ${few ? 'aber es sind zu wenige Läufe für ein Urteil' : f.verdict === 'open' ? 'und die Läufe überschneiden sich. Ein Unterschied ist nicht messbar, das vorher gesetzte Ziel ist verfehlt' : 'und die Läufe überschneiden sich nicht'}.`,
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
    papersTitle: 'Verwandte Arbeiten',
    name: 'Braid heißt Zopf: Sammeln, Suchen und Abkürzen greifen ineinander. Das Bild stammt von Münchhausen, der sich am eigenen Haar aus dem Sumpf zog.',
  },
  words: WORDS_DE as Record<Word, string>,
};

export type Strings = typeof de;

const e = number('en-GB');
const en: Strings = {
  locale: 'en-GB',
  n: e,
  title: 'A model learns to program. From scratch.',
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
    minutes: (m) => (m < 1 ? 'under 1 min' : `${m} min`),
    hours: (h, m) => (m ? `${h} h ${m} min` : `${h} h`),
    old: (t) => `${t} of practice`,
    solved: (k, of) => `${k} of ${of} tasks`,
    solvedInfo: (opened) => `How many of the 100 test tasks the model solves at this age when it may search at most ${opened} places. Only counted when the answer also holds on 16 examples it has not seen.`,
    play: 'Play from birth', pause: 'Pause',
    sameAsBlind: 'exactly what trial and error gets',
    strands: 'The three strands',
    strandNames: { collect: 'Collecting', search: 'Searching', shorten: 'Shortening' },
    strandInfo: {
      collect: 'As thick as the number of new tasks per round, random or found as detours while searching. Each strand has its own scale.',
      search: 'As thick as the share of its own tasks it solves by searching. Each strand has its own scale.',
      shorten: 'As thick as the number of solutions it replaces with shorter ones per round. Each strand has its own scale.',
    },
    blind: (k) => `trial and error: ${k}`,
  },
  task: {
    own: 'Your examples', ask: 'Wanted: a program that turns left into right',
    easy: 'To start with, a task the model is good at. Many others turn out worse.',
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
    average: (own, blind, opened) =>
      `${own > blind ? 'On average the gap is much smaller' : 'This is an exception'}: with ${opened} places the model solves ${pct(own)} of 100 tasks, trial and error ${pct(blind)}.`,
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
    under: (p) => `less than ${p}`,
    rates: (word, p, help) => `“${word}” gets ${p}. It ${help}.`,
    done: 'Done. All four examples end in exactly the wanted result.',
    wait: 'Once the search runs, you can see every look of the model here.',
  },
  asking: {
    title: 'It asks back',
    intro: 'Four examples often fit several programs. Instead of guessing, it looks for the list its candidates disagree on most, and asks you.',
    rule: 'Only you know the rule:',
    chosen: 'A task where asking helps. For many others it changes nothing.',
    yours: 'your answer',
    other: 'Next example', reset: 'Clear answers',
    collecting: 'Collecting every program that fits …',
    count: (k, ways, shown) =>
      `${e(k)} programs fit everything so far. ${ways < 2 ? 'On this list some give no result at all. Is the answer of the others right?' : `Here they say ${e(ways)} different things.`}${ways > shown ? ` These are the ${e(shown)} it believes in most.` : ''}`,
    info: (opened) => `The fully trained model keeps searching after a program fits, until it has searched ${e(opened)} places. All candidates then work through 64 random lists. It asks for the list whose answer reveals the most.`,
    question: 'What should come out for',
    says: (k) => (k === 1 ? 'says' : `say ${e(k)} programs, for example`),
    none: 'Something else', type: 'Then tell it: a number or a list', send: 'Answer',
    agree: (k) => (k === 1 ? 'One program is left. No more questions.' : `${e(k)} programs are left, and they agree. No more questions.`),
    right: (k) => `Also holds on ${k} examples it has not seen.`,
    wrong: (asked) => (asked ? 'Fits everything it knows, but not the examples it has not seen. Perhaps an answer was meant differently, or the right program was not among the candidates.' : 'Fits the four examples but not further ones. The right program was probably not among the candidates.'),
    before: 'Without asking, it would have answered:',
    beforeWrong: '. That would have been wrong.',
    lost: 'None of the candidates gives this answer. If it is correct, the right program was not among them.',
    nothing: (k) => `After ${e(k)} places not a single program fits, so there is nothing to ask.`,
    chart: 'What is a question worth?',
    chartInfo: (opened) => `Measured on the 100 test tasks with ${e(opened)} places per task. The answers came from the right program, not from a person.`,
    axis: 'At most this many questions',
    chosenLine: 'Model, question chosen', randomLine: 'Model, question drawn at random', blindLine: 'Trial and error, question chosen',
    result: (none, one, random, blind) =>
      `One question it chose itself takes the model from ${span(none)} to ${span(one)} of 100. With a random one it is ${span(random)}, and trial and error gets ${pct(blind)} with a chosen one.`,
    later: (k, chosen, random) => `After ${e(k)} questions the lead over random ones shrinks: ${span(chosen)} against ${span(random)}.`,
    control: (r) => `The comparison model, which practised random programs only, gets ${span(r)} with one chosen question.`,
    goals: (g) => {
      const w = (ok: boolean) => (ok ? 'reached' : 'missed');
      return `Three goals were set beforehand: better than a random question (${w(g.random)}), better than trial and error with a question (${w(g.blind)}), and one question worth more than four extra examples, that is more than ${pct(g.bar)} (${w(g.examples)}). A goal only counts when both runs reach it.`;
    },
    fair: 'Every answer is extra knowledge, so this is not directly comparable with the scores without questions further down.',
  },
  loop: {
    title: 'How it practises',
    intro: 'It starts from random programs. What they compute is the task, the program is the solution. What it finds while searching is added to that.',
    helped: (v) => (v === 'ahead' ? 'Learning from its own search paid off in the comparison. The numbers are further down.'
      : v === 'behind' ? 'Learning from its own search did not help: practising random programs only solves more. The numbers are further down.'
        : 'Learning from its own search did not help measurably: practising random programs only does about as well. The numbers are further down.'),
    short: 'It shortens its own solutions',
    shortNote: 'For every practice task it already knows one program. It searches again anyway and keeps the shorter path. This is a selection of real finds from training, the largest first.',
    words: (k) => (k === 1 ? '1 word' : `${k} words`),
    found: (i, of, when) => `Find ${i} of ${of}, training time: ${when}`,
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
    knownInfo: 'So many different tasks it has up to this age: random or found as detours while searching. Tasks that match a test task on the 48 fixed lists are banned.',
    shortenedInfo: 'How often it has replaced a known solution with a shorter one up to this age.',
    lenInfo: 'Average over all solutions it knows at this age. It rises when longer tasks are added and falls when solutions get shorter.',
  },
  results: {
    title: 'Did it work?',
    lead: (own, opened, blind) => `With ${opened} places per task, the fully trained model solves ${span(own)} of 100 tasks. Trial and error gets ${pct(blind)} with the same work.`,
    goals: (g) => {
      if (!g.total) return '';
      const word = (k: number) => ['none', 'one', 'two', 'three'][k] ?? e(k);
      const close = g.narrow === 0 ? '' : g.missed === 1 ? ', though narrowly' : `, ${word(g.narrow)} of them narrowly`;
      if (g.total > 1 && g.missed === g.total) return `It missed all ${word(g.total)} goals set beforehand${close}.`;
      if (g.total > 1 && g.met === g.total) return `It reached all ${word(g.total)} goals set beforehand.`;
      const open = g.total - g.met - g.missed;
      return `Goals set beforehand: ${word(g.met)} reached, ${word(g.missed)} missed${close}${open ? `, ${word(open)} still open` : ''}.`;
    },
    noOwn: 'The main run is not in this data yet.',
    single: 'So far this is a single run. That is not enough for a verdict.',
    time: 'Tasks solved over training time',
    timeInfo: 'Each line is a complete run from random weights. The dashed lines show what trial and error solves with more or less work.',
    timeAxis: 'Training time',
    work: 'How much work does it take?',
    workInfo: 'Each step to the right means ten times the work per task. The further left and the higher a line, the more focused the search. Counted are places searched, not seconds: one look of the model takes more computing time than one blind place.',
    workAxis: 'Places per task',
    shown: 'Examples shown', examples: (k) => `${k} examples`,
    work4: 'This is the measurement fixed beforehand. Four examples are visible, and the first program that fits all four counts as the answer.',
    work8: 'Here eight examples are visible. The network still sees only four of them. The other four reject programs that merely fit by luck, and the search goes on. Trial and error gets the same eight.',
    after: 'This measurement was added only after the results with four examples were known. It was tried in hindsight and does not replace the one fixed beforehand.',
    levels: (l) => {
      const at = (v: Verdict) => l.filter((x) => x.verdict === v).map((x) => `at ${e(x.opened)} places (${span(x.own)} against ${pct(x.blind)})`).join(', ').replace(/, (?!.*, )/, ' and ');
      return [
        at('ahead') && `The model leads ${at('ahead')}.`,
        at('open') && `No clear difference ${at('open')}.`,
        at('behind') && `Trial and error leads ${at('behind')}.`,
      ].filter(Boolean).join(' ');
    },
    workMissing: (opened) => `For the model there is only the measurement with ${opened} places here.`,
    arms: { braid: 'Learns from searching', nosearch: 'Practises random programs only' },
    blind: 'Trial and error', blindRef: (k) => `Trial and error, ${e(k)} places`,
    table: 'As a table', plot: 'As a chart', nth: (i) => `Run ${i}`,
    noArms: 'The comparison run without searching is not in this data yet.',
    claims: 'What this shows and what it does not',
    claimsFor: (k) => `Everything here is measured with ${k} examples shown.`,
    claimsInfo: 'The goals against trial and error with more work and against practising random programs only were fixed before the runs. A yes is only given when every run is ahead. With few runs, even that is a hint, not proof.',
    outcome: { ahead: 'yes', behind: 'no', open: 'not shown' },
    grid: 'The 100 test tasks',
    gridNote: 'Each field is a task. Move the age and see what changes. Tap a field to run the race above with it.',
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
          result: `${span(f.own)} of 100 against ${pct(f.blind)}. ${f.own.n < 2 ? (f.verdict === 'behind' ? 'The only run is not above it.' : 'The only run is above it, but one is not enough for a yes.') : f.verdict === 'ahead' ? `${f.own.n === 2 ? 'Both' : `All ${f.own.n}`} runs are above it.` : f.verdict === 'behind' ? 'No run is above it.' : 'Not every run is above it.'} This was not a goal set beforehand.`,
        };
      case 'goal':
        return {
          claim: `Does it solve more than trial and error with ${e(f.factor)} times the work?`,
          result: `${span(f.own)} against ${pct(f.blind)} with ${e(f.opened)} places. ${f.verdict === 'ahead' ? 'Every run is above it, the goal set beforehand is reached.' : f.verdict === 'open' ? 'The only run is above it, but one is not enough for a yes.' : `${f.own.max > f.blind ? 'Not every' : 'No'} run is above it, the goal set beforehand is missed.`}`,
        };
      case 'arm': {
        const gap = lead(f.own, f.other);
        const few = f.own.n < 2 || f.other.n < 2;
        const name = f.arm === 'nosearch' ? 'with random programs only' : f.arm;
        return {
          claim: f.arm === 'nosearch' ? 'Does it help to learn from its own search?' : `Better than “${f.arm}”?`,
          result: `${span(f.own)} against ${span(f.other)} ${name}. ${gap === null ? 'Level on average' : `${e(Math.abs(gap), 1)} ${gap > 0 ? 'more' : 'fewer'} on average`}, ${few ? 'but there are too few runs to judge' : f.verdict === 'open' ? 'and the runs overlap. No difference can be measured, the goal set beforehand is missed' : 'and the runs do not overlap'}.`,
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
    papersTitle: 'Related work',
    name: 'Collecting, searching and shortening are braided into one loop. The picture is Baron Münchhausen, who pulled himself out of a swamp by his own hair.',
  },
  words: WORDS_EN,
};

export const STRINGS: Record<Lang, Strings> = { de, en };
