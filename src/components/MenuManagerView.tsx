import { useMemo, useState, FormEvent } from 'react';
import { ModalPortal } from './ModalPortal';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  CheckCircle2,
  Ban,
  Tags,
  Database,
  Loader2,
} from 'lucide-react';
import { CategoryItem, MenuItem, UserProfile } from '../types';
import { formatPlainNumber, formatRupiah, generateId, parseCurrencyDigits } from '../utils/format';
import { ConfirmDialog } from './ConfirmDialog';
import { OwnerAccessDenied } from './OwnerAccessDenied';
import { CategoryManagerModal } from './CategoryManagerModal';

interface MenuManagerViewProps {
  menuItems: MenuItem[];
  categories: CategoryItem[];
  userProfile: UserProfile | null;
  onAddMenu: (item: MenuItem) => void;
  onUpdateMenu: (item: MenuItem) => void;
  onDeleteMenu: (id: string) => void;
  onToggleAvailability: (id: string) => void;
  onAddCategory: (category: CategoryItem) => void;
  onUpdateCategory: (oldName: string, updated: CategoryItem) => void;
  onDeleteCategory: (category: CategoryItem, migrateToCategoryName?: string) => void;
  onSwapCategoryOrder: (categoryId: string, direction: 'up' | 'down') => void;
  onSeedSekopData?: () => Promise<void>;
  seeding?: boolean;
}

interface MenuFormState {
  name: string;
  category: string;
  priceRaw: string;
  available: boolean;
}

export function MenuManagerView({
  menuItems,
  categories,
  userProfile,
  onAddMenu,
  onUpdateMenu,
  onDeleteMenu,
  onToggleAvailability,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onSwapCategoryOrder,
  onSeedSekopData,
  seeding = false,
}: MenuManagerViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [modalOpen, setModalOpen] = useState(false);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [form, setForm] = useState<MenuFormState>({
    name: '',
    category: categories[0]?.name || 'Umum',
    priceRaw: '',
    available: true,
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MenuItem | null>(null);

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.name, c.color || '#0F766E');
    }
    return map;
  }, [categories]);

  const filterCategories = useMemo(
    () => ['Semua', ...categories.map((c) => c.name)],
    [categories]
  );

  const activeCategory = filterCategories.includes(selectedCategory) ? selectedCategory : 'Semua';

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      const matchCat = activeCategory === 'Semua' || item.category === activeCategory;
      const matchQ =
        !q || item.name.toLowerCase().includes(q) || item.category.toLowerCase().includes(q);
      return matchCat && matchQ;
    });
  }, [menuItems, activeCategory, searchQuery]);

  const availableCount = menuItems.filter((m) => m.available).length;
  const soldOutCount = menuItems.length - availableCount;

  const openAddModal = () => {
    setEditingItem(null);
    setForm({
      name: '',
      category:
        activeCategory !== 'Semua'
          ? activeCategory
          : categories[0]?.name || 'Umum',
      priceRaw: '',
      available: true,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (item: MenuItem) => {
    setEditingItem(item);
    setForm({
      name: item.name,
      category: categories.some((c) => c.name === item.category)
        ? item.category
        : categories[0]?.name || item.category,
      priceRaw: formatPlainNumber(item.price),
      available: item.available,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handlePriceChange = (val: string) => {
    const digits = val.replace(/[^\d]/g, '').slice(0, 10);
    setForm((prev) => ({
      ...prev,
      priceRaw: digits ? formatPlainNumber(Number(digits)) : '',
    }));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = form.name.trim();
    const selectedCat = form.category.trim();
    const price = parseCurrencyDigits(form.priceRaw);

    if (!trimmedName) {
      setFormError('Nama menu wajib diisi.');
      return;
    }
    if (!selectedCat) {
      setFormError('Kategori wajib dipilih. Tambahkan kategori terlebih dahulu.');
      return;
    }
    if (price <= 0) {
      setFormError('Harga jual harus lebih dari Rp 0.');
      return;
    }

    if (editingItem) {
      onUpdateMenu({
        ...editingItem,
        name: trimmedName,
        category: selectedCat,
        price,
        available: form.available,
      });
    } else {
      onAddMenu({
        id: generateId('menu'),
        name: trimmedName,
        category: selectedCat,
        price,
        available: form.available,
        createdAt: new Date().toISOString(),
      });
    }
    setModalOpen(false);
  };

  if (!userProfile || userProfile.role !== 'owner' || !userProfile.isActive) {
    return <OwnerAccessDenied featureName="Kelola Menu & Kategori" userProfile={userProfile} />;
  }

  return (
    <div className="mx-auto w-full max-w-[1200px] flex-1 px-4 pt-5 pb-28 sm:px-6 lg:pb-12">
      {/* Header row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827]">
            Kelola Menu &amp; Harga
          </h1>
          <p className="mt-1 text-xs text-[#6B7280] tabular-nums">
            {menuItems.length} total menu
            <span aria-hidden="true"> · </span>
            {availableCount} tersedia
            <span aria-hidden="true"> · </span>
            {soldOutCount} habis
            <span aria-hidden="true"> · </span>
            {categories.length} kategori
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCategoryModalOpen(true)}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#D1D5DB] bg-white px-4 text-sm font-semibold text-[#111827] transition-colors hover:bg-[#F3F4F6] active:scale-[0.98]"
          >
            <Tags className="h-4 w-4 text-[#0F766E]" />
            <span>Kelola Kategori</span>
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#115E59] active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Menu</span>
          </button>
        </div>
      </div>

      {/* Owner-only Firestore Seed Option when categories or menus are empty */}
      {onSeedSekopData && (categories.length === 0 || menuItems.length === 0) && (
        <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-[#CCFBF1] bg-[#F0FDFA] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F766E] text-white">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#111827]">
                Koleksi Firestore Masih Kosong
              </h2>
              <p className="mt-0.5 text-xs text-[#374151]">
                {categories.length === 0 && menuItems.length === 0
                  ? 'Isi cepat 5 kategori & 24 menu resmi Sekop Purwakarta ke Firestore.'
                  : categories.length === 0
                    ? 'Kategori menu masih kosong. Isi kategori awal tanpa menimpa menu yang ada.'
                    : 'Daftar menu masih kosong. Isi 24 menu awal tanpa menimpa kategori yang ada.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void onSeedSekopData()}
            disabled={seeding}
            className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#115E59] disabled:opacity-60"
          >
            {seeding ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Mengisi Data...</span>
              </>
            ) : (
              <>
                <Database className="h-4 w-4" />
                <span>Seed Data Menu Sekop</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Filters toolbar */}
      <div className="mt-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div
          className="pos-scroll flex items-center gap-1.5 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Filter kategori kelola menu"
        >
          {filterCategories.map((cat) => {
            const isActive = activeCategory === cat;
            const catColor = categoryColorMap.get(cat);
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setSelectedCategory(cat)}
                className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-lg px-3.5 text-sm font-semibold transition-colors ${
                  isActive
                    ? 'text-white'
                    : 'border border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
                }`}
                style={
                  isActive
                    ? { backgroundColor: cat === 'Semua' ? '#111827' : catColor || '#111827' }
                    : undefined
                }
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari menu..."
            className="min-h-[42px] w-full rounded-xl border border-[#E5E7EB] bg-white py-2 pr-9 pl-10 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[#6B7280] hover:bg-[#F3F4F6]"
              aria-label="Hapus pencarian"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Desktop Table */}
      <div className="mt-4 hidden overflow-hidden rounded-xl border border-[#E5E7EB] bg-white md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-xs font-semibold text-[#4B5563]">
                <th className="px-5 py-3.5">Nama Menu</th>
                <th className="px-5 py-3.5">Kategori</th>
                <th className="px-5 py-3.5 text-right">Harga Jual</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6]">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center text-sm text-[#6B7280]">
                    Tidak ada menu yang cocok dengan pencarian Anda.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => (
                  <tr key={item.id} className="transition-colors hover:bg-[#F9FAFB]">
                    <td className="px-5 py-3.5 font-semibold text-[#111827]">{item.name}</td>
                    <td className="px-5 py-3.5">
                      <span
                        className="text-xs font-semibold"
                        style={{ color: categoryColorMap.get(item.category) || '#4B5563' }}
                      >
                        {item.category}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono font-semibold text-[#111827] tabular-nums">
                      {formatRupiah(item.price)}
                    </td>
                    <td className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => onToggleAvailability(item.id)}
                        className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                          item.available
                            ? 'border-[#CCFBF1] bg-[#F0FDFA] text-[#0F766E] hover:bg-[#CCFBF1]'
                            : 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2]'
                        }`}
                        title="Klik untuk ubah status"
                      >
                        {item.available ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Tersedia</span>
                          </>
                        ) : (
                          <>
                            <Ban className="h-3.5 w-3.5" />
                            <span>Habis</span>
                          </>
                        )}
                      </button>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#374151] transition-colors hover:bg-[#F3F4F6]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-[#6B7280] transition-colors hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                          aria-label={`Hapus ${item.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Cards List */}
      <div className="mt-4 space-y-2.5 md:hidden">
        {filteredItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D1D5DB] bg-white px-4 py-10 text-center text-sm text-[#6B7280]">
            Tidak ada menu yang cocok dengan pencarian Anda.
          </div>
        ) : (
          filteredItems.map((item) => (
            <div key={item.id} className="rounded-xl border border-[#E5E7EB] bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-xs text-[#6B7280]">
                    <span
                      className="font-semibold"
                      style={{ color: categoryColorMap.get(item.category) || '#4B5563' }}
                    >
                      {item.category}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span
                      className={
                        item.available
                          ? 'font-semibold text-[#0F766E]'
                          : 'font-semibold text-[#B91C1C]'
                      }
                    >
                      {item.available ? 'Tersedia' : 'Habis'}
                    </span>
                  </div>
                  <h3 className="mt-0.5 font-display text-base font-semibold text-[#111827]">
                    {item.name}
                  </h3>
                </div>
                <div className="shrink-0 font-mono text-sm font-bold text-[#111827] tabular-nums">
                  {formatRupiah(item.price)}
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2 border-t border-[#F3F4F6] pt-3">
                <button
                  type="button"
                  onClick={() => onToggleAvailability(item.id)}
                  className="min-h-[40px] flex-1 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6]"
                >
                  {item.available ? 'Tandai Habis' : 'Tandai Tersedia'}
                </button>
                <button
                  type="button"
                  onClick={() => openEditModal(item)}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 text-xs font-semibold text-[#111827]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(item)}
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
                  aria-label={`Hapus ${item.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Add / Edit Menu Modal */}
      {modalOpen && (
        <ModalPortal>
          <div
            className="animate-sekop-backdrop no-print fixed inset-0 z-[999] flex items-end sm:items-center justify-center bg-black/50 p-2 sm:p-4 backdrop-blur-[2px] print:hidden"
            role="dialog"
            aria-modal="true"
            aria-labelledby="menu-form-title"
            onClick={() => setModalOpen(false)}
          >
            <div
              className="animate-sekop-modal flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[#E5E7EB] px-4 py-3.5 sm:px-6 sm:py-4">
                <h2 id="menu-form-title" className="font-display text-lg font-bold text-[#111827]">
                  {editingItem ? 'Edit Menu' : 'Tambah Menu Baru'}
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
                  aria-label="Tutup form"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
                <div className="pos-scroll flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
                <div>
                  <label
                    htmlFor="menu-name"
                    className="mb-1.5 block text-xs font-semibold text-[#374151]"
                  >
                  Nama Menu
                </label>
                <input
                  id="menu-name"
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="Contoh: Es Kopi Susu Sekop"
                  autoFocus
                  className="min-h-[44px] w-full rounded-lg border border-[#D1D5DB] px-3.5 text-sm text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="menu-category"
                    className="text-xs font-semibold text-[#374151]"
                  >
                    Kategori
                  </label>
                  <button
                    type="button"
                    onClick={() => setCategoryModalOpen(true)}
                    className="text-[11px] font-semibold text-[#0F766E] hover:underline"
                  >
                    + Kelola Kategori
                  </button>
                </div>
                <select
                  id="menu-category"
                  value={form.category}
                  onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
                  className="min-h-[44px] w-full rounded-lg border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                >
                  {categories.length === 0 ? (
                    <option value="">Belum ada kategori</option>
                  ) : (
                    categories.map((cat) => (
                      <option key={cat.id} value={cat.name}>
                        {cat.name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label
                  htmlFor="menu-price"
                  className="mb-1.5 block text-xs font-semibold text-[#374151]"
                >
                  Harga Jual (Rp)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-mono text-sm font-semibold text-[#6B7280]">
                    Rp
                  </span>
                  <input
                    id="menu-price"
                    type="text"
                    inputMode="numeric"
                    value={form.priceRaw}
                    onChange={(e) => handlePriceChange(e.target.value)}
                    placeholder="22.000"
                    className="min-h-[44px] w-full rounded-lg border border-[#D1D5DB] py-2 pr-3.5 pl-10 font-mono text-sm font-semibold text-[#111827] tabular-nums focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-semibold text-[#374151]">Status Menu</span>
                <div className="grid grid-cols-2 gap-2 rounded-lg bg-[#F3F4F6] p-1">
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, available: true }))}
                    className={`min-h-[38px] rounded-md text-sm font-semibold transition-colors ${
                      form.available
                        ? 'bg-white text-[#0F766E] shadow-xs'
                        : 'text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    Tersedia
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, available: false }))}
                    className={`min-h-[38px] rounded-md text-sm font-semibold transition-colors ${
                      !form.available
                        ? 'bg-white text-[#B91C1C] shadow-xs'
                        : 'text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    Habis
                  </button>
                </div>
              </div>

              {formError && (
                <p className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#B91C1C]">
                  {formError}
                </p>
              )}
                </div>

              <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[#E5E7EB] bg-white px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] rounded-lg border border-[#E5E7EB] bg-white px-4 text-sm font-medium text-[#374151] hover:bg-[#F9FAFB]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-lg bg-[#0F766E] px-5 text-sm font-semibold text-white hover:bg-[#115E59] active:scale-[0.98]"
                >
                  {editingItem ? 'Simpan Perubahan' : 'Simpan Menu'}
                </button>
              </div>
            </form>
          </div>
        </div>
        </ModalPortal>
      )}

      {/* Owner Category Manager Modal */}
      <CategoryManagerModal
        open={categoryModalOpen}
        categories={categories}
        menuItems={menuItems}
        onClose={() => setCategoryModalOpen(false)}
        onAddCategory={(cat) => {
          onAddCategory(cat);
          if (modalOpen) {
            setForm((prev) => ({ ...prev, category: cat.name }));
          }
        }}
        onUpdateCategory={(oldName, updated) => {
          onUpdateCategory(oldName, updated);
          if (selectedCategory === oldName) {
            setSelectedCategory(updated.name);
          }
          if (modalOpen && form.category === oldName) {
            setForm((prev) => ({ ...prev, category: updated.name }));
          }
        }}
        onDeleteCategory={(cat, migrateTo) => {
          onDeleteCategory(cat, migrateTo);
          if (selectedCategory === cat.name) {
            setSelectedCategory('Semua');
          }
          if (modalOpen && form.category === cat.name) {
            setForm((prev) => ({
              ...prev,
              category: migrateTo || categories.find((c) => c.id !== cat.id)?.name || 'Umum',
            }));
          }
        }}
        onSwapOrder={onSwapCategoryOrder}
      />

      {/* Delete Menu Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Menu?"
        description={
          deleteTarget
            ? `Menu "${deleteTarget.name}" akan dihapus permanen dari katalog kasir. Riwayat transaksi lama tidak akan berubah.`
            : ''
        }
        confirmLabel="Hapus Menu"
        cancelLabel="Batal"
        destructive
        onConfirm={() => {
          if (deleteTarget) onDeleteMenu(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
