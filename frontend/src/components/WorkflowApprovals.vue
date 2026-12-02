<template>
  <section aria-labelledby="approvals-title">
    <header class="approval-heading">
      <h2 id="approvals-title">人工确认</h2>
      <div class="approval-tools">
        <slot name="actions" />
        <select v-model="status" aria-label="确认状态">
          <option value="pending">待处理</option>
          <option value="resolved">已处理</option>
        </select>
      </div>
    </header>
    <p v-if="!visibleTasks.length && !loading" class="empty-list">{{ status === 'pending' ? '暂无待处理事项。' : '暂无已处理记录。' }}</p>
    <ul>
      <li v-for="task in visibleTasks" :key="task.id">
        <div class="approval-heading">
          <h3>{{ taskLabel(task) }}</h3>
          <span v-if="task.risk_level" :class="{ high: task.risk_level === 'high' }">{{ riskLabel(task.risk_level) }}</span>
        </div>
        <dl v-if="task.candidate_value?.new_value">
          <div><dt>原值</dt><dd>{{ task.candidate_value.old_value || '—' }}</dd></div>
          <div><dt>补遗值</dt><dd>{{ task.candidate_value.new_value }}</dd></div>
        </dl>
        <p v-else-if="task.candidate_value?.value !== undefined">{{ task.candidate_value.value }}</p>
        <p v-if="task.candidate_value?.assigned_to_name">分配给 {{ task.candidate_value.assigned_to_name }}</p>
        <p v-if="task.source_document_id" class="meta">
          来源 {{ documentsById.get(task.source_document_id) || '原文件已不在项目中' }}
          <template v-if="task.source_page"> · 第 {{ task.source_page }} 页</template>
        </p>
        <template v-if="task.status !== 'pending'">
          <p class="meta">{{ task.resolution === 'reject' || task.status === 'reject' ? '已驳回' : '已确认' }}
            · {{ formatTime(task.resolved_at) }}<template v-if="task.resolved_value?.value"> · {{ task.resolved_value.value }}</template>
          </p>
          <p v-if="task.comment">{{ task.comment }}</p>
        </template>
        <p v-else-if="task.risk_level === 'high' && !canApprove" class="meta">请由管理员或审核人员处理。</p>
        <template v-else>
          <p v-if="task.comment" class="meta">处理备注 {{ task.comment }}</p>
          <div class="actions" v-if="draft?.taskId !== task.id">
            <button type="button" :disabled="busy" @click="edit(task, 'approve')">确认</button>
            <button v-if="task.resource_type === 'project_fact'" type="button" :disabled="busy" @click="edit(task, 'modify_and_approve')">修改并确认</button>
            <button type="button" :disabled="busy" @click="edit(task, 'reject')">驳回</button>
          </div>
          <form v-else @submit.prevent="submit(task)">
            <label v-if="draft.action === 'modify_and_approve'">确认后的值<input v-model.trim="draft.value" required maxlength="500" :disabled="busy" /></label>
            <label>{{ draft.action === 'reject' ? '驳回原因' : '确认备注（可选）' }}
              <textarea v-model.trim="draft.comment" :required="draft.action === 'reject'" rows="2" maxlength="1000" :disabled="busy" />
            </label>
            <div class="actions">
              <button type="submit" :disabled="busy || (draft.action === 'reject' && !draft.comment) || (draft.action === 'modify_and_approve' && !draft.value)">
                {{ draft.action === 'reject' ? '提交驳回' : '提交确认' }}
              </button>
              <button type="button" :disabled="busy" @click="draft = null">取消</button>
            </div>
          </form>
        </template>
      </li>
    </ul>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { formatTime } from '../workflowLabels'

const props = defineProps({
  tasks: Array, documents: Array, loading: Boolean, busy: Boolean, role: String,
})
const emit = defineEmits(['resolve'])
const status = ref('pending')
const draft = ref(null)
const visibleTasks = computed(() => props.tasks.filter(task => (task.status === 'pending') === (status.value === 'pending')))
const canApprove = computed(() => ['admin', 'project_admin', 'reviewer'].includes(props.role))
const documentsById = computed(() => new Map(props.documents.map(doc => [doc.id, doc.name])))
const factLabels = { budget: '预算', duration: '工期', deadline: '投标截止', warranty: '质保期', deployment: '部署方式' }

function taskLabel(task) {
  if (task.task_type === 'addendum_conflict') {
    const key = task.candidate_value?.fact_key
    return key ? `补遗冲突 · ${factLabels[key] || key}` : '补遗冲突'
  }
  if (task.task_type === 'section_assignment') return `章节分配 · ${task.candidate_value?.section_title || '章节'}`
  return '项目确认事项'
}
const riskLabel = risk => ({ high: '高风险', medium: '中风险', low: '低风险' }[risk] || risk)
function edit(task, action) {
  draft.value = { taskId: task.id, action, value: task.candidate_value?.new_value || task.candidate_value?.value || '', comment: '' }
}
function submit(task) {
  const { action, value, comment } = draft.value
  emit('resolve', task, { action, value: action === 'modify_and_approve' ? value : null, comment: comment || null, resource_version: task.resource_version })
}
</script>

<style scoped>
.approval-heading, .actions { display: flex; align-items: center; flex-wrap: wrap; justify-content: space-between; gap: 8px; }
.approval-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
h2 { font-size: 20px; }
h3 { font-size: 16px; }
select, button, input, textarea { padding: 7px 10px; font-size: 14px; }
button { border: 1px solid #d8dee6; border-radius: 6px; background: #fff; color: #164d75; cursor: pointer; }
button:disabled { opacity: .55; cursor: not-allowed; }
.actions { margin-top: 10px; justify-content: flex-start; }
.high { color: #982f32; font-size: 14px; }
ul { list-style: none; margin-top: 12px; }
li { border-block-start: 1px solid #dce3eb; padding: 13px 0; }
dl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin: 8px 0; }
dt, .meta, .empty-list { color: #526071; font-size: 14px; }
.meta, .empty-list { margin-top: 8px; }
form { display: grid; gap: 8px; margin-top: 12px; max-width: 500px; }
label { display: grid; gap: 4px; font-size: 14px; }
</style>
