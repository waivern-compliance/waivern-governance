import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  ADVISORY_PRICES,
  advisoryOffer,
  BLOCK_HOURS,
  BLOCK_HOURS_CHARGED
} from '@/lib/advisory';
import { bookingUrl } from '@/lib/trial';

const onSale = {
  WAIVERN_HOSTED: 'true',
  ADVISORY_BLOCK_URL: 'https://pay.example/block',
  ADVISORY_HOUR_URL: 'https://pay.example/hour',
  ADVISORY_TERMS_URL: 'https://example.com/terms'
};

describe('advisory time on sale', () => {
  it('offers both purchases and their terms once all are configured', () => {
    assert.deepEqual(advisoryOffer(onSale), {
      blockUrl: 'https://pay.example/block',
      hourUrl: 'https://pay.example/hour',
      termsUrl: 'https://example.com/terms'
    });
  });

  it('sells nothing on a copy Waivern does not run', () => {
    assert.equal(advisoryOffer({ ...onSale, WAIVERN_HOSTED: undefined }), null);
  });

  for (const name of [
    'ADVISORY_BLOCK_URL',
    'ADVISORY_HOUR_URL',
    'ADVISORY_TERMS_URL'
  ]) {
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
