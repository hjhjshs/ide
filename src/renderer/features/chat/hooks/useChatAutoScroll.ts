import { useEffect } from 'react';
import type { RefObject } from 'react';
import type { ChatMessage } from '../../../types';

/**
 * 消息自动滚动 hook：
 * - 用户位于底部附近时保持自动滚动
 * - 发送/流式生成阶段始终跟随到底部
 */
export function useChatAutoScroll(
  listRef: RefObject<HTMLDivElement | null>,
  currentMessages: ChatMessage[],
  isSending: boolean
) {
  useEffect(() => {
    const el = listRef.current;
    if (!el) {
      return;
    }
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (nearBottom || isSending) {
      el.scrollTop = el.scrollHeight;
    }
  }, [listRef, currentMessages, isSending]);
}
