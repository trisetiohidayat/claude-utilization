import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import {
  fetchOverview, fetchSkills, fetchAudit, fetchPlugins,
  fetchSettings, fetchAccount, fetchHooks, fetchMcp, fetchAgents,
  fetchCommands, fetchMemory, fetchStats, fetchSessionTokens,
  fetchMcpDetail, fetchMemoryDetail, fetchSkillDetail, fetchAgentDetail,
  fetchSessionMessages, refreshSessionTokens, toggleSkill, togglePlugin, toggleMcpProject, saveSkill,
} from '../api/endpoints';

const REFETCH = 30_000;

export const useOverview = () => useQuery({ queryKey: ['overview'], queryFn: fetchOverview, staleTime: REFETCH });
export const useSkills = () => useQuery({ queryKey: ['skills'], queryFn: fetchSkills, staleTime: REFETCH });
export const useAudit = () => useQuery({ queryKey: ['audit'], queryFn: fetchAudit, staleTime: REFETCH });
export const usePlugins = () => useQuery({ queryKey: ['plugins'], queryFn: fetchPlugins, staleTime: REFETCH });
export const useSettings = () => useQuery({ queryKey: ['settings'], queryFn: fetchSettings, staleTime: REFETCH });
export const useAccount = () => useQuery({ queryKey: ['account'], queryFn: fetchAccount, staleTime: REFETCH });
export const useHooks = () => useQuery({ queryKey: ['hooks'], queryFn: fetchHooks, staleTime: REFETCH });
export const useMcpData = () => useQuery({ queryKey: ['mcp'], queryFn: fetchMcp, staleTime: REFETCH });
export const useAgents = () => useQuery({ queryKey: ['agents'], queryFn: fetchAgents, staleTime: REFETCH });
export const useCommands = () => useQuery({ queryKey: ['commands'], queryFn: fetchCommands, staleTime: REFETCH });
export const useMemory = () => useQuery({ queryKey: ['memory'], queryFn: fetchMemory, staleTime: REFETCH });
export const useStats = () => useQuery({ queryKey: ['stats'], queryFn: fetchStats, staleTime: REFETCH });
export const useSessionTokens = () => useQuery({ queryKey: ['sessionTokens'], queryFn: fetchSessionTokens, staleTime: REFETCH });

export const useMcpDetail = (name: string | null) =>
  useQuery({
    queryKey: ['mcp-detail', name],
    queryFn: () => fetchMcpDetail(name!),
    enabled: !!name,
  });

export const useMemoryDetail = (slug: string | null) =>
  useQuery({
    queryKey: ['memory-detail', slug],
    queryFn: () => fetchMemoryDetail(slug!),
    enabled: !!slug,
  });

export const useSkillDetail = (name: string | null) =>
  useQuery({
    queryKey: ['skill-detail', name],
    queryFn: () => fetchSkillDetail(name!),
    enabled: !!name,
  });

export const useAgentDetail = (name: string | null) =>
  useQuery({
    queryKey: ['agent-detail', name],
    queryFn: () => fetchAgentDetail(name!),
    enabled: !!name,
  });

export const useSessionMessages = (sessionId: string | null) =>
  useQuery({
    queryKey: ['session-messages', sessionId],
    queryFn: () => fetchSessionMessages(sessionId!),
    enabled: !!sessionId,
  });

export function useRefetchAll() {
  const qc = useQueryClient();
  return () =>
    qc.invalidateQueries();
}

export function useToggleSkill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ name, checked }: { name: string; checked: boolean }) =>
      toggleSkill(name, checked ? 'enable' : 'disable'),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['skills'] });
      qc.invalidateQueries({ queryKey: ['overview'] });
    },
  });
}

export function useSaveSkill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ name, content }: { name: string; content: string }) =>
      saveSkill(name, content),
    onSuccess: (_, { name }) => {
      qc.invalidateQueries({ queryKey: ['skill-detail', name] });
    },
  });
}

export function useTogglePlugin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ plugin, checked }: { plugin: string; checked: boolean }) =>
      togglePlugin(plugin, checked ? 'enable' : 'disable'),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['plugins'] }),
  });
}

export function useToggleMcp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ name, project_path, action }: { name: string; project_path: string; action: 'enable' | 'disable' }) =>
      toggleMcpProject(name, project_path, action),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['mcp'] });
      qc.invalidateQueries({ queryKey: ['mcp-detail'] });
    },
  });
}

export function useRefreshSessionTokens() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: refreshSessionTokens,
    onSuccess: (data) => {
      qc.setQueryData(['sessionTokens'], data);
      qc.invalidateQueries({ queryKey: ['session-messages'] });
    },
  });
}
