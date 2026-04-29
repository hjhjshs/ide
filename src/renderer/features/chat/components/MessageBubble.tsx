import type { ChatMessage } from '../../../types';

const ATTACHMENT_CONTEXT_MARKER = '\n\n---\n以下是用户附加文件内容（请结合问题一起分析）：\n';

function getFileNameFromPath(filePath: string): string {
  const segs = filePath.split(/[/\\]/).filter(Boolean);
  return segs[segs.length - 1] ?? filePath;
}

function renderMessageContent(message: ChatMessage): string {
  // 如果有内容，直接返回
  if (message.content && message.content.trim()) {
    return message.content;
  }

  // 用户消息检查附件
  if (message.role === 'user') {
    const idx = message.content.indexOf(ATTACHMENT_CONTEXT_MARKER);
    if (idx < 0) {
      return message.content || '';
    }
    const visiblePart = message.content.slice(0, idx).trimEnd();
    const contextPart = message.content.slice(idx + ATTACHMENT_CONTEXT_MARKER.length);
    const fileNames = Array.from(
      contextPart.matchAll(/\[文件\]\s+([^\n]+)/g),
      (m) => getFileNameFromPath(m[1].trim())
    );
    const attachmentSummary =
      fileNames.length > 0 ? `\n\n附件: ${Array.from(new Set(fileNames)).join(', ')}` : '';
    return `${visiblePart}${attachmentSummary}`.trim() || '';
  }

  // AI 消息如果没有内容，返回空字符串（不显示...占位符）
  return '';
}

/**
 * 简洁的消息气泡组件 - 参考原型设计
 */
export function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === 'user';
  const isError = message.status === 'error';
  const isStreaming = message.status === 'streaming';
  const content = renderMessageContent(message);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: isUser ? 'flex-end' : 'flex-start',
        maxWidth: '100%',
      }}
    >
      {/* 消息气泡 */}
      <div
        style={{
          maxWidth: '85%',
          padding: '1rem',
          borderRadius: isUser ? '12px 12px 4px 12px' : '12px 12px 12px 4px',
          fontSize: '14px',
          lineHeight: 1.6,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          background: isUser
            ? 'var(--color-ink)'
            : isError
              ? 'var(--color-rose-light)'
              : 'linear-gradient(135deg, #f0f7ff 0%, #e0f2fe 100%)',
          color: isUser ? 'var(--color-paper)' : isError ? 'var(--color-rose)' : 'var(--color-ink)',
          border: isUser
            ? 'none'
            : isError
              ? '1px solid var(--color-rose)'
              : '1px solid #bae6fd',
          boxShadow: isUser
            ? '0 1px 3px rgba(26, 54, 93, 0.12)'
            : '0 1px 3px rgba(26, 54, 93, 0.08)',
          minHeight: isStreaming && !content ? '40px' : 'auto',
        }}
      >
        <div
          style={{
            fontFamily: "'Source Sans 3', system-ui, sans-serif",
          }}
        >
          {content || (isStreaming ? '' : '无内容')}
        </div>
        {message.errorMessage && (
          <p
            style={{
              marginTop: '0.5rem',
              fontSize: '12px',
              color: 'var(--color-rose)',
            }}
          >
            {message.errorMessage}
          </p>
        )}
      </div>

      {/* 发送者标签 */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '4px',
          marginTop: '4px',
          marginLeft: isUser ? 0 : '4px',
          marginRight: isUser ? '4px' : 0,
        }}
      >
        <span
          style={{
            fontSize: '10px',
            color: isUser ? 'var(--color-graphite)' : '#0066cc',
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
          }}
        >
          {isUser ? 'You' : 'AI'}
        </span>
        {isStreaming && (
          <span
            style={{
              fontSize: '10px',
              color: 'var(--color-amber)',
              animation: 'pulse 1.5s ease-in-out infinite',
            }}
          >
            ●
          </span>
        )}
      </div>

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.4; }
        }
      `}</style>
    </div>
  );
}
