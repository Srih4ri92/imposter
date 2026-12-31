import { describe, expect, it } from 'vitest';
import { evaluateGuess, levenshteinDistance, normalizeWord } from '../../engine/wordMatch';

describe('wordMatch', () => {
  it('normalizes accents, case, punctuation, and whitespace', () => {
    expect(normalizeWord('  Café  ')).toBe('cafe');
    expect(normalizeWord('Ice-Cream!')).toBe('ice cream');
    expect(normalizeWord('  Spider-Man  ')).toBe('spider man');
    expect(normalizeWord('PIZZA')).toBe('pizza');
  });

  it('computes Levenshtein distance correctly', () => {
    expect(levenshteinDistance('', '')).toBe(0);
    expect(levenshteinDistance('abc', '')).toBe(3);
    expect(levenshteinDistance('', 'xyz')).toBe(3);
    expect(levenshteinDistance('kitten', 'sitting')).toBe(3);
    expect(levenshteinDistance('pizza', 'piza')).toBe(1);
    expect(levenshteinDistance('pizza', 'pizza')).toBe(0);
  });

  it('classifies exact guesses case/punctuation-insensitively', () => {
    expect(evaluateGuess('pizza', 'Pizza')).toBe('exact');
    expect(evaluateGuess('  ice cream ', 'Ice Cream')).toBe('exact');
    expect(evaluateGuess('Café', 'Cafe')).toBe('exact');
  });

  it('classifies small typos and plural differences as close', () => {
    expect(evaluateGuess('piza', 'Pizza')).toBe('close');
    expect(evaluateGuess('Pizzas', 'Pizza')).toBe('close');
    expect(evaluateGuess('potatos', 'Potato')).toBe('close');
  });

  it('classifies unrelated guesses and empty input as wrong', () => {
    expect(evaluateGuess('', 'Pizza')).toBe('wrong');
    expect(evaluateGuess('   ', 'Pizza')).toBe('wrong');
    expect(evaluateGuess('Submarine', 'Pizza')).toBe('wrong');
  });
});
