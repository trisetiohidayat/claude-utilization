import { apiFetch, apiPost } from './client';
import type {
  Overview, Skill, AuditData, Plugin, Settings,
  McpData, McpServer, Agent, Command, Memory,
  Stats, SessionToken, TurnData, AccountInfo,
} from './types';

export const fetchOverview = () => apiFetch<Overview>('/overview');
export const fetchSkills = () => apiFetch<Skill[]>('/skills');
export const fetchAudit = () => apiFetch<AuditData>('/skills/audit');
export const fetchPlugins = () => apiFetch<Plugin[]>('/plugins');
export const fetchSettings = () => apiFetch<Settings>('/settings');
export const fetchAccount = () => apiFetch<AccountInfo>('/account');
export const fetchHooks = () => apiFetch<Record<string, unknown>>('/hooks');
export const fetchMcp = () => apiFetch<McpData>('/mcp');
export const fetchAgents = () => apiFetch<Agent[]>('/agents');
export const fetchCommands = () => apiFetch<Command[]>('/commands');
export const fetchMemory = () => apiFetch<Memory>('/memory');
export const fetchStats = () => apiFetch<Stats>('/stats');
export const fetchSessionTokens = () => apiFetch<SessionToken[]>('/session-tokens');
export const refreshSessionTokens = () => apiFetch<SessionToken[]>('/session-tokens?refresh=1');

export const fetchMcpDetail = (name: string) =>
  apiFetch<McpServer & { name: string }>(`/mcp/${encodeURIComponent(name)}`);

export const fetchMemoryDetail = (slug: string) =>
  apiFetch<{ files: Array<{ name: string; size_bytes?: number; lines?: number; modified?: string; content?: string }>; project_path?: string; memory_dir?: string; slug: string; startup_limit?: { lines?: number; bytes?: number } }>(`/memory/${encodeURIComponent(slug)}`);

export const fetchSkillDetail = (name: string) =>
  apiFetch<{ content?: string; files?: string[] }>(`/skill/${encodeURIComponent(name)}`);

export const fetchAgentDetail = (name: string) =>
  apiFetch<{ content?: string }>(`/agent/${encodeURIComponent(name)}`);

export const fetchSessionMessages = (sessionId: string) =>
  apiFetch<{ session: SessionToken; turns: TurnData[] }>(`/session-messages/${encodeURIComponent(sessionId)}`);

export const toggleSkill = (name: string, action: 'enable' | 'disable') =>
  apiPost<{ message?: string; error?: string }>('/skills/toggle', { name, action });

export const togglePlugin = (plugin: string, action: 'enable' | 'disable') =>
  apiPost<{ message?: string; error?: string }>('/plugins/toggle', { plugin, action });

export const toggleMcpProject = (name: string, project_path: string, action: 'enable' | 'disable') =>
  apiPost<{ message?: string; error?: string }>('/mcp/toggle', { name, project_path, action });

export const saveSkill = (name: string, content: string) =>
  apiPost<{ success: boolean; error?: string }>(`/skill/${encodeURIComponent(name)}/save`, { content });
