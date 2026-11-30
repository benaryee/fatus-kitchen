import assert from 'node:assert/strict';

// Source-shape assertions should survive reformatting. Both the source text and the
// pattern are reduced to a canonical form: no whitespace, single quotes, no trailing
// commas, and no parentheses around single arrow-function parameters.
function normalizeSource(text: string): string {
  return text
    .replace(/\s+/g, '')
    .replace(/"/g, "'")
    .replace(/,(?=[}\])])/g, '')
    .replace(/\((\w+)\)=>/g, '$1=>');
}

function normalizePattern(pattern: RegExp): RegExp {
  const source = pattern.source.replace(/(?<!\\) /g, '').replace(/"/g, "'");
  return new RegExp(source, pattern.flags);
}

export function matchSource(text: string, pattern: RegExp, message?: string): void {
  assert.match(normalizeSource(text), normalizePattern(pattern), message);
}

export function doesNotMatchSource(text: string, pattern: RegExp, message?: string): void {
  assert.doesNotMatch(normalizeSource(text), normalizePattern(pattern), message);
}
