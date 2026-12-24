import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const files = (fs.readdirSync('src', { recursive: true }) as string[])
  .filter((f) => /\.tsx?$/.test(f) && !f.includes('__tests__'))
  .map((f) => path.join('src', f));

describe('iPhones before iOS 16.4', () => {
  // They refuse a whole file that holds one such pattern. In the main program that is a blank
  // page after an update, with every record behind it.
  it('are given no pattern that looks behind', () => {
    const found = files.filter((f) => /\(\?<[=!]/.test(fs.readFileSync(f, 'utf8')));
    expect(found).toEqual([]);
  });
});
