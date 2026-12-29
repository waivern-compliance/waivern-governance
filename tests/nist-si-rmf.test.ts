import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  NIST_CATEGORIES,
  NIST_SUBCATEGORIES,
  nistSubcategory,
  subcategoryId
} from '@/lib/ai-frameworks/nist-ai-rmf';
import {
  meaningChanged,
  SI_RMF_CATEGORIES,
  SI_RMF_SUBCATEGORIES
} from '@/lib/ai-frameworks/nist-si-rmf';

describe('the SI RMF 2.0 draft, as published', () => {
  it("keeps every one of AI RMF 1.0's identifiers, in the same order", () => {
    assert.deepEqual(
      SI_RMF_SUBCATEGORIES.map(subcategoryId),
      NIST_SUBCATEGORIES.map(subcategoryId)
    );
    assert.deepEqual(
      SI_RMF_CATEGORIES.map((c) => `${c.fn} ${c.category}`),
      NIST_CATEGORIES.map((c) => `${c.fn} ${c.category}`)
    );
  });

  it("carries the draft's wording, whole", () => {
    for (const s of [...SI_RMF_CATEGORIES, ...SI_RMF_SUBCATEGORIES]) {
      assert.match(s.text, /\.$/, `${s.fn} ${s.category} is cut short`);
      assert.doesNotMatch(
        s.text,
        /Page \d+|Public Draft|Table \d:|(?:GOVERN|MAP|MEASURE|MANAGE) \d(?:\.\d+)?:/,
        `${s.fn} ${s.category} carries page furniture or the next outcome`
      );
    }
  });

  it('titles every outcome but MANAGE 1.4, which NIST left without one', () => {
    assert.deepEqual(
      SI_RMF_SUBCATEGORIES.filter((s) => !s.title).map(subcategoryId),
      ['MANAGE 1.4']
    );
  });

  it('is its own text, never the wording of 1.0', () => {
    for (const s of SI_RMF_SUBCATEGORIES)
      assert.notEqual(s.text, nistSubcategory(subcategoryId(s))?.text);
  });
});

describe('what the draft changes', () => {
  it('is said for every outcome whose meaning changed, and only those', () => {
    const changed = SI_RMF_SUBCATEGORIES.filter((s) =>
      meaningChanged(s.change)
    );
    assert.equal(changed.length, 48);
    for (const s of SI_RMF_SUBCATEGORIES)
      assert.equal(s.asks !== null, meaningChanged(s.change), subcategoryId(s));
  });
});
