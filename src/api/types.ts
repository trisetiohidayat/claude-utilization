export interface Skill {
  name: string;
  description?: string;
  status: 'active' | 'disabled';
  path?: string;
  has_scripts?: boolean;
  has_agents?: boolean;
  has_references?: boolean;
  tags?: string[];
  version?: string;
  allowed_tools?: string;
}

export interface Plugin {
  plugin: string;
  name?: string;
  enabled?: boolean;
  scope?: string;
  blocklisted?: boolean;
  version?: string;
  marketplace?: string;
  installed_at?: string;
  last_updated?: string;
  install_path?: string;
  git_commit_sha?: string;
  project_path?: string;
  project_paths?: string[];
  description?: string;
  author?: { name: string; email?: string; url?: string };
  repository?: string;
  homepage?: string;
  license?: string;
  keywords?: string[];
}

export interface ModelUsage {
  inputTokens?: number;
  outputTokens?: number;
  cacheReadInputTokens?: number;
  cacheCreationInputTokens?: number;
}

export interface DailyActivity {
  date?: string;
  day?: string;
  messageCount?: number;
  messages?: number;
  count?: number;
  total?: number;
}

export interface DailyModelTokens {
  date: string;
  tokensByModel: Record<string, number>;
}

export interface Stats {
  model_usage: Record<string, ModelUsage>;
  daily_activity: DailyActivity[];
  daily_model_tokens: DailyModelTokens[];
  total_sessions?: number;
  total_messages?: number;
}

export interface Overview {
  active_skills?: number;
  disabled_skills?: number;
  plugins_enabled?: number;
  mcp_servers?: number;
  total_sessions?: number;
  total_messages?: number;
}

export interface McpServer {
  type?: string;
  command?: string;
  url?: string;
  args?: string[];
  env?: Record<string, string>;
  user_defined?: boolean;
  project_defined?: boolean;
  active_in_current_project?: boolean;
  active_count?: number;
  defined_count?: number;
  defined_in?: Array<{ label?: string; key?: string; path?: string }>;
  active_in?: string[];
  current_project_path?: string;
  name?: string;
}

export interface McpData {
  servers: Record<string, McpServer>;
}

export interface Agent {
  name: string;
  preview?: string;
  filename?: string;
  size_kb?: number;
}

export interface Command {
  name: string;
  content?: string;
  filename?: string;
}

export interface MemoryProject {
  slug: string;
  project_path?: string;
  memory_dir?: string;
  status: string;
  has_index?: boolean;
  file_count?: number;
  topic_count?: number;
  topic_files?: Array<{ name: string; size_bytes?: number; lines?: number; modified?: string; content?: string }>;
  total_bytes?: number;
  startup_lines?: number;
  startup_bytes?: number;
  latest_modified?: string;
  over_startup_limit?: boolean;
  secret_hits?: string[];
  index?: { preview?: string };
}

export interface Memory {
  enabled?: boolean;
  current_project_slug?: string;
  current_project_path?: string;
  current_project_memory_dir?: string;
  startup_limit?: { lines?: number; bytes?: number };
  summary?: {
    projects?: number;
    with_index?: number;
    topic_files?: number;
    over_startup_limit?: number;
    empty_index?: number;
    total_bytes?: number;
  };
  projects: MemoryProject[];
}

export interface Settings {
  global?: {
    permissions_allow?: string[];
    feature_flags?: Record<string, unknown>;
    enabled_plugins?: Record<string, unknown>;
    default_mode?: string;
  };
  local?: {
    permissions_allow?: string[];
  };
  paths?: {
    global_settings?: string;
    local_settings?: string;
    hooks?: string;
    dashboard_sources?: Record<string, string[]>;
  };
}

export interface ClaudeAccount {
  accountUuid?: string;
  emailAddress?: string;
  organizationUuid?: string;
  hasExtraUsageEnabled?: boolean;
  billingType?: string;
  accountCreatedAt?: string;
  subscriptionCreatedAt?: string | null;
  displayName?: string;
  organizationRole?: string | null;
  workspaceRole?: string | null;
  organizationName?: string;
  ccOnboardingFlags?: Record<string, unknown>;
  claudeCodeTrialEndsAt?: string | null;
  claudeCodeTrialDurationDays?: number | null;
}

export interface AccountInfo {
  logged_in?: boolean;
  source_path?: string;
  user_id?: string;
  anonymous_id?: string;
  generated_at?: string;
  account?: ClaudeAccount;
}

export interface AuditRow {
  name: string;
  category: string;
  status: string;
  health: string;
  risk: string;
  score: number;
  usage_count: number;
  last_used?: string;
  first_used?: string;
  issues: string[];
  recommendation: string;
  risk_reasons?: string[];
  path?: string;
  mtime?: string;
  description?: string;
  file_count?: number;
  script_count?: number;
  has_frontmatter?: boolean;
  has_description?: boolean;
  has_tags?: boolean;
  has_scripts?: boolean;
  has_references?: boolean;
  has_agents?: boolean;
  references?: string[];
  broken_refs?: string[];
  empty_files?: string[];
  usage_sources?: string[];
}

export interface AuditData {
  summary?: {
    total?: number;
    healthy?: number;
    warning?: number;
    critical?: number;
    high_risk?: number;
    used?: number;
    unused_active?: number;
    disabled_used?: number;
  };
  rows: AuditRow[];
  risk_counts?: Record<string, number>;
  issue_counts?: Record<string, number>;
  duplicates?: Array<{ group: string; count: number; skills: string[] }>;
  top_used?: Array<{ name: string; usage_count: number; last_used?: string }>;
  usage_source?: string;
  generated_at?: string;
}

export interface SessionToken {
  sessionId?: string;
  date?: string;
  latestTimestamp?: string;
  lastTurnTimestamp?: string;
  project?: string;
  model?: string;
  messageCount?: number;
  inputTokens?: number;
  outputTokens?: number;
  cacheReadTokens?: number;
  cacheCreationTokens?: number;
}

export interface TurnData {
  turn: number;
  timestamp: string;
  model?: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheCreationTokens: number;
  userText?: string;
  assistantText?: string;
}
