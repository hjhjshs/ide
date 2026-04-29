import type { ChatSession } from '../../../types';

/**
 * 会话项组件：只处理会话项渲染和用户交互事件透传。
 */
export function SessionItem({
  session,
  activeSessionId,
  onSwitch,
  onRename,
}: {
  session: ChatSession;
  activeSessionId: string | null;
  onSwitch: (sessionId: string) => void;
  onRename: (session: ChatSession) => void;
}) {
  const isActive = activeSessionId === session.id;
  return (
    <button
      type="button"
      onClick={() => onSwitch(session.id)}
      onDoubleClick={() => onRename(session)}
      title="双击可重命名"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.25rem',
        width: '100%',
        padding: '0.625rem 0.875rem',
        background: isActive ? 'rgba(26, 54, 93, 0.06)' : 'var(--color-paper)',
        border: `1px solid ${isActive ? 'var(--color-ink)' : 'var(--color-warm-border)'}`,
        borderRadius: '6px',
        cursor: 'pointer',
        transition: 'all 0.2s ease',
        textAlign: 'left',
      }}
      onMouseEnter={(e) => {
        if (!isActive) {
          e.currentTarget.style.borderColor = 'var(--color-amber)';
          e.currentTarget.style.boxShadow = 'var(--shadow-md)';
        }
      }}
      onMouseLeave={(e) => {
        if (!isActive) {
          e.currentTarget.style.borderColor = 'var(--color-warm-border)';
          e.currentTarget.style.boxShadow = 'none';
        }
      }}
    >
      <div
        style={{
          fontSize: '0.8125rem',
          fontWeight: isActive ? 600 : 500,
          color: isActive ? 'var(--color-ink)' : 'var(--color-charcoal)',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {session.name}
      </div>
      <div
        style={{
          fontSize: '0.6875rem',
          color: 'var(--color-graphite)',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {session.modelSnapshot || '(未设置模型)'}
      </div>
    </button>
  );
}
