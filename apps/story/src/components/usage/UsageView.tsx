'use client';

import type { UsageSummary } from '@emk/billing/core/usage-summary';
import { usageMessagesFor } from '@emk/billing/messages';
import { UsagePanel } from '@emk/billing/ui/usage-panel';
import { IntlProvider } from 'use-intl';

/** The credits of the organization, with the texts of the shared panel. `now` comes from the server, so both draw the same dates. */
export function UsageView({ summary, now }: { summary: UsageSummary; now: Date }): React.JSX.Element {
  return (
    <IntlProvider locale="en" messages={{ usage: usageMessagesFor('en') }} timeZone="UTC">
      <UsagePanel summary={summary} now={now} />
    </IntlProvider>
  );
}
