<template>
  <div class="evidence-page">
    <div class="header">
      <h1>响应证据图谱</h1>
      <div class="header-actions">
        <button class="btn-secondary" @click="load" :disabled="busy">刷新</button>
        <button class="btn-primary" @click="rebuild" :disabled="busy">{{ busy ? '处理中…' : '重建链路' }}</button>
      </div>
    </div>

    <div class="metrics">
      <div><span>覆盖率</span><strong>{{ coverageRate }}%</strong></div>
      <div><span>高风险待处理</span><strong>{{ riskOpen }}</strong></div>
      <div><span>已覆盖</span><strong>{{ statusCount('covered') }}</strong></div>
      <div><span>部分覆盖</span><strong>{{ statusCount('partially_covered') }}</strong></div>
      <div><span>缺失</span><strong>{{ statusCount('missing') }}</strong></div>
      <div><span>冲突</span><strong>{{ statusCount('conflicted') }}</strong></div>
    </div>

    <div class="matrix-toolbar">
      <h2>要求覆盖矩阵</h2>
      <label>覆盖状态
        <select v-model="coverageFilter">
          <option value="">全部</option>
          <option v-for="status in ['covered', 'partially_covered', 'missing', 'conflicted', 'pending_confirmation']" :key="status" :value="status">{{ coverageLabel(status) }}</option>
        </select>
      </label>
      <label><input v-model="onlyHighRisk" type="checkbox" /> 仅高风险</label>
    </div>
    <div class="evidence-stage" :class="{ 'with-detail': chain || chainLoading }">
      <div v-if="visibleRows.length" class="matrix-shell" tabindex="0" role="region" aria-label="证据矩阵表格">
        <table class="matrix-table">
          <thead>
            <tr>
              <th>招标要求</th>
              <th>原文页码</th>
              <th>原文片段</th>
              <th>类型</th>
              <th>分值</th>
              <th>风险</th>
              <th>投标章节</th>
              <th>企业材料</th>
              <th>覆盖</th>
              <th>审查问题</th>
              <th>置信度</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in visibleRows" :key="row.link_id" :class="{ active: selected?.link_id === row.link_id }">
              <td class="req-cell"><button type="button" class="req-link" :aria-pressed="selected?.link_id === row.link_id"
                @click="selectRow(row, $event.currentTarget)">{{ trim(row.requirement_text, 120) }}</button></td>
              <td>P{{ row.source_page || '-' }}</td>
              <td class="quote-cell">{{ trim(row.source_quote, 90) }}</td>
              <td>{{ typeLabel(row.requirement_type) }}</td>
              <td>{{ row.score_weight ?? '-' }}</td>
              <td><span :class="['risk-tag', row.risk_level]">{{ riskLabel(row.risk_level) }}</span></td>
              <td>{{ row.target_section_title || '-' }}</td>
              <td>{{ row.knowledge_evidence_names?.join('、') || '-' }}</td>
              <td><span :class="['coverage-tag', row.coverage_status]">{{ coverageLabel(row.coverage_status) }}</span></td>
              <td>{{ row.review_issue_ids?.length || 0 }}</td>
              <td>{{ percent(row.confidence) }}%</td>
            </tr>
          </tbody>
        </table>
      </div>

      <p v-else class="matrix-empty" role="status">{{ busy ? '正在加载链路…' : (matrix.length ? '没有符合筛选条件的要求。' : '暂无证据链。') }}</p>
      <aside v-if="chain || chainLoading" ref="chainPanel" class="chain-panel" tabindex="-1" aria-label="证据链详情">
        <template v-if="chain">
          <div class="chain-header">
            <div>
              <h3>证据链详情</h3>
            </div>
            <button type="button" class="btn-icon" aria-label="关闭证据链" @click="closeChain">×</button>
          </div>

          <div class="chain-path">
            <span>原文</span><i></i><span>要求</span><i></i><span>章节</span><i></i><span>审查</span>
          </div>

          <section>
            <h4>招标原文</h4>
            <p class="source-line">{{ chain.source_document?.name || '-' }} · P{{ chain.source?.page || '-' }}</p>
            <blockquote>{{ chain.source?.quote || '未定位到原文片段' }}</blockquote>
          </section>

          <section>
            <h4>结构化要求</h4>
            <p>{{ chain.row.requirement_text }}</p>
            <div class="chips">
              <span>{{ typeLabel(chain.row.requirement_type) }}</span>
              <span>{{ riskLabel(chain.row.risk_level) }}</span>
              <span>{{ coverageLabel(chain.row.coverage_status) }}</span>
            </div>
          </section>

          <section>
            <h4>投标响应章节</h4>
            <p>{{ chain.target_section?.title || '尚未绑定章节' }}</p>
          </section>

          <section>
            <h4>企业知识材料</h4>
            <div v-if="!chain.knowledge_evidence?.length" class="empty-small">尚未引用企业材料</div>
            <div v-for="item in chain.knowledge_evidence" :key="item.id" class="material-card">
              <strong>{{ item.material_name }}</strong>
              <span>P{{ item.source_page || '-' }} · {{ item.material_type }}</span>
              <p>{{ trim(item.content, 180) }}</p>
            </div>
          </section>

          <section>
            <h4>生成内容</h4>
            <p v-if="chain.generated_content" class="generated">{{ trim(chain.generated_content.content, 500) }}</p>
            <div v-else class="empty-small">尚未生成对应章节内容</div>
          </section>

          <section>
            <h4>审查结果</h4>
            <div v-if="!chain.review_issues?.length" class="empty-small">暂无打开的审查问题</div>
            <div v-for="issue in chain.review_issues" :key="issue.id" class="issue-card">
              <strong>{{ issue.issue_type }}</strong>
              <p>{{ issue.description }}</p>
              <span>{{ issue.suggestion }}</span>
            </div>
          </section>
        </template>
        <p v-else role="status">正在加载证据链…</p>
      </aside>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, ref, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useAppStore } from '../stores/app'

const route = useRoute()
const store = useAppStore()
const projectId = route.params.id
const matrix = ref([])
const selected = ref(null)
const chain = ref(null)
const busy = ref(false)
const coverageFilter = ref('')
const onlyHighRisk = ref(false)
const chainLoading = ref(false)
const chainPanel = ref(null)
let chainRequest = 0
let chainTrigger = null
const visibleRows = computed(() => matrix.value.filter(row =>
  (!coverageFilter.value || row.coverage_status === coverageFilter.value) && (!onlyHighRisk.value || row.risk_level === 'high')))
const coverageRate = computed(() => {
  if (!matrix.value.length) return 0
  return Math.round((statusCount('covered') / matrix.value.length) * 100)
})
const riskOpen = computed(() => matrix.value.filter(row => row.risk_level === 'high' && row.coverage_status !== 'covered').length)

onMounted(load)

async function load() {
  busy.value = true
  try {
    matrix.value = await store.fetchCoverageMatrix(projectId)
  } finally { busy.value = false }
}

async function rebuild() {
  busy.value = true
  try {
    await store.rebuildCoverageMatrix(projectId)
    matrix.value = await store.fetchCoverageMatrix(projectId)
  } finally { busy.value = false }
}

async function selectRow(row, trigger) {
  const request = ++chainRequest
  chainTrigger = trigger
  selected.value = row
  chain.value = null
  chainLoading.value = true
  await nextTick()
  if (window.matchMedia('(max-width: 900px)').matches) chainPanel.value?.focus()
  try {
    const result = await store.fetchEvidenceChain(projectId, row.requirement_id)
    if (request === chainRequest) chain.value = result
  } catch {
    if (request === chainRequest) closeChain()
  } finally {
    if (request === chainRequest) chainLoading.value = false
  }
}

function closeChain() {
  chainRequest += 1
  chainLoading.value = false
  chain.value = null
  selected.value = null
  chainTrigger?.focus()
}

function trim(value, len) {
  const text = value || ''
  return text.length > len ? `${text.slice(0, len)}...` : text
}
function percent(value) { return Math.round((value || 0) * 100) }
function statusCount(status) { return matrix.value.filter(row => row.coverage_status === status).length }
function typeLabel(t) { return { qualification: '资格', technical: '技术', commercial: '商务', scoring: '评分', delivery: '交付', format: '格式' }[t] || t }
function riskLabel(r) { return { high: '高', medium: '中', low: '低' }[r] || r }
function coverageLabel(s) {
  return { covered: '已覆盖', partially_covered: '部分覆盖', missing: '缺失', conflicted: '冲突', pending_confirmation: '待确认' }[s] || s
}
</script>

<style scoped>
.evidence-page { max-width: 1500px; position: relative; }
h1 { font-size: 27px; }
h2 { font-size: 18px; margin-right: auto; }
.header, .matrix-toolbar { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; align-items: center; margin-bottom: 14px; }
.header-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.btn-primary, .btn-secondary { min-height: 36px; padding: 7px 12px; cursor: pointer; font-size: 14px; }
.metrics { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); border-block: 1px solid var(--line); background: var(--paper); margin-bottom: 20px; }
.metrics div { border-right: 1px solid var(--line); padding: 10px 12px; overflow-wrap: anywhere; }
.metrics div:last-child { border-right: 0; }
.metrics span { display: block; font-size: 13px; color: var(--ink-soft); margin-bottom: 4px; }
.metrics strong { font-size: 22px; color: var(--brand-ink); font-variant-numeric: tabular-nums; }
.matrix-toolbar label { display: flex; gap: 6px; align-items: center; font-size: 14px; }
.matrix-toolbar select { min-height: 34px; padding: 5px 7px; }
.matrix-empty { padding: 12px 0; color: var(--ink-soft); }
.evidence-stage { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; align-items: start; }
.evidence-stage.with-detail { grid-template-columns: minmax(0, 1fr) minmax(280px, 345px); }
.matrix-shell { background: var(--paper); border: 1px solid var(--line); border-radius: 8px; overflow: auto; max-height: 63dvh; }
.matrix-table { width: 100%; border-collapse: collapse; min-width: 1140px; }
.matrix-table th, .matrix-table td { text-align: left; padding: 10px; border-bottom: 1px solid var(--line); font-size: 13px; vertical-align: top; }
.matrix-table th { position: sticky; top: 0; z-index: 1; background: rgba(248,250,252,.96); color: #475569; font-weight: 800; backdrop-filter: blur(12px); }
.matrix-table tr:hover, .matrix-table tr.active { background: var(--brand-soft); }
.req-link { border: 0; background: transparent; color: var(--brand); text-align: left; font-weight: 650; cursor: pointer; line-height: 1.5; }
.req-link:hover { text-decoration: underline; }
.req-cell { min-width: 260px; color: #243044; font-weight: 600; }
.quote-cell { min-width: 220px; color: #667085; }
.risk-tag, .coverage-tag { display: inline-flex; padding: 2px 8px; border-radius: 999px; font-size: 11px; white-space: nowrap; }
.risk-tag.high { background: #fde2e2; color: #9f1d1d; }
.risk-tag.medium { background: #fff4cc; color: #835b00; }
.risk-tag.low { background: #dcf7e6; color: #146c36; }
.coverage-tag.covered { background: #dcf7e6; color: #146c36; }
.coverage-tag.partially_covered { background: #e7f2ff; color: #0f4c81; }
.coverage-tag.missing { background: #fde2e2; color: #9f1d1d; }
.coverage-tag.conflicted { background: #fff4cc; color: #835b00; }
.coverage-tag.pending_confirmation { background: #f3e8ff; color: #6b21a8; }
.chain-panel { position: sticky; top: 16px; max-height: calc(100dvh - 40px); overflow: auto; background: var(--paper); border: 1px solid var(--line); border-radius: 8px; padding: 16px; overflow-wrap: anywhere; }
.chain-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
.chain-header h3 { margin: 0; font-size: 20px; color: #111827; }
.btn-icon { width: 32px; height: 32px; border-radius: 50%; border: 1px solid #d0d7de; background: white; cursor: pointer; font-size: 18px; }
.chain-path { display: flex; align-items: center; gap: 8px; padding: 10px; margin-bottom: 12px; border-radius: 16px; background: #f8fafc; color: #475569; font-size: 12px; font-weight: 800; }
.chain-path i { flex: 1; height: 1px; background: #cbd5e1; }
section { border-top: 1px solid #edf0f2; padding-top: 12px; margin-top: 12px; }
section h4 { margin: 0 0 8px; color: #344054; font-size: 14px; }
section p { margin: 0; color: #475467; font-size: 13px; line-height: 1.6; }
blockquote { margin: 0; padding: 12px 14px; background: #f8fafc; border-left: 3px solid #111827; border-radius: 12px; color: #344054; font-size: 13px; line-height: 1.6; }
.source-line { margin-bottom: 8px; color: #667085; }
.chips { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px; }
.chips span { background: #eef2f7; color: #344054; padding: 4px 8px; border-radius: 999px; font-size: 12px; }
.material-card, .issue-card { border: 1px solid #edf0f2; border-radius: 14px; padding: 10px; margin-bottom: 8px; background: #fff; }
.material-card strong, .issue-card strong { display: block; font-size: 13px; color: #243044; }
.material-card span, .issue-card span { display: block; margin-top: 4px; font-size: 12px; color: #667085; }
.generated { white-space: pre-wrap; background: #fafafa; padding: 10px; border-radius: 12px; }
.empty-small { color: #98a2b3; font-size: 13px; }
@media (max-width: 900px) {
  .metrics { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .metrics div:nth-child(3) { border-right: 0; }
  .metrics div:nth-child(-n+3) { border-bottom: 1px solid var(--line); }
  .evidence-stage.with-detail { grid-template-columns: minmax(0, 1fr); }
  .chain-panel { position: static; max-height: none; }
}
</style>
