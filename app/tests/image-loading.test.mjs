import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const SRC = new URL('../src/', import.meta.url).pathname;

function tsxFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return tsxFiles(full);
    return full.endsWith('.tsx') ? [full] : [];
  });
}

// Returns each <img ...> tag's text, following JSX braces so "=>" inside props doesn't end the tag.
function imgTags(source) {
  const tags = [];
  let at = source.indexOf('<img');
  while (at !== -1) {
    let depth = 0;
    let end = at;
    for (; end < source.length; end += 1) {
      const ch = source[end];
      if (ch === '{') depth += 1;
      else if (ch === '}') depth -= 1;
      else if (ch === '>' && depth === 0) break;
    }
    tags.push({ text: source.slice(at, end + 1), line: source.slice(0, at).split('\n').length });
    at = source.indexOf('<img', end);
  }
  return tags;
}

test('every image says how to load and decodes off the main thread', () => {
  const missing = [];
  let count = 0;
  for (const file of tsxFiles(SRC)) {
    for (const tag of imgTags(readFileSync(file, 'utf8'))) {
      count += 1;
      if (!/\sloading=/.test(tag.text) || !/\sdecoding="async"/.test(tag.text)) {
        missing.push(`${file.slice(SRC.length)}:${tag.line}`);
      }
    }
  }
  assert.ok(count >= 16, `expected at least 16 <img> tags, found ${count}`);
  assert.deepEqual(missing, []);
});
