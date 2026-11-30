import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';
import { FOOD_REFERENCE, findFood, useFoodReference, validateFood, type FoodFields } from './foodReference';
import { foodReferenceService } from '../services/apiServices';
import type { FoodRefItem } from '../types/api';

const flags = vi.hoisted(() => ({ admin: false }));
vi.mock('./features', () => ({
  get FOOD_ADMIN() {
    return flags.admin;
  },
}));
vi.mock('../services/apiServices', () => ({
  foodReferenceService: { list: vi.fn() },
}));

const valid: FoodFields = { group: 'Breakfast', name: 'Idli', serving: '2 pieces', kcal: '140', proteinG: '4' };
const none: { id?: string; name: string }[] = [];

describe('findFood', () => {
  it('matches ignoring case and surrounding spaces', () => {
    expect(findFood('  poha (PLAIN, cooked) ')?.serving).toBe('1 katori (150 g)');
  });
  it('returns undefined for unknown, partial or empty names', () => {
    expect(findFood('Moonrock')).toBeUndefined();
    expect(findFood('Poha')).toBeUndefined();
    expect(findFood('  ')).toBeUndefined();
  });
  it('searches the list it is given, not the built-in one', () => {
    const list = [{ group: 'X', name: 'Moonrock', serving: '1 g', kcal: 1, proteinG: 0 }];
    expect(findFood('moonrock', list)?.name).toBe('Moonrock');
    expect(findFood('Poha', list)).toBeUndefined();
  });
});

describe('validateFood', () => {
  it('passes a valid food', () => {
    expect(validateFood(valid, none)).toEqual({});
  });

  it('accepts decimals and zero for kcal and protein', () => {
    expect(validateFood({ ...valid, kcal: '0', proteinG: '0.4' }, none)).toEqual({});
    expect(validateFood({ ...valid, kcal: '12.5', proteinG: '3.25' }, none)).toEqual({});
  });

  it('requires a group of 1 to 40 characters after trimming', () => {
    expect(validateFood({ ...valid, group: '   ' }, none).group).toBeDefined();
    expect(validateFood({ ...valid, group: 'g'.repeat(41) }, none).group).toBeDefined();
    expect(validateFood({ ...valid, group: 'g'.repeat(40) }, none).group).toBeUndefined();
  });

  it('requires a name of 1 to 80 characters after trimming', () => {
    expect(validateFood({ ...valid, name: '  ' }, none).name).toBeDefined();
    expect(validateFood({ ...valid, name: 'n'.repeat(81) }, none).name).toBeDefined();
    expect(validateFood({ ...valid, name: 'n'.repeat(80) }, none).name).toBeUndefined();
  });

  it('requires a serving of 1 to 60 characters after trimming', () => {
    expect(validateFood({ ...valid, serving: '' }, none).serving).toBeDefined();
    expect(validateFood({ ...valid, serving: '   ' }, none).serving).toBeDefined();
    expect(validateFood({ ...valid, serving: 's'.repeat(61) }, none).serving).toBeDefined();
    expect(validateFood({ ...valid, serving: 's'.repeat(60) }, none).serving).toBeUndefined();
  });

  it('accepts kcal from 0 to 5000 and rejects anything else', () => {
    expect(validateFood({ ...valid, kcal: '5000' }, none).kcal).toBeUndefined();
    expect(validateFood({ ...valid, kcal: '5001' }, none).kcal).toBeDefined();
    expect(validateFood({ ...valid, kcal: '-1' }, none).kcal).toBeDefined();
    expect(validateFood({ ...valid, kcal: '' }, none).kcal).toBeDefined();
    expect(validateFood({ ...valid, kcal: '   ' }, none).kcal).toBeDefined();
    expect(validateFood({ ...valid, kcal: 'abc' }, none).kcal).toBeDefined();
  });

  it('accepts protein from 0 to 500 and rejects anything else', () => {
    expect(validateFood({ ...valid, proteinG: '500' }, none).proteinG).toBeUndefined();
    expect(validateFood({ ...valid, proteinG: '500.1' }, none).proteinG).toBeDefined();
    expect(validateFood({ ...valid, proteinG: '-0.5' }, none).proteinG).toBeDefined();
    expect(validateFood({ ...valid, proteinG: '' }, none).proteinG).toBeDefined();
    expect(validateFood({ ...valid, proteinG: 'x' }, none).proteinG).toBeDefined();
  });

  it('rejects a name already in the list, ignoring case and spaces', () => {
    const existing = [{ id: 'a', name: '  idli ' }];
    expect(validateFood({ ...valid, name: 'IDLI' }, existing).name).toBe('A food with this name already exists.');
  });

  it('lets a food keep its own name when editing it', () => {
    const existing = [{ id: 'a', name: 'Idli' }];
    expect(validateFood(valid, existing, 'a').name).toBeUndefined();
  });

  it('still rejects a clash with another food while editing', () => {
    const existing = [
      { id: 'a', name: 'Idli' },
      { id: 'b', name: 'Dosa' },
    ];
    expect(validateFood({ ...valid, name: 'dosa' }, existing, 'a').name).toBeDefined();
  });

  it('reports several bad fields at once', () => {
    const errors = validateFood({ group: '', name: '', serving: '', kcal: '-3', proteinG: '999' }, none);
    expect(Object.keys(errors).sort()).toEqual(['group', 'kcal', 'name', 'proteinG', 'serving']);
  });
});

describe('useFoodReference', () => {
  const apiList: FoodRefItem[] = [{ id: 'x1', group: 'Admin', name: 'Moonrock', serving: '1 g', kcal: 1, proteinG: 0 }];

  let client: QueryClient;
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children);

  beforeEach(() => {
    vi.clearAllMocks();
    flags.admin = false;
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });

  it('uses the built-in list and makes no request when the flag is off', async () => {
    const { result } = renderHook(() => useFoodReference(), { wrapper });
    expect(result.current).toBe(FOOD_REFERENCE);
    await new Promise((r) => setTimeout(r, 10));
    expect(foodReferenceService.list).not.toHaveBeenCalled();
    expect(result.current).toBe(FOOD_REFERENCE);
  });

  it('uses the API list when the flag is on', async () => {
    flags.admin = true;
    vi.mocked(foodReferenceService.list).mockResolvedValue(apiList);
    const { result } = renderHook(() => useFoodReference(), { wrapper });
    await waitFor(() => expect(result.current).toEqual(apiList));
    expect(foodReferenceService.list).toHaveBeenCalledTimes(1);
  });

  it('falls back to the built-in list when the flag is on and the API fails', async () => {
    flags.admin = true;
    vi.mocked(foodReferenceService.list).mockRejectedValue(new Error('boom'));
    const { result } = renderHook(() => useFoodReference(), { wrapper });
    await waitFor(() => expect(foodReferenceService.list).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 10));
    expect(result.current).toBe(FOOD_REFERENCE);
  });
});
