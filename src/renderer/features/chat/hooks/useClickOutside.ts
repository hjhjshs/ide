import { useEffect } from 'react';
import type { RefObject } from 'react';

/**
 * 通用点击外部关闭 hook：用于下拉菜单/弹层关闭控制。
 */
export function useClickOutside(
  ref: RefObject<HTMLElement | null>,
  active: boolean,
  onOutsideClick: () => void
) {
  useEffect(() => {
    if (!active) {
      return;
    }
    // 这里打印一次日志，便于后续排查菜单无法自动关闭的问题。
    console.log('[hook:useClickOutside] 开始监听文档点击');
    const onDocClick = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!ref.current || !target) {
        return;
      }
      if (!ref.current.contains(target)) {
        onOutsideClick();
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      console.log('[hook:useClickOutside] 已解除文档点击监听');
    };
  }, [active, ref, onOutsideClick]);
}
