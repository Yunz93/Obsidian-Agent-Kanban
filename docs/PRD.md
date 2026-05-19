# Obsidian Agent Kanban PRD

版本：v0.1
日期：2026-05-18
状态：草案
文档语言：中文

## 1. 背景

AI coding agent 正在从“单次对话工具”演进为“可并行执行任务的本地工作单元”。当用户同时启动多个 agent 处理不同任务时，常见问题会从“怎么让 agent 写代码”转为“怎么管理这些 agent 正在做什么、做到哪一步、是否需要人工 review、产物和日志在哪里”。

现有 Obsidian Kanban 插件证明了 Markdown-backed Kanban 在 Obsidian 内的可行性：看板内容可以保存在本地 Markdown 文件中，并以插件 UI 提供看板交互。OpenAI Symphony 则提供了另一个参考方向：把 issue 或任务转化为隔离的 agent 执行单元，强调工作区隔离、仓库内工作流配置、运行状态和可观察性。

本项目希望结合二者：在 Obsidian 内提供一个面向本地多 agent 工具的任务编排看板。用户用熟悉的 Kanban 方式管理任务状态，同时让任务能够连接到本地 agent 执行、运行日志、验证结果和 review 流程。

## 2. 产品定位

Obsidian Agent Kanban 是一个 Obsidian 插件，用于在本地 Markdown 知识库中管理 agent 任务编排。

它的核心定位是：
- 用 Kanban 看板管理 agent 任务生命周期。
- 用 Markdown 文件保存任务和看板状态，保持 Obsidian 本地优先特性。
- 对接本地 agent 工具，让任务能够从看板触发、跟踪、暂停、恢复或进入 review。
- 提供预置任务编排模板，降低重复创建 agent 工作流的成本。

## 3. 目标用户

### 3.1 主要用户

- 使用 Obsidian 管理项目、笔记和研发任务的个人开发者。
- 同时使用多个本地 coding agent 的开发者。
- 希望把 agent 任务、执行证据、review 状态沉淀到本地知识库的人。

### 3.2 次要用户

- 小型研发团队中的技术负责人或 reviewer。
- 希望用 Obsidian 管理自动化任务队列的 power user。
- 希望把 agent 工作流模板化、复用化的工具构建者。

## 4. 用户问题

当前用户在管理多个 agent 任务时会遇到以下问题：
- 任务入口分散：任务可能来自聊天窗口、终端、issue、Markdown note 或临时 TODO。
- 状态不可见：很难一眼看到哪些任务还没开始、哪些正在执行、哪些等待人工 review。
- 运行证据分散：agent 日志、PR、测试结果、截图、命令输出散落在不同工具中。
- 模板不可复用：常见任务流程需要反复手写提示词、上下文、验收要求。
- 本地上下文难沉淀：agent 执行过程无法自然进入 Obsidian 的知识库体系。

## 5. 产品目标

### 5.1 MVP 目标

- 提供一个可在 Obsidian 中打开的 agent Kanban 视图。
- 默认支持 `待办`、`开发中`、`待 review`、`已完成` 四列。
- 支持 Markdown-backed 的任务保存和读取。
- 支持任务卡片展示 agent 相关字段。
- 支持配置至少一种本地 agent 执行适配器。
- 支持从任务卡片触发 agent 执行，并回写基础状态。
- 支持预置任务模板。

### 5.2 中期目标

- 支持多个本地 agent 工具并存。
- 支持任务运行记录、日志链接、产物链接和验证状态。
- 支持任务级工作区或执行目录配置。
- 支持 review 流程，包括人工验收结果和重新执行。
- 支持按模板批量创建任务。

### 5.3 长期目标

- 成为 Obsidian 内的本地 agent 工作台。
- 支持跨项目 agent 任务管理。
- 支持更完整的工作流编排，包括依赖关系、自动流转、并发限制和失败重试。
- 在保持本地优先的前提下，预留接入外部 issue tracker 的能力。

## 6. 非目标

MVP 阶段不做以下内容：
- 不实现完整云端多人协作系统。
- 不依赖单一商业 agent 平台。
- 不强制要求用户使用特定 issue tracker。
- 不把任务数据锁定在私有二进制格式中。
- 不在插件内直接实现大型 agent runtime；插件应负责调度、配置、状态展示和本地适配。
- 不承诺自动合并代码或自动发布产物。

## 7. 成功指标

### 7.1 功能成功指标

- 用户可以在 5 分钟内创建第一个 agent 看板。
- 用户可以从看板创建任务，并把任务拖动到四个默认状态。
- 用户可以为任务选择一个本地 agent 适配器并启动执行。
- agent 执行后，任务状态、执行时间、结果摘要能回写到卡片。
- 用户可以从卡片打开运行日志或产物链接。

### 7.2 体验成功指标

- 看板文件仍然是可读、可编辑的 Markdown。
- 用户不需要离开 Obsidian 就能判断任务是否需要 review。
- 任务卡片不会因为 agent 元数据变得难以阅读。
- 默认模板能覆盖常见开发任务，而不是只提供空白卡片。

### 7.3 技术成功指标

- 插件运行时代码不直接耦合某一个 agent 工具。
- agent 适配器可以独立扩展和替换。
- 状态写回失败时不会破坏原始 Markdown 文件。
- 本地命令执行有明确权限边界和用户确认机制。

## 8. 核心概念

### 8.1 Board

Board 是一个 Obsidian 中的 agent Kanban 看板，对应一个 Markdown 文件。Board 包含列、任务卡片和看板级配置。

### 8.2 Column

Column 是任务状态列。MVP 默认列为：
- `待办`
- `开发中`
- `待 review`
- `已完成`

用户后续可以扩展列，但默认模板和自动流转逻辑必须优先支持这四列。

### 8.3 Task

Task 是最小任务单元。一个 Task 至少包含标题、描述、状态，并可包含 agent 执行所需的上下文、命令、模板、运行记录和 review 信息。

### 8.4 Agent Adapter

Agent Adapter 是插件与本地 agent 工具之间的适配层。它负责把任务上下文转成具体工具可执行的请求，并把执行状态、日志和结果返回给插件。

### 8.5 Workflow Template

Workflow Template 是可复用的 agent 任务模板，包含任务字段、提示词结构、验收标准、推荐 agent、默认状态和执行策略。

### 8.6 Run

Run 是一次 agent 执行记录。一个 Task 可以有多次 Run，包括首次执行、失败重试和 review 后返工。

## 9. 用户场景

### 9.1 创建 agent 任务

用户在 Obsidian 中打开 agent Kanban 看板，点击新增任务，填写标题、任务描述、目标文件或项目路径，选择任务模板。任务默认进入 `待办`。

验收标准：
- 任务创建后立即显示在 `待办` 列。
- Markdown 文件中能看到对应任务内容。
- 未选择 agent 时，任务仍可作为普通 Kanban 卡片存在。

### 9.2 从看板启动 agent

用户在 `待办` 卡片上选择“启动 agent”。插件根据任务配置调用本地 agent 适配器，任务进入 `开发中`。

验收标准：
- 启动前显示将要使用的 agent、项目路径和执行模板。
- 启动后任务移动到 `开发中`。
- 卡片显示运行中状态、开始时间和 agent 名称。
- 执行失败时状态可回写，并保留错误摘要。

### 9.3 查看 agent 执行结果

agent 执行完成后，任务进入 `待 review`。用户可以查看结果摘要、日志链接、修改文件、验证命令或其他证明材料。

验收标准：
- 卡片上显示最后一次执行结果。
- 用户可以打开完整日志或结果文件。
- 用户可以标记通过、驳回或重新执行。
- 通过后任务可进入 `已完成`。

### 9.4 使用预置模板

用户选择“新建任务：Bug 修复”“新建任务：功能开发”“新建任务：代码 review”等模板。插件自动生成任务结构。

验收标准：
- 模板能预填标题提示、任务描述结构、验收标准和推荐流程。
- 用户可以在创建前编辑模板生成的内容。
- 模板保存在仓库或 vault 中，可被用户修改。

### 9.5 管理多个 agent 任务

用户同时启动多个任务。看板展示每个任务当前状态、运行 agent、运行耗时和是否需要人工处理。

验收标准：
- 多个任务的状态互不覆盖。
- 卡片能区分运行中、等待 review、失败、已完成。
- 用户可以快速识别阻塞任务。

## 10. 功能需求

### 10.1 看板基础能力

| 编号 | 需求 | 优先级 |
| --- | --- | --- |
| F-001 | 创建 agent Kanban 看板文件 | P0 |
| F-002 | 展示默认四列：`待办`、`开发中`、`待 review`、`已完成` | P0 |
| F-003 | 新增、编辑、删除任务卡片 | P0 |
| F-004 | 拖动任务卡片改变状态 | P0 |
| F-005 | 将看板状态保存为 Markdown | P0 |
| F-006 | 从 Markdown 重新解析并恢复看板 | P0 |
| F-007 | 保留普通 Markdown 可读性 | P0 |

### 10.2 agent 任务字段

| 编号 | 需求 | 优先级 |
| --- | --- | --- |
| F-101 | 任务支持标题、描述、状态 | P0 |
| F-102 | 任务支持 agent 名称或 agent 类型 | P0 |
| F-103 | 任务支持项目路径或工作目录 | P0 |
| F-104 | 任务支持模板 ID | P0 |
| F-105 | 任务支持运行状态：未开始、运行中、成功、失败、已取消 | P0 |
| F-106 | 任务支持日志链接或日志文件路径 | P1 |
| F-107 | 任务支持产物链接，例如 PR、diff、截图、报告 | P1 |
| F-108 | 任务支持 review 状态：待 review、通过、驳回 | P1 |
| F-109 | 任务支持失败原因摘要 | P1 |

### 10.3 agent 适配器

| 编号 | 需求 | 优先级 |
| --- | --- | --- |
| F-201 | 定义统一 Agent Adapter 接口 | P0 |
| F-202 | 支持至少一种本地 agent 工具适配器 | P0 |
| F-203 | 支持配置 agent 命令、参数、工作目录 | P0 |
| F-204 | 启动 agent 前展示确认信息 | P0 |
| F-205 | 支持读取执行结果并回写任务 | P0 |
| F-206 | 支持取消运行中任务 | P1 |
| F-207 | 支持重试失败任务 | P1 |
| F-208 | 支持多 agent 并发限制 | P2 |

### 10.4 任务模板

| 编号 | 需求 | 优先级 |
| --- | --- | --- |
| F-301 | 提供默认模板入口 | P0 |
| F-302 | 支持 Bug 修复模板 | P0 |
| F-303 | 支持功能开发模板 | P0 |
| F-304 | 支持代码 review 模板 | P1 |
| F-305 | 支持文档整理模板 | P1 |
| F-306 | 模板可被用户复制和修改 | P1 |
| F-307 | 模板支持默认列、默认 agent、提示词结构和验收标准 | P1 |

### 10.5 review 工作流

| 编号 | 需求 | 优先级 |
| --- | --- | --- |
| F-401 | agent 成功执行后任务进入 `待 review` | P0 |
| F-402 | 用户可以标记 review 通过 | P0 |
| F-403 | review 通过后任务进入 `已完成` | P0 |
| F-404 | 用户可以驳回任务并填写原因 | P1 |
| F-405 | 驳回后可重新进入 `待办` 或 `开发中` | P1 |
| F-406 | 保留 review 记录 | P1 |

### 10.6 日志与可观察性

| 编号 | 需求 | 优先级 |
| --- | --- | --- |
| F-501 | 每次运行生成 Run 记录 | P0 |
| F-502 | 卡片显示最近一次运行状态 | P0 |
| F-503 | 支持打开运行日志 | P1 |
| F-504 | 支持展示运行耗时 | P1 |
| F-505 | 支持展示验证结果摘要 | P1 |
| F-506 | 支持历史 Run 列表 | P2 |

### 10.7 设置

| 编号 | 需求 | 优先级 |
| --- | --- | --- |
| F-601 | 设置默认 agent 适配器 | P0 |
| F-602 | 设置默认工作目录策略 | P0 |
| F-603 | 设置最大并发数 | P1 |
| F-604 | 设置日志保存目录 | P1 |
| F-605 | 设置模板目录 | P1 |
| F-606 | 设置是否自动流转到 `待 review` | P1 |

## 11. 数据模型草案

### 11.1 Board

```ts
interface AgentKanbanBoard {
  id: string;
  title: string;
  sourcePath: string;
  columns: AgentKanbanColumn[];
  settings: BoardSettings;
}
```

### 11.2 Column

```ts
interface AgentKanbanColumn {
  id: string;
  title: "待办" | "开发中" | "待 review" | "已完成" | string;
  taskIds: string[];
}
```

### 11.3 Task

```ts
interface AgentTask {
  id: string;
  title: string;
  description: string;
  columnId: string;
  agent?: AgentRef;
  workspace?: WorkspaceRef;
  templateId?: string;
  runStatus: "idle" | "running" | "succeeded" | "failed" | "cancelled";
  reviewStatus?: "pending" | "approved" | "rejected";
  runs: AgentRun[];
  createdAt: string;
  updatedAt: string;
}
```

### 11.4 Run

```ts
interface AgentRun {
  id: string;
  taskId: string;
  agentId: string;
  startedAt: string;
  endedAt?: string;
  status: "running" | "succeeded" | "failed" | "cancelled";
  summary?: string;
  logPath?: string;
  artifactLinks?: ArtifactLink[];
  error?: string;
}
```

### 11.5 Template

```ts
interface WorkflowTemplate {
  id: string;
  name: string;
  description: string;
  defaultColumn: string;
  defaultAgentId?: string;
  promptTemplate: string;
  acceptanceCriteria: string[];
  requiredFields: string[];
}
```

## 12. Markdown 存储要求

MVP 阶段应优先采用人类可读的 Markdown 结构，避免只把 JSON 塞进隐藏字段。

建议结构：

```md
# Agent Kanban

## 待办

- [ ] 修复导出失败问题
  - agent: codex
  - workspace: /path/to/project
  - template: bug-fix
  - run_status: idle

## 开发中

## 待 review

## 已完成
```

对于复杂 Run 历史，可以采用以下策略之一：
- 在任务下方保留最近一次运行摘要。
- 将完整运行记录写入同目录下的 sidecar 文件。
- 使用 Obsidian link 指向日志文件或运行报告。

MVP 推荐：Markdown 卡片保留核心状态，完整日志写入独立文件并通过链接引用。

## 13. 交互要求

### 13.1 看板视图

- 第一屏直接展示看板，不做营销式首页。
- 四列在桌面端横向排列。
- 窄屏时允许横向滚动或列折叠。
- 卡片应优先展示任务标题、agent、状态、最近结果。
- agent 运行信息不能压过任务本身。

### 13.2 卡片操作

每张任务卡片至少提供：
- 编辑任务
- 启动 agent
- 查看日志
- 标记 review 通过
- 驳回
- 移动到其他状态

运行中任务应提供：
- 查看实时或最近日志
- 取消运行
- 打开工作目录或相关产物

### 13.3 创建任务

创建任务时应支持：
- 输入标题
- 输入任务描述
- 选择模板
- 选择 agent
- 设置工作目录
- 设置验收标准

### 13.4 状态反馈

任务状态需要清晰区分：
- 未启动
- 正在运行
- 运行成功，等待 review
- 运行失败
- review 通过
- review 驳回

## 14. 权限与安全

本插件会涉及本地命令执行或本地 agent 工具调用，必须把安全边界作为 P0 要求。

要求：
- 首次配置 agent 适配器时，明确展示将执行的命令和工作目录。
- 每次从任务启动 agent 前，至少在 MVP 阶段要求用户确认。
- 不自动执行来自远程或未信任 Markdown 的命令。
- 不把 API key 或凭据写入任务 Markdown。
- 日志中应尽量避免保存敏感环境变量。
- 对工作目录、日志目录、模板目录做路径校验。
- 对失败、取消、权限拒绝提供明确状态，不静默吞掉错误。

## 15. 技术要求

### 15.1 Obsidian 插件要求

- 插件应遵循 Obsidian 社区插件结构。
- 发布产物需要包含 Obsidian 插件所需的 `manifest.json`、`main.js`，以及可选 `styles.css`。
- `manifest.json` 需要声明插件 id、名称、版本、最低 Obsidian 版本、作者和是否 desktop-only。
- 如使用 Node.js 或 Electron API 调用本地命令，插件应标记为 desktop-only。

### 15.2 架构分层

建议分层：
- `plugin`：Obsidian 插件生命周期、命令注册、设置页。
- `board`：Kanban 数据模型、列和任务操作。
- `markdown`：Markdown 解析与序列化。
- `agent`：Agent Adapter 接口、运行状态和结果处理。
- `templates`：任务模板加载、渲染和校验。
- `ui`：看板视图、卡片、弹窗、设置界面。
- `storage`：日志、运行记录、sidecar 文件管理。

### 15.3 agent 适配器接口

适配器至少需要支持：
- `validateConfig()`：校验配置。
- `renderPrompt(task, template)`：渲染任务提示词。
- `startRun(task, context)`：启动 agent。
- `getRunStatus(runId)`：查询状态。
- `cancelRun(runId)`：取消运行。
- `collectResult(runId)`：收集结果。

### 15.4 错误处理

- Markdown 解析失败时，应保留原文件，不做破坏性覆盖。
- agent 启动失败时，任务应保留在原状态或进入失败状态，并显示原因。
- 状态回写失败时，应提示用户并保留内存中的运行结果。
- 插件禁用或 Obsidian 关闭时，不应留下无法识别的半写入文件。

## 16. 阶段规划

### Phase 0：项目骨架

目标：建立可运行的 Obsidian 插件工程。

交付：
- TypeScript 插件骨架
- `manifest.json`
- 构建脚本
- 基础设置页
- 空看板视图

### Phase 1：Markdown-backed Kanban

目标：完成基础看板能力。

交付：
- 四列默认模板
- 任务创建、编辑、拖动
- Markdown 解析和保存
- 普通 Obsidian 文件打开入口

### Phase 2：agent 任务字段与模板

目标：把普通任务扩展为 agent task。

交付：
- agent 字段
- workflow template 格式
- 模板选择弹窗
- 任务卡片 agent 状态展示

### Phase 3：本地 agent 执行

目标：打通至少一个本地 agent 适配器。

交付：
- Agent Adapter 接口
- 默认本地命令适配器
- 启动确认
- 运行结果回写
- 日志链接

### Phase 4：review 与可观察性

目标：形成完整的“待办 -> 开发中 -> 待 review -> 已完成”闭环。

交付：
- review 操作
- 驳回与重新执行
- Run 历史
- 运行耗时、结果摘要、失败原因

### Phase 5：多 agent 与编排增强

目标：支持更复杂的 agent 队列和编排。

交付：
- 多适配器管理
- 并发限制
- 任务依赖
- 失败重试策略
- 外部 issue tracker 预留接口

## 17. MVP 验收清单

- [ ] 插件可以在 Obsidian 中加载。
- [ ] 用户可以创建一个 agent Kanban 文件。
- [ ] 默认显示 `待办`、`开发中`、`待 review`、`已完成` 四列。
- [ ] 用户可以新增任务卡片。
- [ ] 用户可以编辑任务标题和描述。
- [ ] 用户可以拖动任务改变列。
- [ ] 看板内容保存到 Markdown。
- [ ] 重新打开文件后看板状态可恢复。
- [ ] 任务可以选择模板。
- [ ] 任务可以选择 agent。
- [ ] 用户可以从任务启动本地 agent。
- [ ] 启动前有确认。
- [ ] 运行状态能显示在卡片上。
- [ ] agent 成功后任务进入 `待 review`。
- [ ] 用户可以标记 review 通过并移动到 `已完成`。
- [ ] agent 失败时展示失败摘要。
- [ ] 日志或结果可从任务卡片打开。

## 18. 风险与应对

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| Markdown 格式过于复杂 | 用户难以手动编辑，解析容易出错 | MVP 只保存核心状态，复杂运行记录放 sidecar 文件 |
| 本地命令执行有安全风险 | 可能误执行危险命令 | 启动确认、路径校验、适配器白名单、敏感信息不落盘 |
| 不同 agent 工具行为差异大 | 适配成本上升 | 先定义最小 Agent Adapter 接口，按能力渐进扩展 |
| Obsidian 移动端不支持本地命令 | 功能不可用 | 标记 desktop-only 或在移动端禁用 agent 执行能力 |
| 看板 UI 过载 | 卡片信息太多影响任务管理 | 卡片只展示摘要，详情放弹窗或详情面板 |
| 自动状态流转误判 | 任务进入错误阶段 | MVP 保留人工确认，自动流转可配置 |

## 19. 开放问题

- MVP 默认适配哪个本地 agent 工具？
- 是否需要直接支持 Codex CLI、Claude Code、Gemini CLI 等多个适配器？
- 运行日志应保存到 vault 内，还是保存到插件数据目录？
- 任务 Run 历史是否写入 Markdown 主文件，还是 sidecar 文件？
- 是否需要支持从现有 Obsidian Kanban 文件迁移？
- 是否需要兼容上游 Obsidian Kanban 的 Markdown 格式？
- 是否需要在首版提供外部 issue tracker 导入？

## 20. 参考资料

- [obsidian-community/obsidian-kanban](https://github.com/obsidian-community/obsidian-kanban)：Markdown-backed Kanban 插件参考。
- [openai/symphony](https://github.com/openai/symphony)：agent 任务编排和可观察性参考。
- [OpenAI Symphony SPEC](https://github.com/openai/symphony/blob/main/SPEC.md)：长运行编排服务、隔离工作区、工作流配置和运行模型参考。
- [Obsidian Manifest 文档](https://docs.obsidian.md/Reference/Manifest)：Obsidian 插件元数据要求参考。
- [obsidianmd/obsidian-sample-plugin](https://github.com/obsidianmd/obsidian-sample-plugin)：Obsidian 插件工程结构和发布产物参考。
