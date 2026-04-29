# 案例：「新建项目 → 选择目录」卡死与懒加载目录树

本文档记录一次典型的 Electron 桌面应用性能问题：**在渲染层一次性拉取并绘制整棵目录树**导致主进程阻塞、IPC  payload 过大、渲染进程 DOM 爆炸，界面表现为「选完目录后卡死」。修复思路对齐主流编辑器（如 VS Code）的**按层懒加载**策略。

---

## 1. 现象与根因

### 现象

用户点击「新建项目（选择目录）」，在系统对话框中选定目录后，窗口长时间无响应或直接卡死。

### 根因（经典组合）

| 环节 | 问题 |
|------|------|
| 主进程 | 使用 `fs` **同步递归**遍历整棵树（`statSync` + `readdirSync` + 递归），选中用户主目录或含 `node_modules` 的工程时，CPU 长时间占用同一线程。 |
| IPC | 一次性把**整棵树**序列化传到渲染进程，消息体积巨大。 |
| 渲染进程 | **递归创建**每一个文件/文件夹对应的 DOM 节点，同步布局与绘制，主线程被拖死。 |

三者叠加，是桌面/IDE 类应用里非常典型的反模式；反过来，**只读当前展开层 + 控制单层规模**是业界常规做法。

---

## 2. 修复策略概要

1. **不再提供「整棵树」接口**，改为**单层列举**：主进程只对传入路径执行一次 `readdirSync`（`withFileTypes: true`），返回当前层的子项列表。
2. **渲染层懒加载**：根路径在选目录后只请求**根的一层**子项；用户**展开某个文件夹**时，再对该路径发起一次单层列举。
3. **单层条目上限**：对极端情况（单目录下数万文件）仍要保护 IPC 与 DOM，对超出部分用占位说明节点提示（后续可演进为「加载更多」或虚拟列表，与 VS Code 大文件夹体验对齐）。
4. **不默认忽略** `node_modules` 等目录：用户需要看依赖内容时，**展开即可**，成本只在「展开那一层」；与「整盘递归」有本质区别。

---

## 3. 修改涉及的文件

| 文件 | 变更要点 |
|------|----------|
| `src/shared/ipc-channels.ts` | 移除 `GET_FILE_TREE`，新增 `LIST_DIRECTORY_CHILDREN`。 |
| `src/main/services/file-tree.ts` | 删除整树递归逻辑；实现 `listDirectoryChildren`、类型 `ListDirectoryResult`；排序（目录优先、名称）；`MAX_ENTRIES_PER_LIST` 与截断提示节点。 |
| `src/main/ipc/filesystem.ts` | `ipcMain.handle` 注册 `LIST_DIRECTORY_CHILDREN`，调用 `listDirectoryChildren`。 |
| `src/preload/index.ts` | `contextBridge` 暴露 `listDirectoryChildren`，走对应 channel。 |
| `src/renderer/types.d.ts` | `ElectronAPI` 与 `ListDirectoryResult` 类型与 preload 对齐。 |
| `src/renderer/api/fileApi.ts` | `listDirectoryChildren`、`makeRootDirectoryNode`；移除 `getFileTree`。 |
| `src/renderer/features/explorer/FileExplorer.tsx` / `FileTree.tsx`（现为 React 实现） | 选目录后只拉根一层写入 Zustand；`FileTree` 中目录首次展开时 IPC 拉子层；文本由 React 转义；文件行 `stopPropagation` 避免冒泡。 |

---

## 4. 功能调用链路（端到端）

### 4.1 选择项目根目录并展示第一层

```mermaid
sequenceDiagram
  participant UI as FileExplorer / FileTree
  participant Sys as systemApi.ts
  participant Pre as preload
  participant Main as 主进程 dialog.ts
  participant FS as file-tree.ts

  UI->>Sys: selectDirectory()
  Sys->>Pre: invoke(SELECT_DIRECTORY)
  Pre->>Main: IPC select-directory
  Main->>Main: dialog.showOpenDialog
  Main-->>Pre: 路径或 null
  Pre-->>Sys: Promise 结果
  Sys-->>UI: dirPath

  UI->>UI: makeRootDirectoryNode(dirPath)
  UI->>fileApi: listDirectoryChildren(dirPath)
  fileApi->>Pre: invoke(LIST_DIRECTORY_CHILDREN, dirPath)
  Pre->>Main: IPC list-directory-children
  Main->>FS: listDirectoryChildren(dirPath)
  FS->>FS: readdirSync(单层, withFileTypes)
  FS-->>Main: ListDirectoryResult
  Main-->>Pre: 序列化结果
  Pre-->>fileApi: entries, truncated, ...
  fileApi-->>UI: 填充 root.children

  UI->>UI: setProjectFromDirectory + 渲染 FileTreeItem（根默认展开）
```

### 4.2 用户展开尚未加载子项的文件夹

```mermaid
sequenceDiagram
  participant UI as FileTree DirectoryTreeItem
  participant API as fileApi.listDirectoryChildren
  participant Pre as preload
  participant Main as ipc filesystem
  participant FS as listDirectoryChildren

  UI->>UI: 点击目录行（本地 state：未 loaded 则先请求）
  UI->>API: listDirectoryChildren(folderPath)
  API->>Pre: invoke(LIST_DIRECTORY_CHILDREN, folderPath)
  Pre->>Main: IPC
  Main->>FS: listDirectoryChildren
  FS-->>Main: 该层 entries
  Main-->>API: ListDirectoryResult
  API-->>UI: entries
  UI->>UI: setChildren + setLoaded；setOpen(true)
```

### 4.3 文本调用链（便于检索）

1. **`src/renderer/index.html`**  
   挂载 `#root` → 加载 `src/renderer/main.tsx` → `App.tsx` → `AppShell` → `FileExplorer`。

2. **选目录**  
   `FileExplorer.tsx` 中按钮点击  
   → `systemApi.selectDirectory()`（`src/renderer/api/systemApi.ts`）  
   → `window.electron.selectDirectory()`（preload 注入）  
   → `ipcRenderer.invoke(IPC_CHANNELS.SELECT_DIRECTORY)`  
   → 主进程 `src/main/ipc/dialog.ts` 中 `registerDialogIpc` 的 `dialog.showOpenDialog`  
   → 返回所选目录字符串或 `null`。

3. **列根目录一层**  
   `fileApi.makeRootDirectoryNode(dirPath)`（`src/renderer/api/fileApi.ts`）  
   → `fileApi.listDirectoryChildren(dirPath)`  
   → `window.electron.listDirectoryChildren(dirPath)`  
   → `ipcRenderer.invoke(IPC_CHANNELS.LIST_DIRECTORY_CHILDREN, dirPath)`  
   → 主进程 `src/main/ipc/filesystem.ts`  
   → `listDirectoryChildren(dirPath)`（`src/main/services/file-tree.ts`）  
   → 结果回到渲染进程，赋给 `root.children`  
   → `useAppStore.getState().setProjectFromDirectory(dirPath, root)`；`FileTree` 递归渲染；子目录初始 `loaded === false`（无预取子项时）。

4. **展开子文件夹**  
   点击目录行且本地 `loaded` 为 `false`  
   → `DirectoryTreeItem` 内 `listDirectoryChildren(folderPath)`（IPC 路径同上）  
   → `setChildren(entries)`、`setLoaded(true)`、`setOpen(true)`。

---

## 5. 数据结构与 IPC 载荷

- **`FileTreeNode`**：`name`、`path`、`type`（`'directory' | 'file'`）、`children`（懒加载场景下目录在首次展开前可为空数组）。
- **`ListDirectoryResult`**：`entries`（本层 `FileTreeNode[]`）、`totalEntries`、`truncated`（是否因单层上限截断）。

Channel 名常量集中在 **`src/shared/ipc-channels.ts`**，与 preload、主进程 handler 保持一致，避免拼写漂移。

---

## 6. 经验小结（可作为团队备忘）

- **目录树 = 按需 IO + 受控 UI**，不要默认「递归到底」。  
- **大单层**需要产品化手段：分页、「加载更多」、虚拟列表；本次用**上限 + 提示节点**作为过渡，语义上仍优于整树卡死。  
- Electron 中 **同步 fs 在大路径上等于阻塞主进程**；懒加载后单次 `readdir` 成本可预期。  
- 事件委托/冒泡：文件夹行内的**文件**行应 `stopPropagation`，否则点击文件会触发展开/折叠父目录。

---

## 7. 文档维护

- **创建日期**：与仓库内本提交/会话对应。  
- 若后续增加「加载更多」、虚拟列表或异步 `fs.promises`，建议在本文件追加一节「演进记录」并链接到 PR。
