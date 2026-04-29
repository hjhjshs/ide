# IDE 智能工具迭代计划

> 目标：按 3 个迭代逐步补齐工具能力，确保每个阶段都可独立验收并可回滚。

## 迭代 1（MVP：读写与检索基础）

### 范围
- 读文件：`readFileText`
- 写文件：`writeFileText`
- 文件发现：`findFiles`（简化 glob，支持 `*` 与 `**`）
- 文本搜索：`searchFileContent`（返回文件 + 行号 + 预览）

### 已完成（本次提交）
- 新增 IPC 通道：
  - `WRITE_FILE_TEXT`
  - `FIND_FILES`
  - `SEARCH_FILE_CONTENT`
- 新增主进程服务：
  - `src/main/services/write-file-text.ts`
  - `src/main/services/find-files.ts`
  - `src/main/services/search-file-content.ts`
- 新增 preload 暴露与渲染层类型声明、API 封装：
  - `src/preload/index.ts`
  - `src/renderer/types.d.ts`
  - `src/renderer/api/fileApi.ts`
- `src/main/ipc/filesystem.ts` 已接入新 handler。

### 验收标准
- 能成功读取任意绝对路径文本文件。
- 能写入并覆盖指定绝对路径文件内容（返回写入字节数）。
- 能根据模式发现文件列表（支持上限 limit）。
- 能根据关键词返回命中列表（包含 `filePath`、`line`、`preview`）。

### 风险与说明
- `findFiles` 当前是轻量 glob 实现，不等价于完整 `fast-glob`。
- `searchFileContent` 为性能默认跳过二进制后缀和大文件（>1MB）。

---

## 迭代 2（执行能力与任务生命周期）

### 计划范围
- 终端执行：命令下发（同步 + 后台）
- 任务管理：任务 ID、状态、开始/结束时间、日志路径
- 任务等待：按任务 ID 查询状态与输出增量
- 事件总线：统一记录 `TASK_STARTED/TASK_DONE/TASK_FAILED`
- Git 只读聚合：`status/diff/log` 便捷接口

### 验收标准
- 能启动长命令并在 UI 中持续查看输出。
- 能中断任务、查询任务状态。
- 能拉取 Git 只读信息，支持后续自动化决策。

---

## 迭代 3（高级智能能力）

### 计划范围
- 符号索引（函数/类/引用）
- 语义搜索（结合索引与文本检索）
- Git 写操作保护（add/commit/PR，含权限确认）
- 多 Agent 并行调度（任务拆分 + 汇总）
- 权限模型与检查点回滚
- 上下文记忆（会话偏好与项目规则）

### 验收标准
- 能完成跨文件复杂任务（检索 -> 修改 -> 验证 -> 汇总）。
- 高风险操作有明确确认与回滚能力。
- 多 Agent 任务可观测、可复盘。

---

## 阶段推进规则

1. 每个迭代完成后先由你验收，再进入下一阶段。  
2. 若验收不通过，仅在当前阶段内修复，不提前引入下阶段功能。  
3. 每次新增工具必须补齐：
   - 入参校验
   - 失败日志
   - 统一返回结构（便于后续 Agent 编排）

