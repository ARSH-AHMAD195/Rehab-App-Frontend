import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '../../components/ui/toast';
import { AdminFoodValuesPage } from './AdminFoodValuesPage';
import { ApiError } from '../../services/api';
import { foodReferenceService } from '../../services/apiServices';
import type { FoodRefItem } from '../../types/api';

vi.mock('../../lib/firebase', () => ({ firebaseAuth: { currentUser: null } }));
vi.mock('../../services/apiServices', () => ({
  foodReferenceService: { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
}));

const foods: FoodRefItem[] = [
  { id: 'f1', group: 'Breakfast', name: 'Idli', serving: '2 pieces', kcal: 140, proteinG: 4 },
  { id: 'f2', group: 'Main meal', name: 'Dal', serving: '1 katori', kcal: 150, proteinG: 9 },
  { id: 'f3', group: 'Breakfast', name: 'Poha', serving: '1 katori (150 g)', kcal: 180, proteinG: 3 },
];

let client: QueryClient;
const renderPage = () =>
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <AdminFoodValuesPage />
      </ToastProvider>
    </QueryClientProvider>
  );

const loaded = async () => {
  vi.mocked(foodReferenceService.list).mockResolvedValue(foods);
  renderPage();
  await screen.findByRole('button', { name: 'Edit Idli' });
};

const fillForm = async (user: ReturnType<typeof userEvent.setup>, v: { group?: string; name?: string; serving?: string; kcal?: string; proteinG?: string }) => {
  const dialog = screen.getByRole('dialog');
  if (v.group !== undefined) await user.type(within(dialog).getByLabelText('Group'), v.group);
  if (v.name !== undefined) await user.type(within(dialog).getByLabelText('Food'), v.name);
  if (v.serving !== undefined) await user.type(within(dialog).getByLabelText('Serving'), v.serving);
  if (v.kcal !== undefined) await user.type(within(dialog).getByLabelText('kcal'), v.kcal);
  if (v.proteinG !== undefined) await user.type(within(dialog).getByLabelText('Protein (g)'), v.proteinG);
};

beforeEach(() => {
  vi.clearAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(() => client.clear());

describe('AdminFoodValuesPage: list', () => {
  it('renders each food under its group heading', async () => {
    await loaded();
    const headings = Array.from(document.querySelectorAll('th[scope="rowgroup"]')).map((h) => h.textContent);
    expect(headings).toEqual(['Breakfast', 'Main meal']);
    const breakfast = screen.getByText('Breakfast', { selector: 'th' }).closest('tr')!;
    expect(breakfast.compareDocumentPosition(screen.getByText('Idli')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('Poha')).toBeInTheDocument();
    expect(screen.getByText('Dal')).toBeInTheDocument();
    expect(screen.getByText('140')).toBeInTheDocument();
  });

  it('shows the error state when the list cannot load', async () => {
    vi.mocked(foodReferenceService.list).mockRejectedValue(new ApiError(500, 'Server down'));
    renderPage();
    expect(await screen.findByText('We couldn’t load this page')).toBeInTheDocument();
    expect(screen.getByText('Server down')).toBeInTheDocument();
  });
});

describe('AdminFoodValuesPage: add', () => {
  it('creates a food with numbers and trimmed text, then shows a toast', async () => {
    await loaded();
    vi.mocked(foodReferenceService.create).mockResolvedValue({ ...foods[0]!, id: 'new' });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Add food' }));
    await fillForm(user, { group: ' Drinks ', name: '  Chai  ', serving: ' 1 cup ', kcal: '60', proteinG: '2.5' });
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(foodReferenceService.create).toHaveBeenCalledWith({ group: 'Drinks', name: 'Chai', serving: '1 cup', kcal: 60, proteinG: 2.5 }));
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
  });

  it('blocks a kcal over 5000 on the client without calling the service', async () => {
    await loaded();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Add food' }));
    await fillForm(user, { group: 'Drinks', name: 'Chai', serving: '1 cup', kcal: '6000', proteinG: '2' });
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Enter a number from 0 to 5000.')).toBeInTheDocument();
    expect(foodReferenceService.create).not.toHaveBeenCalled();
  });

  it('blocks a name already in the list, ignoring case, without calling the service', async () => {
    await loaded();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Add food' }));
    await fillForm(user, { group: 'Breakfast', name: ' idli ', serving: '1', kcal: '1', proteinG: '1' });
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('A food with this name already exists.')).toBeInTheDocument();
    expect(foodReferenceService.create).not.toHaveBeenCalled();
  });

  it('shows the server message when the name is taken on the server (409)', async () => {
    await loaded();
    vi.mocked(foodReferenceService.create).mockRejectedValue(new ApiError(409, 'A food with this name already exists.'));
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Add food' }));
    await fillForm(user, { group: 'Drinks', name: 'Chai', serving: '1 cup', kcal: '60', proteinG: '2' });
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('A food with this name already exists.')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('AdminFoodValuesPage: edit', () => {
  it('pre-fills the form and updates by id', async () => {
    await loaded();
    vi.mocked(foodReferenceService.update).mockResolvedValue(foods[0]!);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Edit Idli' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByLabelText('Food')).toHaveValue('Idli');
    expect(within(dialog).getByLabelText('kcal')).toHaveValue(140);
    expect(within(dialog).getByLabelText('Protein (g)')).toHaveValue(4);
    await user.clear(within(dialog).getByLabelText('kcal'));
    await user.type(within(dialog).getByLabelText('kcal'), '155');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(foodReferenceService.update).toHaveBeenCalledWith('f1', { group: 'Breakfast', name: 'Idli', serving: '2 pieces', kcal: 155, proteinG: 4 })
    );
    expect(foodReferenceService.create).not.toHaveBeenCalled();
  });
});

describe('AdminFoodValuesPage: remove', () => {
  it('asks to confirm, then removes by id', async () => {
    await loaded();
    vi.mocked(foodReferenceService.remove).mockResolvedValue(undefined);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Remove Idli' }));
    expect(await screen.findByText('Remove food?')).toBeInTheDocument();
    expect(foodReferenceService.remove).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(foodReferenceService.remove).toHaveBeenCalledWith('f1'));
    expect(await screen.findByText('Removed.')).toBeInTheDocument();
  });

  it('does not remove when the confirmation is cancelled', async () => {
    await loaded();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Remove Idli' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(foodReferenceService.remove).not.toHaveBeenCalled();
  });
});
