import { useAccount } from '../hooks/queries';
import { DetailBox } from '../components/ui/DetailBox';
import { LoadingState } from '../components/ui/LoadingState';
import { SectionHeader } from '../components/ui/SectionHeader';
import { AccountPanel } from '../components/account/AccountPanel';
import { localDateTime } from '../utils/format';
import type { ClaudeAccount } from '../api/types';

function valueOrDash(value?: string | number | boolean | null) {
  if (value === null || value === undefined || value === '') return '—';
  return String(value);
}

function shortUuid(value?: string) {
  if (!value) return '—';
  if (value.length <= 12) return value;
  return `${value.slice(0, 8)}…${value.slice(-4)}`;
}

function friendlyBilling(value?: string) {
  if (!value) return '—';
  return value
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function accountStatus(account?: ClaudeAccount) {
  if (!account) return 'not signed in';
  if (account.emailAddress || account.displayName) return 'signed in';
  return 'account found';
}

export function Account() {
  const { data: accountInfo = {}, isLoading } = useAccount();
  const account = accountInfo.account || {};
  const loggedIn = !!accountInfo.logged_in && accountStatus(account) === 'signed in';
  const billing = friendlyBilling(account.billingType);

  if (isLoading && !accountInfo.account) {
    return <LoadingState variant="detail" rows={2} />;
  }

  return (
    <div className="account-board">
      <SectionHeader
        title="Account Snapshot"
        note="Data is read from `~/.claude.json` and kept local to this machine."
        status={<span className={`pill ${loggedIn ? 'ok' : 'warn'}`}>{accountStatus(account)}</span>}
      />

      <section className="card panel account-hero">
        <div className="account-hero-main">
          <div className="account-avatar">{(account.displayName || account.emailAddress || '?').slice(0, 1).toUpperCase()}</div>
          <div className="account-hero-copy">
            <div className="account-kicker">Signed in Claude account</div>
            <h2>{valueOrDash(account.displayName || account.emailAddress)}</h2>
            <p>{valueOrDash(account.emailAddress)}{account.organizationName ? ` · ${account.organizationName}` : ''}</p>
            <div className="account-chip-row">
              <span className={`status-chip ${loggedIn ? 'is-good' : 'is-warn'}`}>{loggedIn ? 'signed in' : 'not signed in'}</span>
              <span className="status-chip is-neutral">{billing}</span>
              <span className="status-chip is-neutral">{valueOrDash(account.organizationRole || 'organization role')}</span>
              <span className="status-chip is-neutral">{account.hasExtraUsageEnabled ? 'extra usage enabled' : 'standard usage'}</span>
            </div>
          </div>
        </div>
        <div className="account-hero-side">
          <div className="account-side-item">
            <span>Account UUID</span>
            <code>{shortUuid(account.accountUuid)}</code>
          </div>
          <div className="account-side-item">
            <span>User ID</span>
            <code>{shortUuid(accountInfo.user_id)}</code>
          </div>
          <div className="account-side-item">
            <span>Anonymous ID</span>
            <code>{shortUuid(accountInfo.anonymous_id)}</code>
          </div>
        </div>
      </section>

      <div className="grid account-grid">
        <AccountPanel
          title="Identity"
          note="Primary identity and workspace membership."
          status={<span className={`pill ${loggedIn ? 'ok' : 'warn'}`}>{loggedIn ? 'active' : 'unknown'}</span>}
          items={[
            { label: 'Display name', value: valueOrDash(account.displayName) },
            { label: 'Email', value: valueOrDash(account.emailAddress) },
            { label: 'Organization', value: valueOrDash(account.organizationName) },
            { label: 'Organization role', value: valueOrDash(account.organizationRole) },
            { label: 'Workspace role', value: valueOrDash(account.workspaceRole) },
            { label: 'Source', value: valueOrDash(accountInfo.source_path) },
          ]}
        />

        <AccountPanel
          title="Membership"
          note="Subscription and usage entitlements tied to the logged-in account."
          status={<span className="pill info">{billing}</span>}
          items={[
            { label: 'Account created', value: localDateTime(account.accountCreatedAt || '') },
            { label: 'Subscription created', value: localDateTime(account.subscriptionCreatedAt || '') },
            { label: 'Trial ends', value: localDateTime(account.claudeCodeTrialEndsAt || '') },
            { label: 'Trial duration', value: `${valueOrDash(account.claudeCodeTrialDurationDays)} days` },
            { label: 'Extra usage', value: account.hasExtraUsageEnabled ? 'Enabled' : 'Disabled' },
            { label: 'Billing type', value: billing },
          ]}
        />
      </div>

      <div className="grid account-grid account-grid-lower">
        <DetailBox
          title="Onboarding flags"
          note="Raw flag object from the local Claude account cache."
          status={<span className="pill info">{Object.keys(account.ccOnboardingFlags || {}).length || 'empty'}</span>}
        >
          {Object.keys(account.ccOnboardingFlags || {}).length ? (
            <pre>{JSON.stringify(account.ccOnboardingFlags, null, 2)}</pre>
          ) : (
            <div className="empty">No onboarding flags recorded</div>
          )}
        </DetailBox>

        <AccountPanel
          title="Sync metadata"
          note="Useful when you want to verify when this view was last refreshed."
          status={<span className="pill info">local</span>}
          items={[
            { label: 'Logged in', value: accountInfo.logged_in ? 'true' : 'false' },
            { label: 'User ID', value: valueOrDash(accountInfo.user_id) },
            { label: 'Anonymous ID', value: valueOrDash(accountInfo.anonymous_id) },
            { label: 'Fetched', value: localDateTime(accountInfo.generated_at || '') },
          ]}
        />
      </div>
    </div>
  );
}
