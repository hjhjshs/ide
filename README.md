# duducoder 项目说明

## 1. 项目简介

`duducoder` 是一个基于 **Electron + React + TypeScript** 的桌面开发助手项目。  
当前项目包含：

- Electron 主进程与预加载进程；
- React 渲染层（包含代码编辑器、文件树、聊天面板）；
- 基于 IPC 的主渲染通信；
- 独立的 `server` 子工作区（Express + TypeScript）。

## 2. 技术栈

- 桌面框架：Electron、Electron Forge
- 前端框架：React 19、React Router
- 语言与构建：TypeScript、Vite
- 编辑器能力：Monaco Editor
- 状态管理：Zustand
- 服务端（子工作区）：Express

## 3. 项目结构（核心目录）

```text
duducoder/
├─ src/
│  ├─ main/                 # Electron 主进程（窗口创建、IPC、服务）
│  ├─ preload/              # 预加载脚本（安全暴露能力给渲染层）
│  ├─ renderer/             # React 渲染层 UI 与状态
│  └─ shared/               # 主/渲染共享协议与类型（IPC、Agent 合同）
├─ server/                  # 独立 Node 服务（workspace）
├─ docs/                    # 设计、计划、行动项、案例文档
└─ package.json             # 根工程脚本与依赖
```

## 4. 开发与运行

### 4.1 安装依赖

在根目录执行：

```bash
npm install
```

### 4.2 启动桌面应用（开发模式）

```bash
npm start
```

### 4.3 常用脚本

- `npm start`：启动 Electron 开发环境
- `npm start:watch`：通过 nodemon 启动监听模式
- `npm lint`：执行 ESLint 检查
- `npm package`：打包应用
- `npm make`：生成平台安装产物
- `npm publish`：发布流程

### 4.4 server 子工作区脚本

- `npm run server:dev`：启动 server 开发模式
- `npm run server:build`：构建 server
- `npm run server:start`：运行构建后的 server

## 5. 当前功能概览

- 文件树浏览与文件内容读写相关能力；
- 代码编辑器（Monaco）集成；
- AI 聊天面板（模型配置、会话管理、消息渲染、输入区交互）；
- 主进程侧聊天服务与流式通信；
- Agent 运行时基础能力（任务、工具、权限与协议定义）。

## 6. 注意事项

- 项目使用 `HashRouter`，以适配 Electron 的 `file://` 场景；
- 主进程会在启动时检查 `preload.js` 是否存在；
- 根目录采用 workspace，`server` 为独立子包。

## 7. 后续建议

- 增加 `.env.example` 与环境变量说明；
- 补充统一的接口文档与开发约定（例如 `docs/` 下新增快速入门）；
- 为核心功能补充端到端或集成测试脚本。

