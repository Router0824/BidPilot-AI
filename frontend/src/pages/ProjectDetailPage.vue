<template>
  <div class="project-detail">
    <div class="header command-header">
      <div>
        <h2>{{ project?.name || '项目概览' }}</h2>
        <p v-if="project" class="project-meta">{{ project.owner_name || '未分配负责人' }} · 截标 {{ fmtDate(project.deadline) }}</p>
      </div>
      <span :class="['status-badge', project?.workflow_status]">{{ statusLabel(project?.workflow_status) }}</span>
    </div>

    <div class="info-cards">
      <div class="info-stat"><span class="label">文件</span><span class="value">{{ documents.length }}</span></div>
      <div class="info-stat"><span class="label">要求</span><span class="value">{{ project?.requirement_count ?? '–' }}</span></div>
      <div class="info-stat risk"><span class="label">高风险要求</span><span class="value">{{ project?.high_risk_count ?? '–' }}</span></div>
    </div>

    <ProjectWorkbench ref="workbenchRef" :project-id="projectId" />
    <section ref="filesPanel" class="project-panel" aria-label="文件中心">
      <div class="section-header">
        <h3>文件中心</h3>
        <div>
          <input type="file" ref="fileInput" @change="handleUpload" style="display:none" multiple />
          <select v-model="uploadType" class="doc-type-select">
            <option value="tender_main">招标主文件</option>
            <option value="technical_spec">技术规范</option>
            <option value="scoring_table">评分表</option>
            <option value="addendum">补遗</option>
            <option value="qualification">资质材料</option>
            <option value="case_study">案例材料</option>
          </select>
          <button class="btn-primary" @click="$refs.fileInput.click()">上传文件</button>
        </div>
      </div>
      <div v-if="uploading" class="upload-hint">正在上传文件，大文件将自动分片...</div>
      <div v-if="documents.length" class="file-table" tabindex="0" role="region" aria-label="项目文件列表">
      <table class="table">
        <thead><tr><th>文件名</th><th>类型</th><th>版本</th><th>大小</th><th>解析状态</th><th>页数</th><th>操作</th></tr></thead>
        <tbody>
          <tr v-for="d in documents" :key="d.id">
            <td>{{ d.name }}</td>
            <td>{{ docTypeLabel(d.document_type) }}</td>
            <td>V{{ d.version }}</td>
            <td>{{ fmtSize(d.file_size) }}</td>
            <td><span :class="['parse-status', d.parse_status]">{{ d.parse_status }}</span></td>
            <td>{{ d.page_count }}</td>
            <td>
              <button v-if="['pending', 'failed'].includes(d.parse_status)" class="btn-sm" @click="parseDoc(d.id)" :disabled="busyAction === `parse:${d.id}`">
                {{ busyAction === `parse:${d.id}` ? '解析中' : '解析' }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      </div>
      <div v-else class="empty-hint">请上传招标文件、技术附件或补遗文件</div>
    </section>

    <section class="project-panel">
      <div class="section-header">
        <h3>Agent 工作流</h3>
        <div class="actions">
          <router-link :to="{ name: 'Workflow', params: { id: projectId } }">打开工作流</router-link>
          <button class="btn-secondary" @click="mergeScoring" :disabled="busyAction === 'scoring:merge'">
            {{ busyAction === 'scoring:merge' ? '合并中' : '合并跨页评分' }}
          </button>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAppStore } from '../stores/app'
import { pushMessage } from '../feedback'
import ProjectWorkbench from '../components/ProjectWorkbench.vue'
import { deadlineFormat, projectTime } from '../projectTime'
const workbenchRef = ref(null)
const filesPanel = ref(null)

const route = useRoute()
const store = useAppStore()
const projectId = route.params.id
const project = ref(null)
const documents = ref([])
watch(documents, () => workbenchRef.value?.load())
watch([filesPanel, () => route.query.panel], ([panel, target]) => {
  if (target === 'files') panel?.scrollIntoView({ block: 'start' })
}, { flush: 'post' })
const uploadType = ref('tender_main')
const uploading = ref(false)
const busyAction = ref('')
onMounted(async () => {
  project.value = await store.fetchProject(projectId)
  documents.value = await store.fetchDocuments(projectId)

})

function statusLabel(s) {
  const map = { created: '已创建', files_uploaded: '已上传', parsing: '解析中', parsed: '已解析',
    extracting_requirements: '提取中', waiting_for_confirmation: '等待确认', facts_confirmed: '已确认',
    matrix_generated: '矩阵已生成', outline_generated: '大纲已生成', drafting: '生成中',
    draft_completed: '草稿完成', reviewing: '审查中', review_completed: '审查完成',
    ready_to_export: '待导出', exported: '已导出', failed: '失败', cancelled: '已取消', retrying: '重试中',
    succeeded: '已完成', running: '运行中', pending: '待执行' }
  return map[s] || s
}
function docTypeLabel(t) {
  const map = { tender_main: '招标主文件', technical_spec: '技术规范', scoring_table: '评分表',
    addendum: '补遗', clarification: '澄清文件', company_product: '企业产品资料',
    historical_bid: '历史标书', qualification: '资质材料', case_study: '案例材料' }
  return map[t] || t
}
function fmtDate(value) {
  const timestamp = projectTime(value)
  return timestamp === null ? '未设置' : deadlineFormat.format(timestamp)
}
function fmtSize(s) { return s ? (s > 1024*1024 ? `${(s/1024/1024).toFixed(1)}MB` : `${(s/1024).toFixed(1)}KB`) : '-' }
async function handleUpload(e) {
  const files = e.target.files
  uploading.value = true
  try {
    for (const f of files) {
      await store.uploadDocument(projectId, f, uploadType.value)
    }
    documents.value = await store.fetchDocuments(projectId)
  } catch (error) {
    pushMessage('error', '上传失败', error.response?.data?.message || error.response?.data?.detail || error.message)
  } finally {
    uploading.value = false
    e.target.value = ''
  }
}
async function parseDoc(docId) {
  busyAction.value = `parse:${docId}`
  try {
    await store.parseDocument(projectId, docId)
    documents.value = await store.fetchDocuments(projectId)
  } finally { busyAction.value = '' }
}
async function mergeScoring() {
  busyAction.value = 'scoring:merge'
  try {
    const result = await store.mergeCrossPageScoring(projectId)
    alert(`已合并 ${result.merged_items || 0} 个评分项`)
  } finally { busyAction.value = '' }
}
</script>

<style scoped>
.project-detail { max-width: 1280px; }
.header { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-bottom: 16px; }
.command-header {
  justify-content: space-between;
  align-items: flex-start;
}
.project-meta { margin-top: 7px; color: #526071; font-size: 14px; overflow-wrap: anywhere; }
h2 { margin: 0; font-size: 26px; color: var(--ink); line-height: 1.3; overflow-wrap: anywhere; }
.status-badge { font-size: 12px; padding: 6px 12px; border-radius: 999px; background: rgba(17,24,39,.06); color: var(--ink); border: 1px solid rgba(17,24,39,.08); }
.info-cards { display: flex; flex-wrap: wrap; gap: 8px 22px; margin-bottom: 18px; }
.info-stat { display: flex; gap: 6px; align-items: baseline; }
.info-stat .label { font-size: 14px; color: #526071; }
.info-stat .value { font-size: 16px; font-weight: 700; font-variant-numeric: tabular-nums; }
.info-stat.risk .value { color: #983138; }
.project-panel { border-top: 1px solid #dce1e7; padding: 18px 0; scroll-margin-top: 12px; }
.file-table { overflow-x: auto; }
.section-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
.section-header > div { display: flex; gap: 8px; align-items: center; }
.doc-type-select { padding: 9px 10px; border: 1px solid #ddd; border-radius: 6px; font-size: 13px; background: white; }
h3 { margin: 0; font-size: 18px; color: var(--ink); }
.table { width: 100%; border-collapse: collapse; }
.table th, .table td { text-align: left; padding: 11px 12px; font-size: 13px; border-bottom: 1px solid #edf2ed; }
.table th { color: #666; font-weight: 500; background: #fafafa; }
.parse-status.completed { color: #27ae60; }
.parse-status.failed { color: #e74c3c; }
.parse-status.pending { color: #f39c12; }
.btn-sm { padding: 4px 12px; font-size: 12px; background: #0f3460; color: white; border: none; border-radius: 4px; cursor: pointer; }
.actions { display: flex; gap: 8px; }
.btn-primary { padding: 10px 20px; background: #0f3460; color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 14px; }
.btn-secondary { padding: 10px 20px; background: #eee; border: none; border-radius: 6px; cursor: pointer; font-size: 14px; }
.empty-hint { color: #999; font-size: 14px; padding: 20px 0; text-align: center; }
.upload-hint { color: #666; font-size: 13px; margin-bottom: 12px; }
@media (max-width: 860px) {
  .section-header { align-items: flex-start; gap: 12px; flex-direction: column; }
  .section-header > div { flex-wrap: wrap; }
}
</style>
