# Python Question Classifier

A small Python script that classifies a user question as `factual`, `opinion`, or `math`, and returns a concise response. For simple arithmetic, it safely evaluates the expression.

## Features

* Heuristic classification:
  * **math**: detects arithmetic operators/digits or math keywords; attempts safe evaluation
  * **opinion**: subjective language (e.g., should, best, prefer)
  * **factual**: everything else
* Safe arithmetic evaluation (no function calls, only literals and + - \* / % // \*\* and parentheses)
* CLI with `--format text|json`
* Pure standard library (no dependencies)

## Quickstart

```bash
cd python_classifier
python3 classifier.py "What is 2 + 2?" --format json
python3 classifier.py "Which framework is best for AI agents?"
python3 classifier.py "Speed of light in vacuum?" --format text
```

Example output (JSON):

```json
{
  "label": "math",
  "response": "Answer: 4",
  "meta": { "expression": "2 + 2", "evaluated": true }
}
```

## Design

* **Classification**: simple keyword and signal-based heuristics
  * math: presence of digits + operators (or math keywords)
  * opinion: subjective words (should, best, favorite, prefer, etc.)
  * factual: default
* **Math evaluation**: `ast.parse` with a whitelist of nodes and operators; converts `^` to `**`

## Extending

For richer answers, you can wire the classifier into an API or a separate retrieval service:

* Keep this script for routing and math evaluation
* Use an HTTP service or external knowledge source to generate answers for `factual`/`opinion`
* Add a `--use-api` flag to forward queries and return the external response

## Sharing on GitHub

1. Create a repo and push:

```bash
git init
git add python_classifier
git commit -m "Add Python question classifier"
git branch -M main
git remote add origin git@github.com:<you>/<repo>.git
git push -u origin main
```

2. Or place this folder in an existing repo and open a PR.

## Limitations

* Heuristic classification can mislabel ambiguous questions
* Arithmetic evaluation is limited to basic operations
* No retrieval; add an API/search service for factual answers in production


