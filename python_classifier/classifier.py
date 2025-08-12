#!/usr/bin/env python3
"""
classifier.py — Simple question classifier and responder

Classes: 'factual' | 'opinion' | 'math'

- opinion: subjective language (e.g., should, best, prefer, favorite)
- math: arithmetic expression or math keywords; attempts safe eval of simple expressions
- factual: anything else

Usage:
  python classifier.py "What is 2 + 2?" --format json
  python classifier.py "Which framework is best for AI agents?"

This script is dependency-free (stdlib only) and safe-evaluates basic arithmetic.
"""
from __future__ import annotations

import argparse
import ast
import json
import math
import operator
import re
import sys
from dataclasses import dataclass
from typing import Any, Dict, Optional, Tuple, Union


@dataclass
class ClassificationResult:
    label: str  # 'factual' | 'opinion' | 'math'
    response: str
    meta: Dict[str, Any]


_SUBJECTIVE_KEYWORDS = {
    "should", "best", "better", "worst", "prefer", "preference", "favorite",
    "opinion", "think", "subjective", "like", "dislike", "recommend",
}

_MATH_KEYWORDS = {
    "solve", "equation", "integral", "derivative", "sum", "difference",
    "product", "quotient", "evaluate", "compute", "calculate",
}

_ALLOWED_BINOPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
}

_ALLOWED_UNARYOPS = {
    ast.UAdd: operator.pos,
    ast.USub: operator.neg,
}

_NUMBER_TYPES = (int, float)


def _is_subjective(text: str) -> bool:
    lowered = text.lower()
    return any(kw in lowered for kw in _SUBJECTIVE_KEYWORDS)


def _contains_math_signal(text: str) -> bool:
    lowered = text.lower()
    has_kw = any(kw in lowered for kw in _MATH_KEYWORDS)
    has_digits = any(ch.isdigit() for ch in lowered)
    has_ops = any(ch in lowered for ch in "+-*/%^()")
    return has_kw or (has_digits and has_ops)


def _extract_candidate_expression(text: str) -> Optional[str]:
    # Find the longest substring that looks like an arithmetic expression
    # Allow digits, whitespace, parentheses, decimal point, and common operators
    candidates = re.findall(r"[\s\d\(\)\.+\-\*\/\%\^]+", text)
    candidates = [c.strip() for c in candidates if any(ch.isdigit() for ch in c)]
    if not candidates:
        return None
    expr = max(candidates, key=len)
    if sum(expr.count(op) for op in "+-*/%^") == 0:
        return None
    # Normalize caret to Python power
    expr = expr.replace("^", "**")
    return expr


def _safe_eval_expr(expr: str) -> Union[int, float]:
    node = ast.parse(expr, mode="eval")

    def eval_node(n: ast.AST) -> Union[int, float]:
        if isinstance(n, ast.Expression):
            return eval_node(n.body)
        if isinstance(n, ast.Constant):
            if isinstance(n.value, _NUMBER_TYPES):
                return n.value  # type: ignore[return-value]
            raise ValueError("Only numeric constants are allowed")
        if isinstance(n, ast.Num):  # Py<3.8 compatibility
            return n.n  # type: ignore[attr-defined]
        if isinstance(n, ast.BinOp):
            if type(n.op) not in _ALLOWED_BINOPS:
                raise ValueError(f"Operator {type(n.op).__name__} not allowed")
            left = eval_node(n.left)
            right = eval_node(n.right)
            return _ALLOWED_BINOPS[type(n.op)](left, right)
        if isinstance(n, ast.UnaryOp):
            if type(n.op) not in _ALLOWED_UNARYOPS:
                raise ValueError(f"Unary operator {type(n.op).__name__} not allowed")
            operand = eval_node(n.operand)
            return _ALLOWED_UNARYOPS[type(n.op)](operand)
        if isinstance(n, ast.Call):
            raise ValueError("Function calls are not allowed")
        if isinstance(n, (ast.Name, ast.Attribute, ast.Subscript, ast.List, ast.Tuple, ast.Dict)):
            raise ValueError("Only numeric literals and arithmetic are allowed")
        raise ValueError(f"Unsupported expression: {type(n).__name__}")

    result = eval_node(node)
    if isinstance(result, _NUMBER_TYPES):
        return result
    raise ValueError("Evaluation did not produce a numeric result")


def classify_and_respond(question: str) -> ClassificationResult:
    text = question.strip()

    # Math path
    if _contains_math_signal(text):
        expr = _extract_candidate_expression(text)
        if expr:
            try:
                value = _safe_eval_expr(expr)
                # Normalize to int if it's an integer value
                if isinstance(value, float) and value.is_integer():
                    value = int(value)
                return ClassificationResult(
                    label="math",
                    response=f"Answer: {value}",
                    meta={"expression": expr, "evaluated": True},
                )
            except Exception:
                return ClassificationResult(
                    label="math",
                    response=(
                        "Math question detected. I couldn't safely evaluate this expression. "
                        "Try simplifying it or use a CAS or external math engine."
                    ),
                    meta={"expression": expr, "evaluated": False},
                )
        else:
            return ClassificationResult(
                label="math",
                response=(
                    "Math-related question detected, but no clear arithmetic expression found. "
                    "Please provide a specific expression (e.g., '3*(4+5)')."
                ),
                meta={"expression": None, "evaluated": False},
            )

    # Opinion path
    if _is_subjective(text):
        return ClassificationResult(
            label="opinion",
            response=(
                "This seems subjective. A good answer weighs trade-offs and personal context. "
                "What matters most to you (cost, speed, accuracy, maintainability)?"
            ),
            meta={},
        )

    # Factual path
    return ClassificationResult(
        label="factual",
        response=(
            "This looks like a factual question. This script doesn't query external sources. "
            "Consider adding a retrieval backend or API."
        ),
        meta={},
    )


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Classify a question and return a response")
    parser.add_argument("question", type=str, help="User question to classify")
    parser.add_argument("--format", choices=["text", "json"], default="text", help="Output format")
    args = parser.parse_args(argv)

    result = classify_and_respond(args.question)

    if args.format == "json":
        print(json.dumps({
            "label": result.label,
            "response": result.response,
            "meta": result.meta,
        }, ensure_ascii=False))
    else:
        print(f"label: {result.label}\nresponse: {result.response}")

    return 0


if __name__ == "__main__":  # pragma: no cover
    sys.exit(main()) 