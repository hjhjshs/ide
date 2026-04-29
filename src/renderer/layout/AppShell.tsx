import { FileExplorer } from '../features/explorer/FileExplorer';
import { CodeEditor } from '../features/editor/CodeEditor';
import { ChatPanel } from '../features/chat/ChatPanel';

/**
 * 简洁的三栏 IDE 布局
 * 去除了冗余装饰，保持清爽的现代感
 */
export function AppShell() {
  return (
    <div
      className="flex h-full min-h-0 overflow-hidden scrollbar-hide"
      style={{ background: 'var(--color-cream)' }}
    >
      {/* 左栏：资源管理器 */}
      <aside
        className="flex min-w-0 shrink-0 flex-col"
        style={{
          width: '260px',
          background: 'var(--color-paper)',
          borderRight: '1px solid var(--color-warm-border)',
        }}
        aria-label="资源管理器"
      >
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0.75rem 1rem',
            background: 'var(--color-paper)',
            borderBottom: '1px solid var(--color-warm-border)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ color: 'var(--color-amber)' }}
            >
              <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
              <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
            </svg>
            <span
              style={{
                fontSize: '12px',
                fontWeight: 600,
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
                color: 'var(--color-ink)',
              }}
            >
              资源管理器
            </span>
          </div>
        </header>
        <div className="min-h-0 flex-1 overflow-hidden">
          <FileExplorer />
        </div>
      </aside>

      {/* 中栏：编辑器 */}
      <section
        className="flex min-w-0 flex-1 flex-col scrollbar-hide"
        style={{
          background: 'var(--color-paper)',
        }}
        aria-label="编辑器"
      >
        <CodeEditor />
      </section>

      {/* 右栏：AI 助手 */}
      <aside
        className="flex min-w-0 shrink-0 flex-col"
        style={{
          width: '380px',
          background: 'var(--color-paper)',
          borderLeft: '1px solid var(--color-warm-border)',
        }}
        aria-label="聊天"
      >
        <div className="min-h-0 flex-1 overflow-hidden">
          <ChatPanel />
        </div>
      </aside>
    </div>
  );
}
