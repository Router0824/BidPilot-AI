import { deadlineFormat, projectTime } from './projectTime'

const nodes = {
  parse_documents: '解析项目文件', extract_project_facts: '提取项目事实',
  detect_addendum_conflicts: '核对补遗冲突', extract_requirements: '提取招标要求',
  extract_scoring: '提取评分项', generate_matrix: '生成要求矩阵', generate_outline: '编制章节大纲',
  retrieve_knowledge: '检索企业材料', generate_draft: '生成章节初稿', review_document: '审查投标文件',
  ready_to_export: '检查交付条件',
}
const statuses = {
  pending: '待执行', queued: '排队中', running: '执行中', validating: '校验中',
  waiting_confirmation: '等待确认', manual_required: '需人工处理', retry_scheduled: '等待重试',
  succeeded: '已完成', failed: '执行失败', cancelled: '已取消',
}

export const nodeLabel = key => nodes[key] || key || '—'
export const statusLabel = key => statuses[key] || key || '—'
export const runType = key => ({ tender_mvp: '完整执行', tender_incremental: '增量执行' }[key] || key)
export function formatTime(value) {
  const timestamp = projectTime(value)
  return timestamp === null ? '—' : deadlineFormat.format(timestamp)
}
