(function () {
  "use strict";

  const FUNCTIONS = new Set([
    "sin",
    "cos",
    "tan",
    "asin",
    "acos",
    "atan",
    "sqrt",
    "ln",
    "log",
    "abs",
    "exp",
  ]);

  const CONSTANTS = {
    e: Math.E,
    pi: Math.PI,
  };

  class ScientificCalculator {
    constructor() {
      this.angleMode = "DEG";
    }

    toggleAngleMode() {
      this.angleMode = this.angleMode === "DEG" ? "RAD" : "DEG";
      return this.angleMode;
    }

    evaluate(expression) {
      const tokens = insertImplicitMultiplication(tokenize(expression));
      if (tokens.length === 0) {
        return 0;
      }

      let position = 0;

      const peek = () => tokens[position];
      const consume = () => tokens[position++];
      const matchOperator = (operator) => {
        const token = peek();
        if (token && token.type === "operator" && token.value === operator) {
          consume();
          return true;
        }
        return false;
      };

      const parseExpression = () => parseAddSubtract();

      const parseAddSubtract = () => {
        let value = parseMultiplyDivide();

        while (true) {
          if (matchOperator("+")) {
            value += parseMultiplyDivide();
          } else if (matchOperator("-")) {
            value -= parseMultiplyDivide();
          } else {
            break;
          }
        }

        return value;
      };

      const parseMultiplyDivide = () => {
        let value = parseUnary();

        while (true) {
          if (matchOperator("*")) {
            value *= parseUnary();
          } else if (matchOperator("/")) {
            const divisor = parseUnary();
            if (divisor === 0) {
              throw new Error("Cannot divide by zero");
            }
            value /= divisor;
          } else {
            break;
          }
        }

        return value;
      };

      const parseUnary = () => {
        if (matchOperator("+")) {
          return parseUnary();
        }
        if (matchOperator("-")) {
          return -parseUnary();
        }
        return parsePower();
      };

      const parsePower = () => {
        const base = parsePostfix();
        if (matchOperator("^")) {
          return Math.pow(base, parseUnary());
        }
        return base;
      };

      const parsePostfix = () => {
        let value = parsePrimary();

        while (true) {
          if (matchOperator("%")) {
            value /= 100;
          } else if (matchOperator("!")) {
            value = factorial(value);
          } else {
            break;
          }
        }

        return value;
      };

      const parsePrimary = () => {
        const token = consume();
        if (!token) {
          throw new Error("Incomplete expression");
        }

        if (token.type === "number") {
          return token.value;
        }

        if (token.type === "constant") {
          return CONSTANTS[token.value];
        }

        if (token.type === "function") {
          expect("(");
          const argument = parseExpression();
          expect(")");
          return applyFunction(token.value, argument, this.angleMode);
        }

        if (token.type === "paren" && token.value === "(") {
          const value = parseExpression();
          expect(")");
          return value;
        }

        throw new Error(`Unexpected "${token.value}"`);
      };

      const expect = (value) => {
        const token = consume();
        if (!token || token.value !== value) {
          throw new Error(`Expected "${value}"`);
        }
      };

      const result = parseExpression();
      if (position < tokens.length) {
        throw new Error(`Unexpected "${tokens[position].value}"`);
      }
      if (!Number.isFinite(result)) {
        throw new Error("Result is undefined");
      }
      return normalizeZero(result);
    }
  }

  function tokenize(expression) {
    const tokens = [];
    const input = expression
      .replaceAll("×", "*")
      .replaceAll("÷", "/")
      .replaceAll("−", "-")
      .replaceAll("√", "sqrt")
      .replaceAll("π", "pi");
    let index = 0;

    while (index < input.length) {
      const character = input[index];

      if (/\s/.test(character)) {
        index += 1;
        continue;
      }

      if (/[0-9.]/.test(character)) {
        const match = input.slice(index).match(/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i);
        if (!match) {
          throw new Error("Invalid number");
        }
        tokens.push({ type: "number", value: Number(match[0]) });
        index += match[0].length;
        continue;
      }

      if (/[a-z]/i.test(character)) {
        const match = input.slice(index).match(/^[a-z]+/i);
        const identifier = match[0].toLowerCase();
        if (identifier in CONSTANTS) {
          tokens.push({ type: "constant", value: identifier });
        } else if (FUNCTIONS.has(identifier)) {
          tokens.push({ type: "function", value: identifier });
        } else {
          throw new Error(`Unknown function "${identifier}"`);
        }
        index += identifier.length;
        continue;
      }

      if ("+-*/^%!".includes(character)) {
        tokens.push({ type: "operator", value: character });
        index += 1;
        continue;
      }

      if ("()".includes(character)) {
        tokens.push({ type: "paren", value: character });
        index += 1;
        continue;
      }

      throw new Error(`Unsupported character "${character}"`);
    }

    return tokens;
  }

  function insertImplicitMultiplication(tokens) {
    const result = [];

    for (let index = 0; index < tokens.length; index += 1) {
      const current = tokens[index];
      const previous = result[result.length - 1];

      if (previous && shouldMultiplyImplicitly(previous, current)) {
        result.push({ type: "operator", value: "*" });
      }

      result.push(current);
    }

    return result;
  }

  function shouldMultiplyImplicitly(previous, current) {
    const previousEndsValue =
      previous.type === "number" ||
      previous.type === "constant" ||
      (previous.type === "paren" && previous.value === ")") ||
      (previous.type === "operator" && ["%", "!"].includes(previous.value));
    const currentStartsValue =
      current.type === "number" ||
      current.type === "constant" ||
      current.type === "function" ||
      (current.type === "paren" && current.value === "(");

    return previousEndsValue && currentStartsValue;
  }

  function applyFunction(name, value, angleMode) {
    const radians = angleMode === "DEG" ? (value * Math.PI) / 180 : value;

    switch (name) {
      case "sin":
        return Math.sin(radians);
      case "cos":
        return Math.cos(radians);
      case "tan":
        if (Math.abs(Math.cos(radians)) < 1e-12) {
          throw new Error("Tangent is undefined");
        }
        return Math.tan(radians);
      case "asin":
        return fromRadians(Math.asin(value), angleMode);
      case "acos":
        return fromRadians(Math.acos(value), angleMode);
      case "atan":
        return fromRadians(Math.atan(value), angleMode);
      case "sqrt":
        if (value < 0) {
          throw new Error("Square root needs a non-negative number");
        }
        return Math.sqrt(value);
      case "ln":
        if (value <= 0) {
          throw new Error("Logarithm needs a positive number");
        }
        return Math.log(value);
      case "log":
        if (value <= 0) {
          throw new Error("Logarithm needs a positive number");
        }
        return Math.log10(value);
      case "abs":
        return Math.abs(value);
      case "exp":
        return Math.exp(value);
      default:
        throw new Error(`Unknown function "${name}"`);
    }
  }

  function fromRadians(value, angleMode) {
    return angleMode === "DEG" ? (value * 180) / Math.PI : value;
  }

  function factorial(value) {
    if (!Number.isInteger(value) || value < 0) {
      throw new Error("Factorial needs a non-negative integer");
    }
    if (value > 170) {
      throw new Error("Factorial result is too large");
    }

    let result = 1;
    for (let number = 2; number <= value; number += 1) {
      result *= number;
    }
    return result;
  }

  function normalizeZero(value) {
    return Math.abs(value) < 1e-12 ? 0 : value;
  }

  function formatResult(value) {
    if (!Number.isFinite(value)) {
      return "Error";
    }
    if (Number.isInteger(value) && Math.abs(value) < 1e15) {
      return String(value);
    }
    if (Math.abs(value) >= 1e12 || (Math.abs(value) > 0 && Math.abs(value) < 1e-8)) {
      return value.toExponential(8).replace(/\.?0+e/, "e");
    }
    return Number(value.toPrecision(12)).toString();
  }

  class CalculatorApp {
    constructor(root = document) {
      this.engine = new ScientificCalculator();
      this.expression = "";
      this.memory = 0;
      this.isShowingResult = false;
      this.screen = root.getElementById("screen");
      this.history = root.getElementById("history");
      this.angleMode = root.getElementById("angleMode");
      this.memoryIndicator = root.getElementById("memoryIndicator");
      this.controls = root.querySelector(".controls");

      this.controls.addEventListener("click", (event) => this.handleButtonClick(event));
      document.addEventListener("keydown", (event) => this.handleKeyboard(event));
      this.updateDisplay();
    }

    handleButtonClick(event) {
      const button = event.target.closest("button");
      if (!button) {
        return;
      }

      const { value, action } = button.dataset;
      if (value) {
        this.appendValue(value);
      } else if (action) {
        this.performAction(action);
      }
    }

    handleKeyboard(event) {
      const keyMap = {
        Enter: "calculate",
        "=": "calculate",
        Escape: "clear",
        Backspace: "backspace",
        Delete: "clear",
        p: "pi",
      };

      if (/^[0-9+\-*/^().%!/]$/.test(event.key)) {
        event.preventDefault();
        this.appendValue(event.key);
        return;
      }

      if (keyMap[event.key]) {
        event.preventDefault();
        const mapped = keyMap[event.key];
        if (mapped === "pi") {
          this.appendValue(mapped);
        } else {
          this.performAction(mapped);
        }
      }
    }

    appendValue(value) {
      if (this.isShowingResult) {
        this.expression = isOperator(value) ? this.screen.value + value : value;
        this.isShowingResult = false;
        this.history.textContent = "";
      } else {
        this.expression += value;
      }
      this.updateDisplay();
    }

    performAction(action) {
      const actions = {
        clear: () => this.clear(),
        backspace: () => this.backspace(),
        "toggle-sign": () => this.toggleSign(),
        calculate: () => this.calculate(),
        "angle-mode": () => this.toggleAngleMode(),
        "memory-clear": () => this.clearMemory(),
        "memory-recall": () => this.recallMemory(),
        "memory-add": () => this.updateMemory(1),
        "memory-subtract": () => this.updateMemory(-1),
      };

      actions[action]?.();
    }

    clear() {
      this.expression = "";
      this.history.textContent = "";
      this.isShowingResult = false;
      this.updateDisplay();
    }

    backspace() {
      if (this.isShowingResult) {
        this.clear();
        return;
      }
      this.expression = this.expression.slice(0, -1);
      this.updateDisplay();
    }

    toggleSign() {
      if (!this.expression) {
        this.expression = "-";
      } else if (this.expression.startsWith("-(") && this.expression.endsWith(")")) {
        this.expression = this.expression.slice(2, -1);
      } else {
        this.expression = `-(${this.expression})`;
      }
      this.isShowingResult = false;
      this.updateDisplay();
    }

    calculate() {
      if (!this.expression) {
        return;
      }

      try {
        const result = this.engine.evaluate(this.expression);
        this.history.textContent = `${displayExpression(this.expression)} =`;
        this.expression = formatResult(result);
        this.screen.value = this.expression;
        this.isShowingResult = true;
      } catch (error) {
        this.history.textContent = displayExpression(this.expression);
        this.screen.value = error.message;
        this.expression = "";
        this.isShowingResult = true;
      }
    }

    toggleAngleMode() {
      this.engine.toggleAngleMode();
      this.angleMode.textContent = this.engine.angleMode;
    }

    clearMemory() {
      this.memory = 0;
      this.updateMemoryIndicator();
    }

    recallMemory() {
      this.appendValue(formatResult(this.memory));
    }

    updateMemory(direction) {
      try {
        const value = this.expression ? this.engine.evaluate(this.expression) : Number(this.screen.value);
        if (Number.isFinite(value)) {
          this.memory += direction * value;
          this.updateMemoryIndicator();
        }
      } catch {
        this.screen.value = "Memory needs a valid number";
        this.expression = "";
        this.isShowingResult = true;
      }
    }

    updateMemoryIndicator() {
      this.memoryIndicator.classList.toggle("hidden", this.memory === 0);
    }

    updateDisplay() {
      this.screen.value = displayExpression(this.expression || "0");
    }
  }

  function isOperator(value) {
    return ["+", "-", "*", "/", "^", "%"].includes(value);
  }

  function displayExpression(expression) {
    return expression
      .replaceAll("*", "×")
      .replaceAll("/", "÷")
      .replaceAll("-", "−")
      .replaceAll("pi", "π")
      .replaceAll("sqrt", "√");
  }

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", () => {
      new CalculatorApp(document);
    });
  }

  if (typeof module !== "undefined") {
    module.exports = { ScientificCalculator, formatResult, tokenize, insertImplicitMultiplication };
  }
})();
