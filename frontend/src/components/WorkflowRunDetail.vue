<template>
  <div class="run-detail">
    <details v-if="plan" class="detail-section" open>
      <summary>执行计划</summary>
      <p class="muted">{{ plan.goal }}</p>
      <p v-if="plan.fallback_used" class="muted">采用规则计划{{ plan.fallback_reason ? ` · ${plan.fallback_reason}` : '' }}</p>
      <p v-if="plan.confirmation_reason" class="muted">{{ plan.confirmation_reason }}</p>
      <ol>
        <li v-for="node in plan.selected_nodes" :key="node.node_id">
          <div class="node-header"><strong>{{ nodeLabel(node.node_id) }}<small v-if="node.requires_human_confirmation"> · 人工确认</small></strong><span>{{ latestStatus(node.node_id) }}</span></div>
          <p class="muted">{{ node.reason }}</p>
        </li>
      </ol>
      <details v-if="plan.skipped_nodes?.length" class="skipped">
        <summary>跳过的节点（{{ plan.skipped_nodes.length }}）</summary>
        <ul><li v-for="node in plan.skipped_nodes" :key="node.node_id">
          <strong>{{ nodeLabel(node.node_id) }}</strong><p class="muted">{{ node.reason }}</p>
        </li></ul>
      </details>
    </details>
    <details v-if="run.node_runs?.length" class="detail-section" :open="run.workflow_status === 'failed'">
      <summary>节点执行明细（{{ run.node_runs.length }}）</summary>
      <ul><li v-for="node in run.node_runs" :key="node.id">
        <div class="node-header"><strong>{{ nodeLabel(node.node_name) }}</strong><span>{{ statusLabel(node.status) }}</span></div>
        <p class="muted">{{ formatTime(node.started_at) }} · {{ node.token_usage ?? 0 }} Token · {{ node.latency_ms ?? '—' }} ms · 重试 {{ node.retry_count ?? 0 }} 次</p>
        <p v-if="node.error_message" class="failure">{{ node.error_message }}</p>
      </li></ul>
    </details>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { formatTime, nodeLabel, statusLabel } from '../workflowLabels'

const props = defineProps({ run: { type: Object, required: true } })
const plan = computed(() => props.run.planner_plan)
const latest = computed(() => new Map((props.run.node_runs || []).map(node => [node.node_name, node.status])))
function latestStatus(node) {
  return statusLabel(latest.value.get(node) || 'pending')
}
</script>

<style scoped>
.detail-section { border-top: 1px solid #dce3eb; margin-top: 14px; padding-top: 10px; }
summary { cursor: pointer; font-weight: 650; }
ol, ul { list-style: none; }
li { padding: 9px 0; border-bottom: 1px solid #e0e6ed; }
.node-header { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 5px; font-size: 14px; }
.node-header span, .muted { color: #526071; font-size: 14px; }
.node-header small { color: #77501f; font-size: 13px; font-weight: 500; }
.muted { margin: 4px 0; }
.failure { color: #982f32; font-size: 14px; }
.skipped { margin-top: 10px; font-size: 14px; }
</style>
