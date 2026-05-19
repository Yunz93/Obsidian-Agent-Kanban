import { WorkflowTemplate } from "./types";

export const DEFAULT_TEMPLATES: WorkflowTemplate[] = [
  {
    id: "bug-fix",
    name: "Bug 修复",
    description: "定位原因、实施修复，并在结果中说明验证方式。",
    promptTemplate: [
      "请在当前仓库中修复下面的问题。",
      "",
      "任务：{{title}}",
      "",
      "背景与要求：",
      "{{description}}",
      "",
      "验收标准：",
      "{{acceptanceCriteria}}",
      "",
      "请保持改动聚焦，完成后总结修改文件、原因和验证结果。",
    ].join("\n"),
    acceptanceCriteria: ["定位根因", "实现最小修复", "说明验证结果"],
  },
  {
    id: "feature-development",
    name: "功能开发",
    description: "按需求实现一个聚焦的新功能，并说明交付范围。",
    promptTemplate: [
      "请在当前仓库中实现下面的功能。",
      "",
      "任务：{{title}}",
      "",
      "需求说明：",
      "{{description}}",
      "",
      "验收标准：",
      "{{acceptanceCriteria}}",
      "",
      "请遵循项目现有模式，避免无关重构，完成后总结主要改动和验证结果。",
    ].join("\n"),
    acceptanceCriteria: ["实现核心功能", "保持现有行为不回退", "说明验证结果"],
  },
];

export function getTemplate(templateId?: string): WorkflowTemplate {
  return DEFAULT_TEMPLATES.find((template) => template.id === templateId) ?? DEFAULT_TEMPLATES[0];
}
