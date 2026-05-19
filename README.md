# Obsidian Agent Kanban

一个基于 Obsidian 插件机制的 agent 任务编排看板工具。

## 项目定位

本项目希望把 Obsidian 中的 Markdown 看板，扩展为面向本地多 agent 工具的任务编排界面。它不是单纯的任务列表，而是用于管理 agent 工作流：从任务进入队列，到执行中、等待 review、完成归档，都可以在 Obsidian 内以可读、可追踪的方式呈现。

## 参考方向

- 基础项目：[obsidian-community/obsidian-kanban](https://github.com/obsidian-community/obsidian-kanban)
- 编排参考：[openai/symphony](https://github.com/openai/symphony)

## 预设工作流

默认看板模板包含四个阶段：

1. `待办`
2. `开发中`
3. `待 review`
4. `已完成`

## 设计原则

- Markdown 优先：任务状态和看板内容应尽量保持为 Obsidian 可读、可编辑的本地文件。
- 本地优先：优先支持本地 agent 工具对接，避免把核心工作流绑定到单一云服务。
- 可观察：agent 运行过程应保留必要的状态、日志、产物链接或验证结果，方便人工 review。
- 可替换：不同 agent 工具通过适配层接入，不应与看板 UI 强耦合。
- 中文文档优先：项目说明、设计文档、需求讨论默认使用中文。

## 初始范围

- Obsidian 插件骨架
- Markdown-backed Kanban 数据模型
- agent 任务字段扩展
- Codex 本地适配器接口
- 预置工作流模板
- 多任务基础并行与同 workspace 冲突防护
- 基础执行状态与 review 状态展示

## 第一版功能

当前支持 Codex 与 Cursor 两种本地 Agent：

- 创建 Agent Kanban 看板文件
- 默认列：`待办`、`开发中`、`待 review`、`已完成`、`已归档`
- 新增、编辑和移动任务
- 任务可配置 Agent 提供方、工作目录与验收项
- **原生 Session（默认）**：每次执行创建新的 Agent 会话；在 Codex Desktop 或 Cursor IDE 中继续 Plan/审批与多轮交互；Codex 需 **idle** 后看板点击「开发完成」进入 `待 review`
- **等待模式**：插件阻塞等待 Agent 跑完（适合无人值守批跑）
- 不同 workspace 可并行运行；同一工作目录默认互斥，可加入队列
- review 通过后进入 `已完成`
- 运行日志保存在 `.agent-kanban/runs/{taskId}/{runId}/`

### Agent 原生 Session 说明

| 提供方 | 运行环境 | 前置条件 |
|--------|----------|----------|
| Codex | Codex Desktop（`codex app-server proxy` + 持久 thread） | 需先打开 Codex Desktop；`thread/read` 校验 idle |
| Cursor | Cursor IDE（`create-chat` + 打开工作区） | 需已安装 `cursor-agent` CLI 与 Cursor IDE |

运行目录含 `session.json`、`dialog.jsonl`（全量对话溯源）、`events.jsonl`、`result.json`。

macOS GUI 下 Obsidian 可能拿不到完整 shell PATH，插件会额外尝试 `/opt/homebrew/bin` 与 `/usr/local/bin`；若仍找不到命令，请在设置中填写完整路径。

## 本地开发

安装依赖：

```bash
npm install
```

开发构建：

```bash
npm run dev
```

生产构建：

```bash
npm run build
```

构建产物：

- `main.js`
- `manifest.json`
- `styles.css`

把以上文件放入 Obsidian vault 的 `.obsidian/plugins/agent-kanban/` 后，可以在 Obsidian 设置中启用插件。

## Codex 设置

插件设置页包含：

- Codex 命令路径，默认 `codex`，也可以填写 `/opt/homebrew/bin/codex` 等完整路径
- 默认 sandbox，支持 `read-only` 和 `workspace-write`
- 运行日志目录，默认 `.agent-kanban/runs`
- 最大并行任务数，默认 `2`
- 同 workspace 冲突策略，默认加入队列
- Codex 成功后是否自动进入 `待 review`

## 非目标

- 不在早期阶段实现完整云端多人协作系统。
- 不把任务数据锁定在私有二进制格式中。
- 不直接复制上游项目实现；优先理解其数据模型、交互和插件结构后做适合本项目的演进。
- 不在第一版支持多个 agent 平台。
- 不允许多个 Codex 任务无隔离地同时修改同一个工作目录。
