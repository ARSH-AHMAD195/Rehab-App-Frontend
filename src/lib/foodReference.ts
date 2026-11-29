import { useQuery } from '@tanstack/react-query';
import { FOOD_ADMIN } from './features';
import { qk } from './queryClient';
import { foodReferenceService } from '../services/apiServices';

/**
 * The AIIMS Bhopal "Fit for Surgery: Indian Diet, Calorie & Protein Reference" (Department of
 * Anaesthesiology, Critical Care & Palliative Medicine). Approximate values for standard home
 * servings (katori ~150 ml, glass ~200 ml), as printed. A help for doctors writing a diet plan,
 * not shown to patients. Don't edit the numbers without a new version of the sheet.
 */
export type FoodRef = { group: string; name: string; serving: string; kcal: number; proteinG: number };

const rows = (group: string, items: [string, string, number, number][]): FoodRef[] =>
  items.map(([name, serving, kcal, proteinG]) => ({ group, name, serving, kcal, proteinG }));

export const FOOD_REFERENCE: FoodRef[] = [
  ...rows('Breakfast', [
    ['Poha (plain, cooked)', '1 katori (150 g)', 180, 3],
    ['Upma', '1 katori (150 g)', 190, 4],
    ['Idli', '2 pieces', 140, 4],
    ['Dosa (plain)', '1 medium', 160, 4],
    ['Oats (cooked)', '1 katori', 150, 5],
    ['Paratha (plain)', '1 medium', 200, 4],
    ['Paratha (aloo)', '1 medium', 250, 5],
  ]),
  ...rows('Main meal', [
    ['Rice (cooked)', '1 katori (150 g)', 200, 4],
    ['Roti / Chapati', '1 medium (30 g)', 80, 3],
    ['Dal (any, cooked)', '1 katori', 150, 9],
    ['Rajma', '1 katori', 180, 10],
    ['Chole', '1 katori', 200, 10],
    ['Paneer bhurji', '1 katori', 220, 14],
    ['Chicken curry', '1 katori (100 g chicken)', 230, 22],
    ['Fish curry', '1 katori (100 g fish)', 180, 20],
    ['Egg curry', '2 eggs', 220, 14],
    ['Sabzi (mixed veg)', '1 katori', 100, 3],
    ['Curd / Dahi', '1 katori (100 g)', 60, 3],
    ['Raita', '1 katori', 70, 3],
  ]),
  ...rows('High protein', [
    ['Boiled egg (whole)', '1 egg', 77, 6],
    ['Egg white only', '1 white', 17, 4],
    ['Paneer (raw)', '100 g', 265, 18],
    ['Sprouts (moong)', '1 katori', 100, 8],
    ['Soya chunks (cooked)', '1 katori', 150, 20],
    ['Peanuts', '1 handful (30 g)', 170, 7],
    ['Peanut butter', '1 tablespoon', 95, 4],
  ]),
  ...rows('Drinks and dairy', [
    ['Full-fat milk', '1 glass (200 ml)', 130, 7],
    ['Toned milk', '1 glass (200 ml)', 100, 6],
    ['Skimmed milk', '1 glass (200 ml)', 70, 7],
    ['Green tea', '1 cup', 2, 0],
    ['Black tea (no sugar)', '1 cup', 5, 0],
    ['Tea with milk + sugar', '1 cup', 50, 2],
    ['Lassi (plain)', '1 glass', 150, 6],
    ['Buttermilk (chaach)', '1 glass', 40, 2],
    ['Protein shake', '1 scoop (30 g)', 120, 24],
  ]),
  ...rows('Fruits and snacks', [
    ['Banana', '1 medium', 90, 1],
    ['Apple', '1 medium', 80, 0.4],
    ['Papaya', '1 katori (150 g)', 65, 0.6],
    ['Guava', '1 medium', 55, 2],
    ['Makhana (fox nuts)', '1 handful (30 g)', 100, 4],
    ['Almonds', '10 pieces', 70, 3],
    ['Walnuts', '4 halves (20 g)', 100, 2],
  ]),
];

/** The list's food a typed name matches exactly (ignoring case and surrounding spaces), if any. */
export const findFood = (name: string, list: FoodRef[] = FOOD_REFERENCE) => {
  const n = name.trim().toLowerCase();
  return n ? list.find((f) => f.name.toLowerCase() === n) : undefined;
};

/** The foods the doctor's picker uses: the admin's list when VITE_FOOD_ADMIN is on (built-in while loading or on error), else the built-in list with no request. */
export const useFoodReference = (): FoodRef[] => {
  const q = useQuery({ queryKey: qk.foodReference, queryFn: foodReferenceService.list, enabled: FOOD_ADMIN });
  return FOOD_ADMIN && q.data ? q.data : FOOD_REFERENCE;
};

export type FoodFields = { group: string; name: string; serving: string; kcal: string; proteinG: string };
export type FoodErrors = Partial<Record<keyof FoodFields, string>>;

const range = (v: string, max: number) => {
  const n = Number(v);
  return v.trim() !== '' && Number.isFinite(n) && n >= 0 && n <= max;
};

/** Client-side mirror of the server's rules (the server decides). `editingId` lets a food keep its own name. */
export const validateFood = (f: FoodFields, existing: { id?: string; name: string }[], editingId?: string): FoodErrors => {
  const errors: FoodErrors = {};
  const group = f.group.trim();
  const name = f.name.trim();
  const serving = f.serving.trim();
  if (!group || group.length > 40) errors.group = 'Enter a group of 1 to 40 characters.';
  if (!name || name.length > 80) errors.name = 'Enter a name of 1 to 80 characters.';
  else if (existing.some((e) => e.id !== editingId && e.name.trim().toLowerCase() === name.toLowerCase())) errors.name = 'A food with this name already exists.';
  if (!serving || serving.length > 60) errors.serving = 'Enter a serving of 1 to 60 characters.';
  if (!range(f.kcal, 5000)) errors.kcal = 'Enter a number from 0 to 5000.';
  if (!range(f.proteinG, 500)) errors.proteinG = 'Enter a number from 0 to 500.';
  return errors;
};
