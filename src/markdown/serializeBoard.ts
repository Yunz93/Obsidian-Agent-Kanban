import { BoardState, AgentTask } from "../board/types";

const META_KEYS: Array<keyof AgentTask> = [
  "id",
  "agent",
  "workspace",
  "templateId",
  "runStatus",
  "reviewStatus",
  "lastRunId",
  "codexThreadId",
  "codexTurnId",
  "cursorChatId",
  "agentHandoffCommand",
  "lastRunSummary",
  "lastRunLogPath",
  "lastError",
  "rejectionReason",
  "createdAt",
  "updatedAt",
];

export function serializeBoard(state: BoardState): string {
  const lines: string[] = ["---", "agent-kanban: true", "---", "", `# ${state.board.title}`, ""];

  for (const column of state.board.columns) {
    lines.push(`## ${column.title}`, "");

    for (const taskId of column.taskIds) {
      const task = state.tasks[taskId];
      if (!task) {
        continue;
      }

      lines.push(`- [ ] ${escapeLine(task.title)}`);

      if (task.description) {
        lines.push(`  - description: ${escapeLine(task.description)}`);
      }

      if (task.acceptanceCriteria) {
        lines.push(`  - acceptance_criteria: ${escapeLine(task.acceptanceCriteria)}`);
      }

      for (const key of META_KEYS) {
        const value = task[key];
        if (value !== undefined && value !== "") {
          lines.push(`  - ${snakeCase(key)}: ${escapeLine(String(value))}`);
        }
      }

      lines.push("");
    }
  }

  return `${lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd()}\n`;
}

function escapeLine(value: string): string {
  return value.replace(/\n/g, "\\n");
}

function snakeCase(value: string): string {
  return value.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}
