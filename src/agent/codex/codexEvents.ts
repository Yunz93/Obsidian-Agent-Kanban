export interface CodexEventSummary {
  finalMessage?: string;
  errorMessage?: string;
}

export function summarizeCodexJsonl(jsonl: string): CodexEventSummary {
  const summary: CodexEventSummary = {};

  for (const line of jsonl.split(/\r?\n/)) {
    if (!line.trim()) {
      continue;
    }

    try {
      const event = JSON.parse(line) as Record<string, unknown>;
      const message = extractText(event);
      if (message) {
        summary.finalMessage = message;
      }

      const error = extractError(event);
      if (error) {
        summary.errorMessage = error;
      }
    } catch {
      summary.finalMessage = line;
    }
  }

  return summary;
}

function extractText(event: Record<string, unknown>): string | undefined {
  const direct = readString(event, "message") ?? readString(event, "text") ?? readString(event, "content");
  if (direct) {
    return direct;
  }

  const item = event.item;
  if (item && typeof item === "object") {
    return readString(item as Record<string, unknown>, "text") ?? readString(item as Record<string, unknown>, "content");
  }

  return undefined;
}

function extractError(event: Record<string, unknown>): string | undefined {
  return readString(event, "error") ?? readString(event, "message_error");
}

function readString(event: Record<string, unknown>, key: string): string | undefined {
  const value = event[key];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
