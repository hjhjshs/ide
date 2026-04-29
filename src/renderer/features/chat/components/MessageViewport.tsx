import type { RefObject } from 'react';
import type { ChatMessage } from '../../../types';
import { MessageBubble } from './MessageBubble';

type MessageViewportProps = {
  listRef: RefObject<HTMLDivElement | null>;
  isBootstrapping: boolean;
  currentMessages: ChatMessage[];
};

/**
 * 简洁的消息视图组件 - 参考原型设计
 */
export function MessageViewport({
  listRef,
  isBootstrapping,
  currentMessages,
}: MessageViewportProps) {
  return (
    <div
      ref={listRef}
      className="scrollbar-hide"
      style={{
        flex: 1,
        overflowY: 'auto',
        padding: '1rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem',
      }}
    >
      {isBootstrapping ? (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            gap: '0.75rem',
          }}
        >
          <div
            style={{
              width: '24px',
              height: '24px',
              border: '2px solid var(--color-warm-border)',
              borderTopColor: 'var(--color-amber)',
              borderRadius: '50%',
              animation: 'spin 0.8s linear infinite',
            }}
          />
          <span
            style={{
              fontSize: '13px',
              color: 'var(--color-graphite)',
            }}
          >
            初始化中...
          </span>
        </div>
      ) : currentMessages.length === 0 ? (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            textAlign: 'center',
            padding: '2rem',
          }}
        >
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #f0f7ff 0%, #e0f2fe 100%)',
              border: '1px solid #bae6fd',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '1rem',
            }}
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#0066cc"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
          </div>
          <p
            style={{
              fontSize: '15px',
              fontWeight: 600,
              color: 'var(--color-ink)',
              marginBottom: '0.375rem',
            }}
          >
            开始对话
          </p>
          <p
            style={{
              fontSize: '13px',
              color: 'var(--color-graphite)',
              maxWidth: '220px',
              lineHeight: 1.5,
            }}
          >
            输入问题或拖拽文件到下方输入框
          </p>
        </div>
      ) : (
        currentMessages.map((msg) => <MessageBubble key={msg.id} message={msg} />)
      )}
    </div>
  );
}
