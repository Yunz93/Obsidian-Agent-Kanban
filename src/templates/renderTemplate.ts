import { AgentTask } from "../board/types";
import { getTemplate } from "./defaultTemplates";

export function renderTaskPrompt(task: AgentTask): string {
  const template = getTemplate(task.templateId);
  const acceptanceCriteria = template.acceptanceCriteria.map((item) => `- ${item}`).join("\n");

  return replaceToken(
    replaceToken(
      replaceToken(template.promptTemplate, "{{title}}", task.title),
      "{{description}}",
      task.description || "无补充说明。",
    ),
    "{{acceptanceCriteria}}",
    acceptanceCriteria,
  );
}

function replaceToken(input: string, token: string, value: string): string {
  return input.split(token).join(value);
}
