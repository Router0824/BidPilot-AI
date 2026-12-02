<template>
  <router-view />
  <ApiActivity />
</template>

<script setup>
import ApiActivity from './components/ApiActivity.vue'
</script>

<style>
:root {
  --ink: #172933;
  --ink-soft: #475961;
  --muted: #586970;
  --brand: #0d6159;
  --brand-hover: #104c48;
  --brand-soft: #e2f1eb;
  --brand-ink: #102f3a;
  --workspace: #f5f8f7;
  --paper: #ffffff;
  --paper-solid: #ffffff;
  --paper-2: #f7f8fa;
  --field: #ffffff;
  --line: #d9e3e1;
  --line-strong: #9faead;
  --navy: #111827;
  --navy-2: #1f2937;
  --cyan: var(--brand);
  --mint: #16a34a;
  --amber: #b45309;
  --red: #dc2626;
  --sidebar: rgba(255,255,255,.74);
  --shadow-soft: 0 1px 2px rgba(16, 47, 58, .05);
  --shadow-lift: 0 3px 12px rgba(16, 47, 58, .09);
  --shadow-pop: 0 6px 18px rgba(16, 47, 58, .10);
  --radius: 8px;
  --font-body: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Microsoft YaHei", sans-serif;
  --font-title: -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Microsoft YaHei", sans-serif;
  --font-mono: "SFMono-Regular", "Menlo", "Consolas", monospace;
}
* { margin: 0; padding: 0; box-sizing: border-box; }
html { background: var(--workspace); }
body {
  min-width: 320px;
  font-family: var(--font-body);
  background: var(--workspace);
  color: var(--ink);
  text-rendering: optimizeLegibility;
  -webkit-font-smoothing: antialiased;
}
#app { min-height: 100vh; }
h1, h2, h3, h4 {
  font-family: var(--font-title);
  letter-spacing: 0;
  color: var(--ink);
  font-weight: 750;
}
::selection { background: var(--brand-soft); }
a { color: var(--brand); }
input, select, textarea, button { font: inherit; letter-spacing: 0; }
input, select, textarea {
  background: var(--field) !important;
  color: var(--ink) !important;
  border: 1px solid var(--line) !important;
  border-radius: 8px !important;
}
input:hover, select:hover, textarea:hover { border-color: var(--line-strong) !important; }
input:focus, select:focus, textarea:focus {
  outline: none;
  border-color: var(--cyan) !important;
  box-shadow: 0 0 0 3px rgba(13, 97, 89, .15) !important;
}
.btn-primary {
  background: var(--brand) !important;
  color: #fff !important;
  border: 1px solid transparent !important;
  border-radius: 6px !important;
  box-shadow: none;
  font-weight: 700 !important;
}
.btn-secondary {
  background: var(--paper-solid) !important;
  color: var(--navy) !important;
  border: 1px solid var(--line) !important;
  border-radius: 6px !important;
  font-weight: 700 !important;
}
.btn-sm {
  border-radius: 6px !important;
  font-weight: 700 !important;
}
.section, .status-card, .thinking-list, .facts-table, .table-container, .knowledge-card,
.info-card, .project-card, .modal, .monitor-form, .monitors, .opportunity-table,
.sessions, .chat-panel {
  background: var(--paper) !important;
  border: 1px solid var(--line) !important;
  box-shadow: var(--shadow-soft) !important;
}
.table th, .table-header, .table-head {
  background: rgba(247,248,250,.88) !important;
  color: var(--ink-soft) !important;
  font-weight: 800 !important;
}
.status, .status-badge, .type-tag, .risk-tag, .status-tag, .audit-tag, .badge {
  border-radius: 999px !important;
  font-weight: 800 !important;
}
.empty, .empty-hint, .empty-state, .loading, .no-wf {
  color: var(--muted) !important;
}
button,
.action-card,
.project-card,
.node-item,
.nav-item,
.logo {
  transition: transform 0.16s cubic-bezier(.2,.8,.2,1), box-shadow 0.22s ease, filter 0.18s ease, background-color 0.18s ease, border-color 0.18s ease, color .18s ease;
}
button:not(:disabled):active,
.action-card:active,
.project-card:active,
.node-item:active,
.nav-item:active,
.logo:active {
  transform: translateY(1px) scale(0.99);
  filter: brightness(0.96);
}
button:focus-visible,
a:focus-visible,
input:focus-visible,
select:focus-visible,
textarea:focus-visible,
.node-item:focus-visible,
.project-card:focus-visible {
  outline: 3px solid rgba(13, 97, 89, .28);
  outline-offset: 2px;
}
button:disabled { cursor: not-allowed; }
button:not(:disabled):hover,
.action-card:hover,
.project-card:hover,
.node-item:hover {
  box-shadow: var(--shadow-lift);
}
</style>
