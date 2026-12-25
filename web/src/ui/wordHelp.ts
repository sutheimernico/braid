/** What each word of the language does, in one phrase. */
import type { Word } from '../engine/lang';

export const WORDS_DE: Record<Word, string> = {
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
};
export const WORDS_EN: Record<Word, string> = {
  '0': 'puts 0 on the stack', '1': 'puts 1 on the stack', '2': 'puts 2 on the stack', '3': 'puts 3 on the stack', '4': 'puts 4 on the stack', '5': 'puts 5 on the stack', '10': 'puts 10 on the stack',
  dup: 'copies the top item', swap: 'swaps the top two', over: 'copies the second item to the top', drop: 'throws the top item away',
  '+': 'adds', '-': 'subtracts', '*': 'multiplies', '/': 'divides and rounds down', '%': 'remainder of a division',
  lo: 'the smaller of each pair', hi: 'the larger of each pair', '<': 'smaller? 1 for yes, 0 for no', '>': 'larger? 1 for yes, 0 for no', '=': 'equal? 1 for yes, 0 for no',
  keep: 'keeps items where the mask is not 0', rev: 'reverses the list', sort: 'sorts the list', uniq: 'removes duplicates',
  take: 'takes the first n', skip: 'leaves out the first n', join: 'joins two lists', sum: 'adds up the list', prod: 'multiplies the list',
  max: 'largest number', min: 'smallest number', len: 'counts the items', head: 'first number', last: 'last number',
  'scan+': 'running total', scanhi: 'largest number so far', delta: 'steps between neighbours', iota: 'turns n into the list 0 to n−1', box: 'turns a number into a list', at: 'gets the number at position n',
};
