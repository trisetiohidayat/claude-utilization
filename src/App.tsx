import { useAppStore } from './stores/app';
import { Nav, SyncIndicator } from './components/Nav';
import { Modal } from './components/Modal';
import { Toasts } from './components/Toast';
import { Overview } from './views/Overview';
import { Tokens } from './views/Tokens';
import { Skills } from './views/Skills';
import { Audit } from './views/Audit';
import { Plugins } from './views/Plugins';
import { Config } from './views/Config';
import { Account } from './views/Account';
import { Mcp } from './views/Mcp';
import { Agents } from './views/Agents';
import { Commands } from './views/Commands';
import { Memory } from './views/Memory';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';

const VIEWS: Record<string, ReactNode> = {
  overview: <Overview />,
  tokens: <Tokens />,
  skills: <Skills />,
  audit: <Audit />,
  plugins: <Plugins />,
  config: <Config />,
  account: <Account />,
  mcp: <Mcp />,
  agents: <Agents />,
  commands: <Commands />,
  memory: <Memory />,
};

function SyncTracker() {
  const qc = useQueryClient();
  const { setLastSync } = useAppStore();

  useEffect(() => {
    const updateLastSync = () => {
      const latestUpdatedAt = qc
        .getQueryCache()
        .getAll()
        .reduce((latest, query) => Math.max(latest, query.state.dataUpdatedAt || 0), 0);

      setLastSync(latestUpdatedAt ? new Date(latestUpdatedAt) : null);
    };

    updateLastSync();

    const unsub = qc.getQueryCache().subscribe((event) => {
      if (event.type === 'updated' && event.query.state.status === 'success') {
        updateLastSync();
      }
    });
    return unsub;
  }, [qc, setLastSync]);

  return null;
}

export function App() {
  const { section } = useAppStore();

  return (
    <>
      <SyncTracker />
      <svg aria-hidden="true" style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}>
        <symbol id="i-activity" viewBox="0 0 24 24"><path d="M22 12h-4l-3 9L9 3l-3 9H2" /></symbol>
        <symbol id="i-box" viewBox="0 0 24 24"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" /><path d="m3.3 7 8.7 5 8.7-5" /><path d="M12 22V12" /></symbol>
        <symbol id="i-plug" viewBox="0 0 24 24"><path d="M12 22v-5" /><path d="M9 8V2" /><path d="M15 8V2" /><path d="M18 8v5a6 6 0 0 1-12 0V8Z" /></symbol>
        <symbol id="i-id-card" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="10" r="2" /><path d="M5 16c1.3-2 2.7-3 4-3s2.7 1 4 3" /><path d="M14 9h5" /><path d="M14 13h5" /></symbol>
        <symbol id="i-sliders" viewBox="0 0 24 24"><path d="M4 21v-7" /><path d="M4 10V3" /><path d="M12 21v-9" /><path d="M12 8V3" /><path d="M20 21v-5" /><path d="M20 12V3" /><path d="M2 14h4" /><path d="M10 8h4" /><path d="M18 16h4" /></symbol>
        <symbol id="i-server" viewBox="0 0 24 24"><rect x="2" y="3" width="20" height="8" rx="2" /><rect x="2" y="13" width="20" height="8" rx="2" /><path d="M6 7h.01" /><path d="M6 17h.01" /></symbol>
        <symbol id="i-user" viewBox="0 0 24 24"><path d="M20 21a8 8 0 0 0-16 0" /><circle cx="12" cy="7" r="4" /></symbol>
        <symbol id="i-terminal" viewBox="0 0 24 24"><path d="m4 17 6-6-6-6" /><path d="M12 19h8" /></symbol>
        <symbol id="i-x" viewBox="0 0 24 24"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></symbol>
        <symbol id="i-refresh" viewBox="0 0 24 24"><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" /><path d="M3 21v-5h5" /><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" /><path d="M16 8h5V3" /></symbol>
        <symbol id="i-bar-chart" viewBox="0 0 24 24"><rect x="3" y="12" width="4" height="9" /><rect x="10" y="7" width="4" height="14" /><rect x="17" y="3" width="4" height="18" /></symbol>
        <symbol id="i-book-open" viewBox="0 0 24 24"><path d="M12 7v14" /><path d="M3 5a2 2 0 0 1 2-2h4a3 3 0 0 1 3 3v15a3 3 0 0 0-3-3H5a2 2 0 0 0-2 2Z" /><path d="M21 5a2 2 0 0 0-2-2h-4a3 3 0 0 0-3 3v15a3 3 0 0 1 3-3h4a2 2 0 0 1 2 2Z" /></symbol>
        <symbol id="i-chevron-down" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6" /></symbol>
        <symbol id="i-chevron-up" viewBox="0 0 24 24"><path d="m18 15-6-6-6 6" /></symbol>
        <symbol id="i-chevron-left" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6" /></symbol>
      </svg>

      <div className="shell">
        <Nav />
        <main className="main">
          <SyncIndicator />
          <section className="content">
            {VIEWS[section] || <Overview />}
          </section>
        </main>
      </div>

      <Modal />
      <Toasts />
    </>
  );
}
