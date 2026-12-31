import { useMemo, useState, FormEvent } from 'react';
import {
  X,
  Plus,
  Pencil,
  Trash2,
  ArrowUp,
  ArrowDown,
  AlertCircle,
  Check,
} from 'lucide-react';
import { CategoryItem, MenuItem } from '../types';
import { CATEGORY_COLOR_PRESETS } from '../data/seed';
import { generateId } from '../utils/format';
import { ModalPortal } from './ModalPortal';

interface CategoryManagerModalProps {
  open: boolean;
  categories: CategoryItem[];
  menuItems: MenuItem[];
  onClose: () => void;
  onAddCategory: (category: CategoryItem) => void;
  onUpdateCategory: (oldName: string, updated: CategoryItem) => void;
  onDeleteCategory: (category: CategoryItem, migrateToCategoryName?: string) => void;
  onSwapOrder: (categoryId: string, direction: 'up' | 'down') => void;
}

export function CategoryManagerModal({
  open,
  categories,
  menuItems,
  onClose,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onSwapOrder,
}: CategoryManagerModalProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [colorInput, setColorInput] = useState(CATEGORY_COLOR_PRESETS[0].hex);
  const [orderInput, setOrderInput] = useState('1');
  const [formError, setFormError] = useState<string | null>(null);

  // Delete confirmation & migration state
  const [deleteTarget, setDeleteTarget] = useState<CategoryItem | null>(null);
  const [migrateTarget, setMigrateTarget] = useState('');

  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setEditingId(null);
      setNameInput('');
      setColorInput(CATEGORY_COLOR_PRESETS[0].hex);
      const maxOrder = categories.reduce((m, c) => Math.max(m, c.sortOrder), 0);
      setOrderInput(String(maxOrder + 1));
      setFormError(null);
      setDeleteTarget(null);
      setMigrateTarget('');
    }
  }

  const menuCountByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of menuItems) {
      map.set(item.category, (map.get(item.category) ?? 0) + 1);
    }
    return map;
  }, [menuItems]);

  if (!open) return null;

  const resetForm = () => {
    setEditingId(null);
    setNameInput('');
    setColorInput(CATEGORY_COLOR_PRESETS[0].hex);
    const maxOrder = categories.reduce((m, c) => Math.max(m, c.sortOrder), 0);
    setOrderInput(String(maxOrder + 1));
    setFormError(null);
  };

  const handleStartEdit = (cat: CategoryItem) => {
    setEditingId(cat.id);
    setNameInput(cat.name);
    setColorInput(cat.color || CATEGORY_COLOR_PRESETS[0].hex);
    setOrderInput(String(cat.sortOrder));
    setFormError(null);
    setDeleteTarget(null);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setFormError('Nama kategori wajib diisi.');
      return;
    }

    const duplicate = categories.find(
      (c) => c.name.toLowerCase() === trimmed.toLowerCase() && c.id !== editingId
    );
    if (duplicate) {
      setFormError(`Kategori "${duplicate.name}" sudah ada.`);
      return;
    }

    const parsedOrder = Number(orderInput);
    const finalOrder =
      Number.isFinite(parsedOrder) && parsedOrder > 0
        ? Math.round(parsedOrder)
        : categories.length + 1;

    if (editingId) {
      const target = categories.find((c) => c.id === editingId);
      if (!target) return;
      onUpdateCategory(target.name, {
        ...target,
        name: trimmed,
        color: colorInput,
        sortOrder: finalOrder,
      });
    } else {
      onAddCategory({
        id: generateId('cat'),
        name: trimmed,
        color: colorInput,
        sortOrder: finalOrder,
        createdAt: new Date().toISOString(),
      });
    }

    resetForm();
  };

  const handleRequestDelete = (cat: CategoryItem) => {
    setDeleteTarget(cat);
    const others = categories.filter((c) => c.id !== cat.id);
    const defaultTarget =
      others.find((c) => c.name.toLowerCase() === 'lainnya')?.name ||
      others[0]?.name ||
      'Umum';
    setMigrateTarget(defaultTarget);
  };

  const deleteUsageCount = deleteTarget ? (menuCountByCategory.get(deleteTarget.name) ?? 0) : 0;
  const remainingCategories = deleteTarget
    ? categories.filter((c) => c.id !== deleteTarget.id)
    : [];
  const isBlockedSoleUmum =
    Boolean(deleteTarget) &&
    deleteUsageCount > 0 &&
    remainingCategories.length === 0 &&
    deleteTarget!.name.toLowerCase() === 'umum';

  const handleConfirmDelete = () => {
    if (!deleteTarget || isBlockedSoleUmum) return;
    if (deleteUsageCount > 0) {
      onDeleteCategory(deleteTarget, migrateTarget || 'Umum');
    } else {
      onDeleteCategory(deleteTarget);
    }
    if (editingId === deleteTarget.id) resetForm();
    setDeleteTarget(null);
    setMigrateTarget('');
  };

  return (
    <ModalPortal>
      <div
        className="animate-sekop-backdrop no-print fixed inset-0 z-[999] flex items-end sm:items-center justify-center bg-black/50 p-2 sm:p-4 backdrop-blur-[2px] print:hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby="category-manager-title"
        onClick={onClose}
      >
        <div
          className="animate-sekop-modal flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#E5E7EB] px-4 py-3.5 sm:px-6 sm:py-4">
          <div>
            <h2 id="category-manager-title" className="font-display text-lg font-bold text-[#111827]">
              Kelola Kategori Menu
            </h2>
            <p className="mt-0.5 text-xs text-[#6B7280]">
              Perubahan kategori langsung tersinkronisasi ke halaman Kasir &amp; form menu.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
            aria-label="Tutup kelola kategori"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="pos-scroll flex-1 overflow-y-auto px-5 py-4 sm:px-6">
          {/* Add / Edit Category Form */}
          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-[#111827]">
                {editingId ? 'Edit Kategori' : 'Tambah Kategori Baru'}
              </h3>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs font-semibold text-[#6B7280] hover:text-[#111827]"
                >
                  Batal Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_100px]">
              <div>
                <label
                  htmlFor="category-name-input"
                  className="mb-1 block text-[11px] font-semibold text-[#4B5563]"
                >
                  Nama Kategori
                </label>
                <input
                  id="category-name-input"
                  type="text"
                  value={nameInput}
                  onChange={(e) => {
                    setNameInput(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="Contoh: Kopi Spesial"
                  maxLength={40}
                  className="min-h-[42px] w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-sm text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="category-order-input"
                  className="mb-1 block text-[11px] font-semibold text-[#4B5563]"
                >
                  Urutan
                </label>
                <input
                  id="category-order-input"
                  type="number"
                  min={1}
                  max={999}
                  value={orderInput}
                  onChange={(e) => setOrderInput(e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-[#D1D5DB] bg-white px-3 font-mono text-sm font-semibold text-[#111827] tabular-nums focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                />
              </div>
            </div>

            {/* Color picker swatches */}
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <span className="mb-1.5 block text-[11px] font-semibold text-[#4B5563]">
                  Warna Aksen (Opsional)
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {CATEGORY_COLOR_PRESETS.map((preset) => {
                    const active = colorInput.toLowerCase() === preset.hex.toLowerCase();
                    return (
                      <button
                        key={preset.hex}
                        type="button"
                        onClick={() => setColorInput(preset.hex)}
                        className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-transform active:scale-95 ${
                          active ? 'scale-105 border-[#111827] ring-2 ring-[#111827]/20' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: preset.hex }}
                        title={preset.label}
                        aria-label={`Pilih warna ${preset.label}`}
                        aria-pressed={active}
                      >
                        {active && <Check className="h-4 w-4 text-white" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg bg-[#0F766E] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#115E59] active:scale-[0.98]"
              >
                {editingId ? (
                  <span>Simpan Perubahan</span>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    <span>Tambah</span>
                  </>
                )}
              </button>
            </div>

            {formError && (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#B91C1C]">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}
          </form>

          {/* Delete Migration Warning Box */}
          {deleteTarget && (
            <div className="mt-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]" />
                <div className="min-w-0 flex-1">
                  <h4 className="text-sm font-bold text-[#991B1B]">
                    {isBlockedSoleUmum
                      ? `Tidak dapat menghapus "${deleteTarget.name}"`
                      : `Hapus kategori "${deleteTarget.name}"?`}
                  </h4>
                  {isBlockedSoleUmum ? (
                    <p className="mt-1.5 text-xs leading-relaxed text-[#7F1D1D]">
                      Kategori ini adalah satu-satunya kategori yang tersisa dan masih dipakai oleh{' '}
                      <strong className="font-mono">{deleteUsageCount} menu</strong>. Tambahkan
                      kategori lain terlebih dahulu atau hapus menu terkait.
                    </p>
                  ) : deleteUsageCount > 0 ? (
                    <div className="mt-1.5 space-y-2.5">
                      <p className="text-xs leading-relaxed text-[#7F1D1D]">
                        Masih ada <strong className="font-mono">{deleteUsageCount} menu</strong> yang
                        menggunakan kategori ini. Pilih kategori tujuan agar menu tidak kehilangan
                        kategori:
                      </p>
                      <select
                        value={migrateTarget}
                        onChange={(e) => setMigrateTarget(e.target.value)}
                        aria-label="Pilih kategori tujuan pemindahan menu"
                        className="min-h-[40px] w-full rounded-lg border border-[#FCA5A5] bg-white px-3 text-sm font-medium text-[#111827] focus:border-[#B91C1C] focus:outline-none"
                      >
                        {remainingCategories.map((c) => (
                          <option key={c.id} value={c.name}>
                            Pindahkan ke: {c.name}
                          </option>
                        ))}
                        {!remainingCategories.some((c) => c.name.toLowerCase() === 'umum') && (
                          <option value="Umum">
                            Pindahkan ke: Umum (buat kategori Umum otomatis)
                          </option>
                        )}
                      </select>
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-[#7F1D1D]">
                      Kategori ini tidak dipakai menu mana pun dan aman untuk dihapus.
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteTarget(null);
                        setMigrateTarget('');
                      }}
                      className="min-h-[38px] rounded-lg border border-[#D1D5DB] bg-white px-3.5 text-xs font-semibold text-[#374151] hover:bg-[#F9FAFB]"
                    >
                      {isBlockedSoleUmum ? 'Tutup' : 'Batal'}
                    </button>
                    {!isBlockedSoleUmum && (
                      <button
                        type="button"
                        onClick={handleConfirmDelete}
                        className="min-h-[38px] rounded-lg bg-[#B91C1C] px-3.5 text-xs font-semibold text-white hover:bg-[#991B1B]"
                      >
                        {deleteUsageCount > 0 ? 'Pindahkan & Hapus' : 'Hapus Kategori'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Category List */}
          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#4B5563]">
              <span>Daftar Kategori ({categories.length})</span>
              <span>Urutan Tampil</span>
            </div>

            {categories.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D1D5DB] py-8 text-center text-xs text-[#6B7280]">
                Belum ada kategori. Tambahkan kategori pertama di atas.
              </div>
            ) : (
              <ul className="divide-y divide-[#F3F4F6] rounded-xl border border-[#E5E7EB] bg-white">
                {categories.map((cat, idx) => {
                  const usedCount = menuCountByCategory.get(cat.name) ?? 0;
                  const isEditing = editingId === cat.id;
                  return (
                    <li
                      key={cat.id}
                      className={`flex items-center justify-between gap-3 px-3.5 py-3 transition-colors ${
                        isEditing ? 'bg-[#F0FDFA]' : 'hover:bg-[#F9FAFB]'
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span
                          className="h-7 w-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: cat.color || '#0F766E' }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-[#111827]">
                            {cat.name}
                          </div>
                          <div className="text-[11px] text-[#6B7280] tabular-nums">
                            {usedCount} menu
                            <span aria-hidden="true"> · </span>
                            Urutan #{cat.sortOrder}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onSwapOrder(cat.id, 'up')}
                          disabled={idx === 0}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F3F4F6] disabled:opacity-30"
                          aria-label={`Naikkan urutan ${cat.name}`}
                          title="Naikkan urutan"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onSwapOrder(cat.id, 'down')}
                          disabled={idx === categories.length - 1}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F3F4F6] disabled:opacity-30"
                          aria-label={`Turunkan urutan ${cat.name}`}
                          title="Turunkan urutan"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartEdit(cat)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#111827] hover:bg-[#F3F4F6]"
                          aria-label={`Edit kategori ${cat.name}`}
                          title="Edit"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRequestDelete(cat)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#6B7280] hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                          aria-label={`Hapus kategori ${cat.name}`}
                          title="Hapus"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-end border-t border-[#E5E7EB] bg-white px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-6 sm:py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-lg bg-[#111827] px-5 text-sm font-semibold text-white hover:bg-[#1F2937]"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
    </ModalPortal>
  );
}
