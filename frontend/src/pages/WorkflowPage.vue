<template>
  <div class="workflow-page">
    <header class="page-header">
      <h1>Agent 工作流</h1>
      <button type="button" @click="refresh" :disabled="loading || !!busy">刷新</button>
    </header>
    <p v-if="error" class="notice error" role="alert">{{ error }}</p>
    <p v-if="loading" class="notice" role="status">正在加载工作流…</p>
    <nav class="workflow-nav" aria-label="工作流视图">
      <router-link v-for="item in views" :key="item.key" :to="{ query: { tab: item.key } }"
        :aria-current="tab === item.key ? 'page' : null" :class="{ selected: tab === item.key }">
        {{ item.label }}<span v-if="item.key === 'approvals' && pendingTasks.length" class="task-count">{{ pendingTasks.length }}</span>
      </router-link>
    </nav>

    <section v-if="tab === 'execution'" aria-labelledby="execution-title">
      <div class="section-heading">
        <h2 id="execution-title">当前执行</h2>
        <span v-if="workflow?.workflow_run_id" :class="['state', workflow.workflow_status]">{{ statusLabel(workflow.workflow_status) }}</span>
      </div>
      <div v-if="!workflow?.workflow_run_id && !loading" class="notice">项目暂无执行记录。</div>
      <div v-else-if="workflow?.workflow_run_id" class="run-meta">
        <span>{{ runType(workflow.definition_key) }}</span>
        <span>当前节点 <strong>{{ nodeLabel(workflow.current_node) }}</strong></span>
        <span>已完成 <strong>{{ completedCount }} / {{ plannedNodes.length }}</strong></span>
        <span>用量 <strong>{{ workflow.token_usage_total ?? 0 }} Token</strong></span>
      </div>
      <p v-if="workflow?.error_message" class="notice error">{{ workflow.error_message }}</p>
      <div v-if="waiting" class="gate">
        <strong>{{ blockers.manual_retry ? '当前节点需要人工处理' : '执行已暂停，等待人工确认' }}</strong>
        <div class="gate-links">
          <router-link v-if="blockers.facts || workflow.current_node === 'extract_project_facts'" :to="{ name: 'FactsConfirm', params: { id: projectId } }">
            {{ blockers.facts ? `核对 ${blockers.facts} 条项目事实` : '查看项目事实' }}
          </router-link>
          <router-link v-if="blockers.requirements || workflow.current_node === 'extract_requirements'" :to="{ name: 'Requirements', params: { id: projectId }, query: { status: 'pending' } }">
            {{ blockers.requirements ? `核对 ${blockers.requirements} 条关键要求` : '查看要求矩阵' }}
          </router-link>
          <router-link v-if="blockers.confirmation_tasks" :to="{ query: { tab: 'approvals' } }">处理 {{ blockers.confirmation_tasks }} 项待确认事项</router-link>
          <router-link v-if="['generate_outline', 'generate_draft'].includes(workflow.current_node)" :to="{ name: 'Outline', params: { id: projectId } }">核对章节</router-link>
        </div>
        <p v-if="requiresApprover && !canApprove && !blockers.manual_retry">请由管理员或审核人员确认后继续。</p>
      </div>
      <div class="actions">
        <button v-if="!workflow?.has_active_workflow && !canRetry" type="button" class="primary"
          :disabled="!!busy || loading || !documents.length" @click="mutate('start', () => store.startWorkflow(projectId, []))">
          {{ busy === 'start' ? '正在执行…' : '启动工作流' }}
        </button>
        <router-link v-if="!documents.length && !loading" :to="{ name: 'ProjectDetail', params: { id: projectId }, query: { panel: 'files' } }">上传项目文件</router-link>
        <button v-if="waiting && !blockers.manual_retry" type="button" class="primary" :disabled="!!busy || Object.keys(blockers).length > 0 || (requiresApprover && !canApprove)"
          @click="mutate('resume', () => store.resumeWorkflow(projectId))">{{ busy === 'resume' ? '正在执行…' : '确认并继续' }}</button>
        <button v-if="canRetry" type="button" class="primary" :disabled="!!busy"
          @click="mutate('retry', () => store.retryWorkflowNode(projectId, workflow.current_node))">
          {{ busy === 'retry' ? '正在重试…' : '重试当前节点' }}
        </button>
        <button v-if="workflow?.workflow_status === 'failed' && documents.length" type="button" :disabled="!!busy" @click="startNewRun">新建执行</button>
        <button v-if="waiting" type="button" :disabled="!!busy" @click="cancelRun">取消执行</button>
        <router-link v-if="workflow?.workflow_status === 'succeeded'"
          :to="{ name: 'ProjectDetail', params: { id: projectId }, query: { panel: 'delivery' } }">检查交付</router-link>
      </div>
      <WorkflowRunDetail v-if="workflow?.workflow_run_id" :run="workflow" />
      <details v-if="workflow?.workflow_run_id || progress.length || busy" class="progress" :open="!!busy">
        <summary>实时事件 <span>{{ streamConnected ? '已连接' : '连接中' }}</span></summary>
        <ul v-if="progress.length">
          <li v-for="event in progress" :key="event.id">
            <time>{{ formatTime(event.created_at) }}</time>
            <div><strong>{{ event.title }}</strong><p>{{ event.detail || nodeLabel(event.node_name) }}</p></div>
          </li>
        </ul>
        <p v-else class="notice">当前页面尚未收到实时事件。</p>
      </details>
    </section>

    <WorkflowApprovals v-else-if="tab === 'approvals'" :tasks="tasks" :documents="documents"
      :loading="loading" :busy="!!busy" :role="store.user?.role"
      @resolve="(task, action) => mutate('resolve', () => store.resolveConfirmation(projectId, task.id, action))">
      <template #actions>
        <button v-if="documents.some(doc => doc.document_type === 'addendum' && doc.parse_status === 'completed')" type="button"
          :disabled="!!busy" @click="mutate('check', () => store.detectAddendumConflicts(projectId))">
          {{ busy === 'check' ? '正在核对…' : '核对已解析补遗' }}
        </button>
      </template>
    </WorkflowApprovals>

    <section v-else-if="tab === 'impact'" aria-labelledby="impact-title">
      <h2 id="impact-title">变更与增量执行</h2>
      <div class="impact-form">
        <label>变更来源
          <select v-model="changeType">
            <option v-for="[key, label] in changeTypes" :key="key" :value="key">{{ label }}</option>
          </select>
        </label>
        <fieldset v-if="usesDocuments">
          <legend>变更文件</legend>
          <label v-for="doc in matchingDocuments" :key="doc.id" class="check">
            <input v-model="selectedDocuments" type="checkbox" :value="doc.id" /> {{ doc.name }}
          </label>
          <p v-if="!matchingDocuments.length" class="notice">当前项目没有可选文件。</p>
        </fieldset>
        <div><button type="button" :disabled="!!busy || loading || (usesDocuments && !selectedDocuments.length)" @click="previewImpact">
          {{ busy === 'preview' ? '正在计算…' : '计算影响' }}
        </button></div>
      </div>
      <div v-if="impact" class="impact-result">
        <div class="section-heading"><h3>影响预览</h3><span>重跑 {{ impact.affected_nodes.length }} 项 · 保留历史结果 {{ preservedCount }} 项</span></div>
        <div class="impact-columns">
          <div><h4>重新执行</h4><ul><li v-for="node in impact.affected_nodes" :key="node.node_id">
            <strong>{{ nodeLabel(node.node_id) }}</strong><p>{{ node.reason }}</p>
          </li></ul></div>
          <div><h4>本次跳过</h4><ul><li v-for="node in impact.unaffected_nodes" :key="node.node_id">
            <strong>{{ nodeLabel(node.node_id) }}</strong><p>{{ node.historical_result === 'preserved' ? '保留既有结果' : '暂无可复用结果' }}</p>
          </li></ul></div>
        </div>
        <div v-if="impact.confirmation_required" class="gate">
          <strong>{{ impact.confirmation_reason }}</strong>
          <label v-if="canApprove" class="check"><input v-model="impactApproved" type="checkbox" /> 我已核对影响范围，并确认重跑</label>
          <p v-else>请由项目管理员或审核人员确认。</p>
        </div>
        <p v-if="workflow?.has_active_workflow" class="notice">请先完成或取消当前执行。</p>
        <div class="actions">
          <button type="button" class="primary" @click="runIncremental"
            :disabled="!!busy || !impact.affected_nodes.length || workflow?.has_active_workflow || (impact.confirmation_required && (!impactApproved || !canApprove))">执行增量重跑</button>
        </div>
      </div>
    </section>

    <section v-else aria-labelledby="history-title">
      <h2 id="history-title">最近执行</h2>
      <p v-if="!runs.length && !loading" class="notice">暂无执行记录。</p>
      <ul v-else class="history-list">
        <li v-for="run in runs" :key="run.id">
          <button type="button" :aria-pressed="historyRun?.workflow_run_id === run.id" :disabled="!!busy" @click="openRun(run.id)">
            <strong>{{ runType(run.definition_key) }}</strong>
            <span>{{ statusLabel(run.status) }}</span>
            <time>{{ formatTime(run.started_at) }}</time>
          </button>
        </li>
      </ul>
      <WorkflowRunDetail v-if="historyRun" :run="historyRun" />
    </section>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAppStore } from '../stores/app'
import WorkflowApprovals from '../components/WorkflowApprovals.vue'
import WorkflowRunDetail from '../components/WorkflowRunDetail.vue'
import { formatTime, nodeLabel, runType, statusLabel } from '../workflowLabels'

const route = useRoute()
const router = useRouter()
const store = useAppStore()
const projectId = route.params.id
const views = [
  { key: 'execution', label: '执行概览' }, { key: 'approvals', label: '人工确认' },
  { key: 'impact', label: '变更影响' }, { key: 'history', label: '执行记录' },
]
const tab = computed(() => views.some(view => view.key === route.query.tab) ? route.query.tab : 'execution')
const workflow = ref(null)
const documents = ref([])
const tasks = ref([])
const runs = ref([])
const historyRun = ref(null)
const loading = ref(true)
const busy = ref('')
const error = ref('')
const progress = ref([])
const streamConnected = ref(false)
let source
let mounted = true
const pendingTasks = computed(() => tasks.value.filter(task => task.status === 'pending'))
const waiting = computed(() => workflow.value?.workflow_status === 'waiting_confirmation')
const blockers = computed(() => workflow.value?.resume_blockers || {})
const canRetry = computed(() => workflow.value?.workflow_status === 'failed' || blockers.value.manual_retry)
const canApprove = computed(() => ['admin', 'project_admin', 'reviewer'].includes(store.user?.role))
const requiresApprover = computed(() => ['extract_project_facts', 'extract_requirements', 'detect_addendum_conflicts', 'generate_draft'].includes(workflow.value?.current_node))
const plannedNodes = computed(() => workflow.value?.planner_plan?.selected_nodes || [])
const completedCount = computed(() => new Set((workflow.value?.node_runs || [])
  .filter(node => node.status === 'succeeded').map(node => node.node_name)).size)
const changeTypes = [
  ['addendum_uploaded', '招标补遗'], ['documents_changed', '项目文件'],
  ['manual_confirmation_changed', '人工确认'], ['reviewer_issues_changed', '审查结果'],
]
const changeType = ref('addendum_uploaded')
const selectedDocuments = ref([])
const impact = ref(null)
const impactApproved = ref(false)
const usesDocuments = computed(() => ['addendum_uploaded', 'documents_changed'].includes(changeType.value))
const matchingDocuments = computed(() => documents.value.filter(doc => changeType.value !== 'addendum_uploaded' || doc.document_type === 'addendum'))
const preservedCount = computed(() => impact.value?.unaffected_nodes.filter(node => node.historical_result === 'preserved').length || 0)

watch(changeType, () => { selectedDocuments.value = []; impact.value = null; impactApproved.value = false })
watch(selectedDocuments, () => { impact.value = null; impactApproved.value = false })

function showError(exc) {
  const detail = exc.response?.data?.detail
  error.value = typeof detail === 'string' ? detail : detail?.reason || '操作失败，请刷新后重试。'
}

async function refresh() {
  loading.value = true
  error.value = ''
  try {
    const [latest, files, confirmations, history] = await Promise.all([
      store.fetchWorkflow(projectId), store.fetchDocuments(projectId), store.listConfirmations(projectId), store.listWorkflowRuns(projectId),
    ])
    workflow.value = latest
    documents.value = files
    tasks.value = confirmations
    runs.value = history
  } catch (exc) {
    showError(exc)
  } finally {
    loading.value = false
  }
}

async function mutate(key, action) {
  if (busy.value) return false
  busy.value = key
  error.value = ''
  try {
    await action()
    await refresh()
    return true
  } catch (exc) {
    showError(exc)
    return false
  } finally {
    busy.value = ''
  }
}

function cancelRun() {
  if (window.confirm('取消本次执行？已保存的节点结果会保留。')) {
    mutate('cancel', () => store.cancelWorkflow(projectId))
  }
}

function startNewRun() {
  if (window.confirm('创建新的执行？此前的失败记录会保留。')) {
    mutate('start', () => store.startWorkflow(projectId, []))
  }
}

async function previewImpact() {
  if (busy.value) return
  const payload = { change_type: changeType.value, changed_document_ids: [...selectedDocuments.value] }
  busy.value = 'preview'
  error.value = ''
  impact.value = null
  impactApproved.value = false
  try {
    const result = await store.previewWorkflowImpact(projectId, payload)
    if (payload.change_type === changeType.value && payload.changed_document_ids.join() === selectedDocuments.value.join()) {
      impact.value = result
    }
  } catch (exc) { showError(exc) }
  finally { busy.value = '' }
}

async function runIncremental() {
  if (!impact.value) return
  const payload = { preview_id: impact.value.id, change_type: impact.value.change_type, confirm_high_risk: impactApproved.value }
  if (await mutate('incremental', () => store.startIncrementalRerun(projectId, payload))) {
    impact.value = null
    await router.replace({ query: { tab: 'execution' } })
  }
}

async function openRun(id) {
  busy.value = 'history'
  error.value = ''
  try { historyRun.value = await store.fetchWorkflowRun(projectId, id) }
  catch (exc) { showError(exc) }
  finally { busy.value = '' }
}

onMounted(async () => {
  await refresh()
  if (!mounted) return
  source = new EventSource(store.workflowStreamUrl(projectId))
  source.onopen = () => { streamConnected.value = true }
  source.onerror = () => { streamConnected.value = false }
  source.addEventListener('workflow.status.changed', event => { workflow.value = JSON.parse(event.data) })
  source.addEventListener('agent.progress', event => {
    const payload = JSON.parse(event.data)
    const id = [payload.created_at, payload.phase, payload.node_name, payload.title].join('-')
    progress.value = [{ ...payload, id }, ...progress.value.filter(item => item.id !== id)].slice(0, 40)
  })
})
onUnmounted(() => { mounted = false; source?.close() })
</script>

<style scoped>
.workflow-page { max-width: 1200px; color: var(--ink); line-height: 1.5; overflow-wrap: anywhere; }
.page-header, .section-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
h1 { font-size: 27px; }
h2 { font-size: 20px; }
.workflow-nav { display: flex; flex-wrap: wrap; gap: 8px; border-bottom: 1px solid #dce3eb; margin: 14px 0 20px; padding-bottom: 7px; }
.workflow-nav a { padding: 7px 11px; color: #43536a; text-decoration: none; border-radius: 6px; font-size: 14px; }
.workflow-nav a:hover, .workflow-nav .selected { background: var(--brand-soft); color: var(--brand); }
.workflow-nav .selected { font-weight: 700; }
.task-count { margin-inline-start: 4px; font-variant-numeric: tabular-nums; }
.notice { padding: 10px 0; color: #526071; font-size: 14px; }
.error { color: #982f32; }
.run-meta, .actions, .gate-links { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; }
.run-meta { border-block: 1px solid #e0e6ed; padding: 12px 0; margin-top: 12px; font-size: 14px; color: #526071; }
.actions { margin: 13px 0; }
.gate { margin: 12px 0; padding: 12px 14px; border-left: 3px solid #aa7437; background: #fffaef; color: #634018; font-size: 14px; }
.gate-links { margin-top: 7px; }
a { color: var(--brand); }
.state { color: #425268; border: 1px solid #dce3eb; background: #fff; border-radius: 6px; padding: 4px 8px; font-size: 14px; }
.state.waiting_confirmation { color: #7c501c; }
.state.failed { color: #982f32; }
.state.succeeded { color: #286145; }
button { padding: 7px 12px; min-height: 36px; border: 1px solid #d8dee6; border-radius: 6px; background: white; color: #193852; cursor: pointer; font-size: 14px; }
button:disabled { opacity: .55; cursor: not-allowed; }
button.primary { background: var(--brand); color: white; border-color: var(--brand); }
ul { list-style: none; }
.progress { margin-top: 18px; border-top: 1px solid #dce3eb; padding-top: 10px; }
summary { cursor: pointer; font-weight: 650; }
summary span { color: #526071; font-size: 13px; margin-left: 6px; font-weight: 400; }
.progress ul { margin-top: 7px; }
.progress li { display: grid; grid-template-columns: minmax(95px, 155px) minmax(0, 1fr); gap: 8px; padding: 8px 0; border-bottom: 1px solid #e0e6ed; font-size: 14px; }
.progress time, .progress p { color: #526071; }
.impact-form { display: grid; gap: 12px; padding: 12px 0; }
.impact-form label { display: grid; gap: 5px; max-width: 320px; font-size: 14px; }
.impact-form select { min-height: 36px; padding: 6px 10px; }
fieldset { padding: 10px 12px; border: 1px solid #dce3eb; border-radius: 6px; min-width: 0; }
legend { padding-inline: 4px; font-size: 14px; }
label.check { display: flex; max-width: none; align-items: baseline; gap: 7px; padding: 3px 0; }
.impact-result { border-top: 1px solid #dce3eb; padding-top: 12px; }
.impact-result span { color: #526071; font-size: 14px; }
.impact-columns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin: 12px 0; }
.impact-columns li { border-bottom: 1px solid #e0e6ed; padding: 8px 0; font-size: 14px; }
.impact-columns p { color: #526071; }
.history-list { margin: 12px 0; display: grid; gap: 6px; }
.history-list button { display: grid; grid-template-columns: 1fr 1fr auto; gap: 10px; width: 100%; text-align: left; align-items: baseline; }
.history-list button[aria-pressed="true"] { background: var(--brand-soft); border-color: var(--line-strong); }
@media (max-width: 560px) {
  .impact-columns { grid-template-columns: 1fr; }
  .workflow-nav { gap: 2px; }
  .workflow-nav a { padding: 7px 8px; }
  .history-list button { grid-template-columns: 1fr 1fr; }
}
</style>
