import { expect, test } from '@playwright/test'

test.use({ timezoneId: 'Asia/Shanghai' })

test('project queues, deadline ordering, and direct delivery navigation', async ({ page, request }, testInfo) => {
  const login = await request.post('/api/v1/auth/login', { data: { username: 'admin', password: 'admin123' } })
  expect(login.ok()).toBeTruthy()
  const { access_token } = (await login.json()).data
  const headers = { Authorization: `Bearer ${access_token}` }
  const prefix = `工作台验收-${testInfo.project.name}-${Date.now()}`
  const projectIds = []
  async function create(name, deadline) {
    const result = await request.post('/api/v1/projects', { headers, data: { name, deadline } })
    expect(result.ok()).toBeTruthy()
    const { id } = (await result.json()).data
    projectIds.push(id)
    return id
  }

  try {
    const upcoming = await create(`${prefix} 近期截标`, new Date(Date.now() + 86400000).toISOString())
    const completed = await create(`${prefix} 已交付`, '2026-12-15T15:30:00+08:00')
    const updated = await request.patch(`/api/v1/projects/${completed}`, {
      headers, data: { status: 'completed', deadline: '2026-12-15T15:45:00+08:00' },
    })
    expect(updated.ok()).toBeTruthy()
    const details = await request.get(`/api/v1/projects/${completed}`, { headers })
    expect((await details.json()).data.deadline).toBe('2026-12-15 07:45:00')
    await page.addInitScript(token => localStorage.setItem('token', token), access_token)
    await page.goto('/')
    await page.getByRole('button', { name: '新建项目', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: '新建项目' })
    await dialog.getByRole('textbox', { name: '项目名称', exact: true }).fill(`${prefix} 未排期`)
    await dialog.getByRole('button', { name: '创建项目' }).click()
    await expect(page).toHaveURL(/\/project\/[a-f0-9-]+$/)
    projectIds.push(new URL(page.url()).pathname.split('/').pop())
    await expect(page.getByText('截标 未设置')).toBeVisible()
    await page.goto('/')
    await page.getByRole('searchbox', { name: '搜索' }).fill(prefix)
    const rows = page.locator('.project-row')
    await expect(rows).toHaveCount(3)
    await expect(rows.last()).toContainText('未排期')
    await page.getByRole('button', { name: /^72 小时内截标/ }).click()
    await expect(rows).toHaveCount(1)
    await expect(rows.first()).toContainText('近期截标')
    await page.getByRole('combobox', { name: '项目状态', exact: true }).selectOption('completed', { timeout: 5000 })
    await expect(rows).toHaveCount(1)
    await expect(rows.first()).toContainText('已交付')
    await expect(rows.first().locator('time')).toHaveAttribute('datetime', '2026-12-15T07:45:00.000Z')
    await expect(rows.first().locator('time')).toContainText('15:45')

    await page.goto(`/project/${upcoming}/outline`)
    const menu = page.getByRole('button', { name: '导航', exact: true })
    if (await menu.isVisible()) await menu.click()
    await expect(page.getByRole('link', { name: '模型设置', exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: '章节编写', exact: true })).toHaveAttribute('aria-current', 'page')
    await page.getByRole('link', { name: 'Word 交付', exact: true }).click()
    await expect(page).toHaveURL(/\?panel=delivery$/)
    await expect(page.getByRole('button', { name: '下载工作草稿' })).toBeVisible()
    await expect(page.getByRole('button', { name: '下载正式稿' })).toBeDisabled()
    await page.getByRole('button', { name: '文件', exact: true }).click()
    await page.getByRole('link', { name: '上传招标文件', exact: true }).click()
    await expect(page).toHaveURL(/\?panel=files$/)
    await expect(page.getByRole('region', { name: '文件中心', exact: true })).toBeInViewport()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBeTruthy()
  } finally {
    for (const id of projectIds) await request.delete(`/api/v1/projects/${id}`, { headers })
  }
})
