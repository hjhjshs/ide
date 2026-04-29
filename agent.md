# duducoder — 项目结构与协作说明

本文档供人类与自动化助手（Agent）快速理解仓库布局、进程边界与渲染层分层。**修改目录或 IPC 时请先更新本节。**

---

## 1. 项目是什么

- **Electron 桌面应用**（Electron Forge + Vite），带可选 **Node 服务端**（`server/` 工作区）。
- 产品方向：**智能编辑器 / IDE**：三栏布局 — 左资源管理器、中代码编辑器、右聊天。当前状态为：**文件树与编辑器链路可用**（目录懒加载 + Monaco 只读打开文件），聊天面板仍为占位 UI。

---

## 1.1 渲染进程技术栈

| 技术 | 用途 |
|------|------|
| **React 19** | UI 组件与状态驱动渲染 |
| **Zustand** | 轻量全局状态（如当前项目根路径、文件树根节点） |
| **Tailwind CSS v3** | 工具类样式（`tailwind.config.js` 于仓库根，`content` 指向 `src/renderer`） |
| **React Router v7** | 路由（当前使用 **`HashRouter`**，兼容 Electron `file://` 与生产包加载） |
| **Vite 5 + `@vitejs/plugin-react@4` + `vite-plugin-monaco-editor`** | 渲染进程打包、HMR、Monaco Worker |
| **Monaco Editor + `@monaco-editor/react`** | 中间栏代码展示（只读打开文件） |

入口：`src/renderer/index.html` → `main.tsx` → `App.tsx` → `HashRouter` → `/` 对应 `layout/AppShell.tsx`。

---

## 2. 顶层目录一览

| 路径 | 说明 |
|------|------|
| `src/main/` | Electron **主进程**：窗口、IPC 注册、系统对话框、文件系统服务。 |
| `src/preload/` | **预加载脚本**：`contextBridge` 暴露受控 API 给渲染进程（不暴露整颗 `ipcRenderer`）。 |
| `src/renderer/` | **渲染进程**（Vite `root`）：React 三栏、功能模块；通过 `window.electron` 调用 preload 能力。 |
| `src/shared/` | **主 / 预加载 / 渲染**共用的常量（如 IPC channel 名字符串），避免魔法字符串分叉。 |
| `server/` | 独立 **Express** 服务（npm 工作区），与 Electron 进程分离，按需启动。 |
| `docs/` | 设计说明、案例记录等（如 `docs/fix/` 下问题修复文档）。 |
| `shared/types/` | 仓库级共享类型（若与 `src/shared` 并存，注意职责：`src/shared` 偏 IPC，根 `shared/` 可偏业务 DTO）。 |
| `.vite/` | Forge + Vite **构建产物**（勿手改）。 |
| `forge.config.ts` / `vite.*.config.ts` | 打包与多入口（main / preload / renderer）配置。 |
| `tailwind.config.js` / `postcss.config.js` | Tailwind v3 与 PostCSS（根目录，供 renderer 构建使用）。 |
| `vite.renderer.config.ts` | `outDir` 使用相对 `src/renderer` 的路径，避免 monaco 插件路径拼接错误。 |
| `agent.md` | **本文件**：项目地图与约定。 |

---

## 3. 主进程 `src/main/`

```
src/main/
├── index.ts              # 应用入口：窗口创建、生命周期、preload 路径、加载 renderer URL/HTML
├── ipc/
│   ├── index.ts          # setupIPC()：聚合注册各 IPC 模块
│   ├── dialog.ts         # 系统对话框（如选择目录）
│   └── filesystem.ts     # 文件系统 IPC（如 list-directory-children）
└── services/
    ├── file-tree.ts      # 目录树业务：单层列举 listDirectoryChildren（懒加载用）
    └── read-file-text.ts # UTF-8 读文件（带大小上限），供 Monaco 打开文件
```

- 主进程**不要**在 handler 里做无界递归读盘；目录树见 `file-tree.ts` 的**单层** API。

---

## 4. 预加载 `src/preload/`

```
src/preload/
└── index.ts              # exposeInMainWorld('electron', { ... })
```

- 渲染层类型声明在 `src/renderer/types.d.ts`，需与 preload 暴露字段一致。

---

## 5. 共享常量 `src/shared/`

```
src/shared/
└── ipc-channels.ts       # IPC_CHANNELS：SELECT_DIRECTORY、LIST_DIRECTORY_CHILDREN、READ_FILE_TEXT 等
```

- 新增通道时：**先加常量**，再在 main handler、preload、`renderer/api` 中同步使用。

---

## 6. 渲染进程 `src/renderer/`（React + 三栏 IDE）

Vite 以 `src/renderer` 为 `root`，`vite.renderer.config.ts` 启用 `@vitejs/plugin-react`。

### 6.1 入口与全局样式

| 文件 | 职责 |
|------|------|
| `index.html` | 提供 `#root` 挂载点；入口脚本 `main.tsx`。 |
| `main.tsx` | `createRoot`、`StrictMode`、挂载 `<App />`、引入 `index.css`（Tailwind）。 |
| `App.tsx` | `HashRouter`、`Routes`：`/` → `AppShell`，未知路径重定向到 `/`。 |
| `index.css` | `@tailwind` 指令与少量 `@layer base`（满高）。 |

### 6.2 布局与功能

| 路径 | 职责 |
|------|------|
| `layout/AppShell.tsx` | 三栏壳：左 / 中 / 右标题与内容区。 |
| `features/explorer/FileExplorer.tsx` | 选目录按钮、与 Zustand 同步树根。 |
| `features/explorer/FileTree.tsx` | 懒加载文件树（递归组件）。 |
| `features/editor/CodeEditor.tsx` | 编辑器占位；可读取 store 中 `projectRootPath`。 |
| `features/chat/ChatPanel.tsx` | 聊天占位。 |
| `stores/useAppStore.ts` | Zustand：项目根、`fileTreeRoot`、`loadActiveFile`（读盘 → `editorContent` / `editorLanguage`）等。 |
| `lib/monacoLanguage.ts` | 扩展名 → Monaco `language` id。 |
| `api/fileApi.ts` / `api/systemApi.ts` | IPC 封装 → `window.electron`。 |
| `types.d.ts` | `Window['electron']`、`FileTreeNode`、`ListDirectoryResult`。 |

### 6.3 调用关系（简图）

```
main.tsx
  └── App.tsx (HashRouter)
        └── layout/AppShell.tsx
              ├── features/explorer/FileExplorer.tsx
              │     ├── stores/useAppStore.ts
              │     └── features/explorer/FileTree.tsx
              │           └── api/fileApi.ts → preload → main
              ├── features/editor/CodeEditor.tsx
              └── features/chat/ChatPanel.tsx
```

---

## 7. 服务端 `server/`

- 独立包：`server/package.json`，入口见 `server/src/`（如 Express 应用与 API 路由）。
- 与 Electron 并行开发时可用根目录 `package.json` 的 `server:*` 脚本。

---

## 8. 文档 `docs/`

- `docs/fix/`：典型问题与修复案例（如目录树懒加载与 IPC 设计）。
- `docs/ui/`：可选的静态 UI 草稿 HTML。

---

## 9. 约定与后续扩展

1. **新 IPC**：`src/shared/ipc-channels.ts` → main `ipc` handler → `preload` → `renderer/api`。  
2. **新 UI 功能**：优先在 `features/<name>/` 下新增 `*.tsx`，避免把逻辑堆回 `main.tsx`。  
3. **跨栏状态**：扩展 `stores/useAppStore.ts` 或拆分为多个 slice store。  
4. **路由**：新页面在 `App.tsx` 增加 `Route`；若需 `history` 模式，需同步调整 Electron 加载方式。  
5. **IPC 错误语义约定**：  
   - 用户操作取消（如目录选择对话框）返回 `null`；  
   - 业务失败（如路径非法、读盘失败、文件过大）通过 `throw Error` 传递到渲染层，由调用方统一兜底展示。  
6. **性能阈值（当前实现）**：  
   - 目录懒加载单层最大返回 `8000` 项（`MAX_ENTRIES_PER_LIST`）；  
   - 编辑器单次读取文件上限 `4MB`（`MAX_FILE_BYTES`）。  
   若后续需要支持超大目录 / 超大文件，优先考虑分页、虚拟列表、流式读取。  
7. **日志前缀规范**：  
   - 主进程 IPC：`[ipc:<module>]`（示例：`[ipc:dialog]`、`[ipc:filesystem]`）；  
   - 渲染层 API：`[api:<module>]`；  
   - Store 与 UI：`[store:<name>]`、`[explorer:<Component>]`。  
   新模块请沿用该前缀风格，便于跨进程排障。  
8. **修改目录结构后**：请同步更新本 `agent.md`。  
9. **构建缓存与临时产物**：`.vite/` 与 `node_modules/.vite/` 属于构建缓存目录，**勿手改、勿提交**。

---

## 10. 常用命令（根目录）

- `npm start`：启动 Electron Forge（含 Vite 开发态）。
- `npm run lint`：ESLint。
- `npm run server:dev`：仅启动 server 工作区开发服务。

（Windows PowerShell 下避免用 `&&` 串联；可分行执行或使用 `;`。）
