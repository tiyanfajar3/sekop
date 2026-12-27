import { useState, useEffect } from 'react';
import { Delete, CornerDownLeft, Check } from 'lucide-react';
import { evaluateExpression } from '../utils/calculator';
import { formatPlainNumber } from '../utils/format';

interface MiniCalculatorProps {
  onUseResult: (amount: number) => void;
  currentTotal: number;
  resetSignal?: number;
}

export function MiniCalculator({ onUseResult, currentTotal, resetSignal = 0 }: MiniCalculatorProps) {
  const [expression, setExpression] = useState<string>('');
  const [evaluatedValue, setEvaluatedValue] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [justApplied, setJustApplied] = useState<boolean>(false);

  useEffect(() => {
    setExpression('');
    setEvaluatedValue(null);
    setError(null);
    setJustApplied(false);
  }, [resetSignal]);

  const appendToken = (token: string) => {
    setError(null);
    setJustApplied(false);

    const isOp = ['+', '-', '*', '/'].includes(token);

    if (evaluatedValue !== null && !isOp) {
      // Starting fresh number after pressing '='
      setEvaluatedValue(null);
      setExpression(token === '.' ? '0.' : token === '000' ? '0' : token);
      return;
    }

    if (evaluatedValue !== null && isOp) {
      setEvaluatedValue(null);
      setExpression(`${evaluatedValue}${token}`);
      return;
    }

    setExpression((prev) => {
      if (isOp) {
        if (!prev) {
          return token === '-' ? '-' : '';
        }
        if (['+', '-', '*', '/'].includes(prev.slice(-1))) {
          return prev.slice(0, -1) + token;
        }
        return prev + token;
      }

      if (token === '.') {
        const lastPart = prev.split(/[+\-*/]/).pop() ?? '';
        if (lastPart.includes('.')) return prev;
        if (!lastPart) return prev + '0.';
        return prev + '.';
      }

      if (token === '000') {
        const lastPart = prev.split(/[+\-*/]/).pop() ?? '';
        if (!lastPart || lastPart === '0') return prev;
        return prev + '000';
      }

      if (prev === '0') {
        return token;
      }

      return prev + token;
    });
  };

  const handleClear = () => {
    setExpression('');
    setEvaluatedValue(null);
    setError(null);
    setJustApplied(false);
  };

  const handleBackspace = () => {
    setError(null);
    setJustApplied(false);
    if (evaluatedValue !== null) {
      setEvaluatedValue(null);
      setExpression('');
      return;
    }
    setExpression((prev) => prev.slice(0, -1));
  };

  const handleEquals = () => {
    if (!expression.trim()) {
      setEvaluatedValue(0);
      setError(null);
      return;
    }
    const res = evaluateExpression(expression);
    if (!res.ok) {
      setError(res.error);
      setEvaluatedValue(null);
    } else {
      setError(null);
      setEvaluatedValue(res.value);
      setExpression(String(res.value));
    }
  };

  // Compute live preview value safely
  const liveEval = expression.trim() ? evaluateExpression(expression) : { ok: true as const, value: 0 };
  const activeValue = evaluatedValue !== null ? evaluatedValue : liveEval.ok ? liveEval.value : null;

  const handleApply = () => {
    if (activeValue === null || !Number.isFinite(activeValue) || activeValue < 0) {
      setError('Hasil harus angka valid (≥ 0)');
      return;
    }
    const rounded = Math.round(activeValue);
    onUseResult(rounded);
    setEvaluatedValue(rounded);
    setExpression(String(rounded));
    setError(null);
    setJustApplied(true);
    window.setTimeout(() => setJustApplied(false), 1400);
  };

  const displayExpr = expression
    .replace(/\*/g, ' × ')
    .replace(/\//g, ' ÷ ')
    .replace(/\+/g, ' + ')
    .replace(/(?<=[\d.])-/g, ' − ');

  const keyBase =
    'min-h-[42px] sm:min-h-[40px] rounded-lg border text-sm font-mono font-semibold transition-colors active:scale-[0.97] flex items-center justify-center select-none';
  const numKey = `${keyBase} border-[#E5E7EB] bg-white text-[#111827] hover:bg-[#F3F4F6]`;
  const opKey = `${keyBase} border-[#E5E7EB] bg-[#F3F4F6] text-[#111827] hover:bg-[#E5E7EB]`;

  return (
    <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
      {/* Display screen */}
      <div className="mb-2.5 rounded-lg bg-[#111827] px-3 py-2 text-right">
        <div className="min-h-[16px] truncate font-mono text-[11px] text-[#9CA3AF] tabular-nums">
          {displayExpr || (currentTotal > 0 ? `Total: ${formatPlainNumber(currentTotal)}` : '0')}
        </div>
        <div className="mt-0.5 flex items-baseline justify-end gap-2">
          {error ? (
            <span className="font-mono text-xs font-medium text-[#FCA5A5]">{error}</span>
          ) : (
            <span className="font-mono text-lg font-bold tracking-tight text-white tabular-nums">
              {activeValue !== null ? formatPlainNumber(activeValue) : '—'}
            </span>
          )}
        </div>
      </div>

      {/* Keypad 4 columns x 5 rows */}
      <div className="grid grid-cols-4 gap-1.5">
        <button
          type="button"
          onClick={handleClear}
          className={`${keyBase} border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2]`}
          aria-label="Hapus semua"
        >
          C
        </button>
        <button
          type="button"
          onClick={handleBackspace}
          className={opKey}
          aria-label="Hapus satu karakter"
        >
          <Delete className="h-4 w-4" />
        </button>
        <button type="button" onClick={() => appendToken('/')} className={opKey} aria-label="Bagi">
          /
        </button>
        <button type="button" onClick={() => appendToken('*')} className={opKey} aria-label="Kali">
          *
        </button>

        <button type="button" onClick={() => appendToken('7')} className={numKey}>
          7
        </button>
        <button type="button" onClick={() => appendToken('8')} className={numKey}>
          8
        </button>
        <button type="button" onClick={() => appendToken('9')} className={numKey}>
          9
        </button>
        <button type="button" onClick={() => appendToken('-')} className={opKey} aria-label="Kurang">
          -
        </button>

        <button type="button" onClick={() => appendToken('4')} className={numKey}>
          4
        </button>
        <button type="button" onClick={() => appendToken('5')} className={numKey}>
          5
        </button>
        <button type="button" onClick={() => appendToken('6')} className={numKey}>
          6
        </button>
        <button type="button" onClick={() => appendToken('+')} className={opKey} aria-label="Tambah">
          +
        </button>

        <button type="button" onClick={() => appendToken('1')} className={numKey}>
          1
        </button>
        <button type="button" onClick={() => appendToken('2')} className={numKey}>
          2
        </button>
        <button type="button" onClick={() => appendToken('3')} className={numKey}>
          3
        </button>
        <button
          type="button"
          onClick={handleEquals}
          className={`${keyBase} row-span-2 border-[#111827] bg-[#111827] text-white hover:bg-[#1F2937]`}
          aria-label="Sama dengan"
        >
          =
        </button>

        <button type="button" onClick={() => appendToken('0')} className={numKey}>
          0
        </button>
        <button
          type="button"
          onClick={() => appendToken('000')}
          className={`${numKey} text-xs`}
          aria-label="Tambah tiga nol"
        >
          000
        </button>
        <button type="button" onClick={() => appendToken('.')} className={numKey}>
          .
        </button>
      </div>

      {/* Quick use result button */}
      <button
        type="button"
        onClick={handleApply}
        disabled={activeValue === null || activeValue < 0}
        className={`mt-2 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border px-3 text-sm font-semibold transition-colors active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 ${
          justApplied
            ? 'border-[#0F766E] bg-[#0F766E] text-white'
            : 'border-[#0F766E] bg-white text-[#0F766E] hover:bg-[#F0FDFA]'
        }`}
      >
        {justApplied ? (
          <>
            <Check className="h-4 w-4" />
            <span>Nominal Diisi</span>
          </>
        ) : (
          <>
            <CornerDownLeft className="h-4 w-4" />
            <span>Gunakan Hasil</span>
          </>
        )}
      </button>
    </div>
  );
}
