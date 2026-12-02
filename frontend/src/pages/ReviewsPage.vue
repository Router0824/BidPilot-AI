<template>
  <div class="reviews-page">
    <div class="header">
      <h1>审查中心</h1>
      <button class="btn-primary" @click="runReview" :disabled="reviewing">{{ reviewing ? '审查中...' : '开始审查' }}</button>
    </div>

    <div v-if="reviews.length" class="reviews-list">
      <div class="review-card">
        <div class="review-header">
          <strong>最近一次审查</strong>
          <span>{{ reviews[0].review_type === 'full' ? '全面审查' : reviews[0].review_type }}</span>
          <span :class="['review-status', reviews[0].status]">{{ reviews[0].status === 'completed' ? '已完成' : reviews[0].status }}</span>
          <time class="review-time">{{ formatTime(reviews[0].created_at) }}</time>
        </div>
        <div class="review-summary">{{ openCount }} 项待处理 · {{ findings.length - openCount }} 项已处理</div>
      </div>
      <details v-if="reviews.length > 1" class="review-history">
        <summary>历史审查（{{ reviews.length - 1 }}）</summary>
        <ul><li v-for="r in reviews.slice(1)" :key="r.id">{{ formatTime(r.created_at) }} · {{ r.review_type === 'full' ? '全面审查' : r.review_type }} · {{ r.findings_count }} 项问题</li></ul>
      </details>
    </div>

    <div v-if="findings.length" class="findings-section">
      <div class="findings-heading">
        <h2>最新审查发现</h2>
        <label>处理状态
          <select v-model="findingFilter">
            <option value="all">全部</option>
            <option value="open">待处理</option>
            <option value="resolved">已处理</option>
          </select>
        </label>
      </div>
      <p v-if="!visibleFindings.length" class="empty">此分类暂无审查问题。</p>
      <div class="findings-list">
        <div v-for="f in visibleFindings" :key="f.id" :class="['finding-item', f.risk_level]">
          <div class="finding-header">
            <span :class="['risk-badge', f.risk_level]">{{ riskLabel(f.risk_level) }}</span>
            <span class="finding-type">{{ typeLabel(f.finding_type) }}</span>
            <span :class="['finding-status', f.status]">{{ f.status === 'open' ? '待处理' : '已处理' }}</span>
          </div>
          <p class="finding-desc">{{ f.description }}</p>
          <p v-if="f.suggestion" class="finding-suggestion">建议：{{ f.suggestion }}</p>
          <router-link v-if="f.section_id" :to="`/project/${projectId}/outline?section=${f.section_id}`">打开对应章节</router-link>
          <p v-if="f.ignore_reason">处理说明：{{ f.ignore_reason }}</p>
          <div v-if="f.status === 'open'" class="finding-actions">
            <button class="btn-sm btn-fix" @click="fixFinding(f)" :disabled="fixingId === f.id">
              {{ f.auto_fix_allowed ? (fixingId === f.id ? '修正中' : '应用低风险建议') : '查看处理建议' }}
            </button>
            <button class="btn-sm btn-resolve" @click="resolveFinding(f.id)">确认处理</button>
            <button class="btn-sm btn-ignore" @click="ignoreFinding(f.id)">忽略</button>
          </div>
        </div>
      </div>
    </div>

    <p v-else-if="reviews.length && !reviewing" class="empty">最近一次审查未发现问题。</p>

    <div v-if="fixAttempts.length" class="fix-section">
      <h3>Fixer 修改记录</h3>
      <div v-for="a in fixAttempts" :key="a.id" :class="['fix-card', a.status]">
        <div class="fix-header">
          <span>{{ typeLabel(a.issue_type) }}</span>
          <strong>{{ a.status === 'applied' ? '已自动修正' : a.status === 'manual_required' ? '等待人工处理' : '建议' }}</strong>
          <em>第 {{ a.attempt_no }} 次</em>
        </div>
        <p>{{ a.reason }}</p>
        <div class="diff-grid">
          <div>
            <h4>修改前</h4>
            <pre>{{ preview(a.before_content) }}</pre>
          </div>
          <div>
            <h4>修改后</h4>
            <pre>{{ preview(a.after_content) }}</pre>
          </div>
        </div>
        <div v-if="a.diff?.added?.length" class="diff-added">
          + {{ a.diff.added.join('\n+ ') }}
        </div>
      </div>
    </div>

    <div v-if="!reviews.length && !reviewing" class="empty">点击"开始审查"对当前标书进行全面审查</div>
  </div>
</template>

<script setup>
import { computed, ref, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useAppStore } from '../stores/app'
import api from '../api'
import { formatTime } from '../workflowLabels'

const route = useRoute()
const store = useAppStore()
const projectId = route.params.id
const reviews = ref([])
const findings = ref([])
const fixAttempts = ref([])
const reviewing = ref(false)
const fixingId = ref('')
const findingFilter = ref('all')
const openCount = computed(() => findings.value.filter(f => f.status === 'open').length)
const visibleFindings = computed(() => findings.value.filter(f =>
  findingFilter.value === 'all' || (f.status === 'open') === (findingFilter.value === 'open')))

onMounted(async () => {
  reviews.value = await store.listReviews(projectId)
  await loadFindings()
  fixAttempts.value = await store.listFixAttempts(projectId)
})

function riskLabel(r) { return { high: '高风险', medium: '中风险', low: '低风险' }[r] || r }
function typeLabel(t) {
  return { uncovered_requirement: '未响应要求', fact_inconsistency: '事实不一致',
    unverified_citation: '未验证引用', overcommit: '过度承诺',
    missing_requirement: '缺失要求', partial_coverage: '部分覆盖',
    internal_conflict: '内部矛盾', unsupported_claim: '无依据表述',
    citation_missing: '引用不足', addendum_conflict: '补遗冲突',
    qualification_risk: '资格风险', schedule_conflict: '工期冲突',
    numeric_inconsistency: '数值不一致' }[t] || t
}
function preview(text) {
  const value = text || ''
  return value.length > 420 ? `${value.slice(0, 420)}...` : value
}

async function runReview() {
  reviewing.value = true
  try {
    await store.runReview(projectId, 'full')
    await loadFindings()
    reviews.value = await store.listReviews(projectId)
    fixAttempts.value = await store.listFixAttempts(projectId)
  } finally { reviewing.value = false }
}

async function fixFinding(f) {
  fixingId.value = f.id
  try {
    await store.fixFinding(projectId, f.id, true)
    fixAttempts.value = await store.listFixAttempts(projectId)
    await loadFindings()
  } finally { fixingId.value = '' }
}

async function resolveFinding(id) {
  const reason = window.prompt('请填写处理结果、修改位置或确认依据：')
  if (!reason?.trim()) return
  await store.updateFinding(projectId, id, 'resolved', reason.trim())
  await loadFindings()
}

async function ignoreFinding(id) {
  const reason = window.prompt('请填写忽略此问题的具体理由：')
  if (!reason?.trim()) return
  await store.updateFinding(projectId, id, 'ignored', reason.trim())
  await loadFindings()
}
async function loadFindings() {
  findings.value = (await api.get(`/projects/${projectId}/review-tasks`)).data.data
}
</script>

<style scoped>
.reviews-page { max-width: 1200px; }
.header, .findings-heading { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 14px; }
h1 { font-size: 27px; }
h2 { font-size: 18px; }
.btn-primary { padding: 10px 20px; background: #0f3460; color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 14px; }
.btn-primary:disabled { opacity: 0.6; }
.reviews-list { margin-bottom: 24px; }
.review-card { background: white; border-block: 1px solid var(--line); padding: 13px 12px; }
.review-header { display: flex; flex-wrap: wrap; gap: 9px; align-items: center; font-size: 14px; }
.review-status.completed { color: var(--brand); }
.review-time { margin-left: auto; color: var(--ink-soft); font-size: 13px; }
.review-summary, .review-history { margin-top: 8px; font-size: 14px; color: var(--ink-soft); }
.review-history summary { cursor: pointer; }
.review-history ul { padding: 6px 22px; line-height: 1.6; }
.findings-heading label { font-size: 14px; }
.findings-heading select { padding: 6px 8px; }
.findings-list { display: flex; flex-direction: column; gap: 10px; }
.finding-item { background: white; border-radius: 8px; padding: 14px; border: 1px solid var(--line); border-left-width: 3px; overflow-wrap: anywhere; }
.finding-item.high { border-left-color: #e74c3c; }
.finding-item.medium { border-left-color: #f39c12; }
.finding-header { display: flex; gap: 8px; align-items: center; margin-bottom: 8px; }
.risk-badge { font-size: 11px; padding: 2px 8px; border-radius: 10px; }
.risk-badge.high { background: #fde8e8; color: #c0392b; }
.risk-badge.medium { background: #fef3e2; color: #e67e22; }
.finding-type { font-size: 13px; color: #555; }
.finding-status { font-size: 11px; padding: 2px 6px; border-radius: 8px; margin-left: auto; }
.finding-status.open { background: #fff3cd; color: #856404; }
.finding-status.resolved { background: #d4edda; color: #155724; }
.finding-desc { font-size: 13px; color: #333; margin: 0 0 4px; }
.finding-suggestion { font-size: 12px; color: #888; margin: 0 0 8px; }
.finding-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
.btn-sm { padding: 4px 12px; font-size: 12px; border: none; border-radius: 4px; cursor: pointer; }
.btn-resolve { background: var(--brand); color: white; }
.btn-ignore { background: #eee; color: #666; }
.btn-fix { background: #0f3460; color: white; }
.fix-section { margin-top: 24px; }
.fix-section h3 { margin: 0 0 12px; font-size: 16px; color: #1a1a2e; }
.fix-card { background: white; border-radius: 8px; padding: 16px; margin-bottom: 12px; box-shadow: 0 1px 4px rgba(0,0,0,0.06); border-left: 4px solid #9aa4b2; }
.fix-card.applied { border-left-color: #27ae60; }
.fix-card.manual_required { border-left-color: #f39c12; }
.fix-header { display: flex; gap: 10px; align-items: center; margin-bottom: 8px; font-size: 13px; }
.fix-header strong { color: #0f3460; }
.fix-header em { margin-left: auto; color: #888; font-style: normal; font-size: 12px; }
.fix-card p { margin: 0 0 10px; color: #555; font-size: 13px; }
.diff-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.diff-grid h4 { margin: 0 0 6px; font-size: 12px; color: #666; }
pre { margin: 0; min-height: 92px; max-height: 180px; overflow: auto; white-space: pre-wrap; background: #f8fafc; border: 1px solid #edf0f2; border-radius: 6px; padding: 10px; font-size: 12px; color: #344054; }
.diff-added { margin-top: 10px; white-space: pre-wrap; background: #effaf3; color: #176b35; border-radius: 6px; padding: 8px 10px; font-size: 12px; }
.empty { padding: 18px 0; color: var(--ink-soft); font-size: 14px; }
@media (max-width: 760px) {
  .diff-grid { grid-template-columns: 1fr; }
}
</style>
