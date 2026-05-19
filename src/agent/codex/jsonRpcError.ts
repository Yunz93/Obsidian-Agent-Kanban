/** 将 JSON-RPC error 对象格式化为可读文本 */
export function formatJsonRpcError(error: unknown): string {
  if (typeof error === "string") {
    return error;
  }

  if (error && typeof error === "object") {
    const record = error as Record<string, unknown>;
    if (typeof record.message === "string" && record.message.length > 0) {
      return record.message;
    }
  }

  return JSON.stringify(error);
}
