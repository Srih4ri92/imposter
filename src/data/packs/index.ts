import food from './food.json';
import places from './places.json';
import movies from './movies.json';
import animals from './animals.json';
import objects from './objects.json';
import sports from './sports.json';
import music from './music.json';
import professions from './professions.json';
import type { WordPack } from '../../engine/types';

const rawPacks = [food, places, movies, animals, objects, sports, music, professions];

export const BUILT_IN_PACKS: WordPack[] = rawPacks.map((p) => ({
  id: p.id,
  name: p.name,
  icon: p.icon,
  accent: p.accent,
  description: 'description' in p ? String(p.description) : '',
  isCustom: false,
  words: p.words,
}));
