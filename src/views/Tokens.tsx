import { useStats, useSessionTokens, useSessionMessages } from '../hooks/queries';
import { StatusChip } from '../components/StatusChip';
import { MetricCard } from '../components/ui/MetricCard';
import { TableWrapper } from '../components/ui/TableWrapper';
import { LoadingState } from '../components/ui/LoadingState';
import { useAppStore } from '../stores/app';
import { list, obj, format, formatN, cleanProject, localDateTime, browserTimeZone } from '../utils/format';
import type { SessionToken, TurnData } from '../api/types';

const DONUT_COLORS: Record<string, string> = {
  'Cache Read': '#a78bfa',
  Input: '#38bdf8',
  'Cache Creation': '#f59e0b',
  Output: '#22c55e',
};

interface ModelRow {
  m: string;
  inp: number;
  out: number;
  cr: number;
  cc: number;
  tot: number;
  hitRate: number;
}

type SessionSeverity = 'good' | 'watch' | 'review' | 'critical';
type Tone = 'good' | 'warn' | 'bad' | 'neutral';
type SessionSignal = 'all' | 'high-cost' | 'retry-loop' | 'cache-miss' | 'healthy-baseline';

interface InsightChip {
  label: string;
  value: string;
  tone: Tone;
}

interface SessionInsight {
  severity: SessionSeverity;
  score: number;
  title: string;
  summary: string;
  reason: string;
  action: string;
  signal: Exclude<SessionSignal, 'all'> | 'other';
  chips: InsightChip[];
  anomalies: string[];
}

interface TurnInsight {
  label: string;
  tone: Tone;
  summary: string;
}

function totalTokensOfSession(session: SessionToken) {
  return (session.inputTokens || 0) + (session.outputTokens || 0) + (session.cacheReadTokens || 0) + (session.cacheCreationTokens || 0);
}

function cacheHitRateOfSession(session: SessionToken) {
  const base = (session.inputTokens || 0) + (session.cacheReadTokens || 0);
  return base > 0 ? (session.cacheReadTokens || 0) / base : 0;
}

function outputInputRatioOfSession(session: SessionToken) {
  const input = session.inputTokens || 0;
  return input > 0 ? (session.outputTokens || 0) / input : (session.outputTokens || 0) > 0 ? 1 : 0;
}

function formatSessionRate(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}

function normalizeText(value: string) {
  return value.toLowerCase().replace(/\s+/g, ' ').trim();
}

function signalLabel(signal: SessionSignal) {
  switch (signal) {
    case 'high-cost': return 'High-cost';
    case 'retry-loop': return 'Retry loop';
    case 'cache-miss': return 'Cache miss';
    case 'healthy-baseline': return 'Healthy baseline';
    default: return 'All signals';
  }
}

function signalKeyOfInsight(insight: SessionInsight): Exclude<SessionSignal, 'all'> | 'other' {
  return insight.signal;
}

function classifySession(session: SessionToken): SessionInsight {
  const total = totalTokensOfSession(session);
  const messages = session.messageCount || 0;
  const input = session.inputTokens || 0;
  const cacheRead = session.cacheReadTokens || 0;
  const cacheCreate = session.cacheCreationTokens || 0;
  const cacheHit = cacheHitRateOfSession(session);
  const outputRatio = outputInputRatioOfSession(session);
  const perMessage = messages > 0 ? total / messages : total;

  let score = 0;
  if (total >= 10_000_000) score += 40;
  else if (total >= 3_000_000) score += 30;
  else if (total >= 1_000_000) score += 20;
  else if (total >= 250_000) score += 10;

  if (messages >= 120) score += 15;
  else if (messages >= 50) score += 8;

  if (cacheHit < 0.45 && input + cacheRead >= 100_000) score += 18;
  else if (cacheHit < 0.6 && input + cacheRead >= 100_000) score += 10;

  if (outputRatio < 0.08 && messages >= 10) score += 22;
  else if (outputRatio < 0.18 && messages >= 8) score += 14;

  if (perMessage >= 50_000) score += 10;
  if ((cacheCreate > 0 && cacheRead === 0) || (cacheCreate > cacheRead && messages >= 12)) score += 6;

  let severity: SessionSeverity = 'good';
  if (score >= 70) severity = 'critical';
  else if (score >= 45) severity = 'review';
  else if (score >= 22) severity = 'watch';

  const chips: InsightChip[] = [];
  if (cacheHit < 0.45) chips.push({ label: 'Cache', value: formatSessionRate(cacheHit), tone: 'bad' });
  else if (cacheHit < 0.65) chips.push({ label: 'Cache', value: formatSessionRate(cacheHit), tone: 'warn' });
  else chips.push({ label: 'Cache', value: formatSessionRate(cacheHit), tone: 'good' });

  if (outputRatio < 0.1) chips.push({ label: 'Output/Input', value: outputRatio.toFixed(2), tone: 'bad' });
  else if (outputRatio < 0.2) chips.push({ label: 'Output/Input', value: outputRatio.toFixed(2), tone: 'warn' });
  else chips.push({ label: 'Output/Input', value: outputRatio.toFixed(2), tone: 'good' });

  chips.push({ label: 'Messages', value: format(messages), tone: messages >= 100 ? 'warn' : 'neutral' });

  let title: string;
  let summary: string;
  let reason: string;
  let action: string;
  const anomalies: string[] = [];
  let signal: Exclude<SessionSignal, 'all'> | 'other' = 'other';

  if (severity === 'good') {
    title = 'Healthy session';
    summary = 'This session is balanced and is useful as a baseline.';
    reason = 'No obvious waste pattern stands out in the current data.';
    action = 'Use it as your reference session when comparing cost, cache reuse, or output density.';
  } else if (severity === 'watch') {
    title = 'Watch session';
    summary = 'This session is not broken, but it is starting to drift toward a less efficient pattern.';
    reason = 'Review the prompt trail and look for early signs of repeated asks or weak cache reuse.';
    action = 'Open a similar healthy session and compare where the token pattern starts to diverge.';
  } else if (severity === 'review') {
    title = 'Review session';
    summary = 'This session is spending more tokens than it should for the amount of useful output it produces.';
    reason = 'Check for context bloat, repeated prompts, or a task that keeps getting re-asked.';
    action = 'Inspect the largest turns first and trim the earliest unnecessary expansion.';
  } else {
    title = 'Critical session';
    summary = 'This session is a high-risk outlier that deserves immediate inspection.';
    reason = 'It combines heavy token spend with weak output or repeated churn.';
    action = 'Open the top turns and compare them against a healthy baseline to find the first wasteful step.';
  }

  if (cacheHit >= 0.75 && outputRatio >= 0.25 && messages >= 4) {
    severity = 'good';
    title = 'Efficient session';
    summary = 'The session reuses context well and still produces useful output.';
    reason = 'This is a strong baseline for reuse efficiency and answer density.';
    action = 'Keep this session as the benchmark when evaluating future sessions with the same model or project.';
    anomalies.push('Healthy baseline');
    signal = 'healthy-baseline';
  } else if (severity === 'critical') {
    title = 'High-cost session';
    summary = 'This session spends a lot of tokens and returns too little output.';
    reason = 'Check for long context chains, repeated retries, or prompts that keep expanding without resolving.';
    action = 'Open the turns with the largest token spikes, identify the first unnecessary expansion, and trim that path.';
    anomalies.push('High token spend');
    signal = 'high-cost';
  } else if (outputRatio < 0.08 && messages >= 10) {
    title = 'Retry loop';
    summary = 'The session keeps spending context, but the answers are too thin to close the loop.';
    reason = 'This usually points to repeated asks, unclear instructions, or the model getting stuck on the same task.';
    action = 'Inspect the last few turns, remove duplicated prompts, and rewrite the instruction so one turn can resolve the task.';
    anomalies.push('Retry loop');
    signal = 'retry-loop';
  } else if (cacheHit < 0.45 && input + cacheRead >= 100_000) {
    title = 'Cache miss';
    summary = 'This session carries a lot of context, but the cache is not absorbing it efficiently.';
    reason = 'The same long context is likely being resent instead of reused, which raises cost without adding signal.';
    action = 'Compare with a similar healthy session and look for prompt churn, context resets, or unnecessary re-injection of the same instructions.';
    anomalies.push('Weak cache reuse');
    signal = 'cache-miss';
  } else if (outputRatio < 0.18 && messages >= 8) {
    title = 'Low signal';
    summary = 'The session is spending context faster than it converts it into useful output.';
    reason = 'This often happens when the prompt is vague, the task is still being explored, or the model is hesitating.';
    action = 'Review the prompt trail, remove duplicate asks, and tighten the goal so the model can answer directly.';
    anomalies.push('Low output density');
  }

  return { severity, score, title, summary, reason, action, signal, chips, anomalies };
}

function analyzeTurn(t: TurnData): TurnInsight {
  const total = t.inputTokens + t.outputTokens + t.cacheReadTokens + t.cacheCreationTokens;
  const userText = normalizeText(t.userText || '');
  const assistantText = normalizeText(t.assistantText || '');
  const outputRatio = t.inputTokens > 0 ? t.outputTokens / t.inputTokens : 0;
  const cacheHit = (t.inputTokens + t.cacheReadTokens) > 0 ? t.cacheReadTokens / (t.inputTokens + t.cacheReadTokens) : 0;

  if (total === 0) return { label: 'Empty', tone: 'neutral', summary: 'No token activity recorded on this turn.' };
  if (!userText && !assistantText) return { label: 'Blank turn', tone: 'warn', summary: 'No visible user or assistant text, only token accounting.' };
  if (assistantText.length === 0 && t.outputTokens === 0 && t.inputTokens > 0) {
    return { label: 'No answer', tone: 'bad', summary: 'The model did not produce visible output for this turn.' };
  }
  if (userText.length > 200 && outputRatio < 0.1) {
    return { label: 'Thin reply', tone: 'bad', summary: 'Long prompt with a sparse answer usually means the instruction path is too heavy.' };
  }
  if (cacheHit < 0.45 && total > 50_000) {
    return { label: 'Cache miss', tone: 'warn', summary: 'Large context with weak cache reuse.' };
  }
  if (outputRatio >= 0.3 && t.outputTokens >= 100) {
    return { label: 'Strong answer', tone: 'good', summary: 'This turn produced a healthy amount of output relative to the prompt.' };
  }
  if (assistantText.length > 240) {
    return { label: 'Detailed answer', tone: 'good', summary: 'The assistant responded with substantial narrative or explanation.' };
  }
  if (userText && assistantText && userText === assistantText) {
    return { label: 'Echoed text', tone: 'warn', summary: 'The session may be repeating a prompt or reflecting the same content back.' };
  }
  return { label: 'Normal turn', tone: 'neutral', summary: 'No obvious anomaly in this turn.' };
}

function extractSessionPattern(turns: TurnData[]) {
  const userCounts = new Map<string, number>();
  const assistantCounts = new Map<string, number>();
  let emptyAssistant = 0;
  let emptyUser = 0;

  turns.forEach((turn) => {
    const userText = normalizeText(turn.userText || '');
    const assistantText = normalizeText(turn.assistantText || '');
    if (!userText) emptyUser += 1;
    if (!assistantText) emptyAssistant += 1;
    if (userText) userCounts.set(userText, (userCounts.get(userText) || 0) + 1);
    if (assistantText) assistantCounts.set(assistantText, (assistantCounts.get(assistantText) || 0) + 1);
  });

  const repeatedUser = [...userCounts.values()].filter((count) => count > 1).reduce((sum, count) => sum + count, 0);
  const repeatedAssistant = [...assistantCounts.values()].filter((count) => count > 1).reduce((sum, count) => sum + count, 0);

  return { emptyAssistant, emptyUser, repeatedUser, repeatedAssistant };
}

function classifyDetailSession(session: SessionToken, turns: TurnData[]) {
  const base = classifySession(session);
  const totals = turns.reduce((acc, turn) => {
    acc.input += turn.inputTokens;
    acc.output += turn.outputTokens;
    acc.cacheRead += turn.cacheReadTokens;
    acc.cacheCreate += turn.cacheCreationTokens;
    return acc;
  }, { input: 0, output: 0, cacheRead: 0, cacheCreate: 0 });
  const total = totals.input + totals.output + totals.cacheRead + totals.cacheCreate;
  const turnPattern = extractSessionPattern(turns);
  const cacheHit = total > 0 ? totals.cacheRead / ((totals.input + totals.cacheRead) || 1) : 0;
  const outputRatio = totals.input > 0 ? totals.output / totals.input : 0;
  const turnTones = turns.map(analyzeTurn);

  const anomalies: string[] = [];
  if (turnPattern.repeatedUser > 1) anomalies.push('Repeated user prompts');
  if (turnPattern.emptyAssistant >= Math.max(2, Math.ceil(turns.length * 0.2))) anomalies.push('Empty assistant turns');
  if (cacheHit < 0.45 && total > 100_000) anomalies.push('Weak cache reuse');
  if (outputRatio < 0.12 && turns.length >= 8) anomalies.push('Low output density');
  if (turns.some((turn) => turn.outputTokens === 0 && turn.inputTokens > 0)) anomalies.push('Answer gaps');

  let headline = base.title;
  let summary = base.summary;
  let action = base.action;

  if (anomalies.includes('Repeated user prompts')) {
    headline = 'Retry loop';
    summary = 'The turn pattern keeps repeating the same user intent, which means the session is probably re-asking the task.';
    action = 'Open the repeated turns, identify the missing answer, and simplify the prompt so one response can close the loop.';
  } else if (anomalies.includes('Empty assistant turns')) {
    headline = 'Sparse response trail';
    summary = 'Several turns spend tokens without showing visible assistant content.';
    action = 'Inspect the blank turns first and decide whether they were tool steps, retries, or a generation failure.';
  } else if (anomalies.includes('Weak cache reuse')) {
    headline = 'Cache efficiency issue';
    summary = 'This session carries a lot of context, but the cache is not absorbing it well.';
    action = 'Compare with a similar session and look for prompt churn, long instruction repeats, or unnecessary context resets.';
  }

  const chips: InsightChip[] = [
    { label: 'Cache hit', value: formatSessionRate(cacheHit), tone: cacheHit >= 0.7 ? 'good' : cacheHit >= 0.45 ? 'warn' : 'bad' },
    { label: 'Output/Input', value: outputRatio.toFixed(2), tone: outputRatio >= 0.25 ? 'good' : outputRatio >= 0.12 ? 'warn' : 'bad' },
    { label: 'Repeated user', value: String(turnPattern.repeatedUser), tone: turnPattern.repeatedUser > 1 ? 'warn' : 'neutral' },
    { label: 'Blank assistant', value: String(turnPattern.emptyAssistant), tone: turnPattern.emptyAssistant > 1 ? 'warn' : 'neutral' },
  ];

  const turnSummary = turnTones.filter((turn) => turn.tone === 'bad' || turn.tone === 'warn').slice(0, 4);

  return {
    severity: base.severity,
    title: headline,
    summary,
    reason: action,
    action,
    anomalies,
    chips,
    turnSummary,
    metrics: { total, cacheHit, outputRatio, turnPattern },
  };
}

export function Tokens() {
  const { data: stats, isLoading: statsLoading } = useStats();
  const { data: sessions = [], isLoading: sessionsLoading } = useSessionTokens();
  const { tokenFilter, tokenPage, tokenDetailSession, setTokenFilter, setTokenPage, setTokenDetailSession } = useAppStore();

  if (tokenDetailSession) {
    return <TokenDetail sessionId={tokenDetailSession} />;
  }

  const s = obj(stats);
  const modelUsage = obj<Record<string, { inputTokens?: number; outputTokens?: number; cacheReadInputTokens?: number; cacheCreationInputTokens?: number }>>(s.model_usage);

  let totalIn = 0, totalOut = 0, totalCacheRead = 0, totalCacheCreate = 0;
  let mostUsedModel = '', mostUsedTotal = 0;
  let bestCacheModel = '', bestCacheRate = 0;

  Object.entries(modelUsage).forEach(([m, u]) => {
    const d = obj(u) as { inputTokens?: number; outputTokens?: number; cacheReadInputTokens?: number; cacheCreationInputTokens?: number };
    const inp = Number(d.inputTokens || 0), out = Number(d.outputTokens || 0);
    const cr = Number(d.cacheReadInputTokens || 0), cc = Number(d.cacheCreationInputTokens || 0);
    totalIn += inp; totalOut += out; totalCacheRead += cr; totalCacheCreate += cc;
    const tot = inp + out + cr + cc;
    if (tot > mostUsedTotal) { mostUsedTotal = tot; mostUsedModel = m; }
    const hitRate = (inp + cr) > 0 ? cr / (inp + cr) : 0;
    if ((inp + cr) >= 1e8 && hitRate > bestCacheRate) { bestCacheRate = hitRate; bestCacheModel = m; }
  });

  const grandTotal = totalIn + totalOut + totalCacheRead + totalCacheCreate;
  const globalHitRate = (totalIn + totalCacheRead) > 0 ? totalCacheRead / (totalIn + totalCacheRead) : 0;

  const kpis: [string, string][] = [
    ['Total Tokens', formatN(grandTotal)],
    ['Cache Hit Rate', (globalHitRate * 100).toFixed(1) + '%'],
    ['Most Used Model', mostUsedModel.split('-')[0] || '—'],
    ['Most Efficient Cache', bestCacheModel.split('-')[0] || '—'],
  ];

  const DONUT_DATA = [
    ['Cache Read', totalCacheRead],
    ['Input', totalIn],
    ['Cache Creation', totalCacheCreate],
    ['Output', totalOut],
  ].filter(([, v]) => (v as number) > 0) as [string, number][];
  const donutTotal = DONUT_DATA.reduce((s, [, v]) => s + v, 0);

  const modelRows: ModelRow[] = Object.entries(modelUsage)
    .map(([m, u]) => {
      const d = obj(u) as { inputTokens?: number; outputTokens?: number; cacheReadInputTokens?: number; cacheCreationInputTokens?: number };
      const inp = Number(d.inputTokens || 0), out = Number(d.outputTokens || 0);
      const cr = Number(d.cacheReadInputTokens || 0), cc = Number(d.cacheCreationInputTokens || 0);
      return { m, inp, out, cr, cc, tot: inp + out + cr + cc, hitRate: (inp + cr) > 0 ? cr / (inp + cr) : 0 };
    })
    .filter((r) => r.tot > 0)
    .sort((a, b) => b.tot - a.tot);

  const maxModelTot = Math.max(...modelRows.map((r) => r.tot), 1);

  const sessionSortKey = (s: SessionToken) => s.latestTimestamp || s.date || '';
  const userTimeZone = browserTimeZone();
  const sortedSessions = list<SessionToken>(sessions).sort((a, b) => sessionSortKey(b).localeCompare(sessionSortKey(a)));
  const dayMs = 86400000;
  const rangeMs = Number(tokenFilter.range) * dayMs;
  const cutoff = new Date(Date.now() - rangeMs);
  const allProjects = [...new Set(sortedSessions.map((s) => s.project || ''))].filter(Boolean).sort();
  const allModels = [...new Set(sortedSessions.map((s) => s.model || ''))].filter(Boolean).sort();
  const sessionRows = sortedSessions.map((session) => ({
    session,
    insight: classifySession(session),
  }));
  const signalFilter = tokenFilter.signal as SessionSignal;

  const filtered = sessionRows.filter(({ session }) => {
    if (tokenFilter.project !== 'all' && session.project !== tokenFilter.project) return false;
    if (tokenFilter.model !== 'all' && session.model !== tokenFilter.model) return false;
    if (sessionSortKey(session) && new Date(sessionSortKey(session)) < cutoff) return false;
    return true;
  });
  const triaged = [...filtered].sort((a, b) => {
    if (b.insight.score !== a.insight.score) return b.insight.score - a.insight.score;
    return sessionSortKey(b.session).localeCompare(sessionSortKey(a.session));
  });
  const signalFiltered = triaged.filter((row) => signalFilter === 'all' || signalKeyOfInsight(row.insight) === signalFilter);

  const PAGE = 50;
  const totalPages = Math.max(1, Math.ceil(signalFiltered.length / PAGE));
  const safePage = Math.min(tokenPage, totalPages - 1);
  const pageStart = signalFiltered.length ? safePage * PAGE + 1 : 0;
  const pageEnd = signalFiltered.length ? Math.min((safePage + 1) * PAGE, signalFiltered.length) : 0;
  const pageRows = signalFiltered.slice(safePage * PAGE, (safePage + 1) * PAGE);

  const dailyMT = list(s.daily_model_tokens) as Array<{ date: string; tokensByModel: Record<string, number> }>;
  const now = new Date();
  const last7 = dailyMT.filter((d) => d.date && (now.getTime() - new Date(d.date).getTime()) <= 7 * dayMs);
  const prev7 = dailyMT.filter((d) => {
    const diff = now.getTime() - new Date(d.date).getTime();
    return diff > 7 * dayMs && diff <= 14 * dayMs;
  });
  const sumByModel = (arr: typeof last7) => {
    const r: Record<string, number> = {};
    arr.forEach((d) => Object.entries(obj<Record<string, number>>(d.tokensByModel)).forEach(([m, v]) => { r[m] = (r[m] || 0) + Number(v); }));
    return r;
  };
  const l7 = sumByModel(last7), p7 = sumByModel(prev7);
  const wowModels = [...new Set([...Object.keys(l7), ...Object.keys(p7)])];
  const reviewRows = triaged.filter((row) => row.insight.severity !== 'good');
  const criticalRows = triaged.filter((row) => row.insight.severity === 'critical');
  const cacheMissRows = triaged.filter((row) => row.insight.signal === 'cache-miss');

  if ((statsLoading || sessionsLoading) && !sessions.length && !stats) {
    return (
      <>
        <LoadingState variant="metrics" rows={1} cols={6} density="dense" />
        <div className="grid split" style={{ marginTop: 14 }}>
          <LoadingState variant="panel" density="dense" />
          <LoadingState variant="panel" density="dense" />
        </div>
        <div style={{ marginTop: 14 }}>
          <LoadingState variant="table" rows={6} cols={7} label="Models" density="dense" />
        </div>
        <div style={{ marginTop: 14 }}>
          <LoadingState variant="table" rows={8} cols={11} label="Sessions" density="dense" />
        </div>
      </>
    );
  }
  const topQueue = signalFiltered.slice(0, 3);
  const lead = signalFiltered[0]?.insight;

  return (
    <>
      <div className="grid kpis">
        {kpis.map(([label, value]) => (
          <MetricCard key={label} label={label} value={value} />
        ))}
      </div>

      <div className="grid token-decision-grid" style={{ marginTop: 14 }}>
        <section className="card panel token-decision-hero">
          <div className="token-decision-head">
            <div>
              <h2>Decision summary</h2>
              <p>
                {lead
                  ? `${lead.title}: ${lead.summary} ${lead.reason}`
                  : 'The current filters do not show any obvious outliers yet. Use the table below to identify sessions with weak cache reuse, low output density, or repeated prompts.'}
              </p>
            </div>
            {lead && <StatusChip tone={lead.severity} label={lead.title} />}
          </div>
          <div className="token-decision-chips">
            <div className="token-decision-chip">
              <strong>{reviewRows.length}</strong>
              <span>sessions to inspect</span>
            </div>
            <div className="token-decision-chip">
              <strong>{criticalRows.length}</strong>
              <span>budget-heavy sessions</span>
            </div>
            <div className="token-decision-chip">
              <strong>{cacheMissRows.length}</strong>
              <span>cache churn patterns</span>
            </div>
            <div className="token-decision-chip">
              <strong>{triaged.filter((row) => row.insight.signal === 'healthy-baseline').length}</strong>
              <span>baseline sessions</span>
            </div>
          </div>
          <div className="token-next-steps">
            <div>
              <h3>What to inspect first</h3>
              <p>Start with the session that combines high spend with weak output. The goal is to find the first unnecessary turn, not to inspect every token spike.</p>
            </div>
            <div className="token-next-step-list">
              <div>1. Compare the worst session with a healthy baseline from the same model or project.</div>
              <div>2. Open the turn timeline and look for duplicated asks, blank assistant turns, or sudden token jumps.</div>
              <div>3. If cache hit is low, check whether the same context keeps coming back in the prompt chain.</div>
            </div>
          </div>
        </section>
        <aside className="card panel token-queue-card">
          <h3>Priority queue</h3>
          {topQueue.length ? (
            <div className="token-queue-list">
              {topQueue.map(({ session, insight }) => (
                  <button
                    key={session.sessionId}
                    className="token-queue-item"
                    onClick={() => setTokenDetailSession(session.sessionId || null, {
                      sessionId: session.sessionId || '',
                      project: session.project || '—',
                      model: session.model || '—',
                    })}
                  >
                  <div className="token-queue-head">
                    <strong>{(session.sessionId || '').slice(0, 8)}…</strong>
                    <StatusChip tone={insight.severity} label={insight.title} />
                  </div>
                  <p>{insight.summary}</p>
                  <div className="token-queue-meta">
                    <span>{cleanProject(session.project || '—')}</span>
                    <span>{formatN(totalTokensOfSession(session))} total</span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="empty">No sessions match the current filters.</div>
          )}
        </aside>
      </div>

      <div className="grid split" style={{ marginTop: 14 }}>
        <section className="card panel">
          <h2>Token purpose <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--muted)', marginLeft: 6 }}>all-time · all models</span></h2>
          <div className="donut-wrap">
            <DonutChart data={DONUT_DATA} total={donutTotal} grandTotal={grandTotal} />
            <div>
              <div className="donut-legend">
                {DONUT_DATA.map(([label, value]) => (
                  <div key={label} className="donut-legend-item">
                    <span className="donut-legend-dot" style={{ background: DONUT_COLORS[label] }} />
                    <span>{label}</span>
                    <span className="donut-legend-pct">{((value / donutTotal) * 100).toFixed(1)}%</span>
                  </div>
                ))}
              </div>
              <div className="insight-callout">
                Cache hit rate: <strong style={{ color: 'var(--violet)' }}>{(globalHitRate * 100).toFixed(1)}%</strong> of context served from cache
              </div>
            </div>
          </div>
        </section>
        <section className="card panel">
          <h2>Token composition per model</h2>
          {modelRows.length ? (
            <>
              {modelRows.map((r) => {
                const w = (r.tot / maxModelTot * 100).toFixed(1);
                const name = r.m.length > 18 ? r.m.slice(0, 16) + '…' : r.m;
                return (
                  <div key={r.m} className="stacked-bar-row">
                    <span title={r.m}>{name}</span>
                    <div className="stacked-track" style={{ maxWidth: `${w}%` }}>
                      {[[r.cr, '#a78bfa', 'Cache Read'], [r.inp, '#38bdf8', 'Input'], [r.cc, '#f59e0b', 'Cache Creation'], [r.out, '#22c55e', 'Output']].filter(([v]) => (v as number) > 0).map(([v, c, label]) => (
                        <span key={label as string} className="stacked-seg" style={{ width: `${((v as number) / r.tot * 100).toFixed(1)}%`, background: c as string }} title={`${label}: ${formatN(v as number)}`} />
                      ))}
                    </div>
                    <span>{formatN(r.tot)}</span>
                  </div>
                );
              })}
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 10, fontSize: 11, fontFamily: 'Fira Code, monospace' }}>
                {Object.entries(DONUT_COLORS).map(([l, c]) => (
                  <span key={l} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 2, background: c, display: 'inline-block' }} />
                    <span style={{ color: 'var(--muted)' }}>{l}</span>
                  </span>
                ))}
              </div>
            </>
          ) : <div className="empty">No model data</div>}
        </section>
      </div>

      <section className="card panel" style={{ marginTop: 14 }}>
        <h2>Model breakdown <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--muted)', marginLeft: 6 }}>all-time · sortable</span></h2>
        <TableWrapper>
          <table>
            <thead><tr>
              <th>Model</th>
              <th style={{ color: 'var(--cyan)' }}>Input</th>
              <th style={{ color: 'var(--green)' }}>Output</th>
              <th style={{ color: 'var(--violet)' }}>Cache Read</th>
              <th style={{ color: 'var(--amber)' }}>Cache Create</th>
              <th>Hit Rate</th>
              <th>Out/In</th>
            </tr></thead>
            <tbody>
              {modelRows.map((r) => {
                const pct = (r.hitRate * 100).toFixed(1);
                const outRatio = r.inp > 0 ? (r.out / r.inp).toFixed(2) : '—';
                return (
                  <tr key={r.m}>
                    <td style={{ fontFamily: 'Fira Code,monospace', fontSize: 12 }}>{r.m}</td>
                    <td style={{ color: 'var(--cyan)' }}>{formatN(r.inp)}</td>
                    <td style={{ color: 'var(--green)' }}>{formatN(r.out)}</td>
                    <td style={{ color: 'var(--violet)' }}>{formatN(r.cr)}</td>
                    <td style={{ color: 'var(--amber)' }}>{formatN(r.cc)}</td>
                    <td>
                      <div className="hit-bar-wrap">
                        <span style={{ minWidth: 36, fontSize: 11 }}>{pct}%</span>
                        <div className="hit-bar-track"><div className="hit-bar-fill" style={{ width: `${pct}%` }} /></div>
                      </div>
                    </td>
                    <td style={{ color: 'var(--muted)' }}>{outRatio}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrapper>
      </section>

      <section className="card panel" style={{ marginTop: 14 }}>
        <h2>Week-over-week <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--muted)', marginLeft: 6 }}>last 7 days vs prev 7 days</span></h2>
        {wowModels.filter((m) => (l7[m] || 0) + (p7[m] || 0) > 0).length ? (
          <TableWrapper>
            <table>
              <thead><tr><th>Model</th><th>Last 7d</th><th>Prev 7d</th><th>Change</th></tr></thead>
              <tbody>
                {wowModels.filter((m) => (l7[m] || 0) + (p7[m] || 0) > 0).sort((a, b) => (l7[b] || 0) - (l7[a] || 0)).map((m) => {
                  const cur = l7[m] || 0, prev = p7[m] || 0;
                  let arrow = '→', color = 'var(--muted)';
                  if (prev > 0) {
                    const pct = ((cur - prev) / prev * 100);
                    if (pct > 5) { arrow = `↑ +${pct.toFixed(0)}%`; color = 'var(--green)'; }
                    else if (pct < -5) { arrow = `↓ ${pct.toFixed(0)}%`; color = 'var(--red)'; }
                  } else if (cur > 0) { arrow = '↑ new'; color = 'var(--green)'; }
                  return (
                    <tr key={m}>
                      <td style={{ fontFamily: 'Fira Code,monospace', fontSize: 12 }}>{m}</td>
                      <td>{formatN(cur)}</td>
                      <td>{formatN(prev)}</td>
                      <td style={{ color, fontFamily: 'Fira Code,monospace', fontSize: 12 }}>{arrow}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrapper>
        ) : <div className="empty">No daily token data</div>}
      </section>

      <section className="card panel" style={{ marginTop: 14 }}>
        <div className="panel-head session-table-head">
          <div>
            <h2>Sessions <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--muted)', marginLeft: 6 }}>{signalFiltered.length} sessions · local time: {userTimeZone} · click row for detail</span></h2>
          </div>
          <div className="session-table-controls">
            <span className="session-table-range">{pageStart}–{pageEnd} of {signalFiltered.length}</span>
            <div className="pagination" style={{ marginTop: 0 }}>
              <button disabled={safePage === 0} onClick={() => setTokenPage(safePage - 1)}>← Prev</button>
              <span>Page {safePage + 1} / {totalPages}</span>
              <button disabled={safePage >= totalPages - 1} onClick={() => setTokenPage(safePage + 1)}>Next →</button>
            </div>
          </div>
        </div>
        <div className="token-filter-row">
          <select value={tokenFilter.project} onChange={(e) => setTokenFilter('project', e.target.value)}>
            <option value="all">All projects</option>
            {allProjects.map((p) => <option key={p} value={p}>{cleanProject(p)}</option>)}
          </select>
          <select value={tokenFilter.model} onChange={(e) => setTokenFilter('model', e.target.value)}>
            <option value="all">All models</option>
            {allModels.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
          <select value={tokenFilter.range} onChange={(e) => setTokenFilter('range', e.target.value)}>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
          </select>
          <div className="token-signal-row" role="group" aria-label="Signal filters">
            {(['all', 'high-cost', 'retry-loop', 'cache-miss', 'healthy-baseline'] as SessionSignal[]).map((signal) => (
              <button
                key={signal}
                type="button"
                className={`chip ${signalFilter === signal ? 'active' : ''}`}
                onClick={() => setTokenFilter('signal', signal)}
              >
                {signalLabel(signal)}
              </button>
            ))}
          </div>
        </div>
        {sessions.length === 0 ? (
          <div className="empty">Session data loading… (first scan may take a moment)</div>
        ) : (
          <>
            <TableWrapper>
              <table>
                <thead><tr>
                  <th>Date / Time</th><th>Last Turn</th><th style={{ color: 'var(--violet)' }}>Session ID</th><th>Project</th><th>Model</th>
                  <th>Signal</th>
                  <th style={{ textAlign: 'right' }}>Msgs</th>
                  <th style={{ textAlign: 'right', color: 'var(--cyan)' }}>Input</th>
                  <th style={{ textAlign: 'right', color: 'var(--green)' }}>Output</th>
                  <th style={{ textAlign: 'right', color: 'var(--violet)' }}>Cache Read</th>
                  <th style={{ textAlign: 'right' }}>Total</th>
                </tr></thead>
                <tbody>
                  {pageRows.map(({ session: s, insight }) => {
                    const tot = (s.inputTokens || 0) + (s.outputTokens || 0) + (s.cacheReadTokens || 0) + (s.cacheCreationTokens || 0);
                    const shortId = (s.sessionId || '').slice(0, 8);
                    const sessionDate = String(s.date || '');
                    const lastTurnTime = String(s.lastTurnTimestamp || s.latestTimestamp || s.date || '');
                    return (
                      <tr
                        key={s.sessionId}
                        style={{ cursor: 'pointer' }}
                        onClick={() => setTokenDetailSession(s.sessionId || null, {
                          sessionId: s.sessionId || '',
                          project: s.project || '—',
                          model: s.model || '—',
                        })}
                      >
                        <td style={{ fontFamily: 'Fira Code,monospace', fontSize: 11, color: 'var(--muted)', whiteSpace: 'nowrap' }} title={sessionDate || lastTurnTime}>
                          {localDateTime(sessionDate || lastTurnTime)}
                        </td>
                        <td style={{ fontFamily: 'Fira Code,monospace', fontSize: 11, color: 'var(--soft)', whiteSpace: 'nowrap' }} title={lastTurnTime}>
                          {localDateTime(lastTurnTime)}
                        </td>
                        <td style={{ fontSize: 11, fontFamily: 'Fira Code,monospace', color: 'var(--violet)' }} title={s.sessionId}>{shortId}…</td>
                        <td style={{ fontSize: 12, maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={s.project}><code style={{ fontSize: 11 }}>{cleanProject(s.project || '—')}</code></td>
                        <td style={{ fontSize: 11, fontFamily: 'Fira Code,monospace', color: 'var(--muted)' }}>{(s.model || '—').slice(0, 20)}</td>
                        <td>
                          <StatusChip tone={insight.severity} label={insight.title} />
                        </td>
                        <td style={{ textAlign: 'right' }}>{format(s.messageCount || 0)}</td>
                        <td style={{ textAlign: 'right', color: 'var(--cyan)' }}>{formatN(s.inputTokens || 0)}</td>
                        <td style={{ textAlign: 'right', color: 'var(--green)' }}>{formatN(s.outputTokens || 0)}</td>
                        <td style={{ textAlign: 'right', color: 'var(--violet)' }}>{formatN(s.cacheReadTokens || 0)}</td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{formatN(tot)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableWrapper>
          </>
        )}
      </section>
    </>
  );
}

function DonutChart({ data, total, grandTotal }: { data: [string, number][]; total: number; grandTotal: number }) {
  const CX = 80, CY = 80, R = 60, INNER = 36;
  let angle = -Math.PI / 2;
  const paths = data.map(([label, value]) => {
    const sweep = (value / total) * Math.PI * 2;
    const x1 = CX + R * Math.cos(angle), y1 = CY + R * Math.sin(angle);
    angle += sweep;
    const x2 = CX + R * Math.cos(angle), y2 = CY + R * Math.sin(angle);
    const ix1 = CX + INNER * Math.cos(angle - sweep), iy1 = CY + INNER * Math.sin(angle - sweep);
    const ix2 = CX + INNER * Math.cos(angle), iy2 = CY + INNER * Math.sin(angle);
    const large = sweep > Math.PI ? 1 : 0;
    return (
      <path
        key={label}
        d={`M${x1.toFixed(2)},${y1.toFixed(2)} A${R},${R} 0 ${large},1 ${x2.toFixed(2)},${y2.toFixed(2)} L${ix2.toFixed(2)},${iy2.toFixed(2)} A${INNER},${INNER} 0 ${large},0 ${ix1.toFixed(2)},${iy1.toFixed(2)} Z`}
        fill={DONUT_COLORS[label]}
        opacity="0.9"
      >
        <title>{label}: {formatN(value)} ({((value / total) * 100).toFixed(1)}%)</title>
      </path>
    );
  });

  return (
    <svg viewBox="0 0 160 160" width="160" height="160" style={{ flexShrink: 0 }}>
      {paths}
      <text x={CX} y={CY} textAnchor="middle" dominantBaseline="middle" fill="var(--text)" fontSize="13" fontFamily="Fira Code,monospace" fontWeight="600">{formatN(grandTotal)}</text>
      <text x={CX} y={CY + 16} textAnchor="middle" dominantBaseline="middle" fill="var(--muted)" fontSize="9" fontFamily="Fira Code,monospace">total</text>
    </svg>
  );
}

function TokenDetail({ sessionId }: { sessionId: string }) {
  const { data, isLoading, error } = useSessionMessages(sessionId);
  const { openModal } = useAppStore();

  if (isLoading) {
    return (
      <LoadingState variant="detail" rows={5} density="dense" />
    );
  }

  if (error || !data) {
    return (
      <div style={{ padding: 24 }}>
        <div style={{ color: 'var(--red)' }}>Failed to load session</div>
      </div>
    );
  }

  const { session: s = {}, turns = [] } = data as { session: Record<string, unknown>; turns: TurnData[] };
  const totIn = turns.reduce((a, t) => a + t.inputTokens, 0);
  const totOut = turns.reduce((a, t) => a + t.outputTokens, 0);
  const totCR = turns.reduce((a, t) => a + t.cacheReadTokens, 0);
  const totCC = turns.reduce((a, t) => a + t.cacheCreationTokens, 0);
  const grandTot = totIn + totOut + totCR + totCC;
  const detailInsight = classifyDetailSession(s as SessionToken, turns);
  const sortedTurns = [...turns].sort((a, b) => {
    const byTime = String(b.timestamp || '').localeCompare(String(a.timestamp || ''));
    return byTime !== 0 ? byTime : b.turn - a.turn;
  });
  const pulseMax = Math.max(...sortedTurns.map((turn) => turn.inputTokens + turn.outputTokens + turn.cacheReadTokens + turn.cacheCreationTokens), 1);

  const openTurn = (t: TurnData) => {
    const tot = t.inputTokens + t.outputTokens + t.cacheReadTokens + t.cacheCreationTokens;
    const hitRate = (t.inputTokens + t.cacheReadTokens) > 0
      ? (t.cacheReadTokens / (t.inputTokens + t.cacheReadTokens) * 100).toFixed(1)
      : '0.0';
    const pattern = analyzeTurn(t);
    openModal(`Turn #${t.turn} · ${localDateTime(t.timestamp)}`, (
      <div>
        <div style={{ fontSize: 11, fontFamily: 'Fira Code,monospace', color: 'var(--muted)', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ background: 'var(--panel-2)', border: '1px solid var(--line-strong)', borderRadius: 4, padding: '2px 8px', color: 'var(--cyan)' }}>{t.model || 'unknown model'}</span>
          <StatusChip tone={pattern.tone} label={pattern.label} />
        </div>
        <div style={{ marginBottom: 12, color: 'var(--soft)', fontSize: 12, lineHeight: 1.55 }}>{pattern.summary}</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 8, marginBottom: 14 }}>
          {[['Input', t.inputTokens, 'var(--cyan)'], ['Output', t.outputTokens, 'var(--green)'], ['Cache Read', t.cacheReadTokens, 'var(--violet)'], ['Cache Create', t.cacheCreationTokens, 'var(--amber)'], ['Total', tot, 'var(--text)'], ['Cache Hit', hitRate + '%', 'var(--violet)']].map(([label, value, color]) => (
            <div key={label as string} style={{ background: 'var(--panel-2)', border: '1px solid var(--line)', borderRadius: 6, padding: '10px 14px', textAlign: 'center' }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: color as string, fontFamily: 'Fira Code,monospace' }}>{typeof value === 'number' ? formatN(value) : value}</div>
              <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 3, textTransform: 'uppercase', letterSpacing: '.04em' }}>{label}</div>
            </div>
          ))}
        </div>
        {t.userText && (
          <div style={{ marginTop: 16 }}>
            <div style={{ fontSize: 11, fontFamily: 'Fira Code,monospace', color: 'var(--muted)', marginBottom: 6 }}>
              <span style={{ color: 'var(--cyan)' }}>▶</span> User Message
              <span style={{ color: 'var(--line-strong)', marginLeft: 'auto' }}>{t.userText.length} chars</span>
            </div>
            <div style={{ background: '#07101f', border: '1px solid var(--line)', borderRadius: 6, padding: '12px 14px', fontSize: 12, lineHeight: 1.65, color: 'var(--soft)', whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: 300, overflowY: 'auto' }}>{t.userText}</div>
          </div>
        )}
        {t.assistantText && (
          <div style={{ marginTop: 16 }}>
            <div style={{ fontSize: 11, fontFamily: 'Fira Code,monospace', color: 'var(--muted)', marginBottom: 6 }}>
              <span style={{ color: 'var(--green)' }}>◀</span> Assistant Response
            </div>
            <div style={{ background: '#07101f', border: '1px solid var(--line)', borderRadius: 6, padding: '12px 14px', fontSize: 12, lineHeight: 1.65, color: 'var(--soft)', whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: 300, overflowY: 'auto' }}>{t.assistantText}</div>
          </div>
        )}
      </div>
    ));
  };

  return (
    <>
      <div className="grid token-detail-grid" style={{ marginBottom: 14 }}>
        <section className="card panel token-detail-hero">
          <div className="token-detail-head">
            <div>
              <h2>{detailInsight.summary}</h2>
              <p>{detailInsight.reason}</p>
            </div>
            <StatusChip tone={detailInsight.severity} label={detailInsight.title} />
          </div>
          <div className="token-detail-signals">
            {detailInsight.chips.map((chip) => (
              <StatusChip key={chip.label} tone={chip.tone} label={chip.label} value={chip.value} />
            ))}
          </div>
        </section>
        <aside className="card panel token-detail-action">
          <h3>Recommended next step</h3>
          <p>{detailInsight.action}</p>
          <div className="token-detail-notes">
            {(detailInsight.anomalies.length ? detailInsight.anomalies : ['No hard anomalies detected']).map((item) => (
              <div key={item}>{item}</div>
            ))}
          </div>
        </aside>
      </div>

      <section className="card panel" style={{ marginBottom: 14 }}>
        <h2>Turn pattern <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--muted)', marginLeft: 6 }}>token intensity by turn</span></h2>
        {sortedTurns.length ? (
          <div className="turn-strip" aria-label="Turn pattern">
            {sortedTurns.slice(0, 48).map((turn) => {
              const turnTotal = turn.inputTokens + turn.outputTokens + turn.cacheReadTokens + turn.cacheCreationTokens;
              const detail = analyzeTurn(turn);
              const height = Math.max(8, (turnTotal / pulseMax) * 100);
              return (
                <button
                  key={`${turn.turn}-${turn.timestamp}`}
                  className={`turn-bar tone-${detail.tone}`}
                  title={`Turn #${turn.turn} · ${detail.label} · ${detail.summary}`}
                  style={{ height: `${height}%` }}
                  onClick={() => openTurn(turn)}
                >
                  <span>{turn.turn}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="empty">No message turns available for this session.</div>
        )}
      </section>

      <div className="grid kpis" style={{ marginBottom: 14 }}>
        <MetricCard label="Turns" value={turns.length} />
        <MetricCard label="Input" value={formatN(totIn)} valueStyle={{ color: 'var(--cyan)' }} />
        <MetricCard label="Output" value={formatN(totOut)} valueStyle={{ color: 'var(--green)' }} />
        <MetricCard label="Cache Read" value={formatN(totCR)} valueStyle={{ color: 'var(--violet)' }} />
        <MetricCard label="Cache Created" value={formatN(totCC)} valueStyle={{ color: 'var(--amber)' }} />
        <MetricCard label="Total" value={formatN(grandTot)} />
      </div>

      <section className="card panel">
        <div className="panel-head">
          <div>
            <h2>Messages <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--muted)', marginLeft: 6 }}>{turns.length} turns · click row for detail</span></h2>
          </div>
        </div>
        {turns.length ? (
          <TableWrapper>
            <table>
              <thead><tr>
                <th>#</th><th>Time</th><th>Pattern</th><th>Preview</th>
                <th style={{ textAlign: 'right', color: 'var(--cyan)' }}>Input</th>
                <th style={{ textAlign: 'right', color: 'var(--green)' }}>Output</th>
                <th style={{ textAlign: 'right', color: 'var(--violet)' }}>Cache Read</th>
                <th style={{ textAlign: 'right', color: 'var(--amber)' }}>Cache Create</th>
                <th style={{ textAlign: 'right' }}>Total</th>
              </tr></thead>
              <tbody>
                {sortedTurns.map((t) => {
                  const tot = t.inputTokens + t.outputTokens + t.cacheReadTokens + t.cacheCreationTokens;
                  const userPreview = t.userText ? t.userText.replace(/\n/g, ' ').slice(0, 110) : '';
                  const asstPreview = t.assistantText ? t.assistantText.replace(/\n/g, ' ').slice(0, 110) : '';
                  const pattern = analyzeTurn(t);
                  return (
                    <tr key={t.turn} style={{ cursor: 'pointer' }} onClick={() => openTurn(t)}>
                      <td style={{ fontFamily: 'Fira Code,monospace', fontSize: 11, color: 'var(--muted)', whiteSpace: 'nowrap' }}>#{t.turn}</td>
                      <td style={{ fontFamily: 'Fira Code,monospace', fontSize: 10, color: 'var(--muted)', whiteSpace: 'nowrap' }}>{localDateTime(t.timestamp)}</td>
                      <td>
                        <StatusChip tone={pattern.tone} label={pattern.label} />
                      </td>
                      <td style={{ fontSize: 11, maxWidth: 220 }}>
                        {userPreview && <div style={{ color: 'var(--cyan)', marginBottom: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>▶ {userPreview}{t.userText && t.userText.length > 110 ? '…' : ''}</div>}
                        {asstPreview && <div style={{ color: 'var(--soft)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>◀ {asstPreview}{t.assistantText && t.assistantText.length > 110 ? '…' : ''}</div>}
                      </td>
                      <td style={{ textAlign: 'right', color: 'var(--cyan)' }}>{formatN(t.inputTokens)}</td>
                      <td style={{ textAlign: 'right', color: 'var(--green)' }}>{formatN(t.outputTokens)}</td>
                      <td style={{ textAlign: 'right', color: 'var(--violet)' }}>{formatN(t.cacheReadTokens)}</td>
                      <td style={{ textAlign: 'right', color: 'var(--amber)' }}>{formatN(t.cacheCreationTokens)}</td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>{formatN(tot)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrapper>
        ) : <div className="empty">No message data found for this session</div>}
      </section>
    </>
  );
}
