/** What each word of the language does: a verb phrase that completes "It …". "Top" and "second" are places on the stack. */
import type { Word } from '../engine/lang';

export const WORDS_DE: Record<Word, string> = {
  '0': 'legt 0 auf den Stapel', '1': 'legt 1 auf den Stapel', '2': 'legt 2 auf den Stapel', '3': 'legt 3 auf den Stapel',
  '4': 'legt 4 auf den Stapel', '5': 'legt 5 auf den Stapel', '10': 'legt 10 auf den Stapel',
  dup: 'legt eine Kopie des Obersten dazu', swap: 'tauscht die obersten zwei', over: 'holt eine Kopie des Zweiten nach oben', drop: 'wirft das Oberste weg',
  '+': 'zählt die obersten zwei zusammen', '-': 'zieht das Oberste vom Zweiten ab', '*': 'nimmt die obersten zwei mal',
  '/': 'teilt das Zweite durch das Oberste und rundet ab', '%': 'behält den Rest, wenn man das Zweite durch das Oberste teilt',
  lo: 'nimmt von den obersten zwei das Kleinere', hi: 'nimmt von den obersten zwei das Größere',
  '<': 'prüft, ob das Zweite kleiner ist als das Oberste: 1 für ja, 0 für nein',
  '>': 'prüft, ob das Zweite größer ist als das Oberste: 1 für ja, 0 für nein',
  '=': 'prüft, ob die obersten zwei gleich sind: 1 für ja, 0 für nein',
  keep: 'behält die Einträge, bei denen in der Liste darüber keine 0 steht', rev: 'dreht die Liste um', sort: 'sortiert die Liste aufsteigend', uniq: 'streicht Doppelte aus der Liste',
  take: 'nimmt die ersten n Einträge', skip: 'lässt die ersten n Einträge weg', join: 'hängt zwei Listen aneinander',
  sum: 'zählt die Liste zusammen', prod: 'multipliziert alle Zahlen der Liste', max: 'nimmt die größte Zahl der Liste', min: 'nimmt die kleinste Zahl der Liste', len: 'zählt die Einträge',
  head: 'nimmt die erste Zahl der Liste', last: 'nimmt die letzte Zahl der Liste', 'scan+': 'schreibt an jede Stelle die Summe bis dorthin', scanhi: 'schreibt an jede Stelle die größte Zahl bis dorthin',
  delta: 'berechnet die Abstände zwischen Nachbarn', iota: 'macht aus n die Liste von 0 bis n−1', box: 'macht aus einer Zahl eine Liste', at: 'holt die Zahl an Stelle n, gezählt ab 0',
};
export const WORDS_EN: Record<Word, string> = {
  '0': 'puts 0 on the stack', '1': 'puts 1 on the stack', '2': 'puts 2 on the stack', '3': 'puts 3 on the stack', '4': 'puts 4 on the stack', '5': 'puts 5 on the stack', '10': 'puts 10 on the stack',
  dup: 'adds a copy of the top item', swap: 'swaps the top two', over: 'copies the second item to the top', drop: 'throws the top item away',
  '+': 'adds the top two', '-': 'subtracts the top item from the second', '*': 'multiplies the top two',
  '/': 'divides the second item by the top one and rounds down', '%': 'keeps the remainder of dividing the second item by the top one',
  lo: 'takes the smaller of the top two', hi: 'takes the larger of the top two',
  '<': 'checks if the second item is smaller than the top one: 1 for yes, 0 for no',
  '>': 'checks if the second item is larger than the top one: 1 for yes, 0 for no',
  '=': 'checks if the top two are equal: 1 for yes, 0 for no',
  keep: 'keeps the items that have no 0 in the list above', rev: 'reverses the list', sort: 'sorts the list in ascending order', uniq: 'removes duplicates from the list',
  take: 'takes the first n items', skip: 'leaves out the first n items', join: 'joins two lists', sum: 'adds up the list', prod: 'multiplies all numbers in the list',
  max: 'takes the largest number in the list', min: 'takes the smallest number in the list', len: 'counts the items', head: 'takes the first number in the list', last: 'takes the last number in the list',
  'scan+': 'writes the sum so far at every position', scanhi: 'writes the largest number so far at every position',
  delta: 'computes the steps between neighbours', iota: 'turns n into the list from 0 to n−1', box: 'turns a number into a list', at: 'gets the number at position n, counting from 0',
};
