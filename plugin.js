/**
 * Workers Overview — một chỗ nhìn thấy mọi worker đang chạy (kiểu Orca).
 *
 * v2: thêm PANE (dock phải) bên cạnh page + nav row + palette + statusbar, vì
 * giao diện mới có thể không render nav row của plugin; pane là surface chắc
 * chắn nhất. Đăng ký có fallback khi ctx.registerMany không có. Bỏ phụ thuộc
 * component nội bộ (SessionStatusDot/Codicon/EmptyState) để plugin không chết
 * nếu bản app đang chạy không export chúng.
 *
 * Cài: copy thư mục này vào <HERMES_HOME>/desktop-plugins/workers-overview/
 *      (Windows: C:\Users\<user>\AppData\Local\hermes\desktop-plugins\)
 *      rồi Ctrl+K → "Reload desktop plugins".
 * Dữ liệu: RPC `subagent.roster` + `projects.tree`. Chỉ ĐỌC.
 */

import { cn, host, PALETTE_AREA, ROUTES_AREA, SIDEBAR_NAV_AREA, useQuery, useValue } from '@hermes/plugin-sdk'
import { jsx, jsxs } from 'react/jsx-runtime'

const ID = 'workers-overview'
const PATH = '/workers'
const POLL_MS = 5000

async function rpc(method, params) {
  try {
    return await host.request(method, params)
  } catch (error) {
    console.warn(`[${ID}] ${method} failed`, error)
    return null
  }
}

/** Ghép roster (worker đang chạy) với metadata hội thoại: 1 dòng / hội thoại. */
async function fetchWorkers(profile) {
  const scope = profile ? { profile } : {}
  const [roster, tree] = await Promise.all([
    rpc('subagent.roster', scope),
    rpc('projects.tree', { preview_limit: 800, ...scope })
  ])

  const info = new Map()
  const remember = (session, projectLabel, repoLabel) => {
    if (!session || !session.id) return
    info.set(session.id, {
      branch: session.git_branch || '',
      lastActive: session.last_active || 0,
      model: session.model || '',
      project: projectLabel || '',
      repo: session.git_repo_root || '',
      repoLabel: repoLabel || '',
      title: session.title || ''
    })
  }

  for (const project of tree?.projects || []) {
    for (const session of project.previewSessions || []) remember(session, project.label, '')
    for (const repo of project.repos || []) {
      for (const group of repo.groups || []) {
        for (const session of group.sessions || []) remember(session, project.label, repo.label)
      }
    }
  }

  const rows = (roster?.sessions || [])
    .map(entry => ({
      id: entry.session_id,
      subs: entry.subagents || 0,
      bg: entry.background || 0,
      ...(info.get(entry.session_id) || {})
    }))
    .sort((a, b) => b.subs + b.bg - (a.subs + a.bg) || (b.lastActive || 0) - (a.lastActive || 0))

  return {
    rows,
    subs: rows.reduce((n, r) => n + r.subs, 0),
    bg: rows.reduce((n, r) => n + r.bg, 0)
  }
}

function useWorkers() {
  const profile = useValue(host.state.profile)
  return useQuery({
    queryFn: () => fetchWorkers(profile),
    queryKey: ['workers-overview', profile],
    refetchInterval: POLL_MS
  })
}

/** Chấm trạng thái tự vẽ (không phụ thuộc component nội bộ của app). */
function Dot() {
  return jsx('span', {
    'aria-hidden': 'true',
    style: {
      background: 'var(--ui-accent)',
      borderRadius: '9999px',
      display: 'inline-block',
      flexShrink: 0,
      height: '6px',
      width: '6px'
    }
  })
}

function Chip({ children }) {
  return jsx('span', {
    className: 'shrink-0 rounded px-1.5 py-0.5 text-[0.6875rem] text-(--ui-text-tertiary)',
    style: { border: '1px solid var(--ui-stroke-secondary)' },
    children
  })
}

function WorkerRow({ row }) {
  const where = [row.repoLabel || row.project, row.branch, row.model].filter(Boolean).join(' · ')

  return jsxs('button', {
    className: cn('flex w-full items-center gap-2 rounded px-2 py-1.5 text-left', 'hover:bg-(--chrome-action-hover)'),
    onClick: () => host.openSession(row.id),
    type: 'button',
    children: [
      jsx(Dot, {}),
      jsxs('span', {
        className: 'flex min-w-0 flex-1 flex-col',
        children: [
          jsx('span', { className: 'truncate text-sm', children: row.title || row.id }),
          where
            ? jsx('span', { className: 'truncate text-[0.6875rem] text-(--ui-text-tertiary)', children: where })
            : null
        ]
      }),
      row.subs > 0 ? jsx(Chip, { children: `${row.subs} sub` }) : null,
      row.bg > 0 ? jsx(Chip, { children: `${row.bg} bg` }) : null
    ]
  })
}

function WorkersView({ compact }) {
  const { data, error } = useWorkers()

  if (error) {
    return jsx('div', {
      className: 'p-3 text-xs text-(--ui-text-tertiary)',
      children: `Lỗi đọc worker: ${error.message || error}`
    })
  }

  const rows = data?.rows || []
  const summary = `${data?.subs ?? 0} subagent · ${data?.bg ?? 0} background`

  const header = jsxs('div', {
    className: cn('flex flex-col gap-0.5 border-b px-3 py-2', compact && 'pb-1.5'),
    style: { borderColor: 'var(--ui-stroke-secondary)' },
    children: [
      jsx('span', { className: 'text-sm font-medium', children: 'Workers' }),
      jsx('span', { className: 'text-[0.6875rem] text-(--ui-text-tertiary)', children: summary })
    ]
  })

  const body = rows.length === 0
    ? jsx('div', {
        className: 'p-3 text-xs text-(--ui-text-tertiary)',
        children: 'Không có subagent/background nào đang chạy.'
      })
    : jsx('div', {
        className: 'flex flex-col gap-0.5 p-2',
        children: rows.map(row => jsx(WorkerRow, { row }, row.id))
      })

  return jsxs('div', {
    className: 'flex h-full min-h-0 flex-col',
    children: [header, jsx('div', { className: 'min-h-0 flex-1 overflow-auto', children: body })]
  })
}

/** Pill statusbar: số worker đang chạy, bấm để mở trang. */
function WorkersCount() {
  const { data } = useWorkers()
  const total = (data?.subs ?? 0) + (data?.bg ?? 0)
  if (!total) return null

  return jsx('button', {
    className: cn(
      'inline-flex h-full items-center gap-1 px-1.5 text-[0.6875rem]',
      'text-(--ui-text-tertiary) hover:bg-(--chrome-action-hover) hover:text-foreground'
    ),
    onClick: () => host.navigate(PATH),
    title: 'Workers đang chạy',
    type: 'button',
    children: ['⚙ ', String(total)]
  })
}

export default {
  id: ID,
  name: 'Workers Overview',
  register(ctx) {
    const add = contribution =>
      typeof ctx.registerMany === 'function' ? ctx.registerMany([contribution]) : ctx.register(contribution)

    console.info(`[${ID}] registering`)

    // 1) PANE — surface chắc chắn nhất (giao diện mới vẫn render pane).
    add({
      id: 'pane',
      area: 'panes',
      title: 'Workers',
      data: { placement: 'right', width: '300px' },
      render: () => jsx(WorkersView, { compact: true })
    })

    // 2) Trang đầy đủ ở /workers.
    add({
      id: 'page',
      area: ROUTES_AREA,
      data: { path: PATH },
      render: () => jsx(WorkersView, { compact: false })
    })

    // 3) Nav row trong sidebar.
    add({
      id: 'nav',
      area: SIDEBAR_NAV_AREA,
      order: 55,
      data: { codicon: 'server-process', label: 'Workers', path: PATH }
    })

    // 4) Lệnh trong command palette.
    add({
      id: 'open',
      area: PALETTE_AREA,
      data: { id: 'workers.open', label: 'Workers: mở tổng quan worker', run: () => host.navigate(PATH) }
    })

    // 5) Pill statusbar.
    add({
      id: 'count',
      area: 'statusBar.right',
      order: 85,
      render: () => jsx(WorkersCount, {})
    })
  }
}
