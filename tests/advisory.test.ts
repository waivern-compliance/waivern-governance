import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  ADVISORY_PRICES,
  ADVISORY_TERMS_PATH,
  advisoryOffer,
  BLOCK_HOURS,
  BLOCK_HOURS_CHARGED,
  EXPIRY_MONTHS
} from '@/lib/advisory';
import { currentDocument } from '@/lib/legal/documents';
import { bookingUrl } from '@/lib/trial';

const onSale = {
  WAIVERN_HOSTED: 'true',
  ADVISORY_BLOCK_URL: 'https://pay.example/block',
  ADVISORY_HOUR_URL: 'https://pay.example/hour'
};

describe('advisory time on sale', () => {
  it('offers both purchases once both are configured', () => {
    assert.deepEqual(advisoryOffer(onSale), {
      blockUrl: 'https://pay.example/block',
      hourUrl: 'https://pay.example/hour'
    });
  });

  it('sells nothing on a copy Waivern does not run', () => {
    assert.equal(advisoryOffer({ ...onSale, WAIVERN_HOSTED: undefined }), null);
  });

  for (const name of ['ADVISORY_BLOCK_URL', 'ADVISORY_HOUR_URL']) {
    it(`sells nothing without a usable ${name}`, () => {
      for (const value of [
        undefined,
        ' ',
        'not an address',
        'http://pay.example/plain',
        'javascript:alert(1)'
      ])
        assert.equal(advisoryOffer({ ...onSale, [name]: value }), null);
    });
  }

  it('charges less for a block than for the same hours bought singly', () => {
    assert.ok(BLOCK_HOURS_CHARGED < BLOCK_HOURS);
  });

  it('charges $500, £400 and €475 for a block', () => {
    assert.deepEqual(
      ADVISORY_PRICES.map((p) => `${p.symbol}${p.hour * BLOCK_HOURS_CHARGED}`),
      ['$500', '£400', '€475']
    );
  });
});

describe('the expert time terms', () => {
  const terms = currentDocument('expert-time');

  it('are published where the services page links', () => {
    assert.equal(ADVISORY_TERMS_PATH, `/legal/${terms.kind}`);
  });

  it('have no undecided wording', () => {
    assert.doesNotMatch(terms.body, /\[[^\]]*\](?!\()/);
    assert.doesNotMatch(terms.body, /draft/i);
  });

  it('state the expiry and refunds the services page describes', () => {
    const paid = BLOCK_HOURS_CHARGED;
    assert.ok(
      terms.body.includes(`within ${EXPIRY_MONTHS} months of the date`)
    );
    for (let used = 1; used < paid; used++)
      assert.ok(
        terms.body.includes(
          `| ${used} | ${paid - used}/${paid} of the price |`
        ),
        `the refund after ${used} hours`
      );
    assert.ok(terms.body.includes(`| ${paid} or more | Nothing |`));
    assert.ok(terms.body.includes(`1/${BLOCK_HOURS} of the price`));
  });

  it('are named by the Terms of Service as covering paid time', () => {
    assert.ok(currentDocument('terms').body.includes(ADVISORY_TERMS_PATH));
  });
});

describe('the trial booking link', () => {
  it('is shown only for an https address', () => {
    assert.equal(
      bookingUrl({ TRIAL_BOOKING_URL: ' https://example.com/book ' }),
      'https://example.com/book'
    );
    assert.equal(
      bookingUrl({ TRIAL_BOOKING_URL: 'http://example.com/book' }),
      null
    );
    assert.equal(bookingUrl({}), null);
  });
});
