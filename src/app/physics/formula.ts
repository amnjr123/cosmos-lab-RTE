type Formula = (x: number) => number;
const has = (o: object, cursor: string) => Object.prototype.hasOwnProperty.call(o, cursor),
  FN: Record<string, Formula> = {
    exp: Math.exp,
    ln: Math.log,
    log: Math.log,
    log10: Math.log10,
    sqrt: Math.sqrt,
    abs: Math.abs,
    sin: Math.sin,
    cos: Math.cos,
    tanh: Math.tanh,
  };
/* "a = 15.2, m = 4.1" on one or several lines */
export function coefficients(text: string) {
  const c: Record<string, number> = {};
  for (const p of String(text).split(/[\n;]+|,(?=\s*[A-Za-z_])/)) {
    if (!p.trim()) continue;
    const m = /^\s*([A-Za-z_]\w*)\s*=\s*([-+]?[\d.,]+(?:[eE][-+]?\d+)?)\s*$/.exec(p);
    if (!m) throw new Error('Write each coefficient as name = value. Not understood: ' + p.trim());
    const v = Number(m[2].replace(',', '.'));
    if (!isFinite(v)) throw new Error('Not a number: ' + p.trim());
    if (m[1] === 'x' || has(FN, m[1]))
      throw new Error('“' + m[1] + '” is reserved. Use another name.');
    c[m[1]] = v;
  }
  return c;
}
/* turns a formula in x into a function. No eval: the formula is read symbol by symbol. */
export function compile(text: string, coef: Record<string, number> = {}): Formula {
  const s = String(text)
      .replace(/^\s*f\s*\(\s*x\s*\)\s*=/, '')
      .replace(/\b(np|math)\./g, '')
      .replace(/\*\*/g, '^')
      .replace(/[−–]/g, '-')
      .replace(/[·×]/g, '*'),
    tokens =
      s.match(/\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+(?:[eE][-+]?\d+)?|[A-Za-z_]\w*|[-+*/^()]|\S/g) || [];
  let cursor = 0;
  if (!tokens.length) throw new Error('Write a formula in x');
  const fail = () => {
    throw new Error(
      cursor < tokens.length
        ? 'Not understood near “' + tokens.slice(cursor, cursor + 3).join('') + '”'
        : 'The formula is not complete',
    );
  };
  // Recursive descent implements precedence. Each production builds a function of x.
  const sum = (): Formula => {
    let a = prod();
    while (tokens[cursor] === '+' || tokens[cursor] === '-') {
      const o = tokens[cursor++],
        left = a,
        right = prod();
      a = o === '+' ? (x) => left(x) + right(x) : (x) => left(x) - right(x);
    }
    return a;
  };
  const prod = (): Formula => {
    let a = unary();
    for (;;) {
      const t = tokens[cursor];
      if (t === '*' || t === '/') {
        cursor++;
        const left = a,
          right = unary();
        a = t === '*' ? (x) => left(x) * right(x) : (x) => left(x) / right(x);
      } else if (t !== undefined && /^[A-Za-z_(]/.test(t)) {
        const left = a,
          right = power();
        a = (x) => left(x) * right(x);
      } else return a;
    }
  };
  const unary = (): Formula => {
    if (tokens[cursor] === '-') {
      cursor++;
      const right = unary();
      return (x) => -right(x);
    }
    if (tokens[cursor] === '+') {
      cursor++;
      return unary();
    }
    return power();
  };
  const power = (): Formula => {
    const b = atom();
    if (tokens[cursor] !== '^') return b;
    cursor++;
    const e = unary();
    return (x) => Math.pow(b(x), e(x));
  };
  const atom = (): Formula => {
    const t = tokens[cursor];
    if (t === undefined) fail();
    if (/^[\d.]/.test(t)) {
      cursor++;
      const v = Number(t);
      return () => v;
    }
    if (t === '(') {
      cursor++;
      const a = sum();
      if (tokens[cursor] !== ')') {
        if (cursor >= tokens.length) throw new Error('A bracket is not closed');
        fail();
      }
      cursor++;
      return a;
    }
    if (/^[A-Za-z_]/.test(t)) {
      cursor++;
      if (has(FN, t)) {
        if (tokens[cursor] !== '(') throw new Error('Write ' + t + '( … )');
        cursor++;
        const a = sum();
        if (tokens[cursor] !== ')') throw new Error('A bracket is not closed after ' + t);
        cursor++;
        return (x) => FN[t](a(x));
      }
      if (t === 'x') return (x) => x;
      if (has(coef, t)) {
        const v = coef[t];
        return () => v;
      }
      if (t === 'pi') return () => Math.PI;
      throw new Error('Give a value to “' + t + '” in the coefficients');
    }
    return fail();
  };
  const f = sum();
  if (cursor < tokens.length) fail();
  return f;
}
