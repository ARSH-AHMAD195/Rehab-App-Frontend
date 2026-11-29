import { useId, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { foodReferenceService, type FoodRefBody } from '../../services/apiServices';
import { errorMessage } from '../../services/api';
import { useFormErrors } from '../../lib/forms';
import { validateFood, type FoodErrors, type FoodFields } from '../../lib/foodReference';
import { qk } from '../../lib/queryClient';
import { Alert, Button, Card, ConfirmDialog, ErrorState, Field, Input, Modal, ModalActions, PageHeader, PageLoader, ScrollX } from '../../components/ui';
import { useToast } from '../../components/ui/toast';
import type { FoodRefItem } from '../../types/api';

const blank: FoodFields = { group: '', name: '', serving: '', kcal: '', proteinG: '' };

const FoodModal = ({ food, all, onClose }: { food: FoodRefItem | null; all: FoodRefItem[]; onClose: () => void }) => {
  const toast = useToast();
  const queryClient = useQueryClient();
  const form = useFormErrors();
  const listId = useId();
  const [f, setF] = useState<FoodFields>(food ? { group: food.group, name: food.name, serving: food.serving, kcal: String(food.kcal), proteinG: String(food.proteinG) } : blank);
  const [local, setLocal] = useState<FoodErrors>({});
  const set = (k: keyof FoodFields) => (e: { target: { value: string } }) => setF((v) => ({ ...v, [k]: e.target.value }));

  const save = useMutation({
    mutationFn: (body: FoodRefBody) => (food ? foodReferenceService.update(food.id, body) : foodReferenceService.create(body)),
    onSuccess: () => {
      toast.success('Saved.');
      void queryClient.invalidateQueries({ queryKey: qk.foodReference });
      onClose();
    },
    onError: (err) => form.fromApiError(err, 'Could not save.'),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const errors = validateFood(f, all, food?.id);
    setLocal(errors);
    if (Object.keys(errors).length) return;
    save.mutate({ group: f.group.trim(), name: f.name.trim(), serving: f.serving.trim(), kcal: Number(f.kcal), proteinG: Number(f.proteinG) });
  };

  const err = (k: keyof FoodFields) => local[k] ?? form.errors[k];
  const groups = [...new Set(all.map((x) => x.group))];

  return (
    <Modal title={food ? `Edit ${food.name}` : 'Add food'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4" onChange={(e) => { form.onChange(e); setLocal({}); }}>
        {form.formError && <Alert tone="error">{form.formError}</Alert>}
        <Field label="Group" error={err('group')}>
          <Input name="group" list={listId} maxLength={40} value={f.group} onChange={set('group')} />
        </Field>
        <datalist id={listId}>
          {groups.map((g) => (
            <option key={g} value={g} />
          ))}
        </datalist>
        <Field label="Food" error={err('name')}>
          <Input name="name" maxLength={80} value={f.name} onChange={set('name')} />
        </Field>
        <Field label="Serving" error={err('serving')}>
          <Input name="serving" maxLength={60} value={f.serving} onChange={set('serving')} />
        </Field>
        <Field label="kcal" error={err('kcal')}>
          <Input name="kcal" type="number" inputMode="decimal" step="any" min={0} max={5000} value={f.kcal} onChange={set('kcal')} />
        </Field>
        <Field label="Protein (g)" error={err('proteinG')}>
          <Input name="proteinG" type="number" inputMode="decimal" step="any" min={0} max={500} value={f.proteinG} onChange={set('proteinG')} />
        </Field>
        <ModalActions onCancel={onClose} submitLabel="Save" loading={save.isPending} />
      </form>
    </Modal>
  );
};

export const AdminFoodValuesPage = () => {
  const queryClient = useQueryClient();
  const toast = useToast();
  const foods = useQuery({ queryKey: qk.foodReference, queryFn: foodReferenceService.list });
  const [editing, setEditing] = useState<FoodRefItem | 'new' | null>(null);
  const [removing, setRemoving] = useState<FoodRefItem | null>(null);

  const remove = useMutation({
    mutationFn: (id: string) => foodReferenceService.remove(id),
    onSuccess: () => {
      toast.success('Removed.');
      void queryClient.invalidateQueries({ queryKey: qk.foodReference });
      setRemoving(null);
    },
    onError: (e) => {
      setRemoving(null);
      toast.error(errorMessage(e, 'Could not remove.'));
    },
  });

  if (foods.isError && !foods.data) return <ErrorState error={foods.error} onRetry={() => void foods.refetch()} />;
  if (!foods.data) return <PageLoader label="Loading food values…" />;

  const groups = [...new Set(foods.data.map((x) => x.group))];

  return (
    <div className="space-y-6">
      <PageHeader title="Food values" description="Calories and protein per serving that doctors pick from when writing a diet plan"
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add food
          </Button>
        }
      />
      <Alert tone="info">Saved diet plans keep their numbers. Changes here apply only to foods a doctor picks after saving.</Alert>

      <Card className="p-0 sm:p-0">
        <ScrollX>
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Food values</caption>
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-600">
              <tr>
                <th scope="col" className="p-4">Food</th>
                <th scope="col" className="p-4">Serving</th>
                <th scope="col" className="p-4">kcal</th>
                <th scope="col" className="p-4">Protein (g)</th>
                <th scope="col" className="p-4"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {groups.flatMap((g) => [
                <tr key={`g-${g}`} className="bg-slate-50">
                  <th colSpan={5} scope="rowgroup" className="p-3 text-xs font-bold uppercase tracking-wide text-slate-600">{g}</th>
                </tr>,
                ...foods.data
                  .filter((x) => x.group === g)
                  .map((x) => (
                    <tr key={x.id}>
                      <td className="p-4 font-semibold text-slate-900">{x.name}</td>
                      <td className="p-4">{x.serving}</td>
                      <td className="p-4">{x.kcal}</td>
                      <td className="p-4">{x.proteinG}</td>
                      <td className="whitespace-nowrap p-4 text-right">
                        <Button variant="ghost" size="sm" onClick={() => setEditing(x)} aria-label={`Edit ${x.name}`}>
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setRemoving(x)} aria-label={`Remove ${x.name}`}>
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </td>
                    </tr>
                  )),
              ])}
            </tbody>
          </table>
        </ScrollX>
      </Card>

      {editing && <FoodModal food={editing === 'new' ? null : editing} all={foods.data} onClose={() => setEditing(null)} />}
      {removing && (
        <ConfirmDialog
          title="Remove food?"
          message={`Remove ${removing.name}? Saved plans keep it; doctors can no longer pick it.`}
          confirmLabel="Remove"
          loading={remove.isPending}
          onConfirm={() => remove.mutate(removing.id)}
          onCancel={() => setRemoving(null)}
        />
      )}
    </div>
  );
};
