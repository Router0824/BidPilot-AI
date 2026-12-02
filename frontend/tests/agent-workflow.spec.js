import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test.use({ actionTimeout: 10000 })

test('Mock tender workflow from login and upload through approved Word delivery', async ({ page, request }, testInfo) => {
  test.setTimeout(90000)
  await page.goto('/login')
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/bidpilot-mark.png')
  await expect(page.getByLabel('用户名')).toHaveValue('')
  await expect(page.locator('.login-page img')).toBeVisible()
  await expect.poll(() => page.locator('.login-page img').evaluate(img => img.naturalWidth)).toBe(256)
  await page.screenshot({ path: testInfo.outputPath('login.png') })
  await page.getByText('本地 Mock 演示账号', { exact: true }).click()
  await page.getByRole('button', { name: '系统管理员' }).click()
  await page.getByRole('button', { name: '登录', exact: true }).click()
  await expect(page.getByRole('heading', { name: '项目工作台' })).toBeVisible()
  await expect(page.locator('.logo-mark')).toBeVisible()
  const access_token = await page.evaluate(() => localStorage.getItem('token'))
  const headers = { Authorization: `Bearer ${access_token}` }
  const suffix = `${testInfo.project.name}-${Date.now()}`
  const created = await request.post('/api/v1/projects', { headers, data: { name: `Agent 验收-${suffix}` } })
  expect(created.ok()).toBeTruthy()
  const { id } = (await created.json()).data
  const path = `/api/v1/projects/${id}`
  const materialName = `归档实施说明-${suffix}`
  let materialId
  try {
    const sectionResult = await request.post(`${path}/outline/sections`, {
      headers, data: { title: '归档实施方案', level: 1 },
    })
    expect(sectionResult.ok()).toBeTruthy()
    const sectionId = (await sectionResult.json()).data.id
    const material = await request.post('/api/v1/knowledge', {
      headers, form: { material_name: materialName, content: '档案导出记录包含操作人、时间、审批状态与文件版本。', source_page: '1' },
    })
    expect(material.ok()).toBeTruthy()
    materialId = (await material.json()).data.id
    expect((await request.post(`/api/v1/knowledge/${materialId}/audit`, { headers })).ok()).toBeTruthy()
    await page.goto(`/project/${id}?panel=files`)
    const files = page.getByRole('region', { name: '文件中心', exact: true })
    for (const [name, type, text] of [
      ['招标主文件.txt', 'tender_main', '项目名称：档案平台\n工期：120 天\n系统必须支持档案导出与访问日志。'],
      ['工期补遗.txt', 'addendum', '工期：90 天'],
    ]) {
      await files.getByRole('combobox').selectOption(type)
      await files.locator('input[type="file"]').setInputFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(text) })
      await expect(files.getByText(name, { exact: true })).toBeVisible()
    }
    await page.goto(`/project/${id}/workflow`)
    await expect(page.getByRole('heading', { name: 'Agent 工作流' })).toBeVisible()
    await page.getByRole('button', { name: '启动工作流' }).click()
    const continueRun = page.getByRole('button', { name: '确认并继续' })
    await expect(continueRun).toBeDisabled()
    await page.screenshot({ path: testInfo.outputPath('workflow-gate.png') })
    await page.getByRole('link', { name: /核对 \d+ 条项目事实/ }).click()
    await expect(page.getByRole('heading', { name: '项目事实确认' })).toBeVisible()
    const confirmations = page.getByRole('button', { name: '确认', exact: true })
    await expect(confirmations.first()).toBeVisible()
    while (await confirmations.count()) {
      const count = await confirmations.count()
      await confirmations.first().click()
      await expect(confirmations).toHaveCount(count - 1)
    }
    await page.goto(`/project/${id}/workflow`)
    await expect(continueRun).toBeEnabled()
    await continueRun.click()
    await page.getByRole('link', { name: /处理 1 项待确认事项/ }).click()
    await expect(page.getByRole('heading', { name: '补遗冲突 · 工期' })).toBeVisible()
    await expect(page.getByText('90 天', { exact: true })).toBeVisible()
    await expect(page.getByText(/工期补遗.txt.*第 1 页/)).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('workflow-approval.png') })
    await page.getByRole('button', { name: '确认', exact: true }).click()
    await page.getByRole('button', { name: '提交确认' }).click()
    await expect(page.getByText('暂无待处理事项。')).toBeVisible()
    await page.getByRole('link', { name: '变更影响', exact: true }).click()
    await page.getByRole('checkbox', { name: '工期补遗.txt' }).check()
    await page.getByRole('button', { name: '计算影响' }).click()
    await expect(page.getByRole('heading', { name: '影响预览' })).toBeVisible()
    await expect(page.getByRole('button', { name: '执行增量重跑' })).toBeDisabled()
    await page.getByRole('link', { name: '执行记录', exact: true }).click()
    await page.getByRole('button', { name: /完整执行.*等待确认/ }).click()
    await expect(page.getByText('节点执行明细', { exact: false })).toBeVisible()
    await page.getByRole('link', { name: '执行概览', exact: true }).click()
    await expect(continueRun).toBeEnabled()
    await continueRun.click()
    await page.getByRole('link', { name: /核对 \d+ 条关键要求/ }).click()
    const requirements = page.locator('.req-row')
    await expect(requirements).toHaveCount(1)
    await expect(requirements.first()).toContainText('档案导出')
    await requirements.first().getByRole('combobox', { name: '对应章节' }).selectOption(sectionId)
    await expect(requirements).toHaveCount(0)

    await page.goto(`/project/${id}/workflow`)
    await continueRun.click()
    await expect(page.locator('.run-meta')).toContainText('当前节点 编制章节大纲')
    await continueRun.click()
    await expect(page.locator('.run-meta')).toContainText('当前节点 生成章节初稿')
    await page.getByRole('link', { name: '核对章节', exact: true }).click()
    const editor = page.getByRole('textbox', { name: '章节正文' })
    await expect(editor).not.toHaveValue('')
    await editor.fill('## 归档实施方案\n\n以经核准的 90 天工期为准。系统导出档案并记录访问日志，导出记录包含操作人、时间、审批状态与文件版本。')
    const picker = page.locator('.material-picker')
    await picker.locator('summary').click()
    const citation = picker.getByRole('checkbox', { name: new RegExp(materialName) })
    await expect(citation).toBeVisible()
    for (const other of await picker.getByRole('checkbox').all()) {
      if ((await other.getAttribute('value')) !== materialId && await other.isChecked()) await other.uncheck()
    }
    const removeUnloaded = picker.getByRole('button', { name: '移除引用', exact: true })
    while (await removeUnloaded.count()) await removeUnloaded.first().click()
    await citation.check()
    await page.getByRole('button', { name: '保存草稿' }).click()
    await expect(page.getByRole('checkbox', { name: '保护人工内容' })).toBeChecked()

    await page.goto(`/project/${id}/requirements`)
    page.once('dialog', dialog => dialog.accept())
    await page.getByRole('button', { name: '确认已响应' }).click()
    await expect(requirements.first()).toContainText('已响应')
    await page.goto(`/project/${id}/workflow`)
    await continueRun.click()
    await expect(page.locator('.state')).toHaveText('已完成')
    await page.goto(`/project/${id}/reviews`)
    await expect(page.getByText('最近一次审查未发现问题。')).toBeVisible()

    await page.goto(`/project/${id}/evidence`)
    await expect(page.locator('.metrics').getByText('100%', { exact: true })).toBeVisible()
    await page.getByRole('combobox', { name: '覆盖状态' }).selectOption('covered')
    await page.getByRole('button', { name: /系统必须支持档案导出与访问日志/ }).click()
    const chain = page.getByRole('complementary', { name: '证据链详情' })
    await expect(chain.getByText(/招标主文件.txt.*P1/)).toBeVisible()
    await expect(chain.getByText(materialName, { exact: true })).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('evidence.png') })

    await page.goto(`/project/${id}?panel=delivery`)
    const final = page.getByRole('button', { name: '下载正式稿' })
    await expect(final).toBeEnabled()
    const downloading = page.waitForEvent('download')
    await final.click()
    const download = await downloading
    expect(download.suggestedFilename()).toBe('技术标.docx')
    expect(await download.failure()).toBeNull()
    const docx = testInfo.outputPath('final-bid.docx')
    await download.saveAs(docx)
    expect((await readFile(docx)).subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04]))
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(testInfo.project.use.viewport.width + 1)
  } finally {
    await request.delete(path, { headers })
    if (materialId) await request.delete(`/api/v1/knowledge/${materialId}`, { headers })
  }
})
