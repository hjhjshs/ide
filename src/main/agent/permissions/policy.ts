import type { ToolSafetyLevel } from '../tools/types';
import type { PermissionMode } from '../../../shared/agent-contracts/permissions';

export function canAutoAllowByMode(mode: PermissionMode, safetyLevel: ToolSafetyLevel): boolean {
  if (safetyLevel === 'safe_read') {
    return true;
  }
  if (mode === 'planOnly') {
    return false;
  }
  if (mode === 'readOnly') {
    return false;
  }
  if (mode === 'askBeforeWrite' && safetyLevel === 'write_risk') {
    return false;
  }
  if (mode === 'askBeforeShell' && safetyLevel === 'exec_risk') {
    return false;
  }
  if (mode === 'workspaceScoped') {
    // workspaceScoped 模式下仅放行只读工具，其他风险工具统一走权限确认。
    // 注：safe_read 已在函数顶部提前返回，此处必为非只读级别。
    return false;
  }
  return true;
}
