#!/usr/bin/env node
// opchain plugin — one reading of the hook stdin for every runtime that loads
// this plugin.
//
// Claude Code writes the hook envelope in snake_case (`tool_name`, `tool_input`,
// `session_id`, `transcript_path`, `hook_event_name: "PreToolUse"`). Grok Build
// reads Claude-format plugins unchanged, but writes its envelope in camelCase
// (`toolName`, `toolInput`, `sessionId`, `transcriptPath`, `hookEventName:
// "pre_tool_use"`, plus a `hook_event_name` alias carrying Claude's PascalCase
// value) and names the tools its own way: a `matcher: "Bash"` fires on
// `run_terminal_command`, and that is the name the envelope carries. Until
// 2.1.2 the commit gate and the router redirect compared `tool_name` with
// "Bash" and returned on anything else, so under Grok Build both hooks ran,
// read a different envelope, and allowed — a silent fail-open.
//
// Sources: xai-org/grok-build, `crates/codegen/xai-grok-pager/docs/user-guide/
// 10-hooks.md` (envelope, aliases) and `crates/codegen/xai-grok-tools/src/
// types/claude_alias.rs` (the Claude → Grok tool-name table). Pinned to the
// 2026-11-30 reading of `main`.
//
// Contract: `readEnvelope()` never throws. A hook that must fail closed checks
// `ok`, then `isShell`, then `command`; a hook that only nudges returns on any
// of them being false.
"use strict";

const fs = require("fs");

// Every Claude Code tool name Grok Build maps, and the Grok names it maps them
// to (claude_alias.rs). A name in this table is a tool we recognise; the two
// shell names are the ones the commit gate reads a command from.
const CLAUDE_TO_GROK = Object.freeze({
  Bash: ["run_terminal_command"],
  PowerShell: [],
  Read: ["read_file", "hashline_read"],
  Write: ["write", "search_replace", "hashline_edit"],
  Edit: ["search_replace", "hashline_edit"],
  MultiEdit: ["search_replace", "hashline_edit"],
  NotebookEdit: ["search_replace", "hashline_edit"],
  Grep: ["grep", "hashline_grep"],
  Glob: ["list_dir"],
  LS: [],
  LSP: ["lsp"],
  WebSearch: ["web_search"],
  WebFetch: ["web_fetch"],
  DeployApp: [],
  TodoWrite: ["todo_write"],
  AskUserQuestion: ["ask_user_question"],
  TaskOutput: ["get_command_or_subagent_output", "get_terminal_command_output"],
  BashOutput: ["get_command_or_subagent_output", "get_terminal_command_output"],
  BashOutputTool: ["get_command_or_subagent_output", "get_terminal_command_output"],
  AgentOutputTool: ["get_command_or_subagent_output", "get_terminal_command_output"],
  TaskStop: ["kill_command_or_subagent", "kill_terminal_command"],
  KillShell: ["kill_command_or_subagent", "kill_terminal_command"],
  KillBash: ["kill_command_or_subagent", "kill_terminal_command"],
  Skill: ["skill"],
  ToolSearch: ["search_tool"],
  Agent: ["spawn_subagent"],
  Task: ["spawn_subagent"],
  EnterPlanMode: ["enter_plan_mode"],
  ExitPlanMode: ["exit_plan_mode"],
  CronCreate: ["scheduler_create"],
  CronDelete: ["scheduler_delete"],
  CronList: ["scheduler_list"],
  ListMcpResourcesTool: ["ListMcpResources"],
});

const SHELL_TOOL_NAMES = Object.freeze(new Set(["Bash", ...CLAUDE_TO_GROK.Bash]));
const CLAUDE_TOOL_NAMES = Object.freeze(new Set(Object.keys(CLAUDE_TO_GROK)));
const GROK_TOOL_NAMES = Object.freeze(new Set(Object.values(CLAUDE_TO_GROK).flat()));
const KNOWN_TOOL_NAMES = Object.freeze(new Set([...CLAUDE_TOOL_NAMES, ...GROK_TOOL_NAMES]));

// Grok writes these camelCase keys on every event; Claude Code writes none of them.
const GROK_ONLY_KEYS = ["toolName", "toolInput", "sessionId", "transcriptPath", "workspaceRoot", "permissionMode", "hookEventName", "promptId", "stopHookActive"];
const CLAUDE_ONLY_KEYS = ["tool_name", "tool_input", "session_id", "transcript_path", "permission_mode", "stop_hook_active"];

function isShellTool(name) {
  return typeof name === "string" && SHELL_TOOL_NAMES.has(name);
}

function isKnownTool(name) {
  return typeof name === "string" && KNOWN_TOOL_NAMES.has(name);
}

// The first defined value among the given keys; `undefined` when none is set.
function pick(obj, keys) {
  for (const key of keys) {
    if (obj[key] !== undefined && obj[key] !== null) return obj[key];
  }
  return undefined;
}

function toPascalEvent(value) {
  if (typeof value !== "string" || !value) return null;
  if (!value.includes("_")) return value[0].toUpperCase() + value.slice(1);
  return value
    .split("_")
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join("");
}

/**
 * Which runtime wrote this envelope.
 *   grok    — any camelCase common key, or a Grok tool name
 *   claude  — snake_case keys only, with no Grok marker
 *   unknown — nothing identifies it (an empty object, a foreign shape)
 */
function detectRuntime(input, toolName) {
  const hasGrokKey = GROK_ONLY_KEYS.some((key) => input[key] !== undefined);
  const grokTool = typeof toolName === "string" && GROK_TOOL_NAMES.has(toolName) && !CLAUDE_TOOL_NAMES.has(toolName);
  if (hasGrokKey || grokTool) return "grok";
  const hasClaudeKey = CLAUDE_ONLY_KEYS.some((key) => input[key] !== undefined) || input.hook_event_name !== undefined;
  if (hasClaudeKey) return "claude";
  return "unknown";
}

/**
 * Parse one hook envelope. Never throws.
 *
 * @param {string} raw  the hook stdin
 * @returns {{
 *   ok: boolean, error: string|null, runtime: "claude"|"grok"|"unknown",
 *   hookEventName: string|null, toolName: string|null, toolKnown: boolean,
 *   isShell: boolean, toolInput: object|null, command: string|null,
 *   sessionId: string|null, transcriptPath: string|null, cwd: string|null,
 *   permissionMode: string|null, stopHookActive: boolean, input: object|null, raw: string
 * }}
 */
function parseEnvelope(raw) {
  const result = {
    ok: false,
    error: null,
    runtime: "unknown",
    hookEventName: null,
    toolName: null,
    toolKnown: false,
    isShell: false,
    toolInput: null,
    command: null,
    sessionId: null,
    transcriptPath: null,
    cwd: null,
    permissionMode: null,
    stopHookActive: false,
    input: null,
    raw: "",
  };
  const text = typeof raw === "string" ? raw : "";
  result.raw = text;
  if (!text.trim()) {
    result.error = "hook stdin was empty";
    return result;
  }
  let input;
  try {
    input = JSON.parse(text);
  } catch (e) {
    result.error = `hook stdin is not JSON (${e && e.message})`;
    return result;
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    result.error = "hook stdin is not a JSON object";
    return result;
  }
  result.input = input;
  result.ok = true;

  const toolName = pick(input, ["tool_name", "toolName"]);
  result.toolName = typeof toolName === "string" ? toolName : null;
  result.toolKnown = isKnownTool(result.toolName);
  result.isShell = isShellTool(result.toolName);
  result.runtime = detectRuntime(input, result.toolName);
  result.hookEventName = toPascalEvent(pick(input, ["hook_event_name", "hookEventName"]));

  const toolInput = pick(input, ["tool_input", "toolInput"]);
  result.toolInput = toolInput && typeof toolInput === "object" && !Array.isArray(toolInput) ? toolInput : null;
  result.command = result.toolInput && typeof result.toolInput.command === "string" ? result.toolInput.command : null;

  const sessionId = pick(input, ["session_id", "sessionId"]);
  result.sessionId = sessionId === undefined ? null : String(sessionId);
  const transcriptPath = pick(input, ["transcript_path", "transcriptPath"]);
  result.transcriptPath = typeof transcriptPath === "string" && transcriptPath ? transcriptPath : null;
  result.cwd = typeof input.cwd === "string" && input.cwd ? input.cwd : null;
  const permissionMode = pick(input, ["permission_mode", "permissionMode"]);
  result.permissionMode = typeof permissionMode === "string" ? permissionMode : null;
  result.stopHookActive = pick(input, ["stop_hook_active", "stopHookActive"]) === true;
  return result;
}

/** Read fd 0 once and parse it. Never throws; a missing stdin is an empty envelope. */
function readEnvelope() {
  let raw = "";
  try {
    raw = fs.readFileSync(0, "utf8");
  } catch {
    raw = "";
  }
  return parseEnvelope(raw);
}

module.exports = {
  CLAUDE_TO_GROK,
  SHELL_TOOL_NAMES,
  KNOWN_TOOL_NAMES,
  isShellTool,
  isKnownTool,
  detectRuntime,
  parseEnvelope,
  readEnvelope,
};
