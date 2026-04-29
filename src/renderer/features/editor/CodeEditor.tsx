import MonacoEditor from '@monaco-editor/react';
import { useAppStore } from '../../stores/useAppStore';

/**
 * 精致工匠风格的 Monaco 代码编辑器
 */
export function CodeEditor() {
  const projectRootPath = useAppStore((s) => s.projectRootPath);
  const activeFilePath = useAppStore((s) => s.activeFilePath);
  const editorContent = useAppStore((s) => s.editorContent);
  const editorLanguage = useAppStore((s) => s.editorLanguage);

  if (!projectRootPath) {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          padding: '2rem',
          background: 'var(--color-paper)',
        }}
      >
        <div
          style={{
            width: '80px',
            height: '80px',
            marginBottom: '1.5rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'var(--color-parchment)',
            border: 'var(--border-standard)',
            borderRadius: '12px',
          }}
        >
          <svg
            width="40"
            height="40"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ color: 'var(--color-warm-border)' }}
          >
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
            <polyline points="10 9 9 9 8 9" />
          </svg>
        </div>
        <h3
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: '1.25rem',
            fontWeight: 600,
            color: 'var(--color-ink)',
            marginBottom: '0.5rem',
          }}
        >
          开始编写代码
        </h3>
        <p
          style={{
            fontSize: '0.9375rem',
            color: 'var(--color-graphite)',
            textAlign: 'center',
            maxWidth: '320px',
            lineHeight: 1.6,
          }}
        >
          请从左侧资源管理器选择项目目录，然后在文件树中点击文件进行编辑
        </p>
      </div>
    );
  }

  const modelPath = activeFilePath ?? '__no_file__';

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: 'var(--color-paper)',
      }}
    >
      {/* 路径栏 */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          padding: '0.5rem 1rem',
          background: 'var(--color-parchment)',
          borderBottom: 'var(--border-standard)',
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
          style={{ color: 'var(--color-amber)', flexShrink: 0 }}
        >
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
        </svg>
        {activeFilePath ? (
          <code
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '0.75rem',
              color: 'var(--color-ink)',
              background: 'rgba(26, 54, 93, 0.06)',
              padding: '0.25rem 0.5rem',
              borderRadius: '3px',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
            title={activeFilePath}
          >
            {activeFilePath}
          </code>
        ) : (
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '0.75rem',
              color: 'var(--color-graphite)',
              fontStyle: 'italic',
            }}
          >
            在左侧点击文件以打开
          </span>
        )}
        {activeFilePath && (
          <span
            style={{
              marginLeft: 'auto',
              fontFamily: 'var(--font-mono)',
              fontSize: '0.6875rem',
              padding: '0.125rem 0.375rem',
              background: 'var(--color-paper)',
              border: 'var(--border-standard)',
              borderRadius: '3px',
              color: 'var(--color-ink-muted)',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}
          >
            {editorLanguage}
          </span>
        )}
      </div>

      {/* Monaco 编辑器 */}
      <div style={{ flex: 1, minHeight: 0 }}>
        <MonacoEditor
          height="100%"
          path={modelPath}
          language={editorLanguage}
          value={editorContent}
          theme="vs"
          options={{
            readOnly: true,
            minimap: {
              enabled: true,
              showSlider: 'mouseover',
            },
            fontSize: 14,
            fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
            fontLigatures: true,
            wordWrap: 'on',
            automaticLayout: true,
            scrollBeyondLastLine: false,
            tabSize: 2,
            insertSpaces: true,
            lineHeight: 1.6,
            padding: { top: 16, bottom: 16 },
            scrollbar: {
              vertical: 'hidden',
              horizontal: 'hidden',
              useShadows: false,
              verticalHasArrows: false,
              horizontalHasArrows: false,
              verticalScrollbarSize: 0,
              horizontalScrollbarSize: 0,
            },
            overviewRulerLanes: 0,
            hideCursorInOverviewRuler: true,
            renderLineHighlight: 'line',
            lineNumbers: 'on',
            glyphMargin: false,
            folding: true,
            lineDecorationsWidth: 12,
            lineNumbersMinChars: 3,
          }}
        />
      </div>
    </div>
  );
}
