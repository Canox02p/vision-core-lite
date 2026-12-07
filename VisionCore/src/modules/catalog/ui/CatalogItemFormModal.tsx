import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Glasses, Loader2, Pencil } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ModalShell } from '@/modules/shared/ui/ModalShell';
import { FormAlert, FormField, inputClass, labelClass } from '@/modules/shared/ui/form';
import { SelectMenu } from '@/components/common/SelectMenu';
import { describeApiError, type ActionResult } from '@/modules/shared/domain/api-error';
import {
  BUILTIN_ILLUSTRATIONS, CATALOG_CATEGORIES, CATEGORY_LABELS, defaultImageOf, swatchOf,
  type CatalogCategory, type CatalogItemAdmin, type CatalogItemInput,
} from '../domain/catalog';

interface FormState {
  name: string;
  category: CatalogCategory;
  brand: string;
  price: string;
  colors: string;
  description: string;
  imageUrl: string;
  inStock: boolean;
  active: boolean;
}

const empty: FormState = { name: '', category: 'FRAME', brand: '', price: '', colors: '', description: '', imageUrl: '', inStock: true, active: true };
const fromItem = (i: CatalogItemAdmin): FormState => ({
  name: i.name, category: i.category, brand: i.brand ?? '', price: String(i.price), colors: i.colors.join(', '),
  description: i.description ?? '', imageUrl: i.imageUrl ?? '', inStock: i.inStock, active: i.active,
});

const splitColors = (s: string) => s.split(',').map(c => c.trim()).filter(Boolean);

interface Props {
  isOpen: boolean;
  onClose: () => void;
  item: CatalogItemAdmin | null;
  onSave: (input: CatalogItemInput, id?: string) => Promise<ActionResult<CatalogItemAdmin>>;
  onSaved: (item: CatalogItemAdmin) => void;
}

/** Alta y edición de un artículo del catálogo (solo administrador). */
export function CatalogItemFormModal({ isOpen, onClose, item, onSave, onSaved }: Props) {
  const [form, setForm] = useState<FormState>(empty);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setForm(item ? fromItem(item) : empty);
    setError(null);
  }, [isOpen, item]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm(f => ({ ...f, [key]: value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const price = Number(form.price.replace(',', '.'));
    if (form.name.trim().length < 2) return setError('Escribe el nombre del modelo');
    if (!form.price.trim() || !Number.isFinite(price) || price < 0) return setError('Escribe un precio válido');
    setSaving(true);
    setError(null);
    const result = await onSave({
      name: form.name.trim(),
      category: form.category,
      brand: form.brand.trim() || null,
      colors: splitColors(form.colors),
      price,
      description: form.description.trim() || null,
      imageUrl: form.imageUrl.trim() || null,
      inStock: form.inStock,
      active: form.active,
    }, item?.id);
    setSaving(false);
    if (!result.ok) return setError(describeApiError(result.error));
    onSaved(result.data);
    onClose();
  };

  const preview = form.imageUrl.trim() || defaultImageOf(form.category);
  const colors = splitColors(form.colors);

  return (
    <ModalShell isOpen={isOpen} onClose={onClose} busy={saving} initialFocusRef={nameRef}
      title={item ? 'Editar artículo' : 'Nuevo artículo'} subtitle={item ? item.name : 'Agrega un modelo al catálogo público'}
      icon={item ? <Pencil size={20} aria-hidden="true" /> : <Glasses size={20} aria-hidden="true" />}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <FormAlert message={error} />}
        <div className="grid sm:grid-cols-[minmax(0,1fr)_11rem] gap-4">
          <FormField label="Nombre del modelo" htmlFor="cat-name" required>
            <input ref={nameRef} id="cat-name" className={inputClass} value={form.name} maxLength={80} onChange={e => set('name', e.target.value)} />
          </FormField>
          <div className="space-y-1.5">
            <span className={cn(labelClass, 'block')}>Categoría *</span>
            <SelectMenu value={form.category} onChange={v => set('category', v as CatalogCategory)} ariaLabel="Categoría" menuAlign="right"
              options={CATALOG_CATEGORIES.map(c => ({ value: c, label: CATEGORY_LABELS[c] }))} className="w-full" />
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <FormField label="Marca" htmlFor="cat-brand">
            <input id="cat-brand" className={inputClass} value={form.brand} maxLength={60} onChange={e => set('brand', e.target.value)} />
          </FormField>
          <FormField label="Precio (MXN)" htmlFor="cat-price" required>
            <input id="cat-price" type="number" inputMode="decimal" min={0} step="0.01" className={inputClass} value={form.price} onChange={e => set('price', e.target.value)} />
          </FormField>
        </div>
        <FormField label="Colores disponibles" htmlFor="cat-colors" hint="Sepáralos con comas: Negro, Carey, Dorado">
          <input id="cat-colors" className={inputClass} value={form.colors} onChange={e => set('colors', e.target.value)} aria-describedby="cat-colors-hint" />
        </FormField>
        {colors.length > 0 && (
          <ul className="flex flex-wrap gap-1.5 -mt-2" aria-label="Vista previa de colores">
            {colors.map(c => (
              <li key={c} className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-semibold">
                <span className="w-3.5 h-3.5 rounded-full ring-1 ring-slate-300" style={{ background: swatchOf(c) }} aria-hidden="true" /> {c}
              </li>
            ))}
          </ul>
        )}
        <FormField label="Descripción" htmlFor="cat-desc">
          <textarea id="cat-desc" rows={2} className={inputClass} value={form.description} maxLength={1000} onChange={e => set('description', e.target.value)} />
        </FormField>

        <div className="grid sm:grid-cols-[minmax(0,1fr)_9rem] gap-4 items-start">
          <div className="space-y-2 min-w-0">
            <FormField label="Imagen (URL o ilustración)" htmlFor="cat-image" hint="https://… o elige una ilustración. Si la dejas vacía se usa una genérica.">
              <input id="cat-image" className={inputClass} value={form.imageUrl} maxLength={500} placeholder="/catalogo/aviador-dorado.svg"
                onChange={e => set('imageUrl', e.target.value)} aria-describedby="cat-image-hint" />
            </FormField>
            <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:thin]" role="group" aria-label="Ilustraciones incluidas">
              {BUILTIN_ILLUSTRATIONS.map(i => (
                <button key={i.path} type="button" title={i.label} aria-label={`Usar ilustración: ${i.label}`} aria-pressed={form.imageUrl === i.path}
                  onClick={() => set('imageUrl', i.path)}
                  className={cn('shrink-0 w-14 rounded-lg overflow-hidden border-2 transition-colors', form.imageUrl === i.path ? 'border-primary' : 'border-transparent hover:border-slate-300')}>
                  <img src={i.path} alt="" className="w-full aspect-[4/3] object-cover" loading="lazy" />
                </button>
              ))}
            </div>
          </div>
          <img src={preview} alt="Vista previa" className="w-full aspect-[4/3] object-cover rounded-2xl border border-slate-100 dark:border-slate-800 dark:brightness-[.93]"
            onError={e => { e.currentTarget.src = defaultImageOf(form.category); }} />
        </div>

        <div className="flex flex-wrap gap-x-6 gap-y-2 pt-1">
          <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
            <input type="checkbox" className="w-4 h-4 accent-[var(--primary)]" checked={form.inStock} onChange={e => set('inStock', e.target.checked)} />
            En existencia <span className="font-normal text-slate-400">(si no, “bajo pedido”)</span>
          </label>
          <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
            <input type="checkbox" className="w-4 h-4 accent-[var(--primary)]" checked={form.active} onChange={e => set('active', e.target.checked)} />
            Publicado en la página
          </label>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2.5 rounded-xl font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-200">Cancelar</button>
          <button type="submit" disabled={saving} className="bg-primary text-white px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-lg shadow-primary/20 disabled:opacity-50">
            {saving && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            {item ? 'Guardar cambios' : 'Agregar al catálogo'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
