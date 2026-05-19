/** 按输入过滤工作目录历史（空查询时返回全部） */
export function filterWorkspaceHistory(query: string, history: string[]): string[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) {
    return history;
  }

  return history.filter((path) => path.toLowerCase().includes(trimmed));
}

export interface WorkspaceHistoryFieldOptions {
  value: string;
  history: string[];
  placeholder?: string;
  onChange: (value: string) => void;
}

/** 工作目录输入框：聚焦时展示历史下拉，可点选或手动输入 */
export function mountWorkspaceHistoryField(
  container: HTMLElement,
  options: WorkspaceHistoryFieldOptions,
): { inputEl: HTMLInputElement; destroy: () => void } {
  const root = container.createDiv({ cls: "agent-kanban-workspace-combobox" });
  const inputEl = root.createEl("input", {
    type: "text",
    cls: "agent-kanban-workspace-combobox-input",
    attr: {
      placeholder: options.placeholder ?? "选择或输入工作目录",
      autocomplete: "off",
      spellcheck: "false",
    },
  });
  inputEl.value = options.value;

  const menuEl = root.createDiv({ cls: "agent-kanban-workspace-combobox-menu" });
  menuEl.hide();

  let blurTimer: number | undefined;
  let menuVisible = false;

  const syncMenu = (): void => {
    menuEl.empty();
    const items = filterWorkspaceHistory(inputEl.value, options.history);

    if (items.length === 0) {
      if (options.history.length === 0) {
        menuEl.hide();
        menuVisible = false;
        return;
      }

      menuEl.createDiv({
        cls: "agent-kanban-workspace-combobox-empty",
        text: "无匹配的历史记录",
      });
      menuEl.show();
      menuVisible = true;
      return;
    }

    for (const path of items) {
      const item = menuEl.createDiv({
        cls: "agent-kanban-workspace-combobox-item",
        text: path,
      });
      item.addEventListener("mousedown", (event) => {
        event.preventDefault();
        inputEl.value = path;
        options.onChange(path);
        menuEl.hide();
        menuVisible = false;
        inputEl.focus();
      });
    }

    menuEl.show();
    menuVisible = true;
  };

  const openMenu = (): void => {
    if (options.history.length === 0) {
      return;
    }
    syncMenu();
  };

  const scheduleCloseMenu = (): void => {
    window.clearTimeout(blurTimer);
    blurTimer = window.setTimeout(() => {
      menuEl.hide();
      menuVisible = false;
    }, 120);
  };

  inputEl.addEventListener("input", () => {
    options.onChange(inputEl.value);
    if (menuVisible) {
      syncMenu();
    }
  });

  inputEl.addEventListener("focus", () => {
    window.clearTimeout(blurTimer);
    openMenu();
  });

  inputEl.addEventListener("blur", scheduleCloseMenu);

  return {
    inputEl,
    destroy: () => {
      window.clearTimeout(blurTimer);
      root.remove();
    },
  };
}
