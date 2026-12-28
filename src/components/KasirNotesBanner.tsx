import { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  ChevronDown,
  ChevronUp,
  Info,
  Megaphone,
} from 'lucide-react';
import { KasirNote, KasirNotePriority } from '../types';
import { formatDateTime } from '../utils/format';

interface KasirNotesBannerProps {
  notes: KasirNote[];
}

function getPriorityMeta(priority: KasirNotePriority) {
  if (priority === 'urgent') {
    return {
      label: 'Mendesak',
      wrapper: 'border-[#FECACA] bg-[#FEF2F2]',
      badge: 'bg-[#FEE2E2] text-[#B91C1C]',
      iconCls: 'bg-[#FEE2E2] text-[#B91C1C]',
      titleCls: 'text-[#7F1D1D]',
      textCls: 'text-[#991B1B]',
      icon: <AlertTriangle className="h-4 w-4" />,
    };
  }
  if (priority === 'important') {
    return {
      label: 'Penting',
      wrapper: 'border-[#FDE68A] bg-[#FFFBEB]',
      badge: 'bg-[#FEF3C7] text-[#92400E]',
      iconCls: 'bg-[#FEF3C7] text-[#B45309]',
      titleCls: 'text-[#78350F]',
      textCls: 'text-[#92400E]',
      icon: <Megaphone className="h-4 w-4" />,
    };
  }
  return {
    label: 'Info',
    wrapper: 'border-[#CCFBF1] bg-[#F0FDFA]',
    badge: 'bg-[#CCFBF1] text-[#0F766E]',
    iconCls: 'bg-[#CCFBF1] text-[#0F766E]',
    titleCls: 'text-[#115E59]',
    textCls: 'text-[#0F766E]',
    icon: <Info className="h-4 w-4" />,
  };
}

export function KasirNotesBanner({ notes }: KasirNotesBannerProps) {
  const [expanded, setExpanded] = useState(true);

  if (notes.length === 0) return null;

  const priorityRank: Record<KasirNotePriority, number> = {
    urgent: 0,
    important: 1,
    info: 2,
  };
  const sorted = [...notes].sort(
    (a, b) =>
      priorityRank[a.priority] - priorityRank[b.priority] ||
      (b.updatedAt || '').localeCompare(a.updatedAt || '')
  );

  const visible = expanded ? sorted : sorted.slice(0, 1);

  return (
    <div className="no-print mb-4 rounded-2xl border border-[#E5E7EB] bg-white p-3.5 shadow-xs print:hidden">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F0FDFA] text-[#0F766E]">
            <Bell className="h-3.5 w-3.5" />
          </span>
          <h2 className="font-display text-sm font-bold text-[#111827]">
            Catatan dari Owner
          </h2>
          <span className="rounded-md bg-[#F3F4F6] px-1.5 py-0.5 text-[10px] font-bold text-[#4B5563] tabular-nums">
            {sorted.length}
          </span>
        </div>
        {sorted.length > 1 && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
          >
            <span>{expanded ? 'Ringkas' : `Lihat ${sorted.length}`}</span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        )}
      </div>

      <div className="mt-2.5 space-y-2">
        {visible.map((note) => {
          const meta = getPriorityMeta(note.priority);
          return (
            <div
              key={note.id}
              className={`rounded-xl border px-3 py-2.5 ${meta.wrapper}`}
            >
              <div className="flex items-start gap-2.5">
                <span
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${meta.iconCls}`}
                >
                  {meta.icon}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`text-xs font-bold ${meta.titleCls}`}>
                      {note.title}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${meta.badge}`}
                    >
                      {meta.label}
                    </span>
                    {note.targetType === 'specific' && (
                      <span className="rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-semibold text-[#374151]">
                        Khusus Anda
                      </span>
                    )}
                  </div>
                  <p className={`mt-1 whitespace-pre-line text-xs leading-relaxed ${meta.textCls}`}>
                    {note.content}
                  </p>
                  <p className="mt-1.5 text-[10px] font-medium text-[#6B7280]">
                    {note.updatedByName || note.createdByName || 'Owner'} ·{' '}
                    {formatDateTime(note.updatedAt || note.createdAt)}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
