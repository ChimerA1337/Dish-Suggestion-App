import data from './restrictionRules.json';

// Evaluator for the rules in matching/restrictions.py; read the explanation there.
// The patterns are generated (python -m matching.export_restrictions). The steps below
// mirror the Python by hand and are pinned by matching/tests/restriction_cases.json.

interface Group {
  contains: string;
  safe: string | null;
  freeLabel: string | null;
}

interface Rule {
  freeLabel: string | null;
  groups: Group[];
}

const rules: Record<string, Rule> = data.rules;
const safeAsSpelled = new RegExp(data.safeAsSpelled, 'g');
const separators = new RegExp(data.separators, 'g');
const synonyms = new Map(Object.entries(data.synonyms));

const stripDiacritics = (text: string) => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');

// Compile each pattern once: they are long and run for every ingredient.
const compiled = new Map<string, RegExp>();
function regex(source: string, flags = ''): RegExp {
  const key = `${flags}/${source}`;
  let rx = compiled.get(key);
  if (!rx) compiled.set(key, (rx = new RegExp(source, flags)));
  return rx;
}

/** Lowercase ASCII words; list separators become ";". */
function fold(text: string): string {
  return stripDiacritics(text.normalize('NFC').toLowerCase().replace(safeAsSpelled, ' '))
    .replace(/([a-z0-9_])-(?=[a-z0-9_])/g, '$1')
    .replace(/(gluten|laktos)- och (?=[a-z0-9_]+fri)/g, '$1fri ')
    .replace(separators, ';')
    .replace(/[^a-z0-9;]+/g, ' ')
    .trim();
}

/** Split on separators, keeping a lone label with the food it describes. */
function splitParts(text: string, label: string): string[] {
  const loneLabel = regex(`^(?:${label})$`);
  const parts: string[] = [];
  for (const part of text.split(';').map((p) => p.trim())) {
    const previous = parts[parts.length - 1];
    if (previous !== undefined && (loneLabel.test(part) || (loneLabel.test(previous) && /^\w+fri/.test(part)))) {
      parts[parts.length - 1] = `${previous} ${part}`;
    } else {
      parts.push(part);
    }
  }
  return parts;
}

function contains(group: Group, folded: string, ruleLabel: string | null): boolean {
  let text = group.safe === null ? folded : folded.replace(regex(group.safe, 'g'), ' ');
  for (const label of [group.freeLabel, ruleLabel]) {
    if (label === null) continue;
    const labelled = regex(label);
    text = splitParts(text, label)
      .filter((p) => !labelled.test(p))
      .join(';');
  }
  return regex(group.contains).test(text);
}

/** Whether an ingredient breaks an allergy or diet; undefined if the restriction is unknown. */
export function breaksRestriction(restriction: string, ingredient: string): boolean | undefined {
  const name = fold(restriction);
  const match = data.restrictionNames.find(([pattern]) => regex(pattern).test(name));
  if (!match) return undefined;
  const rule = rules[match[1]];
  const text = fold(ingredient);
  return rule.groups.some((group) => contains(group, text, rule.freeLabel));
}

function singular(token: string): string {
  const suffix = data.pluralSuffixes.find((s) => token.endsWith(s) && token.length - s.length >= 3);
  return suffix ? token.slice(0, -suffix.length) : token;
}

function canonicalTokens(name: string): string[] {
  const tokens = stripDiacritics(name.toLowerCase()).match(/[a-z0-9]+/g) ?? [];
  return tokens.map((t) => synonyms.get(t) ?? synonyms.get(singular(t)) ?? singular(t));
}

/** Fuzzy ingredient-name equality, as `names_match` in matching/scorer.py. */
export function namesMatch(a: string, b: string): boolean {
  const ta = canonicalTokens(a);
  const tb = canonicalTokens(b);
  if (ta.length === 0 || tb.length === 0) return false;
  if (ta.every((t) => tb.includes(t)) || tb.every((t) => ta.includes(t))) return true;
  return ta.some((x) => tb.some((y) => (x.includes(y) || y.includes(x)) && Math.min(x.length, y.length) >= 4));
}
