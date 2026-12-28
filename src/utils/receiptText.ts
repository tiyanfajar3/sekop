import { Transaction } from '../types';
import { formatDateTime, formatPaymentMethodLong, formatRupiah } from './format';

const DIVIDER = '------------------------';

export function formatReceiptText(transaction: Transaction): string {
  const totalItems = transaction.items.reduce((acc, item) => acc + item.qty, 0);
  const methodLabel = formatPaymentMethodLong(transaction.paymentMethod);
  const customerName = transaction.customerName?.trim() || 'Umum';
  const note = transaction.note?.trim();
  const timeText = `${formatDateTime(transaction.createdAt)}${
    transaction.isBackdated ? ' (Backdate)' : ''
  }`;

  const lines: string[] = [
    'SEKOP PURWAKARTA',
    'Seduhan Tenang di Sela Hari',
    DIVIDER,
    `No: ${transaction.receiptNo}`,
    `Waktu: ${timeText}`,
    `a.n.: ${customerName}`,
    `Metode: ${methodLabel}`,
    `Item: ${totalItems} pcs`,
  ];

  if (note) {
    lines.push(`Catatan: ${note}`);
  }

  lines.push(DIVIDER);

  for (const item of transaction.items) {
    const isOverridden = Boolean(item.priceOverridden || item.priceOverride);
    const effectiveUnitPrice =
      typeof item.unitPrice === 'number' && Number.isFinite(item.unitPrice)
        ? item.unitPrice
        : item.price;
    lines.push(isOverridden ? `${item.name} [Harga Disesuaikan (HPP)]` : item.name);
    lines.push(
      `${item.qty} x ${formatRupiah(effectiveUnitPrice)} = ${formatRupiah(item.subtotal)}`
    );
  }

  lines.push(DIVIDER);
  lines.push(`TOTAL: ${formatRupiah(transaction.total)}`);

  if (transaction.paymentMethod === 'qris') {
    lines.push('QRIS: Lunas');
  } else if (transaction.paymentMethod === 'transfer') {
    lines.push('Transfer: Lunas');
  } else {
    lines.push(`Bayar (Cash): ${formatRupiah(transaction.paid)}`);
    lines.push(`Kembalian: ${formatRupiah(transaction.change)}`);
  }

  lines.push(DIVIDER);
  lines.push('Terima kasih telah berkunjung');
  lines.push('ke Sekop Purwakarta.');
  lines.push('Simpan struk sebagai bukti bayar.');

  return lines.join('\n');
}
