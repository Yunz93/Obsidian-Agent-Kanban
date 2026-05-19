import { AgentTask } from "../board/types";

/** 根据任务字段生成 Agent 执行 prompt（不再使用工作流模板选择） */
export function renderTaskPrompt(task: AgentTask): string {
  const description = task.description.trim() || "无补充说明。";
  const acceptance = formatAcceptanceCriteria(task);

  return [
    "请在当前仓库中完成下面的任务。",
    "",
    `任务：${task.title}`,
    "",
    "任务内容：",
    description,
    "",
    "验收项：",
    acceptance,
    "",
    "请保持改动聚焦，完成后总结主要改动和验证结果。",
  ].join("\n");
}

function formatAcceptanceCriteria(task: AgentTask): string {
  const criteria = task.acceptanceCriteria?.trim();
  if (criteria) {
    return criteria;
  }

  return "无";
}
