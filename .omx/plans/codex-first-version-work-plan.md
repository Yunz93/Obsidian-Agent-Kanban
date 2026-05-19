# Codex 第一版工作计划

版本：v0.1  
日期：2026-05-18  
依据：[docs/PRD.md](../../docs/PRD.md)  
范围：第一版只支持 Codex，不做多 agent 平台并行接入。

## 1. 第一版目标

第一版要交付一个可在 Obsidian 桌面端运行的 agent Kanban 插件。用户可以在看板中创建任务、选择 Codex 执行、查看运行状态和日志，并把成功任务流转到 `待 review`，人工确认后进入 `已完成`。

第一版的核心闭环：

1. 创建 agent Kanban 看板。
2. 创建任务并保存到 Markdown。
3. 为任务选择 Codex 模板和工作目录。
4. 从卡片启动 Codex。
5. 插件通过 Codex GUI app-server 创建 thread 并提交 turn。
6. 记录运行状态、日志和最终摘要。
7. 成功后进入 `待 review`。
8. 用户 review 通过后进入 `已完成`。

## 2. 范围收敛

### 2.1 必做

- Obsidian 插件基础工程。
- 默认四列：`待办`、`开发中`、`待 review`、`已完成`。
- Markdown-backed 看板读写。
- 基础任务卡片。
- Codex 适配器。
- Codex 执行确认弹窗。
- Codex GUI thread 创建、turn 提交、日志捕获、状态回写。
- 多任务并行的基础调度与冲突防护。
- 默认任务模板：Bug 修复、功能开发。
- review 通过、驳回、重新执行。
- 插件设置：Codex 路径、默认 sandbox、日志目录、默认工作目录策略、最大并行数、同工作区冲突策略。

### 2.2 暂缓

- Claude Code、Gemini CLI、其他 agent 适配器。
- 多 agent 注册中心。
- 任务依赖图。
- 复杂自动编排和依赖调度。
- 同一仓库内的自动分支合并。
- 外部 issue tracker 导入。
- 实时双向终端交互。
- headless `codex exec` 批处理模式。
- 移动端执行能力。

## 3. Codex 集成方案

### 3.1 第一版选择

第一版改为使用 Codex GUI app-server 作为 Codex 适配器的执行入口。

原因：

- `thread/start` 会创建 Codex 持久 thread，GUI 中可见。
- `turn/start` 会把看板任务作为交互式 turn 提交给 Codex。
- 任务结果可通过 app-server notification 追踪。
- 用户可以在 Codex GUI 中看到对应任务，并继续人工接管。

### 3.2 暂不采用 codex exec

`codex exec` 改为暂不采用：

- `codex exec` 只会产生非交互式 CLI 运行。
- 它不会出现在 Codex GUI 的任务列表中。
- 不符合“任务要在 Codex GUI 上能看到提交”的目标。

如果后续需要无 GUI 的批处理模式，可以把 `codex exec` 作为单独的 headless 模式重新加入。

### 3.3 推荐命令形态

插件内部应通过 `child_process.spawn` 调用，避免拼接 shell 字符串。

基础协议：

```text
codex app-server proxy
initialize
thread/start
thread/name/set
turn/start
```

可选参数：

第一版要求 Codex Desktop 已启动，因为 `codex app-server proxy` 需要连接 GUI 的 control socket。

### 3.4 Prompt 输入

任务 prompt 通过 stdin 写入，不作为命令行参数传递。

原因：

- 避免 prompt 中的换行、引号、路径造成参数转义问题。
- 避免敏感任务内容出现在进程列表中。
- 便于模板渲染后直接写入。

## 4. 多任务并行与冲突防护

第一版需要考虑用户同时启动多个 Codex 任务的场景，但不能让多个 Codex 进程无约束地修改同一个工作目录。并行能力分三层处理：

- 允许不同工作区并行。
- 同一工作区默认互斥，必要时排队。
- 后续通过 git worktree 支持同一仓库的隔离并行。

### 4.1 冲突类型

需要防护的冲突包括：

- 两个任务同时修改同一个 Git 仓库，导致 diff 互相覆盖。
- 一个任务正在运行，另一个任务基于过期代码继续生成修改。
- 同一个任务被重复启动，产生多个 Run 写回同一张卡片。
- 多个任务同时写同一个看板 Markdown，导致状态回写丢失。
- 多个任务同时写同一个日志目录或 summary 文件。
- 用户手动编辑 Markdown 时，插件后台运行结果覆盖用户改动。

### 4.2 第一版默认策略

第一版采用保守策略：

| 场景 | 默认行为 |
| --- | --- |
| 不同 workspace | 允许并行，受最大并行数限制 |
| 同一 workspace | 阻止或排队，不允许同时执行 |
| 同一 task | 禁止重复启动 |
| 同一看板文件状态回写 | 串行写入，写前检查版本 |
| Codex 运行失败 | 释放锁，保留日志 |
| Obsidian 重启后存在 running 状态 | 标记为 unknown，需要用户确认后重试或结束 |

默认不自动创建分支、不自动 merge、不自动解决冲突。

### 4.3 锁模型

第一版引入三类锁：

```ts
type LockScope = "task" | "workspace" | "board";

interface RunLock {
  id: string;
  scope: LockScope;
  key: string;
  runId: string;
  taskId: string;
  acquiredAt: string;
  expiresAt?: string;
}
```

锁含义：

- `task`：防止同一任务重复启动。
- `workspace`：防止多个 Codex 同时修改同一个工作目录。
- `board`：防止多个运行结果同时写同一个 Markdown 看板文件。

锁可以先保存在插件内存，并在 `<vault>/.agent-kanban/state/locks.json` 写一份恢复信息。Obsidian 重启后，插件不应直接认为旧锁仍有效，而是把相关任务标记为 `unknown`，提示用户检查。

### 4.4 工作区归一化

启动任务前必须计算 `workspaceKey`：

- 解析为绝对路径。
- 解析 symlink 后的真实路径。
- 如果是 Git 仓库，优先使用 Git root 作为锁 key。
- 如果不是 Git 仓库，使用归一化后的工作目录路径。

这样可以避免 `/repo`、`/repo/subdir`、symlink 路径被误判为不同工作区。

### 4.5 并行队列

第一版提供一个轻量 `RunScheduler`：

- 全局最大并行数默认 `2`。
- 同一 `workspaceKey` 最大并行数默认 `1`。
- 用户启动任务时，如果有冲突，弹窗提供“加入队列”或“取消”。
- 队列只在当前 Obsidian 会话内保证自动推进。
- Obsidian 重启后，队列不自动恢复执行，只保留任务状态。

### 4.6 同仓库并行的后续方案

如果后续需要同一个仓库多个任务真正并行，推荐增加 `isolated-worktree` 模式：

1. 为每个任务创建独立 git worktree。
2. Codex 在 worktree 中执行。
3. 任务完成后生成 diff 或分支链接。
4. 用户 review 后手动应用或合并。

第一版可以预留设置项和数据模型，但不把自动 worktree 合并作为 MVP。

建议未来目录：

```text
<vault>/.agent-kanban/worktrees/<repo-name>/<task-id>-<run-id>/
```

注意：worktree 目录是否放在 vault 内需要再评估。大型仓库放入 vault 可能影响 Obsidian 索引性能，实际实现时更适合提供独立 worktree 根目录设置。

### 4.7 写回冲突防护

看板 Markdown 写回必须遵循：

- 读取文件时记录版本信息或内容 hash。
- 写回前重新读取当前文件。
- 如果文件已被用户或其他进程修改，执行合并式更新，而不是全文件覆盖。
- 合并失败时提示用户，不覆盖当前文件。

第一版可先用任务 `id` 定位卡片，只替换对应任务的元数据块和所在列位置，避免重写整个 Markdown 文件。

### 4.8 UI 提示

当用户启动任务时，确认弹窗必须展示：

- Codex 路径。
- 工作目录。
- workspace 锁状态。
- 当前运行中的同工作区任务。
- 是否会立即运行或加入队列。
- sandbox 模式。

如果检测到同工作区已有任务运行，默认按钮应是“加入队列”，不是“强制启动”。

## 5. 技术拆分

建议代码结构：

```text
src/
  main.ts
  settings/
    settings.ts
    SettingsTab.ts
  board/
    types.ts
    boardState.ts
    boardActions.ts
  markdown/
    parseBoard.ts
    serializeBoard.ts
  templates/
    types.ts
    defaultTemplates.ts
    renderTemplate.ts
  agent/
    types.ts
    AgentAdapter.ts
    codex/
      CodexAdapter.ts
      codexCommand.ts
      codexEvents.ts
  scheduler/
    RunScheduler.ts
    WorkspaceLockManager.ts
    conflictDetection.ts
  runs/
    runStore.ts
    runLogWriter.ts
  ui/
    AgentKanbanView.ts
    TaskCard.ts
    TaskEditModal.ts
    RunConfirmModal.ts
    ReviewModal.ts
```

第一版原则：

- `ui` 不直接调用 Codex 命令，只调用 agent service。
- `agent/codex` 不直接修改看板，只返回运行事件和结果。
- `scheduler` 负责并行队列、锁和冲突检测，不写 Codex 适配器细节。
- `markdown` 只负责解析和序列化，不感知 Codex。
- `runs` 负责日志文件、summary 文件、Run 记录。

## 6. 数据与文件约定

### 6.1 Kanban Markdown

第一版先采用可读 Markdown 结构：

```md
# Agent Kanban

## 待办

- [ ] 修复导出失败问题
  - id: task_abc
  - agent: codex
  - workspace: /path/to/project
  - template: bug-fix
  - run_status: idle

## 开发中

## 待 review

## 已完成
```

约束：

- `id` 必须稳定生成。
- 列标题决定任务状态。
- 复杂 Run 历史不写入主 Markdown。
- 主 Markdown 只保留最近运行摘要和必要链接。

### 6.2 Run 日志

推荐默认目录：

```text
<vault>/.agent-kanban/runs/<task-id>/<run-id>/
  prompt.md
  events.jsonl
  stdout.log
  stderr.log
  summary.md
  result.json
```

说明：

- `prompt.md` 保存最终传给 Codex 的 prompt。
- `events.jsonl` 保存 app-server JSON-RPC response 和 notification。
- `summary.md` 保存最后消息或插件整理后的摘要。
- `result.json` 保存结构化运行结果，供卡片展示。

### 6.3 插件设置

第一版设置项：

```ts
interface AgentKanbanSettings {
  codexPath: string;
  defaultSandbox: "read-only" | "workspace-write";
  defaultWorkspacePolicy: "vault" | "task" | "manual";
  runLogDir: string;
  maxConcurrentRuns: number;
  sameWorkspacePolicy: "queue" | "block";
  autoMoveToReview: boolean;
}
```

默认值：

- `codexPath`: `codex`
- `defaultSandbox`: `workspace-write`
- `defaultWorkspacePolicy`: `manual`
- `runLogDir`: `.agent-kanban/runs`
- `maxConcurrentRuns`: `2`
- `sameWorkspacePolicy`: `queue`
- `autoMoveToReview`: `true`

## 7. 阶段计划

### Phase 0：插件工程骨架

目标：建立可运行、可构建、可加载的 Obsidian 插件。

任务：

- 初始化 TypeScript 插件工程。
- 增加 `manifest.json`、`versions.json`、`styles.css`。
- 配置构建脚本。
- 实现 `main.ts` 插件入口。
- 注册一个 `agent-kanban-view`。
- 增加基础设置页。

产物：

- 插件能在 Obsidian 中启用。
- 命令面板可打开空看板视图。
- 设置页可看到 Codex 基础配置。

验收：

- `npm run build` 成功。
- Obsidian 能加载 `main.js` 和 `manifest.json`。
- 打开视图不报错。

### Phase 1：Markdown-backed Kanban

目标：实现不依赖 Codex 的基础看板能力。

任务：

- 定义 `Board`、`Column`、`Task` 类型。
- 实现默认四列模板。
- 实现 Markdown 解析。
- 实现 Markdown 序列化。
- 实现任务新增、编辑、删除。
- 实现任务移动列。
- 实现打开或创建 agent Kanban 文件。

产物：

- 用户可以创建一个看板文件。
- 任务可以在四列之间移动。
- 文件重新打开后状态能恢复。

验收：

- 默认列名完全为 `待办`、`开发中`、`待 review`、`已完成`。
- Markdown 可人工阅读。
- 解析失败不覆盖原文件。

### Phase 2：Codex 任务模型与模板

目标：把普通任务扩展为 Codex 可执行任务。

任务：

- 扩展任务字段：`agent`、`workspace`、`template`、`run_status`、`last_run`。
- 定义模板类型。
- 内置 Bug 修复模板。
- 内置功能开发模板。
- 实现模板渲染。
- 实现任务编辑弹窗中的 Codex 字段。

产物：

- 卡片能展示 Codex、工作目录、运行状态。
- 创建任务时可以选择模板。
- 模板能生成完整 prompt。

验收：

- 未选择 Codex 的任务仍可作为普通任务使用。
- 模板渲染结果可预览。
- 工作目录为空时不能启动 Codex。

### Phase 3：Codex GUI Adapter

目标：打通 Codex GUI app-server 的 thread/turn 执行链路。

任务：

- 定义 `AgentAdapter` 接口。
- 实现 `CodexAdapter`。
- 实现 `RunScheduler`。
- 实现 `WorkspaceLockManager`。
- 实现 `workspaceKey` 归一化。
- 实现同任务重复启动拦截。
- 实现同工作区运行冲突检测。
- 实现 `codexPath` 校验。
- 使用 `spawn` 调用 `codex app-server proxy`。
- 通过 JSON-RPC 调用 `thread/start` 创建 GUI 可见任务。
- 通过 JSON-RPC 调用 `turn/start` 提交 prompt。
- 捕获 stdout、stderr。
- 解析 app-server response 和 notification。
- 保存日志文件。
- 生成 Run 记录。

产物：

- 用户可以从卡片启动 Codex。
- 卡片状态从 `idle` 变为 `running`。
- 不同工作区任务可以并行运行。
- 同一工作区任务默认进入队列或被阻止。
- 执行结束后显示成功或失败。
- 日志可以从卡片打开。

验收：

- 启动前必须显示确认弹窗。
- 确认弹窗显示当前 workspace 锁状态。
- 同一任务不能重复启动。
- 同一 workspace 默认不能同时运行两个 Codex。
- 不允许使用 `danger-full-access` 作为默认 sandbox。
- Codex GUI 未启动时给出明确错误。
- Codex 不存在时给出明确错误。
- 运行失败时任务不丢失。

### Phase 4：状态流转与 review 闭环

目标：形成第一版完整使用闭环。

任务：

- 启动 Codex 后任务移动到 `开发中`。
- Codex 成功后任务移动到 `待 review`。
- Codex 失败时保留在 `开发中` 或标记失败。
- 支持 review 通过。
- 支持 review 驳回。
- 支持驳回后重新执行。
- 卡片展示最近一次结果摘要。

产物：

- 用户能完成 `待办 -> 开发中 -> 待 review -> 已完成`。
- 失败任务能看到错误原因。
- review 记录能保留。

验收：

- 成功任务不会直接进入 `已完成`。
- review 通过才进入 `已完成`。
- 驳回原因写入任务或 Run 记录。
- 重新执行会创建新的 Run，不覆盖旧日志。

### Phase 5：第一版打磨

目标：让 MVP 可实际自用。

任务：

- 补齐空状态、加载状态、错误状态。
- 增加日志目录打开入口。
- 增加 Codex 配置检查命令。
- 增加基础样式。
- 补充 README 使用说明。
- 补充 docs 中的 Codex 第一版设计说明。
- 做一次端到端手动验收。

产物：

- 文档说明如何安装、配置、创建任务、启动 Codex。
- UI 能覆盖常见异常。
- 第一版可以在本地 vault 中试用。

验收：

- 从空 vault 安装插件后能完成一个 Codex 任务闭环。
- 失败任务和成功任务都有可追溯日志。
- README 与实际功能一致。

## 8. 任务优先级

### P0

- 插件能加载。
- 看板能创建、保存、恢复。
- 默认四列。
- 任务创建、编辑、移动。
- Codex 配置。
- Codex 启动确认。
- Codex GUI thread 创建与 turn 提交。
- 同任务重复启动拦截。
- 同 workspace 运行锁。
- 不同 workspace 基础并行。
- 日志记录。
- 成功进入 `待 review`。
- review 通过进入 `已完成`。

### P1

- 失败重试。
- 驳回原因。
- 日志目录打开。
- 模板预览。
- 最近运行摘要。
- Codex 路径检查。
- 队列等待状态展示。
- Obsidian 重启后 unknown run 状态恢复提示。

### P2

- 运行历史详情页。
- git worktree 隔离并行。
- 多任务并发高级策略。
- 任务复制。
- 自定义模板目录。
- 更完整的 Codex JSONL 事件解析。

## 9. 第一版验收用例

### 用例 1：创建看板

步骤：

1. 启用插件。
2. 执行“创建 Agent Kanban”命令。
3. 创建新 Markdown 文件。

期望：

- 文件中有四个默认列。
- 看板视图正常打开。

### 用例 2：创建普通任务

步骤：

1. 在 `待办` 新增任务。
2. 输入标题和描述。
3. 保存。
4. 重新打开文件。

期望：

- 任务仍在 `待办`。
- Markdown 内容可读。

### 用例 3：启动 Codex 任务

步骤：

1. 给任务设置 Codex、工作目录、模板。
2. 点击“启动 Codex”。
3. 确认执行信息。
4. 等待执行结束。

期望：

- 任务进入 `开发中`。
- 运行中状态可见。
- 成功后进入 `待 review`。
- 有日志文件和结果摘要。

### 用例 4：失败处理

步骤：

1. 设置不存在的工作目录。
2. 点击“启动 Codex”。

期望：

- 插件拒绝启动或显示明确错误。
- 任务内容不丢失。
- 不生成破损 Markdown。

### 用例 5：review 通过

步骤：

1. 打开 `待 review` 任务。
2. 查看摘要和日志。
3. 点击“通过”。

期望：

- 任务进入 `已完成`。
- review 状态写回。

### 用例 6：review 驳回并重试

步骤：

1. 打开 `待 review` 任务。
2. 填写驳回原因。
3. 重新执行 Codex。

期望：

- 驳回原因被记录。
- 新执行生成新的 Run。
- 旧日志保留。

### 用例 7：多任务并行与冲突防护

步骤：

1. 创建两个 Codex 任务，分别设置不同工作目录。
2. 同时启动两个任务。
3. 创建第三个任务，设置为第一个任务相同的工作目录。
4. 在第一个任务运行中启动第三个任务。

期望：

- 前两个不同工作目录任务可以并行运行。
- 第三个同工作目录任务不会立即并行执行。
- 插件提示当前工作区已有运行中任务。
- 用户可以选择加入队列或取消。
- 任务日志目录互不覆盖。

## 10. 实施顺序建议

建议按以下顺序执行：

1. Phase 0：先让插件工程跑起来。
2. Phase 1：先做纯 Kanban，不接 Codex。
3. Phase 2：加入 Codex 字段和模板，但先只预览 prompt。
4. Phase 3：接入 Codex GUI app-server，完成交互式运行链路。
5. Phase 4：完善状态流转和 review。
6. Phase 5：补文档、样式、错误状态和手动验收。

不要先做 Codex 调用再补看板模型。看板数据模型一旦不稳定，后续状态回写和日志关联会反复返工。

## 11. 关键决策

### 11.1 第一版只支持 Codex

`AgentAdapter` 仍然保留接口，但 UI 和设置只暴露 Codex。这样可以避免第一版设计被“未来多 agent”拖慢，同时不堵死后续扩展。

### 11.2 第一版 desktop-only

因为需要调用本地 `codex` 命令，第一版应标记为 desktop-only。移动端可以查看 Markdown，但不提供启动 agent 能力。

### 11.3 第一版日志放 vault 内

默认日志目录使用 `<vault>/.agent-kanban/runs`。这样日志、任务和 Obsidian 知识库在同一个上下文中，便于追踪和备份。

### 11.4 第一版不自动完成任务

Codex 成功只进入 `待 review`，不直接进入 `已完成`。`已完成` 必须由用户人工确认。

### 11.5 第一版不支持 danger-full-access

默认只提供 `read-only` 和 `workspace-write`。如未来支持更高权限，也必须作为显式高级配置处理。

### 11.6 第一版默认同工作区互斥

不同工作区可以并行，同一个 Git root 或归一化工作目录默认只能运行一个 Codex 任务。这样牺牲一部分吞吐量，但能避免多个 agent 同时修改同一批文件造成不可控冲突。

### 11.7 同仓库并行走 worktree，不走强制并发

如果用户确实需要同一个仓库多个任务并行，后续应通过 git worktree 隔离执行，而不是允许多个 Codex 直接在同一个工作目录里并行修改。

## 12. 开放问题

- app-server notification 字段需要在真实任务中抽样确认后再定最终解析策略。
- 是否需要允许用户选择 Codex model。
- 是否需要支持 `--profile`。
- 是否需要支持 `--skip-git-repo-check` 作为任务级开关。
- 运行日志目录是否应该默认隐藏在 vault 根目录，还是放到当前看板同级目录。
- review 驳回后默认回到 `待办` 还是停留在 `待 review` 并显示 rejected。
- 同工作区冲突时，除默认“加入队列”外，是否需要允许用户配置为“直接阻止启动”。
- worktree 根目录应该默认放在哪里，才能避免 Obsidian 索引大型仓库。
- 是否需要在任务中声明预期修改路径，用于更细粒度的冲突预判。

## 13. 下一步

如果确认该计划，建议下一步执行 Phase 0：

- 搭建 Obsidian TypeScript 插件骨架。
- 实现空看板视图。
- 实现设置页中的 Codex 路径和 sandbox 配置。
- 确认本地构建命令。
