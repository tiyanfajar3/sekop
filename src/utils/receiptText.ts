import { Transaction } from '../types';
import { formatDateTime, formatRupiah } from './format';

const LINE_WIDTH = 32;
const DIVIDER = '-'.repeat(LINE_WIDTH);

function centerText(text: string, width = LINE_WIDTH): string {
  const trimmed = text.trim();
  if (trimmed.length >= width) return trimmed;
  const pad = Math.floor((width - trimmed.length) / 2);
  return `${' '.repeat(pad)}${trimmed}`;
}

function rowText(left: string, right: string, width = LINE_WIDTH): string {
  const space = width - left.length - right.length;
  if (space >= 1) {
    return `${left}${' '.repeat(space)}${right}`;
  }
  return `${left} ${right}`;
}

export function formatReceiptText(transaction: Transaction): string {
  const totalItems = transaction.items.reduce((acc, item) => acc + item.qty, 0);
  const methodLabel =
    transaction.paymentMethod === 'qris' ? 'QRIS' : 'Cash (Tunai)';
  const customerName = transaction.customerName?.trim() || 'Umum';
  const note = transaction.note?.trim();

  const lines: string[] = [
    centerText('SEKOP PURWAKARTA'),
    centerText('Seduhan Tenang di Sela Hari'),
    DIVIDER,
    rowText('No. Trx', transaction.receiptNo),
    rowText(
      'Waktu',
      `${formatDateTime(transaction.createdAt)}${transaction.isBackdated ? ' (Backdate)' : ''}`
    ),
    rowText('a.n.', customerName),
    rowText('Metode', methodLabel),
    rowText('Item', `${totalItems} pcs`),
  ];

  if (note) {
    lines.push(`Catatan: ${note}`);
  }

  lines.push(DIVIDER);

  for (const item of transaction.items) {
    lines.push(item.name);
    lines.push(
      rowText(
        `${item.qty} x ${formatRupiah(item.price)}`,
        formatRupiah(item.subtotal)
      )
    );
  }

  lines.push(DIVIDER);
  lines.push(rowText('TOTAL', formatRupiah(transaction.total)));

  if (transaction.paymentMethod === 'qris') {
    lines.push(rowText('QRIS', 'Lunas'));
  } else {
    lines.push(rowText('Bayar (Cash)', formatRupiah(transaction.paid)));
    lines.push(rowText('Kembalian', formatRupiah(transaction.change)));
  }

  lines.push(DIVIDER);
  lines.push(centerText('Terima kasih telah berkunjung ke'));
  lines.push(centerText('Sekop Purwakarta'));
  lines.push(centerText('Simpan struk sbg bukti bayar'));

  return lines.join('\n');
}
