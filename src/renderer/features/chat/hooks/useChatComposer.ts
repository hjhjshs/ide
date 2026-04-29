import { useCallback, useState } from 'react';
import { readFileText } from '../../../api/fileApi';

export type PendingAttachment = {
  id: string;
  filePath: string;
  content: string;
};

const ATTACHMENT_CONTEXT_MARKER = '\n\n---\n以下是用户附加文件内容（请结合问题一起分析）：\n';

export function getFileNameFromPath(filePath: string): string {
  const segs = filePath.split(/[/\\]/).filter(Boolean);
  return segs[segs.length - 1] ?? filePath;
}

/**
 * 输入框与附件编排 hook：
 * - 统一管理草稿、拖拽状态、附件列表
 * - 统一拼装发送消息，降低 ChatPanel 体积
 */
export function useChatComposer(sendMessage: (content: string) => Promise<void>) {
  const [draft, setDraft] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachment[]>([]);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const handleSend = useCallback(async () => {
    if (!draft.trim()) {
      return;
    }
    const text = draft;
    const attachmentBlock =
      pendingAttachments.length > 0
        ? `${ATTACHMENT_CONTEXT_MARKER}${pendingAttachments
            .map((item) => `\n[文件] ${item.filePath}\n\`\`\`\n${item.content}\n\`\`\`\n`)
            .join('\n')}`
        : '';
    const composed = `${text}${attachmentBlock}`;
    setDraft('');
    setPendingAttachments([]);
    console.log('[hook:useChatComposer] 发送消息，附件数量=', pendingAttachments.length);
    await sendMessage(composed);
  }, [draft, pendingAttachments, sendMessage]);

  const handleDropFilesToInput = useCallback(
    async (event: React.DragEvent<HTMLTextAreaElement>) => {
      event.preventDefault();
      setIsDraggingFile(false);
      const loaded: PendingAttachment[] = [];
      const dataTransfer = event.dataTransfer;
      const internalPath = dataTransfer.getData('application/x-duducoder-file-path').trim();
      const textPath = dataTransfer.getData('text/plain').trim();

      const internalPaths = [internalPath || textPath].filter(Boolean).slice(0, 5);
      for (const absPath of internalPaths) {
        try {
          const content = await readFileText(absPath);
          loaded.push({
            id: `${absPath}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            filePath: absPath,
            content: content.slice(0, 20000),
          });
        } catch (err) {
          console.warn('[hook:useChatComposer] 读取拖拽文件失败:', absPath, err);
        }
      }

      if (loaded.length === 0) {
        const files = Array.from(dataTransfer.files ?? []);
        const nextFiles = files.slice(0, 5);
        for (const file of nextFiles) {
          const absPath = (file as File & { path?: string }).path;
          if (!absPath) {
            continue;
          }
          try {
            const content = await readFileText(absPath);
            loaded.push({
              id: `${absPath}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              filePath: absPath,
              content: content.slice(0, 20000),
            });
          } catch (err) {
            console.warn('[hook:useChatComposer] 读取拖拽文件失败:', absPath, err);
          }
        }
      }

      if (loaded.length > 0) {
        setPendingAttachments((prev) => [...prev, ...loaded].slice(-8));
        const nextNames = loaded.map((item) => getFileNameFromPath(item.filePath));
        setDraft((prev) => {
          const base = prev.trimEnd();
          const suffix = `\n[附件] ${nextNames.join(', ')}`;
          if (!base) {
            return `[附件] ${nextNames.join(', ')}`;
          }
          return `${base}${suffix}`;
        });
      }
    },
    []
  );

  return {
    draft,
    setDraft,
    pendingAttachments,
    setPendingAttachments,
    isDraggingFile,
    setIsDraggingFile,
    handleSend,
    handleDropFilesToInput,
  };
}
