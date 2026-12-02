<template>
  <main class="login-page">
    <div class="login-shell">
      <header>
        <img src="/bidpilot-mark.png" width="64" height="64" alt="" />
        <div><h1>BidPilot</h1><p>投标工作台</p></div>
      </header>
      <form @submit.prevent="handleLogin">
        <h2>登录</h2>
        <label>用户名
          <input ref="usernameInput" v-model.trim="username" name="username" autocomplete="username" required />
        </label>
        <label>密码
          <input v-model="password" name="password" type="password" autocomplete="current-password" required />
        </label>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <button type="submit" class="btn-primary" :disabled="loading">{{ loading ? '登录中…' : '登录' }}</button>
      </form>
      <details class="sample-access">
        <summary>本地 Mock 演示账号</summary>
        <p>仅供本地 Mock 演示，禁止用于生产环境。</p>
        <div class="roles">
          <button v-for="account in sampleAccounts" :key="account.username" type="button" :disabled="loading"
            @click="selectAccount(account)">{{ account.label }}</button>
        </div>
      </details>
    </div>
  </main>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAppStore } from '../stores/app'

const router = useRouter()
const store = useAppStore()
const usernameInput = ref(null)
const username = ref('')
const password = ref('')
const loading = ref(false)
const error = ref('')
const sampleAccounts = [
  { label: '系统管理员', username: 'admin', password: 'admin123' },
  { label: '投标经理', username: 'bid_manager', password: 'bid123' },
  { label: '编制人员', username: 'writer', password: 'write123' },
  { label: '审核人员', username: 'reviewer', password: 'review123' },
]

onMounted(() => store.logout())

function selectAccount(account) {
  username.value = account.username
  password.value = account.password
  error.value = ''
  usernameInput.value?.focus()
}

async function handleLogin() {
  if (loading.value) return
  loading.value = true
  error.value = ''
  try {
    await store.login(username.value, password.value)
    await router.push('/')
  } catch (e) {
    error.value = e.response?.data?.detail || '登录失败，请重试。'
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.login-page { min-height: 100dvh; display: grid; align-items: center; justify-items: center; padding: 24px 16px; }
.login-shell { width: min(100%, 430px); }
header { display: flex; align-items: center; gap: 12px; padding-bottom: 22px; }
header img { display: block; flex: 0 0 auto; }
h1 { color: var(--brand-ink); line-height: 1.15; font-size: 32px; }
header p { color: var(--ink-soft); margin-top: 4px; font-size: 15px; }
form { display: grid; gap: 16px; background: var(--paper); border: 1px solid var(--line); border-radius: 8px; padding: 24px; }
h2 { font-size: 21px; }
label { display: grid; gap: 6px; font-size: 14px; font-weight: 650; }
input { min-height: 42px; padding: 9px 12px; min-width: 0; font-size: 16px; }
.btn-primary { min-height: 43px; padding: 8px 12px; cursor: pointer; }
.btn-primary:disabled { opacity: .6; }
.error { color: #982f32; font-size: 14px; }
.sample-access { margin-top: 14px; color: var(--ink-soft); font-size: 14px; border-block: 1px solid var(--line); }
summary { cursor: pointer; padding: 12px 2px; font-weight: 650; }
.sample-access p { padding: 0 2px 10px; }
.roles { display: flex; flex-wrap: wrap; gap: 6px; padding-bottom: 12px; }
.roles button { min-height: 35px; padding: 6px 10px; border: 1px solid var(--line); background: white; border-radius: 6px; color: var(--brand); cursor: pointer; }
</style>
