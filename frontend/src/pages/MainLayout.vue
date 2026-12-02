<template>
  <div class="layout">
    <aside class="sidebar">
      <div class="brand-row">
        <router-link to="/" class="logo">
          <img class="logo-mark" src="/bidpilot-mark.png" width="38" height="38" alt="" />
          <b>BidPilot</b>
        </router-link>
        <button class="menu-toggle" type="button" :aria-expanded="menuOpen"
          aria-controls="workspace-nav" @click="menuOpen = !menuOpen">导航</button>
      </div>
      <nav id="workspace-nav" :class="{ 'menu-open': menuOpen }" aria-label="工作区导航">
        <router-link to="/" class="nav-item" :class="{ selected: !projectId && route.name === 'Dashboard' }">项目工作台</router-link>
        <template v-if="projectId">
          <p class="nav-label" :title="projectName">{{ projectName }}</p>
          <router-link v-for="item in projectLinks" :key="item.label"
            :to="{ name: item.name, params: { id: projectId }, query: item.query }" class="nav-item"
            :class="{ selected: isSelected(item) }" :aria-current="isSelected(item) ? 'page' : null">
            {{ item.label }}
          </router-link>
          <details class="more-nav" :open="moreLinks.some(isSelected)">
            <summary>项目工具</summary>
            <router-link v-for="item in moreLinks" :key="item.name" class="nav-item"
              :class="{ selected: isSelected(item) }" :to="{ name: item.name, params: { id: projectId } }">
              {{ item.label }}
            </router-link>
          </details>
        </template>
        <div class="workspace-tools">
          <router-link to="/information" class="nav-item" :class="{ selected: route.name === 'Information' }">资讯中心</router-link>
          <router-link v-if="store.user?.role === 'admin'" to="/settings" class="nav-item" :class="{ selected: route.name === 'Settings' }">模型设置</router-link>
        </div>
        <div class="user-info">
          <span>{{ store.user?.display_name }}</span>
          <button type="button" @click="logout">退出</button>
        </div>
      </nav>
    </aside>
    <main class="content">
      <div v-if="projectId" class="breadcrumb">
        <router-link to="/">项目工作台</router-link><span aria-hidden="true">/</span><span>{{ projectName }}</span>
      </div>
      <div class="content-shell">
        <router-view :key="projectId || ''" />
      </div>
    </main>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAppStore } from '../stores/app'

const store = useAppStore()
const router = useRouter()
const route = useRoute()
const menuOpen = ref(false)
const projectId = computed(() => route.params.id)
const projectName = computed(() => {
  const project = store.currentProject
  return project && project.id === projectId.value ? project.name : '当前项目'
})
const projectLinks = [
  { name: 'ProjectDetail', label: '项目概览' },
  { name: 'Workflow', label: 'Agent 工作流' },
  { name: 'Requirements', label: '要求矩阵' },
  { name: 'Outline', label: '章节编写' },
  { name: 'Reviews', label: '审查中心' },
  { name: 'ProjectDetail', label: 'Word 交付', query: { panel: 'delivery' } },
]
const moreLinks = [
  { name: 'FactsConfirm', label: '事实确认' },
  { name: 'EvidenceMatrix', label: '响应证据图谱' },
  { name: 'Knowledge', label: '知识库' },
  { name: 'Consultation', label: '咨询中心' },
  { name: 'Enterprise', label: '企业协作' },
]

function isSelected(item) {
  return route.name === item.name && (route.name !== 'ProjectDetail' || (route.query.panel === 'delivery') === Boolean(item.query))
}

watch(() => route.fullPath, () => { menuOpen.value = false })
watch([projectId, () => route.name], ([id, name]) => {
  if (id && name !== 'ProjectDetail' && store.currentProject?.id !== id) {
    store.fetchProject(id).catch(() => {})
  }
}, { immediate: true })

function logout() {
  store.logout()
  router.push('/login')
}
</script>

<style scoped>
.layout { display: flex; min-height: 100dvh; background: var(--workspace); }
.sidebar {
  position: sticky; top: 0; flex: 0 0 216px; align-self: flex-start; height: 100dvh;
  display: flex; flex-direction: column; background: #fff; border-right: 1px solid #dce3eb;
}
.brand-row { display: flex; justify-content: space-between; align-items: center; padding: 16px; }
.logo { display: flex; align-items: center; gap: 8px; color: var(--brand-ink); text-decoration: none; font-size: 20px; }
.logo-mark { display: block; flex: 0 0 auto; }
nav { flex: 1; overflow-y: auto; padding: 4px 10px 10px; }
.nav-item, summary {
  display: block; padding: 8px 10px; margin: 2px 0; color: #43536a; text-decoration: none;
  border-radius: 6px; font-size: 14px; line-height: 1.5; overflow-wrap: anywhere;
}
summary { display: list-item; cursor: pointer; }
.more-nav .nav-item { margin-inline-start: 10px; }
.nav-item:hover, summary:hover { background: #f0f4f8; }
.nav-item.selected { color: var(--brand); background: var(--brand-soft); font-weight: 700; }
.nav-label {
  margin: 14px 0 4px; padding: 12px 10px 2px; border-top: 1px solid #e4e9ef; font-weight: 650;
  color: #526071; font-size: 13px; overflow-wrap: anywhere;
}
.workspace-tools { border-top: 1px solid #e4e9ef; margin-top: 12px; padding-top: 7px; }
.user-info { margin-top: 10px; padding: 10px; display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 13px; color: #526071; }
.user-info button, .menu-toggle { cursor: pointer; padding: 6px 10px; border: 1px solid #dce3eb; border-radius: 6px; background: #fff; color: #193852; }
.menu-toggle { display: none; }
.content { flex: 1; min-width: 0; padding: 24px; }
.content-shell, .breadcrumb { max-width: 1500px; margin-inline: auto; }
.breadcrumb { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 15px; font-size: 13px; color: #526071; overflow-wrap: anywhere; }
.breadcrumb a { color: var(--brand); text-decoration: none; }
.breadcrumb a:hover { text-decoration: underline; }
@media (max-width: 860px) {
  .layout { display: block; }
  .sidebar { position: relative; width: 100%; height: auto; border-right: 0; border-bottom: 1px solid #dce3eb; }
  .brand-row { padding: 10px 14px; }
  .menu-toggle, nav.menu-open { display: block; }
  nav { display: none; max-height: min(60dvh, 420px); border-top: 1px solid #e4e9ef; }
  .content { padding: 14px; }
}
</style>
