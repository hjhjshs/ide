import * as fileApi from '../../api/fileApi';
import * as systemApi from '../../api/systemApi';
import { useAppStore } from '../../stores/useAppStore';
import { FileTreeItem } from './FileTree';

/**
 * 精致工匠风格的文件资源管理器
 */
export function FileExplorer() {
  const fileTreeRoot = useAppStore((s) => s.fileTreeRoot);
  const setProjectFromDirectory = useAppStore((s) => s.setProjectFromDirectory);

  const handleOpenProject = async () => {
    const dirPath = await systemApi.selectDirectory();
    if (!dirPath) {
      console.log('[explorer:FileExplorer] 用户取消选择目录');
      return;
    }

    console.log('[explorer:FileExplorer] 已选择项目根路径:', dirPath);
    const root = fileApi.makeRootDirectoryNode(dirPath);
    const { entries, truncated } = await fileApi.listDirectoryChildren(dirPath);
    root.children = entries;
    if (truncated) {
      console.warn('[explorer:FileExplorer] 根目录列表已被主进程截断');
    }
    setProjectFromDirectory(dirPath, root);
  };

  return (
    <div
      className="flex h-full min-h-0 flex-col"
      style={{ background: 'var(--color-paper)' }}
    >
      {/* 工具栏 */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          padding: '0.75rem 1rem',
          borderBottom: 'var(--border-standard)',
          background: 'var(--color-parchment)',
        }}
      >
        <button
          type="button"
          onClick={() => void handleOpenProject()}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.5rem',
            width: '100%',
            padding: '0.625rem 1rem',
            fontFamily: 'var(--font-body)',
            fontSize: '0.8125rem',
            fontWeight: 500,
            letterSpacing: '0.025em',
            background: 'var(--color-ink)',
            color: 'var(--color-paper)',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer',
            transition: 'all 0.2s ease',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = 'var(--color-ink-light)';
            e.currentTarget.style.transform = 'translateY(-1px)';
            e.currentTarget.style.boxShadow = 'var(--shadow-md)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'var(--color-ink)';
            e.currentTarget.style.transform = 'translateY(0)';
            e.currentTarget.style.boxShadow = 'none';
          }}
          onMouseDown={(e) => {
            e.currentTarget.style.transform = 'translateY(0)';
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
            <path d="M5 4h4l3 3h9a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />
            <line x1="12" y1="13" x2="12" y2="19" />
            <line x1="9" y1="16" x2="15" y2="16" />
          </svg>
          打开项目
        </button>
      </div>

      {/* 文件树区域 */}
      <div
        className="min-h-0 flex-1 overflow-y-auto scrollbar-hide"
        style={{
          padding: '0.75rem 0.5rem',
        }}
        id="fileTree"
        role="tree"
      >
        {fileTreeRoot ? (
          <FileTreeItem key={fileTreeRoot.path} node={fileTreeRoot} defaultExpanded />
        ) : (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '3rem 1.5rem',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                width: '56px',
                height: '56px',
                marginBottom: '1rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'var(--color-parchment)',
                border: 'var(--border-standard)',
                borderRadius: '8px',
              }}
            >
              <svg
                width="28"
                height="28"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ color: 'var(--color-warm-border)' }}
              >
                <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
              </svg>
            </div>
            <p
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '0.9375rem',
                fontWeight: 500,
                color: 'var(--color-ink)',
                marginBottom: '0.375rem',
              }}
            >
              暂无打开的项目
            </p>
            <p
              style={{
                fontSize: '0.8125rem',
                color: 'var(--color-graphite)',
                maxWidth: '200px',
                lineHeight: 1.5,
              }}
            >
              点击上方按钮选择项目目录
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
