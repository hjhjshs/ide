import type { Dispatch, DragEvent, SetStateAction } from 'react';
import { getFileNameFromPath, type PendingAttachment } from '../hooks/useChatComposer';

type ChatComposerProps = {
  pendingAttachments: PendingAttachment[];
  setPendingAttachments: Dispatch<SetStateAction<PendingAttachment[]>>;
  draft: string;
  setDraft: Dispatch<SetStateAction<string>>;
  isDraggingFile: boolean;
  setIsDraggingFile: Dispatch<SetStateAction<boolean>>;
  onDropFilesToInput: (event: DragEvent<HTMLTextAreaElement>) => Promise<void>;
  onSend: () => Promise<void>;
  isSending: boolean;
  onAbort: () => Promise<void>;
};

/**
 * 简洁的输入区组件 - 生成按钮在输入框内
 */
export function ChatComposer({
  pendingAttachments,
  setPendingAttachments,
  draft,
  setDraft,
  isDraggingFile,
  setIsDraggingFile,
  onDropFilesToInput,
  onSend,
  isSending,
  onAbort,
}: ChatComposerProps) {
  return (
    <div style={{ padding: '1rem', background: 'var(--color-paper)' }}>
      {/* 附件列表 */}
      {pendingAttachments.length > 0 && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.375rem',
            marginBottom: '0.75rem',
            padding: '0.625rem',
            background: 'rgba(214, 158, 46, 0.08)',
            border: '1px solid rgba(214, 158, 46, 0.3)',
            borderRadius: '8px',
          }}
        >
          <div
            style={{
              fontSize: '11px',
              fontWeight: 600,
              color: 'var(--color-amber)',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}
          >
            已附加文件
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.25rem',
            }}
          >
            {pendingAttachments.map((item) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '0.375rem 0.5rem',
                  background: 'var(--color-paper)',
                  border: '1px solid var(--color-warm-border)',
                  borderRadius: '4px',
                }}
              >
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '11px',
                    color: 'var(--color-ink)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    flex: 1,
                    paddingRight: '0.5rem',
                  }}
                >
                  {getFileNameFromPath(item.filePath)}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setPendingAttachments((prev) => prev.filter((target) => target.id !== item.id))
                  }
                  style={{
                    padding: '2px 6px',
                    fontSize: '10px',
                    background: 'rgba(197, 48, 48, 0.08)',
                    border: '1px solid var(--color-rose)',
                    borderRadius: '3px',
                    cursor: 'pointer',
                    color: 'var(--color-rose)',
                  }}
                >
                  移除
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 输入框区域 */}
      <div style={{ position: 'relative' }}>
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="询问 CodeAI..."
          style={{
            width: '100%',
            height: '120px',
            padding: '1rem',
            paddingRight: '3rem',
            paddingBottom: '3rem',
            fontFamily: "'Source Sans 3', system-ui, sans-serif",
            fontSize: '14px',
            lineHeight: 1.6,
            background: 'var(--color-paper)',
            border: `1px solid ${isDraggingFile ? 'var(--color-amber)' : 'var(--color-warm-border)'}`,
            borderRadius: '16px',
            color: 'var(--color-charcoal)',
            resize: 'none',
            transition: 'all 0.2s ease',
            outline: 'none',
            boxShadow: isDraggingFile ? '0 0 0 3px rgba(214, 158, 46, 0.15)' : 'none',
          }}
          onDragOver={(event) => {
            event.preventDefault();
            if (!isDraggingFile) {
              setIsDraggingFile(true);
            }
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={(event) => void onDropFilesToInput(event)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && e.ctrlKey) {
              e.preventDefault();
              void onSend();
            }
          }}
          onFocus={(e) => {
            e.currentTarget.style.borderColor = 'var(--color-amber)';
            e.currentTarget.style.boxShadow = '0 0 0 3px rgba(214, 158, 46, 0.15)';
          }}
          onBlur={(e) => {
            e.currentTarget.style.borderColor = 'var(--color-warm-border)';
            e.currentTarget.style.boxShadow = 'none';
          }}
        />

        {/* 底部工具栏 */}
        <div
          style={{
            position: 'absolute',
            bottom: '12px',
            left: '12px',
            right: '12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          {/* 左侧：附件按钮 */}
          <button
            type="button"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '6px',
              background: 'transparent',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer',
              color: 'var(--color-graphite)',
              transition: 'all 0.15s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(26, 54, 93, 0.06)';
              e.currentTarget.style.color = 'var(--color-ink)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.color = 'var(--color-graphite)';
            }}
            title="拖拽文件到输入框"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
            </svg>
          </button>

          {/* 右侧：生成/停止按钮 */}
          {isSending ? (
            <button
              type="button"
              onClick={() => void onAbort()}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 16px',
                fontSize: '13px',
                fontWeight: 600,
                background: 'rgba(197, 48, 48, 0.08)',
                border: '1px solid var(--color-rose)',
                borderRadius: '8px',
                cursor: 'pointer',
                color: 'var(--color-rose)',
                transition: 'all 0.15s ease',
              }}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="6" y="4" width="4" height="16" />
                <rect x="14" y="4" width="4" height="16" />
              </svg>
              停止
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void onSend()}
              disabled={!draft.trim()}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 16px',
                fontSize: '13px',
                fontWeight: 600,
                background: draft.trim() ? 'var(--color-ink)' : 'var(--color-warm-gray)',
                border: 'none',
                borderRadius: '8px',
                cursor: draft.trim() ? 'pointer' : 'not-allowed',
                color: 'var(--color-paper)',
                transition: 'all 0.15s ease',
              }}
              onMouseEnter={(e) => {
                if (draft.trim()) {
                  e.currentTarget.style.background = 'var(--color-ink-light)';
                }
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = draft.trim() ? 'var(--color-ink)' : 'var(--color-warm-gray)';
              }}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="22" y1="2" x2="11" y2="13" />
                <polygon points="22,2 15,22 11,13 2,9 22,2" />
              </svg>
              生成
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
