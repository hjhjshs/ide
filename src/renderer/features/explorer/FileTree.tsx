import { useCallback, useState, type MouseEvent } from 'react';
import type { FileTreeNode } from '../../types';
import * as fileApi from '../../api/fileApi';
import { useAppStore } from '../../stores/useAppStore';

interface FileTreeItemProps {
  node: FileTreeNode;
  defaultExpanded?: boolean;
}

/**
 * 文件树节点 - 精致工匠风格
 */
export function FileTreeItem({ node, defaultExpanded = false }: FileTreeItemProps) {
  const loadActiveFile = useAppStore((s) => s.loadActiveFile);
  const activeFilePath = useAppStore((s) => s.activeFilePath);

  if (node.type === 'file') {
    const isPlaceholder = !node.path;
    const isActive = activeFilePath === node.path;

    return (
      <div
        draggable={!isPlaceholder}
        onDragStart={(event) => {
          if (isPlaceholder) return;
          event.dataTransfer.setData('application/x-duducoder-file-path', node.path);
          event.dataTransfer.setData('text/plain', node.path);
          event.dataTransfer.effectAllowed = 'copy';
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (isPlaceholder) return;
          void loadActiveFile(node.path);
        }}
        role="treeitem"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          padding: '0.375rem 0.5rem',
          marginLeft: '0.25rem',
          fontFamily: 'var(--font-body)',
          fontSize: '0.8125rem',
          borderRadius: '4px',
          cursor: isPlaceholder ? 'not-allowed' : 'pointer',
          color: isPlaceholder
            ? 'var(--color-warm-border)'
            : isActive
              ? 'var(--color-ink)'
              : 'var(--color-charcoal)',
          background: isActive ? 'rgba(26, 54, 93, 0.08)' : 'transparent',
          fontWeight: isActive ? 500 : 400,
          transition: 'all 0.15s ease',
          opacity: isPlaceholder ? 0.5 : 1,
        }}
        onMouseEnter={(e) => {
          if (!isPlaceholder && !isActive) {
            e.currentTarget.style.background = 'var(--color-parchment)';
            e.currentTarget.style.color = 'var(--color-ink)';
          }
        }}
        onMouseLeave={(e) => {
          if (!isActive) {
            e.currentTarget.style.background = 'transparent';
            e.currentTarget.style.color = isPlaceholder
              ? 'var(--color-warm-border)'
              : 'var(--color-charcoal)';
          }
        }}
      >
        <FileIcon />
        <span
          style={{
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {node.name}
        </span>
      </div>
    );
  }

  return <DirectoryTreeItem node={node} defaultExpanded={defaultExpanded} />;
}

function DirectoryTreeItem({
  node,
  defaultExpanded,
}: {
  node: FileTreeNode;
  defaultExpanded: boolean;
}) {
  const prefetched = node.children.length > 0;
  const [open, setOpen] = useState(defaultExpanded);
  const [children, setChildren] = useState<FileTreeNode[]>(() =>
    prefetched ? node.children : []
  );
  const [loaded, setLoaded] = useState(prefetched);
  const [loading, setLoading] = useState(false);

  const handleClick = useCallback(
    async (e: MouseEvent) => {
      e.stopPropagation();

      if (!open) {
        if (!loaded) {
          setLoading(true);
          try {
            const { entries, truncated } = await fileApi.listDirectoryChildren(node.path);
            setChildren(entries);
            setLoaded(true);
            if (truncated) {
              console.warn('[explorer:FileTree] 本层列表被主进程截断');
            }
          } catch (err) {
            console.error('[explorer:FileTree] 加载子目录失败:', err);
            setChildren([
              {
                name: '（加载失败）',
                path: '',
                type: 'file',
                children: [],
              },
            ]);
            setLoaded(true);
          } finally {
            setLoading(false);
          }
        }
        setOpen(true);
      } else {
        setOpen(false);
      }
    },
    [open, loaded, node.path]
  );

  return (
    <div role="treeitem">
      <button
        type="button"
        onClick={(e: MouseEvent) => void handleClick(e)}
        aria-expanded={open}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.375rem',
          width: '100%',
          padding: '0.375rem 0.5rem',
          fontFamily: 'var(--font-body)',
          fontSize: '0.8125rem',
          fontWeight: 500,
          textAlign: 'left',
          border: 'none',
          background: open ? 'rgba(26, 54, 93, 0.04)' : 'transparent',
          borderRadius: '4px',
          cursor: 'pointer',
          color: 'var(--color-ink)',
          transition: 'all 0.15s ease',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = 'var(--color-parchment)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = open
            ? 'rgba(26, 54, 93, 0.04)'
            : 'transparent';
        }}
      >
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '14px',
            color: 'var(--color-amber)',
            transition: 'transform 0.2s ease',
            transform: open ? 'rotate(90deg)' : 'rotate(0deg)',
          }}
        >
          <svg
            width="10"
            height="10"
            viewBox="0 0 24 24"
            fill="currentColor"
            stroke="none"
          >
            <path d="M8 5l8 7-8 7V5z" />
          </svg>
        </span>
        <FolderIcon />
        <span
          style={{
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {loading ? `${node.name} …` : node.name}
        </span>
      </button>
      {open && (
        <div
          role="group"
          style={{
            marginLeft: '0.75rem',
            paddingLeft: '0.5rem',
            borderLeft: '1px solid var(--color-warm-gray)',
          }}
        >
          {children.map((child, index) => (
            <FileTreeItem
              key={child.path ? `${child.path}:${index}` : `child-${index}-${child.name}`}
              node={child}
              defaultExpanded={false}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function FileIcon() {
  return (
    <svg
      width="14"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{
        color: 'var(--color-warm-border)',
        flexShrink: 0,
      }}
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  );
}

function FolderIcon() {
  return (
    <svg
      width="16"
      height="14"
      viewBox="0 0 24 24"
      fill="currentColor"
      stroke="none"
      style={{
        color: 'var(--color-amber)',
        flexShrink: 0,
      }}
    >
      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
    </svg>
  );
}
