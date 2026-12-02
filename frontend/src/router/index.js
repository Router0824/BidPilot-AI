import { createRouter, createWebHistory } from 'vue-router'
import api from '../api'
import { useAppStore } from '../stores/app'

const routes = [
  { path: '/login', name: 'Login', component: () => import('../pages/LoginPage.vue') },
  {
    path: '/',
    component: () => import('../pages/MainLayout.vue'),
    children: [
      { path: '', name: 'Dashboard', component: () => import('../pages/DashboardPage.vue') },
      { path: 'settings', name: 'Settings', component: () => import('../pages/SettingsPage.vue') },
      { path: 'information', name: 'Information', component: () => import('../pages/InformationPage.vue') },
      { path: 'project/:id', name: 'ProjectDetail', component: () => import('../pages/ProjectDetailPage.vue') },
      { path: 'project/:id/facts', name: 'FactsConfirm', component: () => import('../pages/FactsConfirmPage.vue') },
      { path: 'project/:id/requirements', name: 'Requirements', component: () => import('../pages/RequirementsPage.vue') },
      { path: 'project/:id/evidence', name: 'EvidenceMatrix', component: () => import('../pages/EvidenceMatrixPage.vue') },
      { path: 'project/:id/outline', name: 'Outline', component: () => import('../pages/OutlinePage.vue') },
      { path: 'project/:id/reviews', name: 'Reviews', component: () => import('../pages/ReviewsPage.vue') },
      { path: 'project/:id/workflow', name: 'Workflow', component: () => import('../pages/WorkflowPage.vue') },
      { path: 'project/:id/knowledge', name: 'Knowledge', component: () => import('../pages/KnowledgePage.vue') },
      { path: 'project/:id/consultation', name: 'Consultation', component: () => import('../pages/ConsultationPage.vue') },
      { path: 'project/:id/enterprise', name: 'Enterprise', component: () => import('../pages/EnterprisePage.vue') },
    ]
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.path !== from.path && !to.query.panel) return { top: 0 }
  },
})

let checkedToken = null

router.beforeEach(async to => {
  if (to.path === '/login') return true

  const token = localStorage.getItem('token')
  if (!token) return '/login'
  if (checkedToken === token) return true

  try {
    const { data } = await api.get('/auth/me', { meta: { silent: true } })
    useAppStore().user = data.data
    checkedToken = token
    return true
  } catch {
    localStorage.removeItem('token')
    checkedToken = null
    return '/login'
  }
})

export default router
