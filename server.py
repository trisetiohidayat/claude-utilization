#!/usr/bin/env python3
import os
import json
import shutil
import glob
import re
import mimetypes
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from datetime import datetime
from urllib.parse import parse_qs, unquote, urlparse

CLAUDE_DIR = os.path.expanduser("~/.claude")
CLAUDE_JSON = os.path.expanduser("~/.claude.json")
SKILLS_DIR = os.path.join(CLAUDE_DIR, "skills")
SKILLS_DISABLED_DIR = os.path.join(SKILLS_DIR, "disabled")
PLUGINS_DIR = os.path.join(CLAUDE_DIR, "plugins")
AGENTS_DIR = os.path.join(CLAUDE_DIR, "agents")
COMMANDS_DIR = os.path.join(CLAUDE_DIR, "commands")
PROJECTS_DIR = os.path.join(CLAUDE_DIR, "projects")
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DIST_DIR = os.path.join(BASE_DIR, "dist")
API_DEBUG_DELAY_MS = int(os.environ.get("CLAUDE_UI_DELAY_MS", "900"))

SKIP_SKILL_ENTRIES = {"disabled", "scripts", "CLAUDE.md", "README.md", "tools.yaml", ".git"}


def read_json(path, default=None):
    try:
        with open(path) as f:
            return json.load(f)
    except Exception:
        return default if default is not None else {}


def write_json(path, data):
    with open(path, "w") as f:
        json.dump(data, f, indent=2)


def parse_skill_frontmatter(content):
    result = {"name": None, "description": None, "version": None, "tags": [], "allowed_tools": None}
    lines = content.split("\n")
    if not lines or lines[0].strip() != "---":
        return result
    in_front = False
    front_lines = []
    for i, line in enumerate(lines):
        if i == 0:
            in_front = True
            continue
        if line.strip() == "---":
            break
        front_lines.append(line)

    i = 0
    while i < len(front_lines):
        line = front_lines[i]
        m = re.match(r'^(\w[\w-]*):\s*(.*)', line)
        if m:
            key, val = m.group(1), m.group(2).strip()
            if val in (">", "|", ""):
                # multiline block
                block_lines = []
                i += 1
                while i < len(front_lines) and (front_lines[i].startswith(" ") or front_lines[i].startswith("\t")):
                    block_lines.append(front_lines[i].strip())
                    i += 1
                val = " ".join(block_lines)
                key_map(result, key, val)
                continue
            else:
                key_map(result, key, val)
        i += 1
    return result


def key_map(result, key, val):
    if key == "name":
        result["name"] = val.strip('"\'')
    elif key == "description":
        result["description"] = val[:250]
    elif key == "version":
        result["version"] = val.strip('"\'')
    elif key == "tags":
        tags = re.findall(r'[\w-]+', val)
        result["tags"] = tags
    elif key == "allowed-tools":
        result["allowed_tools"] = val


def get_skill_dirs(base):
    if not os.path.isdir(base):
        return []
    return [
        d for d in os.listdir(base)
        if os.path.isdir(os.path.join(base, d)) and d not in SKIP_SKILL_ENTRIES
    ]


def build_skill_obj(name, path, status):
    skill_md = os.path.join(path, "SKILL.md")
    content = ""
    if os.path.exists(skill_md):
        with open(skill_md, errors="replace") as f:
            content = f.read()
    fm = parse_skill_frontmatter(content)
    if not fm["name"]:
        fm["name"] = name
    if not fm["description"] and content:
        # fallback: first non-frontmatter text line
        for line in content.split("\n"):
            line = line.strip()
            if line and not line.startswith("#") and line != "---":
                fm["description"] = line[:250]
                break
    return {
        "name": name,
        "status": status,
        "description": fm["description"] or "",
        "version": fm["version"],
        "tags": fm["tags"],
        "allowed_tools": fm["allowed_tools"],
        "has_scripts": os.path.isdir(os.path.join(path, "scripts")),
        "has_agents": os.path.isdir(os.path.join(path, "agents")),
        "has_references": os.path.isdir(os.path.join(path, "references")),
        "path": path,
    }


RISK_PATTERNS = {
    "critical": [
        (r"rm\s+-rf", "destructive rm"),
        (r"DROP\s+DATABASE", "database drop"),
        (r"git\s+reset\s+--hard", "hard reset"),
        (r"kill\s+-9", "force kill"),
    ],
    "high": [
        (r"\bsudo\b", "sudo command"),
        (r"\bpassword\b", "password handling"),
        (r"\btoken\b", "token handling"),
        (r"pg_terminate_backend", "postgres termination"),
        (r"\bshutil\.rmtree\b", "recursive delete"),
    ],
    "medium": [
        (r"\bgit\s+(push|checkout|commit|merge)\b", "git mutation"),
        (r"\bdocker\b|\bportainer\b", "container access"),
        (r"\bpsql\b|\bpostgres\b", "database access"),
        (r"\bcurl\b|\bWebFetch\b", "network access"),
        (r"\bBash\(", "shell access"),
    ],
}


REFERENCE_RE = re.compile(r'(?:(?:scripts|references|agents)/[A-Za-z0-9_.:/@+\-]+(?:\.[A-Za-z0-9]+)?)')


def skill_category(name):
    return name.split("-", 1)[0] if "-" in name else "general"


def skill_slug_words(name):
    return {p for p in re.split(r"[-_:]+", name.lower()) if len(p) > 2}


def get_all_skill_objects():
    skills = []
    for name in sorted(get_skill_dirs(SKILLS_DIR)):
        skills.append(build_skill_obj(name, os.path.join(SKILLS_DIR, name), "active"))
    for name in sorted(get_skill_dirs(SKILLS_DISABLED_DIR)):
        skills.append(build_skill_obj(name, os.path.join(SKILLS_DISABLED_DIR, name), "disabled"))
    return skills


def read_skill_detail_for_audit(skill):
    path = skill["path"]
    skill_md = os.path.join(path, "SKILL.md")
    content = ""
    if os.path.exists(skill_md):
        with open(skill_md, errors="replace") as f:
            content = f.read()
    files = []
    if os.path.isdir(path):
        for root, dirs, fnames in os.walk(path):
            dirs[:] = sorted(d for d in dirs if not d.startswith("."))
            for fn in sorted(fnames):
                rel = os.path.relpath(os.path.join(root, fn), path)
                files.append(rel)
    return content, files


def skill_usage_map(skill_names):
    usage = {name: {"usage_count": 0, "last_used": "", "first_used": "", "sources": []} for name in skill_names}
    history_path = os.path.join(CLAUDE_DIR, "history.jsonl")
    if not os.path.exists(history_path):
        return usage
    lower_names = {name: name.lower() for name in skill_names}
    slash_alias = {name: "/" + name.lower() for name in skill_names}
    try:
        with open(history_path, errors="replace") as f:
            for line in f:
                try:
                    row = json.loads(line)
                except Exception:
                    continue
                text = str(row.get("display", "")).lower()
                timestamp = row.get("timestamp")
                if not text:
                    continue
                for name, lname in lower_names.items():
                    matched = slash_alias[name] in text or lname in text
                    if matched:
                        item = usage[name]
                        item["usage_count"] += 1
                        if "history" not in item["sources"]:
                            item["sources"].append("history")
                        if timestamp:
                            iso = datetime.fromtimestamp(timestamp / 1000).isoformat()
                            if not item["first_used"] or iso < item["first_used"]:
                                item["first_used"] = iso
                            if not item["last_used"] or iso > item["last_used"]:
                                item["last_used"] = iso
    except Exception:
        pass
    return usage


def risk_for_skill(name, content, allowed_tools):
    reasons = []
    risk = "low"
    text = "\n".join([name, content or "", allowed_tools or ""])
    for level in ("critical", "high", "medium"):
        for pattern, reason in RISK_PATTERNS[level]:
            if re.search(pattern, text, re.IGNORECASE):
                reasons.append(reason)
                if level == "critical":
                    risk = "critical"
                elif level == "high" and risk not in ("critical",):
                    risk = "high"
                elif level == "medium" and risk == "low":
                    risk = "medium"
    return risk, sorted(set(reasons))[:8]


def health_for_skill(skill, content, files, broken_refs, risk, usage):
    issues = []
    score = 100
    if "SKILL.md" not in files:
        issues.append("missing SKILL.md")
        score -= 35
    if not content.lstrip().startswith("---"):
        issues.append("missing frontmatter")
        score -= 20
    if not skill.get("description"):
        issues.append("missing description")
        score -= 20
    elif len(skill["description"]) < 24:
        issues.append("short description")
        score -= 8
    if not skill.get("tags"):
        issues.append("missing tags")
        score -= 5
    if broken_refs:
        issues.append("broken references")
        score -= min(20, 5 * len(broken_refs))
    if risk in ("high", "critical"):
        issues.append(f"{risk} risk")
        score -= 10 if risk == "high" else 18
    if skill["status"] == "active" and usage.get("usage_count", 0) == 0:
        issues.append("unused active")
        score -= 8
    score = max(0, min(100, score))
    if score >= 82 and risk not in ("critical",):
        status = "healthy"
    elif score >= 58:
        status = "warning"
    else:
        status = "critical"
    return score, status, issues


def duplicate_candidates(skills):
    groups = {}
    for skill in skills:
        prefix = skill_category(skill["name"])
        groups.setdefault(prefix, []).append(skill["name"])
    result = []
    for prefix, names in sorted(groups.items()):
        if len(names) > 1:
            suspicious = [n for n in names if re.search(r"(-\d+|-copy|-old|backup)", n)]
            if len(names) >= 3 or suspicious:
                result.append({"group": prefix, "skills": names[:12], "count": len(names), "suspicious": suspicious[:8]})
    return result[:30]


TOKEN_PREFIXES = ("ptr_", "sk-", "sk_", "xox", "ghp_", "gho_", "ghs_", "eyJ")

SENSITIVE_TEXT_RE = re.compile(
    r"(?i)(token|secret|password|api[_-]?key|credential|authorization|bearer)\s*[:=]\s*([^\s`'\"<>]+)"
)


def mask_sensitive_text(text):
    def repl(match):
        return f"{match.group(1)}: ***"

    masked = SENSITIVE_TEXT_RE.sub(repl, text or "")
    for prefix in TOKEN_PREFIXES:
        masked = re.sub(re.escape(prefix) + r"[A-Za-z0-9._\-]+", prefix + "***", masked)
    return masked


def safe_read_text(path, limit=50000):
    try:
        with open(path, "r", encoding="utf-8", errors="replace") as f:
            return f.read(limit)
    except Exception:
        return ""


def file_info(path):
    try:
        stat = os.stat(path)
        content = safe_read_text(path, 50000)
        return {
            "name": os.path.basename(path),
            "path": path,
            "size_bytes": stat.st_size,
            "lines": content.count("\n") + (1 if content else 0),
            "modified": datetime.fromtimestamp(stat.st_mtime).isoformat(),
            "preview": mask_sensitive_text("\n".join(content.splitlines()[:24])),
        }
    except Exception:
        return {
            "name": os.path.basename(path),
            "path": path,
            "size_bytes": 0,
            "lines": 0,
            "modified": "",
            "preview": "",
        }


def project_slug_for_path(path):
    return "-" + os.path.abspath(path).strip(os.sep).replace(os.sep, "-")


def known_project_paths_by_slug():
    paths = {BASE_DIR}
    data = read_json(CLAUDE_JSON, {})
    projects = data.get("projects", {})
    if isinstance(projects, dict):
        paths.update(path for path in projects if isinstance(path, str) and path.startswith(os.sep))
    return {project_slug_for_path(path): path for path in paths}


def project_path_from_slug(slug):
    known = known_project_paths_by_slug()
    if slug in known:
        return known[slug]
    if not slug.startswith("-"):
        return slug
    if slug.startswith("-Users-tri-mac-"):
        return "/Users/tri-mac/" + slug[len("-Users-tri-mac-"):].replace("-", "/")
    parts = [p for p in slug.split("-") if p]
    return "/" + "/".join(parts)


def startup_memory_size(content):
    lines = content.splitlines(True)[:200]
    kept = ""
    for line in lines:
        candidate = kept + line
        if len(candidate.encode("utf-8")) > 25 * 1024:
            break
        kept = candidate
    return {
        "startup_lines": kept.count("\n") + (1 if kept and not kept.endswith("\n") else 0),
        "startup_bytes": len(kept.encode("utf-8")),
    }

def mask_tokens(obj):
    if isinstance(obj, dict):
        return {k: "***" if any(t in k.lower() for t in ["token", "secret", "password"]) else mask_tokens(v) for k, v in obj.items()}
    if isinstance(obj, list):
        masked = []
        for i, item in enumerate(obj):
            # mask the value that follows a -token / --token flag
            if isinstance(item, str) and i > 0 and isinstance(obj[i-1], str) and "token" in obj[i-1].lower():
                masked.append(item[:4] + "***")
            elif isinstance(item, str) and any(item.startswith(p) for p in TOKEN_PREFIXES):
                masked.append(item[:4] + "***")
            else:
                masked.append(mask_tokens(item))
        return masked
    return obj


def mcp_servers():
    sources = [
        ("global", CLAUDE_JSON),
        ("legacy", os.path.join(CLAUDE_DIR, ".mcp.json")),
        ("project", os.path.join(BASE_DIR, ".claude.json")),
    ]
    servers = {}
    for label, path in sources:
        data = read_json(path, {})
        for name, cfg in data.get("mcpServers", {}).items():
            if name not in servers:
                servers[name] = dict(cfg)
                servers[name]["_sources"] = []
            servers[name]["_sources"].append(label)
    return servers


def mcp_source_path(label):
    if label == "global":
        return CLAUDE_JSON
    if label == "legacy":
        return os.path.join(CLAUDE_DIR, ".mcp.json")
    if label == "project":
        return os.path.join(BASE_DIR, ".claude.json")
    return ""


def mcp_source_label(label):
    labels = {
        "global": "Global config",
        "legacy": "Legacy config",
        "project": "Project config",
    }
    return labels.get(label, label)


def mcp_scope_flags(sources):
    source_set = set(sources or [])
    return {
        "user_defined": bool(source_set & {"global", "legacy"}),
        "project_defined": "project" in source_set,
    }


def active_mcp_projects():
    data = read_json(CLAUDE_JSON, {})
    projects = data.get("projects", {})
    active = {}
    for project_path, cfg in projects.items():
        servers = cfg.get("mcpServers", {})
        if not isinstance(servers, dict):
            continue
        for name in servers:
            active.setdefault(name, []).append(project_path)
    for paths in active.values():
        paths.sort()
    return active


class Handler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        pass  # suppress request logs

    def send_json(self, data, status=200):
        body = json.dumps(data, default=str).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", len(body))
        self.end_headers()
        self.wfile.write(body)

    def send_cors(self):
        self.send_response(200)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_OPTIONS(self):
        self.send_cors()

    def _maybe_delay(self):
        if API_DEBUG_DELAY_MS > 0:
            time.sleep(API_DEBUG_DELAY_MS / 1000.0)

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path.rstrip("/")
        query = parse_qs(parsed.query)
        try:
            if path.startswith("/api/"):
                self._maybe_delay()
            if path in ("", "/"):
                self._serve_file(os.path.join(DIST_DIR, "index.html"), "text/html")
            elif path == "/favicon.ico":
                self.send_response(204)
                self.send_header("Content-Length", "0")
                self.end_headers()
            elif path.startswith("/assets/"):
                self._serve_static(path)
            elif path == "/api/overview":
                self.send_json(self._overview())
            elif path == "/api/skills":
                self.send_json(self._skills())
            elif path == "/api/skills/audit":
                self.send_json(self._skills_audit())
            elif path.startswith("/api/skill/"):
                name = path[len("/api/skill/"):]
                self.send_json(self._skill_detail(name))
            elif path == "/api/plugins":
                self.send_json(self._plugins())
            elif path == "/api/settings":
                self.send_json(self._settings())
            elif path == "/api/account":
                self.send_json(self._account())
            elif path == "/api/hooks":
                self.send_json(self._hooks())
            elif path == "/api/mcp":
                self.send_json(self._mcp())
            elif path.startswith("/api/mcp/"):
                name = path[len("/api/mcp/"):]
                self.send_json(self._mcp_detail(name))
            elif path == "/api/agents":
                self.send_json(self._agents())
            elif path.startswith("/api/agent/"):
                name = path[len("/api/agent/"):]
                self.send_json(self._agent_detail(name))
            elif path == "/api/commands":
                self.send_json(self._commands())
            elif path == "/api/memory":
                self.send_json(self._memory())
            elif path.startswith("/api/memory/"):
                slug = path[len("/api/memory/"):]
                self.send_json(self._memory_detail(slug))
            elif path == "/api/stats":
                self.send_json(self._stats())
            elif path == "/api/session-tokens":
                force_refresh = query.get("refresh", ["0"])[0] in {"1", "true", "yes"}
                self.send_json(self._session_tokens(force=force_refresh))
            elif path.startswith("/api/session-messages/"):
                sid = path[len("/api/session-messages/"):]
                self.send_json(self._session_messages(sid))
            else:
                self.send_json({"error": "not found"}, 404)
        except Exception as e:
            self.send_json({"error": str(e)}, 500)

    def do_POST(self):
        path = urlparse(self.path).path.rstrip("/")
        try:
            if path.startswith("/api/"):
                self._maybe_delay()
            length = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(length)) if length else {}
        except Exception:
            self.send_json({"error": "invalid JSON body"}, 400)
            return
        try:
            if path == "/api/skills/toggle":
                self.send_json(self._toggle_skill(body))
            elif path == "/api/plugins/toggle":
                self.send_json(self._toggle_plugin(body))
            elif path == "/api/mcp/toggle":
                self.send_json(self._toggle_mcp(body))
            elif path.startswith("/api/skill/") and path.endswith("/save"):
                name = unquote(path[len("/api/skill/"):-len("/save")])
                self.send_json(self._save_skill(name, body))
            else:
                self.send_json({"error": "not found"}, 404)
        except Exception as e:
            self.send_json({"error": str(e)}, 500)

    def _serve_file(self, fpath, content_type):
        with open(fpath, "rb") as f:
            data = f.read()
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", len(data))
        self.end_headers()
        self.wfile.write(data)

    def _serve_static(self, request_path):
        rel_path = unquote(request_path).lstrip("/")
        fpath = os.path.abspath(os.path.join(DIST_DIR, rel_path))
        if os.path.commonpath([DIST_DIR, fpath]) != DIST_DIR or not os.path.isfile(fpath):
            self.send_json({"error": "not found"}, 404)
            return
        content_type = mimetypes.guess_type(fpath)[0] or "application/octet-stream"
        self._serve_file(fpath, content_type)

    def _overview(self):
        active = get_skill_dirs(SKILLS_DIR)
        disabled = get_skill_dirs(SKILLS_DISABLED_DIR)
        plugins_data = read_json(os.path.join(PLUGINS_DIR, "installed_plugins.json"), {})
        plugins_total = len(plugins_data.get("plugins", {}))
        settings = read_json(os.path.join(CLAUDE_DIR, "settings.json"), {})
        plugins_enabled = sum(1 for v in settings.get("enabledPlugins", {}).values() if v)
        agents = len(glob.glob(os.path.join(AGENTS_DIR, "*.md")))
        commands = len(glob.glob(os.path.join(COMMANDS_DIR, "*.md")))
        mcp_servers_count = len(mcp_servers())
        stats = read_json(os.path.join(CLAUDE_DIR, "stats-cache.json"), {})
        return {
            "active_skills": len(active),
            "disabled_skills": len(disabled),
            "total_skills": len(active) + len(disabled),
            "plugins_total": plugins_total,
            "plugins_enabled": plugins_enabled,
            "agents": agents,
            "commands": commands,
            "mcp_servers": mcp_servers_count,
            "total_sessions": stats.get("totalSessions", 0),
            "total_messages": stats.get("totalMessages", 0),
            "last_updated": datetime.now().isoformat(),
        }

    def _skills(self):
        return get_all_skill_objects()

    def _skills_audit(self):
        skills = get_all_skill_objects()
        usage = skill_usage_map([s["name"] for s in skills])
        rows = []
        summary = {
            "total": len(skills),
            "healthy": 0,
            "warning": 0,
            "critical": 0,
            "high_risk": 0,
            "broken_refs": 0,
            "used": 0,
            "unused_active": 0,
            "disabled_used": 0,
        }
        risk_counts = {"low": 0, "medium": 0, "high": 0, "critical": 0}
        categories = {}
        issue_counts = {}

        for skill in skills:
            content, files = read_skill_detail_for_audit(skill)
            file_set = set(files)
            references = sorted(set(REFERENCE_RE.findall(content or "")))
            broken_refs = [ref for ref in references if ref not in file_set]
            script_files = [f for f in files if f.startswith("scripts/")]
            empty_files = []
            for rel in files:
                try:
                    if os.path.getsize(os.path.join(skill["path"], rel)) == 0:
                        empty_files.append(rel)
                except Exception:
                    pass
            risk, risk_reasons = risk_for_skill(skill["name"], content, skill.get("allowed_tools"))
            use = usage.get(skill["name"], {})
            score, health, issues = health_for_skill(skill, content, files, broken_refs, risk, use)
            category = skill_category(skill["name"])
            recommendation = "Keep active"
            if risk in ("high", "critical") and use.get("usage_count", 0) > 0:
                recommendation = "Review risk"
            elif skill["status"] == "active" and use.get("usage_count", 0) == 0:
                recommendation = "Disable candidate"
            elif skill["status"] == "disabled" and use.get("usage_count", 0) > 0:
                recommendation = "Promote candidate"
            elif health != "healthy":
                recommendation = "Fix metadata"

            row = {
                "name": skill["name"],
                "status": skill["status"],
                "category": category,
                "description": skill.get("description", ""),
                "health": health,
                "score": score,
                "risk": risk,
                "risk_reasons": risk_reasons,
                "issues": issues,
                "usage_count": use.get("usage_count", 0),
                "last_used": use.get("last_used", ""),
                "first_used": use.get("first_used", ""),
                "usage_sources": use.get("sources", []),
                "recommendation": recommendation,
                "has_frontmatter": content.lstrip().startswith("---"),
                "has_description": bool(skill.get("description")),
                "has_tags": bool(skill.get("tags")),
                "has_scripts": skill.get("has_scripts", False),
                "has_references": skill.get("has_references", False),
                "has_agents": skill.get("has_agents", False),
                "script_count": len(script_files),
                "file_count": len(files),
                "references": references[:20],
                "broken_refs": broken_refs[:20],
                "empty_files": empty_files[:20],
                "mtime": datetime.fromtimestamp(os.path.getmtime(skill["path"])).isoformat() if os.path.exists(skill["path"]) else "",
                "path": skill["path"],
            }
            rows.append(row)

            summary[health] += 1
            risk_counts[risk] += 1
            categories[category] = categories.get(category, 0) + 1
            if risk in ("high", "critical"):
                summary["high_risk"] += 1
            if broken_refs:
                summary["broken_refs"] += 1
            if use.get("usage_count", 0) > 0:
                summary["used"] += 1
            if skill["status"] == "active" and use.get("usage_count", 0) == 0:
                summary["unused_active"] += 1
            if skill["status"] == "disabled" and use.get("usage_count", 0) > 0:
                summary["disabled_used"] += 1
            for issue in issues:
                issue_counts[issue] = issue_counts.get(issue, 0) + 1

        rows.sort(key=lambda r: ({"critical": 0, "warning": 1, "healthy": 2}.get(r["health"], 3), -r["usage_count"], r["name"]))
        return {
            "summary": summary,
            "risk_counts": risk_counts,
            "categories": dict(sorted(categories.items(), key=lambda item: item[1], reverse=True)[:16]),
            "issue_counts": dict(sorted(issue_counts.items(), key=lambda item: item[1], reverse=True)),
            "duplicates": duplicate_candidates(skills),
            "top_used": sorted(rows, key=lambda r: r["usage_count"], reverse=True)[:12],
            "rows": rows,
            "generated_at": datetime.now().isoformat(),
            "usage_source": "history.jsonl",
        }

    def _skill_detail(self, name):
        for status, base in [("active", SKILLS_DIR), ("disabled", SKILLS_DISABLED_DIR)]:
            path = os.path.join(base, name)
            if os.path.isdir(path):
                skill_md = os.path.join(path, "SKILL.md")
                content = ""
                if os.path.exists(skill_md):
                    with open(skill_md, errors="replace") as f:
                        content = f.read()
                files = []
                for root, dirs, fnames in os.walk(path):
                    dirs[:] = sorted(d for d in dirs if not d.startswith("."))
                    for fn in sorted(fnames):
                        rel = os.path.relpath(os.path.join(root, fn), path)
                        files.append(rel)
                return {"name": name, "status": status, "content": content, "files": files}
        return {"error": f"skill '{name}' not found"}

    def _save_skill(self, name, body):
        content = body.get("content", "")
        for base in [SKILLS_DIR, SKILLS_DISABLED_DIR]:
            path = os.path.join(base, name)
            if os.path.isdir(path):
                skill_md = os.path.join(path, "SKILL.md")
                with open(skill_md, "w") as f:
                    f.write(content)
                return {"success": True}
        return {"success": False, "error": f"skill '{name}' not found"}

    def _toggle_skill(self, body):
        name = body.get("name", "")
        action = body.get("action", "")
        if action == "disable":
            src = os.path.join(SKILLS_DIR, name)
            dst = os.path.join(SKILLS_DISABLED_DIR, name)
            if not os.path.isdir(src):
                return {"success": False, "error": f"skill '{name}' not found or already disabled"}
            os.makedirs(SKILLS_DISABLED_DIR, exist_ok=True)
            shutil.move(src, dst)
            return {"success": True, "message": f"'{name}' disabled"}
        elif action == "enable":
            src = os.path.join(SKILLS_DISABLED_DIR, name)
            dst = os.path.join(SKILLS_DIR, name)
            if not os.path.isdir(src):
                return {"success": False, "error": f"skill '{name}' not found in disabled"}
            shutil.move(src, dst)
            return {"success": True, "message": f"'{name}' enabled"}
        return {"success": False, "error": "action must be 'enable' or 'disable'"}

    def _plugins(self):
        installed = read_json(os.path.join(PLUGINS_DIR, "installed_plugins.json"), {})
        blocklist_data = read_json(os.path.join(PLUGINS_DIR, "blocklist.json"), {})
        blocklisted = {p["plugin"] for p in blocklist_data.get("plugins", [])}
        settings = read_json(os.path.join(CLAUDE_DIR, "settings.json"), {})
        enabled_map = settings.get("enabledPlugins", {})
        result = []
        for plugin_key, entries in installed.get("plugins", {}).items():
            user_entry = next((e for e in entries if e.get("scope") == "user"), entries[0] if entries else {})
            name, _, marketplace = plugin_key.partition("@")

            project_paths = [e.get("projectPath") for e in entries if e.get("scope") == "project" and e.get("projectPath")]

            plugin_data = {
                "plugin": plugin_key,
                "name": name,
                "marketplace": marketplace,
                "enabled": enabled_map.get(plugin_key, True),
                "blocklisted": plugin_key in blocklisted,
                "scope": user_entry.get("scope", "unknown"),
                "version": user_entry.get("version", ""),
                "installed_at": user_entry.get("installedAt", ""),
                "last_updated": user_entry.get("lastUpdated", ""),
                "install_path": user_entry.get("installPath", ""),
                "git_commit_sha": user_entry.get("gitCommitSha", ""),
                "project_path": user_entry.get("projectPath", ""),
                "project_paths": project_paths,
            }

            install_path = user_entry.get("installPath", "")
            if install_path:
                metadata_path = os.path.join(install_path, ".claude-plugin", "plugin.json")
                metadata = read_json(metadata_path, {})
                if metadata:
                    plugin_data.update({
                        "description": metadata.get("description", ""),
                        "author": metadata.get("author", {}),
                        "repository": metadata.get("repository", ""),
                        "homepage": metadata.get("homepage", ""),
                        "license": metadata.get("license", ""),
                        "keywords": metadata.get("keywords", []),
                    })

            result.append(plugin_data)
        return result

    def _toggle_plugin(self, body):
        plugin = body.get("plugin", "")
        action = body.get("action", "")
        settings_path = os.path.join(CLAUDE_DIR, "settings.json")
        settings = read_json(settings_path, {})
        if "enabledPlugins" not in settings:
            settings["enabledPlugins"] = {}
        settings["enabledPlugins"][plugin] = (action == "enable")
        write_json(settings_path, settings)
        return {"success": True, "message": f"'{plugin}' {'enabled' if action == 'enable' else 'disabled'}"}

    def _settings(self):
        global_path = os.path.join(CLAUDE_DIR, "settings.json")
        local_path = os.path.join(CLAUDE_DIR, "settings.local.json")
        hooks_path = os.path.join(CLAUDE_DIR, "hooks.json")
        dashboard_sources = {
            "config": [global_path, local_path, hooks_path],
            "mcp": [CLAUDE_JSON, os.path.join(CLAUDE_DIR, ".mcp.json"), os.path.join(BASE_DIR, ".claude.json")],
            "skills": [SKILLS_DIR, SKILLS_DISABLED_DIR, os.path.join(CLAUDE_DIR, "history.jsonl")],
            "plugins": [
                os.path.join(PLUGINS_DIR, "installed_plugins.json"),
                os.path.join(PLUGINS_DIR, "blocklist.json"),
                global_path,
            ],
            "agents": [os.path.join(AGENTS_DIR, "*.md")],
            "commands": [os.path.join(COMMANDS_DIR, "*.md")],
            "stats": [os.path.join(CLAUDE_DIR, "stats-cache.json")],
            "tokens": [
                os.path.join(CLAUDE_DIR, "session-tokens-cache.json"),
                os.path.join(CLAUDE_DIR, "projects", "*", "*.jsonl"),
            ],
            "memory": [os.path.join(PROJECTS_DIR, "*", "memory", "MEMORY.md")],
        }
        g = read_json(global_path, {})
        l = read_json(local_path, {})
        skip = {"permissions", "statusLine", "enabledPlugins", "extraKnownMarketplaces"}
        feature_flags = {k: v for k, v in g.items() if k not in skip}
        return {
            "global": {
                "permissions_allow": g.get("permissions", {}).get("allow", []),
                "default_mode": g.get("permissions", {}).get("defaultMode", "auto"),
                "enabled_plugins": g.get("enabledPlugins", {}),
                "feature_flags": feature_flags,
            },
            "local": {
                "permissions_allow": l.get("permissions", {}).get("allow", []),
            },
            "paths": {
                "global_settings": global_path,
                "local_settings": local_path,
                "hooks": hooks_path,
                "dashboard_sources": dashboard_sources,
            },
        }

    def _account(self):
        data = read_json(CLAUDE_JSON, {})
        account = data.get("oauthAccount", {})
        if not isinstance(account, dict):
            account = {}
        return {
            "logged_in": bool(account),
            "source_path": CLAUDE_JSON,
            "user_id": data.get("userID", ""),
            "anonymous_id": data.get("anonymousId", ""),
            "account": account,
            "generated_at": datetime.now().isoformat(),
        }

    def _hooks(self):
        return read_json(os.path.join(CLAUDE_DIR, "hooks.json"), {})

    def _mcp(self):
        current_project_path = BASE_DIR
        active_projects = active_mcp_projects()
        masked = {}
        for name, cfg in mcp_servers().items():
            server_type = cfg.get("type") or ("http" if cfg.get("url") else "stdio")
            scope_flags = mcp_scope_flags(cfg.get("_sources", []))
            defined_in = [
                {
                    "key": source,
                    "label": mcp_source_label(source),
                    "path": mcp_source_path(source),
                }
                for source in cfg.get("_sources", [])
            ]
            active_in = active_projects.get(name, [])
            masked[name] = {
                "name": name,
                "type": server_type,
                "command": cfg.get("command", ""),
                "url": mask_tokens(cfg.get("url", "")),
                "defined_in": defined_in,
                "active_in": active_in,
                "active_in_current_project": current_project_path in active_in,
                "user_defined": scope_flags["user_defined"],
                "project_defined": scope_flags["project_defined"],
                "defined_count": len(defined_in),
                "active_count": len(active_in),
            }
        return {"servers": masked}

    def _mcp_detail(self, name):
        current_project_path = BASE_DIR
        servers = mcp_servers()
        cfg = servers.get(name)
        if not cfg:
            return {"error": f"mcp '{name}' not found"}
        server_type = cfg.get("type") or ("http" if cfg.get("url") else "stdio")
        scope_flags = mcp_scope_flags(cfg.get("_sources", []))
        active_in = active_mcp_projects().get(name, [])
        defined_in = [
            {
                "key": source,
                "label": mcp_source_label(source),
                "path": mcp_source_path(source),
            }
            for source in cfg.get("_sources", [])
        ]
        return {
            "name": name,
            "type": server_type,
            "command": cfg.get("command", ""),
            "url": mask_tokens(cfg.get("url", "")),
            "args": mask_tokens(cfg.get("args", [])),
            "env": {k: "***" for k in cfg.get("env", {})},
            "defined_in": defined_in,
            "active_in": active_in,
            "active_in_current_project": current_project_path in active_in,
            "user_defined": scope_flags["user_defined"],
            "project_defined": scope_flags["project_defined"],
            "current_project_path": current_project_path,
        }

    def _toggle_mcp(self, body):
        name = body.get("name", "")
        project_path = body.get("project_path", "")
        action = body.get("action", "")
        if not name or not project_path or action not in {"enable", "disable"}:
            return {"error": "name, project_path, and valid action are required"}

        data = read_json(CLAUDE_JSON, {})
        projects = data.setdefault("projects", {})
        project_cfg = projects.setdefault(project_path, {})
        project_servers = project_cfg.setdefault("mcpServers", {})
        if not isinstance(project_servers, dict):
            project_servers = {}
            project_cfg["mcpServers"] = project_servers

        if action == "enable":
            merged = mcp_servers().get(name)
            if not merged:
                return {"error": f"mcp '{name}' not found"}
            cfg = {k: v for k, v in merged.items() if k != "_sources"}
            project_servers[name] = cfg
        else:
            if name not in project_servers:
                return {"error": f"mcp '{name}' is not active in '{project_path}'"}
            project_servers.pop(name, None)

        write_json(CLAUDE_JSON, data)
        return {
            "success": True,
            "message": f"'{name}' {'enabled' if action == 'enable' else 'disabled'} for '{project_path}'",
        }

    def _agents(self):
        result = []
        for fpath in sorted(glob.glob(os.path.join(AGENTS_DIR, "*.md"))):
            name = os.path.splitext(os.path.basename(fpath))[0]
            size_kb = round(os.path.getsize(fpath) / 1024, 1)
            with open(fpath, errors="replace") as f:
                preview = f.read(300)
            result.append({"name": name, "filename": os.path.basename(fpath), "size_kb": size_kb, "preview": preview})
        return result

    def _agent_detail(self, name):
        fpath = os.path.join(AGENTS_DIR, f"{name}.md")
        if not os.path.exists(fpath):
            return {"error": f"agent '{name}' not found"}
        with open(fpath, errors="replace") as f:
            content = f.read()
        return {"name": name, "content": content}

    def _commands(self):
        result = []
        for fpath in sorted(glob.glob(os.path.join(COMMANDS_DIR, "*.md"))):
            name = os.path.splitext(os.path.basename(fpath))[0]
            with open(fpath, errors="replace") as f:
                content = f.read()
            result.append({"name": name, "filename": os.path.basename(fpath), "content": content})
        return result

    def _memory(self):
        global_settings = read_json(os.path.join(CLAUDE_DIR, "settings.json"), {})
        local_settings = read_json(os.path.join(CLAUDE_DIR, "settings.local.json"), {})
        disabled_by_env = os.environ.get("CLAUDE_CODE_DISABLE_AUTO_MEMORY") == "1"
        enabled_setting = local_settings.get("autoMemoryEnabled", global_settings.get("autoMemoryEnabled", True))
        configured_dir = local_settings.get("autoMemoryDirectory") or global_settings.get("autoMemoryDirectory") or ""
        projects = []
        summary = {
            "projects": 0,
            "with_index": 0,
            "empty_index": 0,
            "over_startup_limit": 0,
            "topic_files": 0,
            "total_bytes": 0,
        }

        for project_dir in sorted(glob.glob(os.path.join(PROJECTS_DIR, "*"))):
            if not os.path.isdir(project_dir):
                continue
            memory_dir = os.path.join(project_dir, "memory")
            if not os.path.isdir(memory_dir):
                continue

            slug = os.path.basename(project_dir)
            index_path = os.path.join(memory_dir, "MEMORY.md")
            files = [
                file_info(fpath)
                for fpath in sorted(glob.glob(os.path.join(memory_dir, "*.md")))
                if os.path.isfile(fpath)
            ]
            index = next((item for item in files if item["name"] == "MEMORY.md"), None)
            topic_files = [item for item in files if item["name"] != "MEMORY.md"]
            index_content = safe_read_text(index_path, 200000) if os.path.exists(index_path) else ""
            startup = startup_memory_size(index_content)
            over_limit = bool(index and (index["lines"] > 200 or index["size_bytes"] > 25 * 1024))
            secret_hits = []
            for item in files:
                content = safe_read_text(item["path"], 50000)
                if SENSITIVE_TEXT_RE.search(content) or any(prefix in content for prefix in TOKEN_PREFIXES):
                    secret_hits.append(item["name"])

            latest = max([item["modified"] for item in files if item["modified"]] or [""])
            total_bytes = sum(item["size_bytes"] for item in files)
            row = {
                "slug": slug,
                "project_path": project_path_from_slug(slug),
                "memory_dir": memory_dir,
                "has_index": bool(index),
                "index": index,
                "topic_files": topic_files,
                "topic_count": len(topic_files),
                "file_count": len(files),
                "total_bytes": total_bytes,
                "latest_modified": latest,
                "startup_lines": startup["startup_lines"],
                "startup_bytes": startup["startup_bytes"],
                "over_startup_limit": over_limit,
                "secret_hits": secret_hits,
                "status": "missing-index" if not index else "empty" if index["size_bytes"] == 0 else "large" if over_limit else "ready",
            }
            projects.append(row)

            summary["projects"] += 1
            summary["with_index"] += 1 if index else 0
            summary["empty_index"] += 1 if index and index["size_bytes"] == 0 else 0
            summary["over_startup_limit"] += 1 if over_limit else 0
            summary["topic_files"] += len(topic_files)
            summary["total_bytes"] += total_bytes

        projects.sort(key=lambda item: (item["status"] == "empty", item["latest_modified"]), reverse=True)
        current_slug = project_slug_for_path(BASE_DIR)
        return {
            "enabled": bool(enabled_setting) and not disabled_by_env,
            "disabled_by_env": disabled_by_env,
            "configured_directory": configured_dir,
            "default_directory": PROJECTS_DIR,
            "current_project_slug": current_slug,
            "current_project_path": BASE_DIR,
            "current_project_memory_dir": os.path.join(PROJECTS_DIR, current_slug, "memory"),
            "summary": summary,
            "projects": projects,
            "generated_at": datetime.now().isoformat(),
            "startup_limit": {"lines": 200, "bytes": 25 * 1024},
        }

    def _memory_detail(self, slug):
        safe_slug = os.path.basename(slug)
        memory_dir = os.path.join(PROJECTS_DIR, safe_slug, "memory")
        if not os.path.isdir(memory_dir):
            return {"error": f"memory '{safe_slug}' not found"}
        files = []
        for fpath in sorted(glob.glob(os.path.join(memory_dir, "*.md"))):
            if not os.path.isfile(fpath):
                continue
            info = file_info(fpath)
            info["content"] = mask_sensitive_text(safe_read_text(fpath, 120000))
            files.append(info)
        index = next((item for item in files if item["name"] == "MEMORY.md"), None)
        return {
            "slug": safe_slug,
            "project_path": project_path_from_slug(safe_slug),
            "memory_dir": memory_dir,
            "index": index,
            "files": files,
            "startup_limit": {"lines": 200, "bytes": 25 * 1024},
        }

    def _stats(self):
        data = read_json(os.path.join(CLAUDE_DIR, "stats-cache.json"), {})
        daily = data.get("dailyActivity", [])
        hour_raw = data.get("hourCounts", {})
        if isinstance(hour_raw, dict):
            hour_counts = [{"hour": i, "count": hour_raw.get(str(i), hour_raw.get(i, 0))} for i in range(24)]
        else:
            hour_counts = hour_raw
        return {
            "total_sessions": data.get("totalSessions", 0),
            "total_messages": data.get("totalMessages", 0),
            "last_computed_date": data.get("lastComputedDate", ""),
            "daily_activity": daily[-30:],
            "daily_model_tokens": data.get("dailyModelTokens", [])[-60:],
            "hour_counts": hour_counts,
            "model_usage": data.get("modelUsage", {}),
        }

    def _session_tokens(self, force=False):
        import time
        from datetime import datetime, timezone, timedelta

        cache_path = os.path.join(CLAUDE_DIR, "session-tokens-cache.json")
        cache = read_json(cache_path, {})
        # Return cached if scanned within last 5 minutes and it already has the current shape
        if (
            not force
            and cache.get("schemaVersion") == 4
            and cache.get("lastScanned")
            and time.time() - cache["lastScanned"] < 300
            and isinstance(cache.get("sessions"), list)
            and all(
                isinstance(item, dict) and item.get("lastTurnTimestamp")
                for item in cache.get("sessions", [])
            )
        ):
            return cache.get("sessions", [])

        projects_dir = os.path.join(CLAUDE_DIR, "projects")
        cutoff = datetime.now(timezone.utc) - timedelta(days=30)
        sessions = {}  # sessionId -> aggregated data

        for jsonl_path in glob.glob(os.path.join(projects_dir, "*", "*.jsonl")):
            project = os.path.basename(os.path.dirname(jsonl_path))
            try:
                with open(jsonl_path, "r", encoding="utf-8", errors="ignore") as f:
                    for line in f:
                        line = line.strip()
                        if not line:
                            continue
                        try:
                            entry = json.loads(line)
                        except Exception:
                            continue
                        if entry.get("type") != "assistant":
                            continue
                        ts_raw = entry.get("timestamp", "")
                        try:
                            ts = datetime.fromisoformat(ts_raw.replace("Z", "+00:00"))
                        except Exception:
                            continue
                        if ts < cutoff:
                            continue
                        sid = entry.get("sessionId", "")
                        if not sid:
                            continue
                        msg = entry.get("message", {})
                        usage = msg.get("usage", {}) if isinstance(msg, dict) else {}
                        model = msg.get("model", "") if isinstance(msg, dict) else ""
                        if sid not in sessions:
                            sessions[sid] = {
                                "sessionId": sid,
                                "project": project,
                                "date": ts.date().isoformat(),
                                "latestTimestamp": ts.isoformat(),
                                "lastTurnTimestamp": ts.isoformat(),
                                "model": model,
                                "messageCount": 0,
                                "inputTokens": 0,
                                "outputTokens": 0,
                                "cacheReadTokens": 0,
                                "cacheCreationTokens": 0,
                            }
                        s = sessions[sid]
                        s["messageCount"] += 1
                        s["inputTokens"] += int(usage.get("input_tokens") or 0)
                        s["outputTokens"] += int(usage.get("output_tokens") or 0)
                        s["cacheReadTokens"] += int(usage.get("cache_read_input_tokens") or 0)
                        s["cacheCreationTokens"] += int(usage.get("cache_creation_input_tokens") or 0)
                        if model and not s["model"]:
                            s["model"] = model
                        if ts.isoformat() > s["lastTurnTimestamp"]:
                            s["latestTimestamp"] = ts.isoformat()
                            s["lastTurnTimestamp"] = ts.isoformat()
                            s["date"] = ts.date().isoformat()
            except Exception:
                continue

        result = sorted(sessions.values(), key=lambda x: x.get("lastTurnTimestamp") or x.get("latestTimestamp", ""), reverse=True)
        try:
            with open(cache_path, "w") as f:
                json.dump({"schemaVersion": 4, "lastScanned": time.time(), "sessions": result}, f)
        except Exception:
            pass
        return result

    def _session_messages(self, session_id):
        def find_session_file():
            cache = read_json(os.path.join(CLAUDE_DIR, "session-tokens-cache.json"), {})
            sessions = cache.get("sessions", [])
            session_meta = next((s for s in sessions if s.get("sessionId") == session_id), None)
            if session_meta:
                project = session_meta.get("project", "")
                jsonl_path = os.path.join(CLAUDE_DIR, "projects", project, f"{session_id}.jsonl")
                if os.path.exists(jsonl_path):
                    return session_meta, jsonl_path

            # Cache metadata can lag behind the filesystem, so fall back to a direct scan.
            for jsonl_path in glob.glob(os.path.join(CLAUDE_DIR, "projects", "*", "*.jsonl")):
                if os.path.basename(jsonl_path) != f"{session_id}.jsonl":
                    continue
                project = os.path.basename(os.path.dirname(jsonl_path))
                if session_meta is None:
                    session_meta = {
                        "sessionId": session_id,
                        "project": project,
                    }
                else:
                    session_meta = dict(session_meta)
                    session_meta["project"] = project
                return session_meta, jsonl_path

            return None, None

        session_meta, jsonl_path = find_session_file()
        if not session_meta:
            return {"error": f"session not found: {session_id}"}
        if not jsonl_path:
            return {"error": f"file not found for session: {session_id}"}

        turns = []
        pending_user_text = None
        turn_num = 0

        try:
            with open(jsonl_path, "r", encoding="utf-8", errors="ignore") as f:
                for line in f:
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        entry = json.loads(line)
                    except Exception:
                        continue

                    etype = entry.get("type")
                    if etype == "user":
                        content = entry.get("message", {}).get("content", "")
                        if isinstance(content, list):
                            text = " ".join(c.get("text", "") for c in content if c.get("type") == "text")
                        else:
                            text = str(content)
                        # Strip system/skill injection noise (long boilerplate)
                        text = text.strip()[:4000]
                        pending_user_text = text

                    elif etype == "assistant":
                        msg = entry.get("message", {})
                        usage = msg.get("usage", {}) if isinstance(msg, dict) else {}
                        inp = int(usage.get("input_tokens") or 0)
                        out = int(usage.get("output_tokens") or 0)
                        cr = int(usage.get("cache_read_input_tokens") or 0)
                        cc = int(usage.get("cache_creation_input_tokens") or 0)
                        # Only record turns that have actual output
                        if out == 0 and inp == 0:
                            continue
                        content = msg.get("content", [])
                        if isinstance(content, list):
                            text = " ".join(c.get("text", "") for c in content if c.get("type") == "text")
                        else:
                            text = ""
                        text = text.strip()[:4000]
                        turn_num += 1
                        turns.append({
                            "turn": turn_num,
                            "timestamp": entry.get("timestamp", ""),
                            "model": msg.get("model", ""),
                            "userText": pending_user_text or "",
                            "assistantText": text,
                            "inputTokens": inp,
                            "outputTokens": out,
                            "cacheReadTokens": cr,
                            "cacheCreationTokens": cc,
                            "total": inp + out + cr + cc,
                        })
                        pending_user_text = None
        except Exception as e:
            return {"error": str(e)}

        return {"session": session_meta, "turns": turns}


if __name__ == "__main__":
    print("Claude Monitor → http://localhost:7777")
    server = ThreadingHTTPServer(("", 7777), Handler)
    server.serve_forever()
