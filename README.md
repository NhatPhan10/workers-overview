# workers-overview — Hermes desktop plugin

Orca-style "what is my fleet doing" surface for the Hermes desktop app: every
conversation that still has a running `delegate_task` child or a background
process, with its repo, branch and model, and one click to open that chat.

## Surfaces

| Surface | Where |
|---|---|
| Pane | right column, titled **Workers** |
| Page | route `/workers` |
| Sidebar nav row | **Workers**, below Artifacts |
| Palette | `Ctrl/Cmd+K` → "Workers: mở tổng quan worker" |
| Status bar | `⚙ N` pill while workers are running |

## Data (read-only)

- RPC `subagent.roster` — conversations with live children / background processes.
- RPC `projects.tree` — title, `git_branch`, `git_repo_root`, model, last activity.

Polls every 5 s through the app's own React Query cache. It never writes state
and never touches a chat.

## Install

Hermes Desktop → Settings → Plugins → install from Git:

```
NhatPhan10/workers-overview
```

or copy the folder to `<hermes home>/desktop-plugins/workers-overview/` with
`plugin.js` at its root, then `Ctrl+K` → *Reload desktop plugins*.

Installing from Git may need a full app restart before the row shows up; a
hand-copied folder needs the reload command.

## Reopening the pane after you close it

Closing the pane removes it from the saved layout, and a plugin cannot put its
own pane back (the SDK only registers surfaces). Use the app's own door:

1. `Ctrl/Cmd+K` → **Toggle layout edit mode** (default shortcut `Ctrl+Shift+\`).
2. Hidden panes appear faded in the grid — drag **Workers** back to the right column.
3. Run the command again to leave edit mode; the layout is saved.

The sidebar **Workers** row and `Ctrl+K` → "Workers: mở tổng quan worker" still
open the same content as a full page, no pane needed.

## Limits

- Only conversations with **running** work appear; chats waiting on you stay in
  the sidebar's `needs-input` bucket.
- A plugin can only ADD surfaces — it cannot inject rows into the core Overview.
- `delegate_task` children live in the parent process: when the parent dies the
  row disappears. Durable work needs the kanban board instead.
