import { create } from 'zustand';
import type { ReactNode } from 'react';

export type Section =
  | 'overview' | 'tokens' | 'skills' | 'audit' | 'plugins'
  | 'config' | 'account' | 'mcp' | 'agents' | 'commands' | 'memory';

interface Filters {
  skills: string;
  plugins: string;
  agents: string;
  commands: string;
  memory: string;
  skillStatus: string;
  pluginStatus: string;
  audit: string;
  auditHealth: string;
  auditRisk: string;
}

interface TokenFilter {
  project: string;
  model: string;
  range: string;
  signal: string;
}

interface TokenDetailMeta {
  sessionId: string;
  project: string;
  model: string;
}

interface McpDetailMeta {
  name: string;
}

interface ModalState {
  open: boolean;
  title: string;
  content: ReactNode;
}

interface AppState {
  section: Section;
  selectedMcp: string | null;
  mcpDetailMeta: McpDetailMeta | null;
  selectedSkill: string | null;
  selectedPlugin: string | null;
  tokenDetailSession: string | null;
  tokenDetailMeta: TokenDetailMeta | null;
  filters: Filters;
  tokenFilter: TokenFilter;
  tokenPage: number;
  modal: ModalState;
  lastSync: Date | null;

  setSection: (s: Section) => void;
  setSelectedMcp: (name: string | null, meta?: McpDetailMeta | null) => void;
  setSelectedSkill: (name: string | null) => void;
  setSelectedPlugin: (name: string | null) => void;
  setTokenDetailSession: (sessionId: string | null, meta?: TokenDetailMeta | null) => void;
  setFilter: (key: keyof Filters, val: string) => void;
  setTokenFilter: (key: keyof TokenFilter, val: string) => void;
  setTokenPage: (page: number) => void;
  openModal: (title: string, content: ReactNode) => void;
  closeModal: () => void;
  setLastSync: (d: Date | null) => void;
}

export const useAppStore = create<AppState>((set) => ({
  section: 'overview',
  selectedMcp: null,
  mcpDetailMeta: null,
  selectedSkill: null,
  selectedPlugin: null,
  tokenDetailSession: null,
  tokenDetailMeta: null,
  filters: {
    skills: '',
    plugins: '',
    agents: '',
    commands: '',
    memory: '',
    skillStatus: 'active',
    pluginStatus: 'active',
    audit: '',
    auditHealth: 'all',
    auditRisk: 'all',
  },
  tokenFilter: { project: 'all', model: 'all', range: '30', signal: 'all' },
  tokenPage: 0,
  modal: { open: false, title: '', content: null },
  lastSync: null,

  setSection: (section) =>
    set((state) => ({
      section,
      selectedMcp: section !== 'mcp' ? null : state.selectedMcp,
      mcpDetailMeta: section !== 'mcp' ? null : state.mcpDetailMeta,
      selectedSkill: section !== 'skills' ? null : state.selectedSkill,
      selectedPlugin: section !== 'plugins' ? null : state.selectedPlugin,
      tokenDetailSession: section !== 'tokens' ? null : state.tokenDetailSession,
      tokenDetailMeta: section !== 'tokens' ? null : state.tokenDetailMeta,
    })),

  setSelectedMcp: (selectedMcp, mcpDetailMeta = null) =>
    set({ selectedMcp, mcpDetailMeta }),

  setSelectedSkill: (selectedSkill) =>
    set({ selectedSkill }),

  setSelectedPlugin: (selectedPlugin) =>
    set({ selectedPlugin }),

  setTokenDetailSession: (tokenDetailSession, tokenDetailMeta = null) =>
    set({ tokenDetailSession, tokenDetailMeta }),

  setFilter: (key, val) =>
    set((state) => ({ filters: { ...state.filters, [key]: val } })),

  setTokenFilter: (key, val) =>
    set((state) => ({
      tokenFilter: { ...state.tokenFilter, [key]: val },
      tokenPage: 0,
    })),

  setTokenPage: (tokenPage) => set({ tokenPage }),

  openModal: (title, content) =>
    set({ modal: { open: true, title, content } }),

  closeModal: () =>
    set({ modal: { open: false, title: '', content: null } }),

  setLastSync: (lastSync) => set({ lastSync }),
}));
