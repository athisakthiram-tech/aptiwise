import type { Metadata } from 'next';
import AgentHomePage, { metadata as agentMetadata } from './agent/page';

// aptiwise.org opens the insurance client management app. The same page is
// also served at /agent (its canonical points here). The expense tracker's
// landing page lives at /money and the expense app itself at /expenses.
export const metadata: Metadata = agentMetadata;

export default AgentHomePage;
