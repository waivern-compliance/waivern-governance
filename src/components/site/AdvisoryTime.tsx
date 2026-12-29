import { CheckList } from '@/components/site/CheckList';
import {
  ADVISORY_PRICES,
  ADVISORY_SECTION_ID,
  BLOCK_HOURS,
  BLOCK_HOURS_CHARGED,
  EXPIRY_MONTHS,
  REFUND_DAYS,
  type AdvisoryOffer
} from '@/lib/advisory';

const USES = [
  'Advice on a privacy or AI governance question',
  'Working through your records, assessments or policies together',
  'Setting up the tool for your organisation'
] as const;

const button =
  'inline-flex items-center justify-center gap-2 rounded-lg px-6 py-3 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';

/** Advisory time to buy in advance, where Waivern has it on sale. */
export function AdvisoryTime({ offer }: { offer: AdvisoryOffer }) {
  return (
    <section
      id={ADVISORY_SECTION_ID}
      aria-labelledby="advisory-time"
      className="grid scroll-mt-6 gap-8 rounded-lg border border-line bg-surface p-6 sm:p-8 md:grid-cols-2"
    >
      <div className="space-y-4">
        <h2
          id="advisory-time"
          className="text-2xl font-semibold tracking-tight"
        >
          Book time with an expert
        </h2>
        <p className="text-ink-soft">
          Buy {BLOCK_HOURS} hours for the price of {BLOCK_HOURS_CHARGED}, and
          use them when you need them. Sessions are by video call, for one to
          three hours at a time.
        </p>
        <CheckList
          items={USES}
          className="space-y-2 text-sm"
        />
        <p className="text-sm text-ink-soft">
          Not sure what you need? Book a call first. We do not give legal
          advice, and will say so if you need a solicitor.
        </p>
      </div>

      <div className="space-y-4">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">
            Prices for advisory time, excluding VAT
          </caption>
          <thead>
            <tr className="border-b border-line text-ink-soft">
              <th
                scope="col"
                className="py-2 font-medium"
              >
                Currency
              </th>
              <th
                scope="col"
                className="py-2 font-medium"
              >
                One hour
              </th>
              <th
                scope="col"
                className="py-2 font-medium"
              >
                {BLOCK_HOURS}-hour block
              </th>
            </tr>
          </thead>
          <tbody>
            {ADVISORY_PRICES.map(({ currency, symbol, hour }) => (
              <tr
                key={currency}
                className="border-b border-line"
              >
                <th
                  scope="row"
                  className="py-2 font-medium"
                >
                  {currency}
                </th>
                <td className="py-2">
                  {symbol}
                  {hour}
                </td>
                <td className="py-2 font-semibold text-navy">
                  {symbol}
                  {hour * BLOCK_HOURS_CHARGED}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex flex-wrap gap-3">
          <a
            href={offer.blockUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`${button} bg-brand text-white hover:opacity-90`}
          >
            Buy a {BLOCK_HOURS}-hour block <span aria-hidden>→</span>
          </a>
          <a
            href={offer.hourUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`${button} border border-brand/30 text-brand hover:border-brand`}
          >
            Buy single hours <span aria-hidden>→</span>
          </a>
        </div>
        <p className="text-sm text-ink-soft">
          Prices exclude VAT, which is added at checkout where it applies. UK
          customers pay in pounds, eurozone customers in euros and everyone else
          in US dollars. For businesses and other organisations only.
        </p>
        <p className="text-sm text-ink-soft">
          Use your time within {EXPIRY_MONTHS} months of buying it. If you have
          not used any, you can have a full refund within {REFUND_DAYS} days of
          buying. Otherwise we refund what is left after charging the hours you
          used at the one-hour price.{' '}
          <a
            href={offer.termsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-brand underline underline-offset-2"
          >
            Read the terms
          </a>
          .
        </p>
      </div>
    </section>
  );
}
