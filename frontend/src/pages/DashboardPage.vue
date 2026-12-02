<template>
  <div class="dashboard">
    <header class="page-heading">
      <h1>项目工作台</h1>
      <button class="primary" type="button" @click="dialog.showModal()">新建项目</button>
    </header>

    <p v-if="loadError" class="notice" role="alert">
      项目加载失败。<button type="button" @click="loadProjects">重试</button>
    </p>
    <p v-else-if="loading" class="notice" role="status">正在加载项目…</p>
    <template v-else>
      <div class="overview" role="group" aria-label="项目重点">
        <button v-for="item in queues" :key="item.key" type="button" :class="item.key"
          :aria-pressed="queue === item.key && status === 'active'" @click="selectQueue(item.key)">
          <span>{{ item.label }}</span>
          <strong>{{ item.count }}</strong>
        </button>
      </div>

      <section class="project-list" aria-labelledby="project-list-title">
        <header class="list-heading">
          <h2 id="project-list-title">项目列表</h2>
          <span aria-live="polite">{{ visibleProjects.length }} 个项目</span>
        </header>
        <div class="filters">
          <label class="search">搜索<input v-model="search" type="search" placeholder="项目名称或负责人" /></label>
          <label>项目状态
            <select v-model="status" @change="queue = ''">
              <option v-for="[value, label] in statusOptions" :key="value" :value="value">{{ label }}</option>
            </select>
          </label>
          <label>排序
            <select v-model="sort">
              <option value="deadline">截标时间</option>
              <option value="updated">最近更新</option>
            </select>
          </label>
        </div>
        <div v-if="visibleProjects.length" class="rows">
          <div class="row column-head" aria-hidden="true">
            <span>项目</span><span>状态 / 进度</span><span>截标时间</span><span>风险与确认</span>
          </div>
          <ul aria-label="项目">
            <li v-for="project in visibleProjects" :key="project.id" class="row project-row">
              <div>
                <router-link class="project-name" :to="`/project/${project.id}`">{{ project.name }}</router-link>
                <p class="secondary">{{ project.owner_name || '未分配' }} · {{ typeLabels[project.project_type] || project.project_type }}</p>
              </div>
              <div>
                <span class="mobile-label">状态</span>
                <strong>{{ projectStatus(project.status) }}</strong>
                <p class="secondary">{{ workflowLabels[project.workflow_status] || project.workflow_status || '未启动' }}</p>
              </div>
              <div>
                <span class="mobile-label">截标</span>
                <time v-if="project.deadlineAt !== null" :datetime="new Date(project.deadlineAt).toISOString()">
                  {{ deadlineFormat.format(project.deadlineAt) }}
                </time>
                <span v-else class="secondary">未设置</span>
                <p v-if="project.status === 'active' && deadlineLabel(project)" class="deadline-flag">{{ deadlineLabel(project) }}</p>
              </div>
              <div>
                <span class="mobile-label">风险与确认</span>
                <span v-if="project.high_risk_count" class="risk-label">{{ project.high_risk_count }} 项高风险要求</span>
                <router-link v-if="project.confirmations" class="confirmation-link"
                  :to="{ name: 'ProjectDetail', params: { id: project.id }, query: { tasks: 'confirmation' } }">{{ project.confirmations }} 项待确认</router-link>
                <span v-if="!project.confirmations && !project.high_risk_count" class="secondary">暂无</span>
              </div>
            </li>
          </ul>
        </div>
        <div v-else class="notice">
          {{ projects.length ? '没有符合条件的项目。' : '暂无项目。' }}
          <button v-if="projects.length" type="button" @click="clearFilters">清除筛选</button>
        </div>
      </section>
    </template>

    <dialog ref="dialog" aria-labelledby="create-title" @cancel="onCancel" @close="resetForm">
      <form class="project-form" @submit.prevent="createProject">
        <h2 id="create-title">新建项目</h2>
        <label>项目名称<input v-model.trim="form.name" required maxlength="255" :disabled="creating" autofocus /></label>
        <label>项目类型
          <select v-model="form.project_type" :disabled="creating">
            <option v-for="[value, label] in Object.entries(typeLabels)" :key="value" :value="value">{{ label }}</option>
          </select>
        </label>
        <label>投标截止时间<input v-model="form.deadline" type="datetime-local" :disabled="creating" /></label>
        <label>项目描述<textarea v-model.trim="form.description" rows="3" :disabled="creating" /></label>
        <p v-if="createError" class="risk-label" role="alert">{{ createError }}</p>
        <div class="form-actions">
          <button type="button" class="secondary-button" :disabled="creating" @click="dialog.close()">取消</button>
          <button type="submit" class="primary" :disabled="creating">{{ creating ? '创建中…' : '创建项目' }}</button>
        </div>
      </form>
    </dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAppStore } from '../stores/app'
import { deadlineFormat, projectTime } from '../projectTime'

const router = useRouter()
const store = useAppStore()
const projects = ref([])
const loading = ref(true)
const loadError = ref(false)
const status = ref('')
const queue = ref('')
const sort = ref('deadline')
const search = ref('')
const now = ref(Date.now())
const dialog = ref(null)
const creating = ref(false)
const createError = ref('')
const emptyForm = () => ({ name: '', project_type: 'software', deadline: '', description: '' })
const form = reactive(emptyForm())
const typeLabels = { software: '软件类', ai: 'AI 类', digital: '数字化平台', other: '其他' }
const statusOptions = [['', '全部状态'], ['active', '进行中'], ['completed', '已完成'], ['cancelled', '已取消'], ['archived', '已归档']]
const workflowLabels = {
  created: '已创建', files_uploaded: '已上传文件', parsing: '解析中', parsed: '已解析',
  extracting_requirements: '提取要求中', waiting_confirmation: '等待确认', waiting_for_confirmation: '等待确认',
  facts_confirmed: '事实已确认', matrix_generated: '矩阵已生成', outline_generated: '大纲已生成',
  drafting: '生成中', draft_completed: '草稿完成', reviewing: '审查中', review_completed: '审查完成',
  ready_to_export: '待导出', exported: '已导出', failed: '执行失败', cancelled: '工作流已取消', retrying: '重试中',
}

function projectStatus(value) {
  return statusOptions.find(([key]) => key === value)?.[1] || value || '未知'
}

function hoursLeft(project) {
  return project.deadlineAt === null ? Infinity : (project.deadlineAt - now.value) / 3600000
}

function deadlineLabel(project) {
  const hours = hoursLeft(project)
  if (hours < 0) return '已逾期'
  if (hours <= 72) return '72 小时内截标'
  return ''
}

const activeProjects = computed(() => projects.value.filter(project => project.status === 'active'))
const queues = computed(() => [
  { key: '', label: '进行中', count: activeProjects.value.length },
  { key: 'due', label: '72 小时内截标', count: activeProjects.value.filter(p => hoursLeft(p) >= 0 && hoursLeft(p) <= 72).length },
  { key: 'overdue', label: '已逾期', count: activeProjects.value.filter(p => hoursLeft(p) < 0).length },
  { key: 'confirmation', label: '有待确认', count: activeProjects.value.filter(p => p.confirmations > 0).length },
])

const visibleProjects = computed(() => {
  const keyword = search.value.trim().toLocaleLowerCase()
  return projects.value.filter(project => {
    if (status.value && project.status !== status.value) return false
    if (queue.value === 'due' && (hoursLeft(project) < 0 || hoursLeft(project) > 72)) return false
    if (queue.value === 'overdue' && hoursLeft(project) >= 0) return false
    if (queue.value === 'confirmation' && !project.confirmations) return false
    return `${project.name} ${project.owner_name || ''}`.toLocaleLowerCase().includes(keyword)
  }).sort((a, b) => {
    if (sort.value === 'deadline') {
      const left = a.deadlineAt ?? Infinity
      const right = b.deadlineAt ?? Infinity
      if (left !== right) return left - right
    }
    return (projectTime(b.updated_at) ?? 0) - (projectTime(a.updated_at) ?? 0)
  })
})

function selectQueue(key) {
  const alreadySelected = status.value === 'active' && queue.value === key
  status.value = alreadySelected ? '' : 'active'
  queue.value = alreadySelected ? '' : key
}

function clearFilters() {
  search.value = ''
  status.value = ''
  queue.value = ''
}

async function loadProjects() {
  loading.value = true
  loadError.value = false
  try {
    projects.value = (await store.fetchProjects()).map(project => ({
      ...project, deadlineAt: projectTime(project.deadline),
      confirmations: (project.pending_confirmation_count ?? 0) + (project.pending_fact_count ?? 0),
    }))
  } catch {
    loadError.value = true
  } finally {
    loading.value = false
  }
}

function resetForm() {
  Object.assign(form, emptyForm())
  createError.value = ''
}

function onCancel(event) {
  if (creating.value) event.preventDefault()
}

async function createProject() {
  if (creating.value) return
  if (!form.name) {
    createError.value = '请输入项目名称。'
    return
  }
  creating.value = true
  createError.value = ''
  try {
    const project = await store.createProject({
      ...form,
      deadline: form.deadline ? new Date(form.deadline).toISOString() : null,
      description: form.description || null,
    })
    dialog.value.close()
    await router.push({ name: 'ProjectDetail', params: { id: project.id } })
  } catch (error) {
    const detail = error.response?.data?.detail
    createError.value = typeof detail === 'string' ? detail : '创建失败，请检查项目资料后重试。'
  } finally {
    creating.value = false
  }
}

let clock
onMounted(() => {
  loadProjects()
  clock = setInterval(() => { now.value = Date.now() }, 60000)
})
onUnmounted(() => clearInterval(clock))
</script>

<style scoped>
.dashboard { max-width: 1260px; margin: 0 auto; line-height: 1.5; }
.page-heading, .list-heading, .form-actions { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
h1 { font-size: 28px; }
h2 { font-size: 19px; }
.primary, .secondary-button, .notice button {
  min-height: 40px; padding: 8px 14px; border: 1px solid #d8dee6; border-radius: 6px;
  background: white; color: var(--ink); font-size: 14px; font-weight: 650; cursor: pointer;
}
.primary { background: var(--brand); border-color: var(--brand); color: white; white-space: nowrap; }
.primary:hover { background: var(--brand-hover); }
button:disabled { opacity: .6; cursor: wait; }
.overview {
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); margin: 22px 0 30px;
  border-block: 1px solid #dbe1e9; background: #fff;
}
.overview button {
  display: grid; justify-items: start; gap: 4px; text-align: left; min-height: 87px; padding: 12px 16px;
  background: transparent; color: #425268; border: 0; border-inline-end: 1px solid #e3e8ee; font-size: 14px; cursor: pointer;
}
.overview button:last-child { border-inline-end: 0; }
.overview button:hover, .overview button[aria-pressed="true"] { background: var(--brand-soft); }
.overview button[aria-pressed="true"] { box-shadow: inset 0 -3px var(--brand); }
.overview strong { font-size: 24px; color: #193852; font-variant-numeric: tabular-nums; }
.overview .due strong { color: #85521c; }
.overview .overdue strong { color: #9d3035; }
.overview .confirmation strong { color: #306951; }
.list-heading span, .secondary, .mobile-label { color: #526071; font-size: 13px; }
.filters { display: grid; grid-template-columns: minmax(0, 1fr) minmax(115px, 148px) minmax(115px, 148px); gap: 12px; margin: 14px 0; }
label { display: grid; gap: 5px; font-size: 14px; font-weight: 600; color: #39495b; min-width: 0; }
input, select, textarea { width: 100%; min-width: 0; min-height: 40px; padding: 8px 10px; font-size: 14px; }
.rows { border: 1px solid #dbe1e9; border-radius: 8px; background: #fff; }
ul { list-style: none; }
.row { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1.12fr) minmax(0, 1fr); align-items: start; gap: 14px; padding: 13px 16px; }
.column-head { background: #f3f6f8; color: #425268; font-size: 13px; font-weight: 650; border-radius: 7px 7px 0 0; }
.project-row { border-top: 1px solid #e3e8ee; font-size: 14px; overflow-wrap: anywhere; }
.project-row:hover { background: #f8fafc; }
.project-name, .confirmation-link { color: var(--brand); text-decoration: none; }
.project-name { font-weight: 700; font-size: 16px; }
.project-name:hover, .confirmation-link:hover { text-decoration: underline; }
.secondary { margin-top: 2px; }
time { font-variant-numeric: tabular-nums; }
.deadline-flag, .risk-label { color: #983138; font-size: 13px; }
.confirmation-link { display: block; }
.mobile-label { display: none; }
.notice { padding: 16px 0; color: #526071; }
.notice button { margin-inline-start: 6px; }
dialog { width: min(440px, calc(100% - 24px)); max-height: calc(100dvh - 24px); margin: auto; border: 1px solid #dbe1e9; border-radius: 8px; }
dialog::backdrop { background: #18263566; }
.project-form { display: grid; gap: 14px; padding: 20px; }
.form-actions { justify-content: flex-end; }
@media (max-width: 760px) {
  .row { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 8px; padding: 12px; }
  .project-row > :first-child { grid-column: 1 / -1; }
  .column-head { display: none; }
  .project-row:first-child { border-top: 0; }
  .mobile-label { display: block; margin-bottom: 3px; }
  .overview { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .overview button:nth-child(2) { border-inline-end: 0; }
  .overview button:nth-child(-n+2) { border-bottom: 1px solid #e3e8ee; }
  .filters { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .search { grid-column: 1 / -1; }
}
</style>
