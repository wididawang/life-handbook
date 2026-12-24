import { STYLE_ITEMS } from './style';
import { FOOD_ITEMS } from './food';
import { CITY_ITEMS } from './city';
import { HOME_ITEMS } from './home';
import { GROWTH_ITEMS } from './growth';
import { EMOTION_ITEMS } from './emotion';
import type { LifestyleContent } from '../../core/v3/types';

export const BUILTIN_CONTENT: LifestyleContent[] = [
  ...STYLE_ITEMS,
  ...FOOD_ITEMS,
  ...CITY_ITEMS,
  ...HOME_ITEMS,
  ...GROWTH_ITEMS,
  ...EMOTION_ITEMS,
];

export { STYLE_ITEMS, FOOD_ITEMS, CITY_ITEMS, HOME_ITEMS, GROWTH_ITEMS, EMOTION_ITEMS };