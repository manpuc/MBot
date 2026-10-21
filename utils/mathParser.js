/**
 * 安全な数式評価モジュール（eval を使用しない構文解析）
 * サポート: +, -, *, /, %, ^, 括弧, 単項マイナス/プラス, 小数
 */

function tokenize(expression) {
  const tokens = [];
  let i = 0;

  while (i < expression.length) {
    const char = expression[i];

    if (/\s/.test(char)) {
      i++;
      continue;
    }

    if (/[0-9.]/.test(char)) {
      let numStr = "";
      while (i < expression.length && /[0-9.]/.test(expression[i])) {
        numStr += expression[i];
        i++;
      }
      const num = Number(numStr);
      if (isNaN(num)) {
        throw new Error(`無効な数値です: ${numStr}`);
      }
      tokens.push({ type: "NUMBER", value: num });
      continue;
    }

    if ("+-*/%^()".includes(char)) {
      tokens.push({ type: "OP", value: char });
      i++;
      continue;
    }

    throw new Error(`使用できない文字が含まれています: '${char}'`);
  }

  return tokens;
}

class Parser {
  constructor(tokens) {
    this.tokens = tokens;
    this.pos = 0;
  }

  peek() {
    return this.tokens[this.pos] || null;
  }

  consume(expectedValue = null) {
    const token = this.peek();
    if (!token) {
      throw new Error("数式が途中で終了しています。");
    }
    if (expectedValue !== null && token.value !== expectedValue) {
      throw new Error(`予期しないトークン: ${token.value} (期待値: ${expectedValue})`);
    }
    this.pos++;
    return token;
  }

  // 式: 加減算
  parseExpression() {
    let left = this.parseTerm();

    while (this.peek() && (this.peek().value === "+" || this.peek().value === "-")) {
      const op = this.consume().value;
      const right = this.parseTerm();
      if (op === "+") left += right;
      else left -= right;
    }

    return left;
  }

  // 項: 乗除算・剰余
  parseTerm() {
    let left = this.parseExponent();

    while (this.peek() && (this.peek().value === "*" || this.peek().value === "/" || this.peek().value === "%")) {
      const op = this.consume().value;
      const right = this.parseExponent();
      if (op === "*") {
        left *= right;
      } else if (op === "/") {
        if (right === 0) throw new Error("0で除算することはできません。");
        left /= right;
      } else if (op === "%") {
        if (right === 0) throw new Error("0で剰余を計算することはできません。");
        left %= right;
      }
    }

    return left;
  }

  // べき乗
  parseExponent() {
    let left = this.parseFactor();

    while (this.peek() && this.peek().value === "^") {
      this.consume();
      const right = this.parseFactor();
      left = Math.pow(left, right);
    }

    return left;
  }

  // 因子: 数値、括弧、単項演算子
  parseFactor() {
    const token = this.peek();
    if (!token) {
      throw new Error("式が不完全です。");
    }

    // 単項演算子 (+, -)
    if (token.value === "+") {
      this.consume("+");
      return this.parseFactor();
    }
    if (token.value === "-") {
      this.consume("-");
      return -this.parseFactor();
    }

    if (token.type === "NUMBER") {
      this.consume();
      return token.value;
    }

    if (token.value === "(") {
      this.consume("(");
      const result = this.parseExpression();
      this.consume(")");
      return result;
    }

    throw new Error(`予期しないトークンです: ${token.value}`);
  }
}

function safeEvaluate(formula) {
  if (!formula || typeof formula !== "string") {
    throw new Error("数式が入力されていません。");
  }

  // 全角数字や記号を半角に正規化
  const normalized = formula
    .replace(/[０-９]/g, s => String.fromCharCode(s.charCodeAt(0) - 65248))
    .replace(/＋/g, "+")
    .replace(/ー/g, "-")
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/（/g, "(")
    .replace(/）/g, ")")
    .replace(/[\s　]+/g, "");

  if (normalized.length === 0) {
    throw new Error("数式が空です。");
  }

  if (normalized.length > 200) {
    throw new Error("数式が長すぎます（最大200文字）。");
  }

  const tokens = tokenize(normalized);
  const parser = new Parser(tokens);
  const result = parser.parseExpression();

  if (parser.peek() !== null) {
    throw new Error(`余分な文字があります: '${parser.peek().value}'`);
  }

  if (!isFinite(result)) {
    throw new Error("計算結果が無限大または無効な数値になりました。");
  }

  return result;
}

module.exports = { safeEvaluate };
