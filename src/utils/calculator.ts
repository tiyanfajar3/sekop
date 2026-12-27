/**
 * Evaluates a basic arithmetic expression (+, -, *, /) without using eval or new Function.
 * Supports integers, decimals, operator precedence, and unary minus.
 */
export function evaluateExpression(raw: string): { ok: true; value: number } | { ok: false; error: string } {
  const expr = raw.replace(/×/g, '*').replace(/÷/g, '/').replace(/\s+/g, '');
  if (!expr) {
    return { ok: true, value: 0 };
  }

  // Strip trailing operators so pressing '=' after '25000+' still handles cleanly or flags error
  const cleaned = expr.replace(/[+\-*/.]+$/, '');
  if (!cleaned) {
    return { ok: true, value: 0 };
  }

  if (!/^[0-9+\-*/.]+$/.test(cleaned)) {
    return { ok: false, error: 'Input tidak valid' };
  }

  // Tokenize numbers and operators
  const tokens: string[] = [];
  let i = 0;
  while (i < cleaned.length) {
    const ch = cleaned[i];
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let numStr = '';
      let dotCount = 0;
      while (i < cleaned.length && ((cleaned[i] >= '0' && cleaned[i] <= '9') || cleaned[i] === '.')) {
        if (cleaned[i] === '.') dotCount++;
        if (dotCount > 1) return { ok: false, error: 'Desimal tidak valid' };
        numStr += cleaned[i];
        i++;
      }
      tokens.push(numStr);
      continue;
    }

    if (ch === '-' && (tokens.length === 0 || ['+', '-', '*', '/'].includes(tokens[tokens.length - 1]))) {
      // Unary minus attached to next number
      i++;
      let numStr = '-';
      let dotCount = 0;
      while (i < cleaned.length && ((cleaned[i] >= '0' && cleaned[i] <= '9') || cleaned[i] === '.')) {
        if (cleaned[i] === '.') dotCount++;
        if (dotCount > 1) return { ok: false, error: 'Desimal tidak valid' };
        numStr += cleaned[i];
        i++;
      }
      if (numStr === '-') return { ok: false, error: 'Ekspresi kurang lengkap' };
      tokens.push(numStr);
      continue;
    }

    if (['+', '-', '*', '/'].includes(ch)) {
      tokens.push(ch);
      i++;
      continue;
    }

    return { ok: false, error: 'Karakter tidak dikenali' };
  }

  // Pass 1: resolve * and /
  const stack: (number | string)[] = [];
  let idx = 0;
  while (idx < tokens.length) {
    const tok = tokens[idx];
    if (tok === '*' || tok === '/') {
      const left = stack.pop();
      const rightStr = tokens[idx + 1];
      if (typeof left !== 'number' || rightStr === undefined) {
        return { ok: false, error: 'Ekspresi tidak valid' };
      }
      const right = Number(rightStr);
      if (!Number.isFinite(right)) return { ok: false, error: 'Angka tidak valid' };
      if (tok === '/' && right === 0) {
        return { ok: false, error: 'Tidak bisa dibagi 0' };
      }
      stack.push(tok === '*' ? left * right : left / right);
      idx += 2;
    } else if (tok === '+' || tok === '-') {
      stack.push(tok);
      idx += 1;
    } else {
      const num = Number(tok);
      if (!Number.isFinite(num)) return { ok: false, error: 'Angka tidak valid' };
      stack.push(num);
      idx += 1;
    }
  }

  // Pass 2: resolve + and -
  let result = typeof stack[0] === 'number' ? stack[0] : NaN;
  if (!Number.isFinite(result)) {
    return { ok: false, error: 'Ekspresi tidak valid' };
  }
  for (let j = 1; j < stack.length; j += 2) {
    const op = stack[j];
    const right = stack[j + 1];
    if (typeof right !== 'number') return { ok: false, error: 'Ekspresi tidak valid' };
    if (op === '+') result += right;
    else if (op === '-') result -= right;
  }

  if (!Number.isFinite(result)) {
    return { ok: false, error: 'Hasil tidak terdefinisi' };
  }

  // Round floating noise gently
  const normalized = Math.round(result * 100) / 100;
  return { ok: true, value: normalized };
}
