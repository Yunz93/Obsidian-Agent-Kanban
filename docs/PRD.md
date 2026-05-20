# Obsidian Agent Kanban PRD

版本：v0.2  
日期：2026-05-20  
状态：草案（已对齐 agent 时代控制面定位）  
文档语言：中文

## 1. 背景

AI coding agent 正在从「单次对话工具」演进为「可并行执行任务的本地工作单元」。当用户同时启动多个 agent 处理不同任务时，核心问题不再是「怎么让 agent 写代码」，而是：

- **现在有几件事在跑？**
- **哪件需要我介入？**
- **产物和证据在哪、能否验收？**
- **哪些可以归档进知识库？**

现有 Obsidian Kanban 插件证明了 Markdown-backed Kanban 在 Obsidian 内的可行性；OpenAI Symphony 则提供了隔离执行、工作流配置与可观察性的参考。本项目结合二者：在 Obsidian 内提供 **面向本地多 agent 的人机协作控制面**，用 Kanban 呈现生命周期，用 Markdown 持久化，用适配层对接本地 agent 运行时。

## 2. 产品定位

### 2.1 一句话

Obsidian Agent Kanban 是 **Obsidian 内的本地 agent 工作流控制面**：让人在约 10 秒内判断「谁在跑、谁等我、谁可归档」，并在 review 闸门处完成验收与沉淀。

### 2.2 核心定位

| 维度 | 定位 |
| --- | --- |
| 是什么 | 人机协作的可视化与闸门层，不是 agent runtime 替代品 |
| 不是什么 | 个人 GTD、聊天窗口替代品、云端多人协作平台 |
| 数据 | Markdown 优先，运行证据 sidecar，vault 内可 diff、可链接 |
| 执行 | 通过 Agent Adapter 对接 Codex / Cursor 等本地工具 |
| 编排 | 预置工作流模板 + 列级状态机，而非复杂 DAG 引擎（中期再扩展） |

### 2.3 设计原则（agent 时代）

1. **可观察优先于可拖动**：列位置应主要由运行态与 review 态驱动；手拖是覆盖手段，不是唯一真相来源。
2. **Review 是一等公民**：agent 产出默认进入 `待 review`；通过/驳回/返工有记录，不静默合并。
3. **证据链默认存在**：每次 Run 有日志目录、对话溯源、摘要与错误；卡片只展示摘要，详情进 sidecar。
4. **原生 Session 与无人值守分离**：交互式开发走原生 GUI 会话；批跑可走等待模式，不混用同一套心智模型。
5. **并行有边界**：多 workspace 可并行；同 workspace 互斥或排队，避免 agent 互相踩目录。
6. **卡片可读**：agent 元数据不得压过任务标题；阻塞/需关注信息用徽章表达，不堆正文。

## 3. 目标用户

### 3.1 主要用户

- 使用 Obsidian 管理项目、笔记和研发任务的个人开发者。
- 同时使用多个本地 coding agent（Codex Desktop、Cursor 等）的开发者。
- 希望把 agent 任务、执行证据、review 结论沉淀到本地知识库的人。

### 3.2 次要用户

- 小型团队中的 reviewer（通过共享 vault 或导出 Markdown 协作，非实时协同）。
- 希望将 agent 工作流模板化、复用的 power user。

## 4. 用户问题

| 问题 | 控制面应如何回应 |
| --- | --- |
| 任务入口分散 | 看板为统一入口；任务可链到 vault 笔记、issue key |
| 状态不可见 | 列 + 运行态徽章 + 看板级「需关注」汇总 |
| 运行证据分散 | Run 目录、`dialog.jsonl`、Diff/Commit 从 review 列直达 |
| 模板不可复用 | Workflow Template：提示词结构 + 验收项 + 默认 agent |
| 本地上下文难沉淀 | 完成后 `已归档`，保留 Markdown 与运行链接 |

## 5. 产品目标

### 5.1 MVP 目标（已部分实现，持续打磨控制面体验）

- Obsidian 内 agent Kanban 视图，默认五列（见 §8.2）。
- Markdown-backed 读写，核心状态在卡片内，完整 Run 在 sidecar。
- 任务卡片展示 agent、运行态、review 态、最近摘要。
- 至少一种本地 agent 适配器；**当前已实现 Codex、Cursor**。
- 从卡片触发执行并回写状态；支持 **原生 Session** 与 **等待模式**。
- 预置任务模板；review 通过/驳回/返工；`已归档` 沉淀。

### 5.2 中期目标（控制面增强）

- 看板级 **需关注（Attention）** 视图：待 review、失败、排队过久、in_session 待确认开发完成。
- 运行态与列位置 **冲突检测**（手拖与 runtime 不一致时提示）。
- 多适配器并存与按任务选择 agent（设置级已有 provider，任务级扩展）。
- 验证结果摘要（测试、lint）与产物链接结构化字段。
- 按模板批量建任务；失败重试策略可配置。

### 5.3 长期目标

- Obsidian 内本地 agent 工作台：跨项目看板、依赖与并发策略、与外部 issue 单向同步。
- 在保持本地优先前提下，可选只读同步到外部 tracker。

## 6. 非目标

- 完整云端实时多人协作。
- 绑定单一商业 agent 平台。
- 在插件内实现大型 agent runtime（只负责调度、展示、适配）。
- 自动合并代码或自动发布（可提供 Diff/Commit 辅助，决策在人）。
- 用看板替代 Agent 原生 GUI 内的 Plan/多轮对话（应 handoff 而非复制）。

## 7. 成功指标

### 7.1 控制面指标（新增，优先于「会拖卡片」）

- 用户打开看板后 **10 秒内** 能回答：几个在跑、几个待我 review、几个失败/阻塞。
- 「需关注」任务从列表到打开日志/会话 **≤ 2 次点击**。
- 原生 Session 任务在 Codex idle 后，用户知道要点「开发完成」才进入 `待 review`（有文案/徽章提示）。

### 7.2 功能成功指标

- 5 分钟内创建第一个 agent 看板。
- 从看板启动 agent，状态、时间、摘要回写卡片。
- 从卡片打开最近一次 Run 目录或对话溯源。
- review 通过后进入 `已完成`，归档后进入 `已归档`。

### 7.3 体验成功指标

- Markdown 人类可读；agent 元数据有固定字段顺序，便于手改。
- 默认模板覆盖常见开发任务，而非空白卡片。
- `已归档` 列默认可折叠，不干扰日常扫视。

### 7.4 技术成功指标

- Agent Adapter 可替换；状态回写失败不破坏原 Markdown。
- 本地命令执行有确认与路径校验；desktop-only 明确标注。

## 8. 核心概念

### 8.1 Board

Board 对应一个 Markdown 文件，包含列、任务、看板级配置（可选）。

### 8.2 Column（默认工作流）

默认五列，与仓库术语一致：

| 列 | 语义 | 典型进入条件 |
| --- | --- | --- |
| `待办` | 已登记，未执行 | 新建、驳回返工 |
| `开发中` | agent 执行或原生会话进行中 | 启动执行、重新执行 |
| `待 review` | 产出待人工验收 | 执行成功或用户点「开发完成」 |
| `已完成` | 验收通过，可沉淀 | review 通过 |
| `已归档` | 历史任务，降低干扰 | 用户主动归档 |

用户可扩展自定义列，但 **自动流转、模板、统计优先支持以上五列**。

### 8.3 三维状态模型（重要）

任务同时存在三个正交维度，避免混为一谈：

```text
列位置（column）     → 工作流阶段，面向人扫视
运行态（runStatus） → 对接 agent runtime
验收态（reviewStatus）→ 人工闸门
```

**列位置** 由工作流规则 + 用户操作共同决定；**运行态** 以适配器回写为准；**验收态** 仅在 `待 review` 及之后有意义。

#### 8.3.1 runStatus 枚举

| 值 | 含义 |
| --- | --- |
| `idle` | 未运行 |
| `queued` | 同 workspace 排队 |
| `running` | 插件侧等待/监控运行中 |
| `in_session` | 原生 Session：任务已 handoff 至 Agent GUI，等待人在 GUI 内完成 |
| `succeeded` / `failed` / `cancelled` / `unknown` | 终态或需恢复 |

#### 8.3.2 reviewStatus 枚举

| 值 | 含义 |
| --- | --- |
| `pending` | 待验收 |
| `approved` | 通过 |
| `rejected` | 驳回，应保留原因 |

### 8.4 Agent Adapter

插件与本地 agent 的边界层：`validateConfig`、`renderPrompt`、`startRun`、`getRunStatus`、`cancelRun`、`collectResult` 等。

**当前实现**：Codex（GUI app-server / thread）、Cursor（CLI + IDE handoff）。

### 8.5 Workflow Template

可复用任务模式：默认列、默认 agent、提示词骨架、验收项、推荐执行模式。

### 8.6 Run

一次执行记录。目录约定：`.agent-kanban/runs/{taskId}/{runId}/`，含 `session.json`、`dialog.jsonl`、`events.jsonl`、`result.json` 等（按适配器略有差异）。

### 8.7 Attention（需关注）

产品层抽象，不一定单独存字段，可由规则聚合：

- `待 review` 且 `reviewStatus === pending`
- `开发中` 且 `failed` / `rejected`
- `开发中` 且 `in_session` 超过阈值未点「开发完成」（中期）
- `queued` 超过阈值（中期）

## 9. 用户场景

### 9.1 创建 agent 任务

用户新建任务，选模板，填描述与验收项，选 workspace 与 agent。任务进入 `待办`。未配置 agent 时仍可作为普通 Kanban 卡片。

### 9.2 启动执行（两种模式）

**原生 Session（默认）**

1. 用户确认执行 → 任务进 `开发中`，`runStatus = in_session`。
2. 插件创建/绑定 thread 或 chat，打开 Codex Desktop / Cursor IDE。
3. 用户在原生 GUI 内 Plan、多轮修改；看板显示「开发中 · 会话中」。
4. Codex 需 thread idle 后，用户点击 **「开发完成」** → 进入 `待 review`。
5. 等待模式：插件阻塞至 run 结束，再按配置进入 `待 review`（适合无人值守）。

**等待模式**

- 插件阻塞等待 agent 结束，自动更新运行态与列（可配置 `autoMoveToReview`）。

### 9.3 验收与沉淀

用户在 `待 review` 查看 Diff、运行历史、对话溯源，执行 Commit（可选），Review 通过 → `已完成` → 归档 → `已归档`。

### 9.4 并行与冲突

多任务不同 workspace 可并行（受 `maxConcurrentRuns` 限制）。同一 workspace 默认 **排队** 或 **阻止** 第二个任务，避免并发写同一目录。

### 9.5 快速扫视「谁需要我」

用户打开看板，顶部或筛选器展示：待 review 数量、失败数量、排队/in_session 提示，点击直达对应卡片。

## 10. 功能需求

### 10.1 看板基础能力

| 编号 | 需求 | 优先级 | 状态 |
| --- | --- | --- | --- |
| F-001 | 创建 agent Kanban 看板文件 | P0 | 已实现 |
| F-002 | 默认五列：`待办`…`已归档` | P0 | 已实现 |
| F-003 | 新增、编辑、删除任务 | P0 | 已实现 |
| F-004 | 拖动改变列（手调覆盖） | P0 | 已实现 |
| F-005 | Markdown 保存与解析恢复 | P0 | 已实现 |
| F-006 | Markdown 人类可读 | P0 | 已实现 |
| F-008 | 看板级「需关注」汇总与筛选 | P1 | 已实现 |
| F-009 | `已归档` 列默认可折叠 | P2 | 已实现 |

### 10.2 agent 任务字段

| 编号 | 需求 | 优先级 | 状态 |
| --- | --- | --- | --- |
| F-101 | 标题、描述、状态列 | P0 | 已实现 |
| F-102 | agent 提供方（codex / cursor） | P0 | 已实现 |
| F-103 | workspace / 工作目录 | P0 | 已实现 |
| F-104 | 模板 ID | P0 | 已实现 |
| F-105 | runStatus 全枚举含 `in_session`、`queued` | P0 | 已实现 |
| F-106 | 日志路径、最近 Run ID | P0 | 已实现 |
| F-107 | 产物链接（PR、diff 等） | P1 | 部分（Diff/Commit） |
| F-108 | reviewStatus | P0 | 已实现 |
| F-109 | 失败/驳回原因 | P0 | 已实现 |
| F-110 | 验收项 `acceptanceCriteria` | P0 | 已实现 |
| F-111 | 会话 handoff：`codexThreadId` / `cursorChatId` / `agentHandoffCommand` | P0 | 已实现 |
| F-112 | 结构化验证结果摘要 | P2 | 待做 |

### 10.3 agent 适配器

| 编号 | 需求 | 优先级 | 状态 |
| --- | --- | --- | --- |
| F-201 | 统一 Agent Adapter 接口 | P0 | 已实现 |
| F-202 | Codex 适配器（GUI app-server） | P0 | 已实现 |
| F-203 | Cursor 适配器 | P0 | 已实现 |
| F-204 | 启动前确认 | P0 | 已实现 |
| F-205 | 结果回写 | P0 | 已实现 |
| F-206 | 取消运行 | P1 | 部分 |
| F-207 | 失败重试 | P0 | 已实现 |
| F-208 | 最大并发 + 同 workspace 策略 | P0 | 已实现 |
| F-209 | 执行模式：`native_session` / `wait` | P0 | 已实现 |
| F-210 | stale run 恢复（重启 Obsidian 后） | P1 | 已实现 |

### 10.4 任务模板

| 编号 | 需求 | 优先级 |
| --- | --- | --- |
| F-301 | 默认模板入口 | P0 |
| F-302 | Bug 修复 | P0 |
| F-303 | 功能开发 | P0 |
| F-304 | 代码 review | P1 |
| F-305 | 文档整理 | P1 |
| F-307 | 模板含默认列、agent、提示词、验收项 | P1 |

### 10.5 review 工作流

| 编号 | 需求 | 优先级 | 状态 |
| --- | --- | --- | --- |
| F-401 | 成功后进入 `待 review`（可配置） | P0 | 已实现 |
| F-402 | review 通过 | P0 | 已实现 |
| F-403 | 通过后 `已完成` | P0 | 已实现 |
| F-404 | 驳回 + 原因 | P0 | 已实现 |
| F-405 | 驳回后返工 `待办`/`开发中` | P0 | 已实现 |
| F-406 | review 记录保留 | P1 | 部分 |
| F-407 | `待 review` 列：Diff、Commit、Review 入口 | P0 | 已实现 |
| F-408 | 归档至 `已归档` | P0 | 已实现 |

### 10.6 日志与可观察性

| 编号 | 需求 | 优先级 | 状态 |
| --- | --- | --- | --- |
| F-501 | 每次 Run 独立目录 | P0 | 已实现 |
| F-502 | 卡片展示最近运行摘要 | P0 | 已实现 |
| F-503 | 打开日志 / 对话溯源 | P0 | 已实现 |
| F-504 | 运行耗时 | P1 | 部分 |
| F-505 | 验证结果摘要 | P2 | 待做 |
| F-506 | 历史 Run 列表 UI | P1 | 已实现 |

### 10.7 控制面体验（新增）

| 编号 | 需求 | 优先级 | 说明 |
| --- | --- | --- | --- |
| F-701 | 卡片 **需关注** 徽章（待 review / 失败 / 会话中 / 排队） | P1 | 已实现 |
| F-702 | 看板顶栏统计：各需关注类型数量 | P1 | 已实现 |
| F-703 | 手拖列与 runStatus 冲突提示 | P2 | 待做 |
| F-704 | `in_session` 操作引导（开发完成 / 打开 Agent） | P0 | 已实现 |
| F-705 | 阻塞任务筛选（失败、驳回、queued 过久） | P1 | 部分（类型筛选已实现，过久阈值待做） |

### 10.8 设置

| 编号 | 需求 | 优先级 | 状态 |
| --- | --- | --- | --- |
| F-601 | 默认 agent 提供方 | P0 | 已实现 |
| F-602 | 默认工作目录策略 | P0 | 已实现 |
| F-603 | 最大并发数 | P0 | 已实现 |
| F-604 | 日志目录 | P0 | 已实现 |
| F-605 | 模板目录 | P1 | 部分 |
| F-606 | 成功后自动进 `待 review` | P0 | 已实现 |
| F-607 | 执行模式默认项 | P0 | 已实现 |
| F-608 | 同 workspace 策略 queue/block | P0 | 已实现 |
| F-609 | Codex/Cursor 命令路径（含 Homebrew 回退） | P0 | 已实现 |

## 11. 优化设计清单（v0.2 起按优先级落地）

以下按「agent 时代控制面」整理的 **产品设计优化**，与 §10 需求编号对应。

### P0 — 与定位强相关，尽快统一体验

1. **统一五列叙事**：对外文档、模板、验收清单全部使用五列；PRD 与 AGENTS.md、README 一致。（本文档已同步）
2. **in_session 心智模型**：卡片主文案区分「运行中」「会话中待确认」「等待 review」；详情区固定 handoff 说明。（部分已实现，需统一视觉层级）
3. **Review 列工具链**：Diff → Commit → Review 保持为 `待 review` 默认路径，不在其他列分散。（已实现，保持）

### P1 — 控制面差异化

4. **Attention 顶栏**：`待 review` N · 失败 M · 排队 K · 会话中 J`，点击筛选列内卡片。
5. **卡片徽章体系**：颜色/文案约定——`需验收`、`失败`、`排队`、`会话中`；正文仅保留标题 + 一行摘要 + agent 名。
6. **打开 Agent 一键回连**：`reopenAgent` 对所有 in_session / 有 threadId 的任务可见。（已实现，可扩展到失败恢复）
7. **Stale run 提示**：重启后 `unknown` 任务在顶栏提示「需确认状态」。（recover 已有，补 UI）

### P2 — 编排与沉淀

8. **归档策略**：`已完成` 超过 N 天提示归档；`已归档` 默认折叠。
9. **验证摘要字段**：模板可选填「验证命令」，Run 结束写入 `result.json` 摘要区。
10. **手拖冲突检测**：列与 runStatus 不一致时角标警告，不自动改 runtime。
11. **任务级 agent 选择**：覆盖全局 `agentProvider`，便于同板多 agent。

### P3 — 长期

12. 任务依赖与并发策略配置化；外部 issue 只读导入。

## 12. 数据模型

### 12.1 Task（与实现对齐）

```ts
interface AgentTask {
  id: string;
  title: string;
  description: string;
  acceptanceCriteria?: string;
  columnId: string;
  agent?: "codex" | "cursor";
  workspace?: string;
  templateId?: string;
  runStatus:
    | "idle"
    | "queued"
    | "running"
    | "in_session"
    | "succeeded"
    | "failed"
    | "cancelled"
    | "unknown";
  reviewStatus?: "pending" | "approved" | "rejected";
  lastRunId?: string;
  codexThreadId?: string;
  codexTurnId?: string;
  cursorChatId?: string;
  agentHandoffCommand?: string;
  lastRunSummary?: string;
  lastRunLogPath?: string;
  lastError?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}
```

### 12.2 Run / Board / Template

与 v0.1 草案一致，Run 增加 `threadId` / `turnId`（Codex）等适配器字段；Board 无强制全局 settings 块，优先插件设置 + Markdown 卡片字段。

## 13. Markdown 存储要求

- 卡片内保留：**核心工作流字段**（agent、workspace、template、run_status、review_status、最近摘要、会话 id）。
- 完整 Run、对话：` .agent-kanban/runs/...`，卡片用 `last_run_log` 或等价字段链接。
- 字段命名稳定、顺序建议固定，便于人工 diff。
- 示例：

```md
## 开发中

- [ ] 修复导出失败
  - agent: codex
  - workspace: /path/to/project
  - template: bug-fix
  - run_status: in_session
  - codex_thread_id: thread-xxx
```

## 14. 交互要求

### 14.1 看板视图

- 第一屏即看板；顶栏预留 Attention 统计（P1）。
- 五列横向排列；`已归档` 可折叠（P2）。
- 卡片层级：**标题 > 需关注徽章 > 一行摘要 > agent/workspace 弱信息**。

### 14.2 按列的主操作（与实现一致）

| 列 | 主操作 |
| --- | --- |
| 待办 | 执行 |
| 开发中 | 开发完成（in_session）/ 重新执行（失败）/ 打开 Agent |
| 待 review | Commit、Review、Diff、任务详情 |
| 已完成 | 归档 |
| 已归档 | 运行历史、任务详情 |

### 14.3 状态反馈

用户应能区分：未启动、排队、运行中、原生会话中、待 review、失败、驳回、已通过、已归档。

## 15. 权限与安全

与 v0.1 相同，补充：

- 原生 Session 仍须每次执行前确认（MVP）。
- handoff 命令与 thread id 写入 Markdown 时，不包含密钥。
- macOS GUI 下 PATH 受限：支持 Homebrew 路径回退 + 设置页完整路径。

## 16. 技术要求

### 16.1 架构分层

`plugin` · `board` · `markdown` · `agent` · `session` · `scheduler` · `runs` · `templates` · `ui` · `settings`

### 16.2 Agent Adapter 最小接口

`validateConfig` · `renderPrompt` · `startRun` · `getRunStatus` · `cancelRun` · `collectResult`

### 16.3 错误处理

- 解析失败不覆盖原文件；回写失败保留内存态并提示；Obsidian 退出时避免半写入。

## 17. 阶段规划

| 阶段 | 目标 | 交付 |
| --- | --- | --- |
| Phase 0–1 | 骨架 + Markdown Kanban | 五列、读写、拖动 |
| Phase 2 | agent 字段与模板 | 验收项、模板弹窗 |
| Phase 3 | 本地执行 | Codex + Cursor、双执行模式、调度与锁 |
| Phase 4 | review 闭环 | Diff/Commit/Review、归档、Run 历史 |
| **Phase 4.5** | **控制面体验** | Attention 顶栏、徽章、筛选、冲突提示 |
| Phase 5 | 编排增强 | 任务级 agent、依赖、issue 导入 |

## 18. MVP 验收清单

- [ ] 五列默认模板，含 `已归档`
- [ ] Codex 或 Cursor 可执行并回写 `in_session` / 终态
- [ ] 原生 Session：开发完成 → `待 review`
- [ ] 等待模式：跑完自动进 `待 review`（可配置）
- [ ] review 通过 → `已完成` → 归档 → `已归档`
- [ ] Run 目录可打开，含对话溯源
- [ ] 同 workspace 排队/阻止生效
- [x] **P1** Attention 顶栏与需关注徽章
- [x] **P2** `已归档` 列默认折叠

## 19. 风险与应对

| 风险 | 应对 |
| --- | --- |
| 用户把看板当 GTD，不连 agent | 强化控制面指标与 Attention，模板默认带 agent 字段 |
| in_session 用户不知要点「开发完成」 | 徽章 + 详情固定文案 + Codex idle 检测提示 |
| 手拖造成状态假象 | P2 冲突角标；文档说明列以工作流为准 |
| 卡片信息过载 | 摘要 + 徽章；详情/历史进弹窗 |
| 多 agent 行为差异 | 适配器能力矩阵文档化，UI 按能力显示按钮 |

## 20. 开放问题

- 验证命令是否作为模板一等字段，还是仅文档约定？
- `已完成` 自动归档的天数默认值？
- 是否提供从 obsidian-kanban 格式的只读导入？
- 团队场景是否需要在 vault 外用 Git 同步看板文件即可，还是要专用导出？

## 21. 参考资料

- [obsidian-community/obsidian-kanban](https://github.com/obsidian-community/obsidian-kanban)
- [openai/symphony](https://github.com/openai/symphony)
- [OpenAI Symphony SPEC](https://github.com/openai/symphony/blob/main/SPEC.md)
- [Obsidian Manifest 文档](https://docs.obsidian.md/Reference/Manifest)
- [obsidianmd/obsidian-sample-plugin](https://github.com/obsidianmd/obsidian-sample-plugin)

## 附录 A：v0.1 → v0.2 变更摘要

| 项 | v0.1 | v0.2 |
| --- | --- | --- |
| 定位 | Kanban 管理 agent 任务 | **人机协作控制面** |
| 默认列 | 四列 | **五列（含已归档）** |
| 状态模型 | 列为主 | **列 + runStatus + reviewStatus** |
| 执行模式 | 未区分 | **native_session / wait** |
| 适配器 | 至少一种 | **Codex + Cursor（已实现）** |
| 成功指标 | 会用看板 | **10 秒回答「谁需要我」** |
| 新增需求 | — | **§10.7 控制面体验、§11 优化清单** |
