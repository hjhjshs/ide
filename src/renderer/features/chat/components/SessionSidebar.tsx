import type { ChatSession } from '../../../types';
import { SessionItem } from './SessionItem';

type SessionSidebarProps = {
  sessions: ChatSession[];
  activeSessionId: string | null;
  onCreateSession: () => Promise<void>;
  onSwitchSession: (sessionId: string) => Promise<void>;
  onRenameSession: (session: ChatSession) => Promise<void>;
};

/**
 * 会话侧栏组件：包含会话标题、新建入口与会话列表。
 */
export function SessionSidebar({
  sessions,
  activeSessionId,
  onCreateSession,
  onSwitchSession,
  onRenameSession,
}: SessionSidebarProps) {
  return (
    <div
      style={{
        flexShrink: 0,
        padding: '1rem',
        borderBottom: 'var(--border-standard)',
        background: 'var(--color-paper)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '0.75rem',
        }}
      >
        <span
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: '0.6875rem',
            fontWeight: 600,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color: 'var(--color-ink)',
          }}
        >
          会话列表
        </span>
        <button
          type="button"
          onClick={() => void onCreateSession()}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.375rem',
            padding: '0.375rem 0.75rem',
            fontSize: '0.6875rem',
            fontWeight: 500,
            background: 'var(--color-parchment)',
            border: 'var(--border-standard)',
            borderRadius: '4px',
            cursor: 'pointer',
            color: 'var(--color-ink)',
            transition: 'all 0.15s ease',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = 'var(--color-amber)';
            e.currentTarget.style.background = 'var(--color-paper)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = 'var(--color-warm-border)';
            e.currentTarget.style.background = 'var(--color-parchment)';
          }}
        >
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          新建
        </button>
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.5rem',
          maxHeight: '120px',
          overflowY: 'auto',
          paddingRight: '0.25rem',
        }}
      >
        {sessions.map((session) => (
          <SessionItem
            key={session.id}
            session={session}
            activeSessionId={activeSessionId}
            onSwitch={(sessionId) => void onSwitchSession(sessionId)}
            onRename={(target) => void onRenameSession(target)}
          />
        ))}
        {sessions.length === 0 && (
          <div
            style={{
              padding: '0.75rem',
              textAlign: 'center',
              fontSize: '0.75rem',
              color: 'var(--color-graphite)',
              fontStyle: 'italic',
            }}
          >
            暂无会话
          </div>
        )}
      </div>
    </div>
  );
}
