export interface WorkflowTemplate {
  id: string;
  name: string;
  description: string;
  promptTemplate: string;
  acceptanceCriteria: string[];
}
