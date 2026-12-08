import { _electron as electron, chromium, expect, test, type Page } from '@playwright/test';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { localDate } from '../../src/shared/domain';

const browserUrl = 'http://127.0.0.1:4191/';
const demoTitle = /Редизайн сайта студии/;
const firstClient = 'Клиент для проверки';
const nav = (page: Page) => page.getByRole('navigation', { name: 'Навигация CRM' });
async function choose(page: Page, field: string, option: string) {
  await page.getByRole('combobox', { name: field }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

async function addClient(page: Page, name: string, withContacts = false) {
  await page.getByRole('button', { name: 'Добавить клиента', exact: true }).click();
  const editor = page.getByRole('dialog');
  await expect(editor).toBeVisible();
  await editor.getByLabel('Имя или название').fill(name);
  if (withContacts) {
    await editor.locator('input[type="file"]').setInputFiles(resolve('pwa/icons/icon-192.png'));
    await expect(editor.locator('.client-avatar img')).toHaveAttribute('src', /^data:image\/webp/);
    await editor.getByRole('button', { name: 'Добавить контакт' }).click();
    await editor.getByLabel('Ссылка или контакт', { exact: true }).fill('@test_studio');
    await editor.getByLabel('Теги через запятую').fill('Дизайн');
    await editor.getByRole('combobox', { name: 'Цвет тега «Дизайн»' }).click();
    await expect(page.getByRole('option')).toHaveCount(7);
    await page.getByRole('option', { name: 'Фиолетовый', exact: true }).click();
    await editor.getByLabel('Бюджет, ₽').fill('70000');
    await editor.getByLabel('Аванс, ₽').fill('40000');
  }
  await editor.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(editor).toBeHidden();
}

test('Windows persists clients, supplements, removed stages and the selected theme', async ({}, info) => {
  const directory = mkdtempSync(join(tmpdir(), 'crm-test-'));
  const executablePath = process.env.CRM_TEST_EXE ?? (require('electron') as string);
  for (const run of [0, 1]) {
    const app = await electron.launch({
      executablePath,
      args: process.env.CRM_TEST_EXE ? [] : ['.'],
      env: { ...process.env, HOD_CRM_E2E: '1', HOD_CRM_DATA_DIR: directory },
    });
    try {
      const page = await app.firstWindow();
      await expect(page.getByRole('heading', { name: 'Сегодня', exact: true })).toBeVisible();
      if (run === 0) {
        await page.getByRole('button', { name: 'Включить тёмную тему' }).click();
        await addClient(page, firstClient, true);
        await nav(page).getByRole('button', { name: 'Клиенты' }).click();
        await expect(page.getByText(firstClient, { exact: true })).toBeVisible();
        await nav(page).getByRole('button', { name: 'Сделки' }).click();
        await page.locator('.deal-card').filter({ hasText: firstClient }).click();
        const payments = page.getByRole('region', { name: 'Доплаты', exact: true });
        await payments.getByRole('button', { name: 'Добавить доплату', exact: true }).click();
        await payments.getByLabel('Сумма доплаты, ₽').fill('30000');
        await payments.screenshot({ path: info.outputPath('payment-form.png') });
        await payments.getByRole('button', { name: 'Сохранить доплату', exact: true }).click();
        await expect(payments.getByRole('listitem')).toHaveCount(1);
        await page.getByRole('button', { name: 'Назад к списку' }).click();
        await page.getByRole('button', { name: 'Этапы', exact: true }).click();
        await page.getByRole('button', { name: 'Удалить «Обращение»', exact: true }).click();
        await page.getByRole('button', { name: 'Удалить этап', exact: true }).click();
        await expect(page.locator('#deals-board').getByRole('heading', { name: 'Без этапа' })).toBeVisible();
      } else {
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
        await nav(page).getByRole('button', { name: 'Сделки' }).click();
        await expect(page.locator('.deal-card').filter({ hasText: firstClient })).toHaveCount(1);
        const view = JSON.parse(readFileSync(join(directory, 'workspace.json'), 'utf8'));
        expect(view.data.clients[0].name).toBe(firstClient);
        expect(view.data.deals[0]).toMatchObject({ clientId: view.data.clients[0].id, stageId: null });
        expect(view.data.deals[0].payments).toMatchObject([{ amount: 3000000 }]);
      }
    } finally { await app.close(); }
  }
});

test('browser supports offline writes, JSON restore, demo isolation and narrow screens', async ({}, info) => {
  const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
  const browser = await chromium.launch({ executablePath: existsSync(edge) ? edge : undefined, args: ['--no-proxy-server'] });
  try {
    const context = await browser.newContext({ colorScheme: 'light', reducedMotion: 'reduce', acceptDownloads: true });
    const page = await context.newPage();
    await page.goto(browserUrl);
    await expect(page.getByRole('heading', { name: 'Сегодня', exact: true })).toBeVisible();
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await expect(nav(page).getByRole('button', { name: 'Демо с примерами' })).toHaveCount(0);
    await nav(page).getByRole('button', { name: 'Настройки' }).click();
    await expect.poll(() => page.locator('.settings-grid').evaluate((grid) => {
      const appearance = grid.querySelector('.appearance-panel')!.getBoundingClientRect();
      const about = grid.querySelector('.about')!.getBoundingClientRect();
      return about.top - appearance.bottom;
    })).toBe(14);
    await page.getByRole('button', { name: 'Демо с примерами' }).click();
    await expect(page.getByText('Демонстрационные данные')).toBeVisible();
    await page.screenshot({ path: info.outputPath('desktop-light.png') });
    await expect(page.getByRole('region', { name: 'Сумма в работе' })).toHaveCSS('background-color', 'rgb(0, 13, 255)');
    await expect(page.locator('.check-box').first()).toHaveCSS('width', '18px');
    await expect.poll(() => page.locator('.daily-grid > .panel').evaluateAll((panels) =>
      panels[0].getBoundingClientRect().height - panels[1].getBoundingClientRect().height,
    )).toBe(0);
    await nav(page).getByRole('button', { name: 'Задачи' }).click();
    await page.getByRole('button', { name: 'Новая задача', exact: true }).click();
    const taskEditor = page.getByRole('dialog');
    await taskEditor.getByLabel('Название задачи').fill('Личное дело для проверки');
    await taskEditor.getByLabel('Срок').fill(localDate());
    await taskEditor.getByRole('button', { name: 'Сохранить', exact: true }).click();
    const personal = page.getByRole('region', { name: 'Личные', exact: true });
    const work = page.getByRole('region', { name: 'Рабочие', exact: true });
    await expect(personal.getByText('Личное дело для проверки')).toBeVisible();
    await expect(work.getByText('Отправить смету и план работ')).toBeVisible();
    const workRow = work.locator('.task-row').filter({ hasText: 'Отправить смету и план работ' });
    const dealLink = workRow.getByRole('button', { name: 'Открыть сделку Редизайн сайта студии' });
    await expect(dealLink).toHaveText('Редизайн сайта студии');
    const titleRect = (await workRow.locator('.task-text').boundingBox())!;
    const subtitleRect = (await dealLink.locator('.task-related').boundingBox())!;
    const arrowRect = (await dealLink.locator('svg').boundingBox())!;
    expect(arrowRect.x - subtitleRect.x - subtitleRect.width).toBeCloseTo(5, 0);
    expect(arrowRect.y + arrowRect.height / 2).toBeCloseTo(subtitleRect.y + subtitleRect.height / 2, 0);
    expect(subtitleRect.y).toBeGreaterThanOrEqual(titleRect.y + titleRect.height);
    const dateEnds = await work.locator('.task-date').evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().right));
    expect(new Set(dateEnds).size).toBe(1);
    await dealLink.click();
    await expect(page.getByRole('heading', { name: 'Редизайн сайта студии', exact: true })).toBeVisible();
    await nav(page).getByRole('button', { name: 'Задачи' }).click();
    const taskToggle = personal.locator('.check');
    await taskToggle.click();
    await expect(taskToggle).toHaveAttribute('aria-pressed', 'true');
    await expect(taskToggle.locator('.check-box')).toHaveCSS('background-color', 'rgb(0, 13, 255)');
    await page.getByRole('button', { name: 'Включить тёмную тему' }).click();
    await expect(taskToggle.locator('.check-box')).toHaveCSS('background-color', 'rgb(141, 150, 255)');
    await page.screenshot({ path: info.outputPath('tasks-dark.png') });
    await page.setViewportSize({ width: 390, height: 900 });
    expect((await work.boundingBox())!.y).toBeGreaterThan((await personal.boundingBox())!.y);
    await page.screenshot({ path: info.outputPath('tasks-mobile.png') });
    await page.setViewportSize({ width: 1280, height: 720 });
    await nav(page).getByRole('button', { name: 'Аналитика' }).click();
    await page.getByRole('group', { name: 'Вид аналитики' }).getByRole('button', { name: 'Задачи' }).click();
    const taskReport = page.getByRole('table', { name: 'Статистика личных и рабочих задач' });
    const personalStats = taskReport.getByRole('row').filter({ hasText: 'Личные' });
    await expect(personalStats.getByRole('cell')).toHaveText(['1', '0', '0']);
    await page.screenshot({ path: info.outputPath('task-analytics-dark.png') });
    await page.getByRole('button', { name: 'Свой период', exact: true }).click();
    await page.getByLabel('Дата начала').fill('2000-01-01');
    await page.getByLabel('Дата окончания').fill('2000-01-01');
    await page.getByRole('button', { name: 'Показать', exact: true }).click();
    await expect(personalStats.getByRole('cell')).toHaveText(['0', '0', '0']);
    await page.getByRole('button', { name: 'Всё время', exact: true }).click();
    await expect(personalStats.getByRole('cell')).toHaveText(['1', '0', '0']);
    await page.getByRole('button', { name: 'Включить светлую тему' }).click();
    await nav(page).getByRole('button', { name: 'Сделки' }).click();
    await expect(page.locator('.deal-card').filter({ hasText: demoTitle })).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Следующий шаг' })).toHaveCSS('font-size', '16px');
    await expect(page.getByRole('heading', { name: 'Обращение', exact: true })).toHaveCSS('font-size', '18px');
    const board = page.locator('#deals-board');
    const previousStage = page.getByRole('button', { name: 'Предыдущий этап', exact: true });
    const nextStage = page.getByRole('button', { name: 'Следующий этап', exact: true });
    await expect(previousStage).toHaveAttribute('aria-disabled', 'true');
    const boardRect = (await board.boundingBox())!;
    const toolbarRect = (await page.locator('.toolbar.wrap').boundingBox())!;
    const leftArrow = (await previousStage.boundingBox())!;
    const rightArrow = (await nextStage.boundingBox())!;
    expect(boardRect.x).toBe(toolbarRect.x);
    expect(boardRect.width).toBe(toolbarRect.width);
    expect(boardRect.x - (leftArrow.x + leftArrow.width)).toBeCloseTo(12);
    expect(rightArrow.x - (boardRect.x + boardRect.width)).toBeCloseTo(12);
    expect(page.viewportSize()!.width - (rightArrow.x + rightArrow.width)).toBeGreaterThanOrEqual(3.9);
    await nextStage.focus();
    await nextStage.press('Enter');
    await expect.poll(() => board.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
    await previousStage.click();
    await expect.poll(() => board.evaluate((element) => element.scrollLeft)).toBe(0);
    const blankLine = board.locator('.column-total').first();
    await blankLine.scrollIntoViewIfNeeded();
    const start = (await blankLine.boundingBox())!;
    const x = start.x + start.width / 2;
    const y = start.y + start.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await expect(board).toHaveAttribute('data-panning', '');
    await page.mouse.move(x - 100, y, { steps: 4 });
    await expect.poll(() => board.evaluate((element) => element.scrollLeft)).toBe(100);
    await page.mouse.move(x, y, { steps: 4 });
    await page.mouse.up();
    await expect(board).not.toHaveAttribute('data-panning');
    await expect.poll(() => board.evaluate((element) => element.scrollLeft)).toBe(0);
    await expect(board.locator('.stage-name').first()).toHaveCSS('white-space', 'nowrap');
    await expect(page.getByRole('group', { name: 'Вид сделок' })).toHaveCSS('border-radius', '999px');
    await page.screenshot({ path: info.outputPath('board-light.png') });
    await choose(page, 'Фильтр этапов', 'Завершено');
    await expect(nextStage).toHaveCount(0);
    const closedCard = board.locator('.deal-card').filter({ hasText: 'Портфолио мастерской' });
    await expect(closedCard.locator('.deal-card-meta .stage-label')).toHaveText('Завершено');
    await expect(closedCard.locator('.deal-card-meta')).toHaveCSS('flex-wrap', 'wrap');
    await page.getByRole('button', { name: 'Включить тёмную тему' }).click();
    const boardViewport = page.viewportSize()!;
    await page.setViewportSize({ width: 390, height: 850 });
    await closedCard.screenshot({ path: info.outputPath('closed-card-dark.png') });
    await page.setViewportSize(boardViewport);
    await page.getByRole('button', { name: 'Включить светлую тему' }).click();
    await choose(page, 'Фильтр этапов', 'Все этапы');
    await choose(page, 'Следующий шаг', 'Без задач');
    await expect(page.locator('.deal-card')).toHaveCount(1);
    await choose(page, 'Следующий шаг', 'Все задачи');
    const demoDeal = page.locator('.deal-card').filter({ hasText: demoTitle });
    await demoDeal.click();
    await choose(page, 'Этап сделки', 'В работе');
    await expect(page.getByText(/Обсуждение → В работе/)).toBeVisible();
    await page.getByRole('button', { name: 'Назад к списку' }).click();
    await expect(page.getByRole('button', { name: 'Доска', exact: true })).toHaveCSS('border-radius', '50%');
    await page.getByRole('button', { name: 'Этапы', exact: true }).click();
    const stages = page.getByRole('region', { name: 'Этапы воронки', exact: true });
    await stages.getByRole('button', { name: 'Добавить этап', exact: true }).click();
    const stageEditor = page.getByRole('dialog');
    await stageEditor.getByLabel('Название этапа').fill('Смета');
    await stageEditor.getByText('Жёлтый', { exact: true }).click();
    await stageEditor.getByRole('button', { name: 'Сохранить', exact: true }).click();
    await expect(stageEditor).toBeHidden();
    const estimate = stages.locator('.stage-setting').filter({ hasText: 'Смета' });
    await expect(estimate.locator('.stage-label')).toHaveAttribute('data-stage-color', 'yellow');
    await estimate.locator('.stage-grip').dragTo(stages.locator('.stage-setting').first(), { targetPosition: { x: 7, y: 1 } });
    await expect(stages.locator('.stage-setting').first()).toContainText('Смета');
    await page.getByRole('button', { name: 'Таблица', exact: true }).click();
    await expect(page.getByRole('row').filter({ hasText: 'Портфолио мастерской' }).locator('.stage-label'))
      .toHaveAttribute('data-stage-color', 'green');
    const inquiry = stages.locator('.stage-setting').filter({ hasText: 'Обращение' });
    await inquiry.getByRole('button', { name: 'Удалить «Обращение»', exact: true }).click();
    await expect(inquiry.getByText(/Сделки останутся в\s+колонке/)).toBeVisible();
    await inquiry.getByRole('button', { name: 'Удалить этап', exact: true }).click();
    await expect(inquiry).toHaveCount(0);
    await choose(page, 'Фильтр этапов', 'Без этапа');
    const unassigned = page.getByRole('row').filter({ hasText: 'Сайт и меню кофейни' });
    await expect(unassigned.locator('.stage-label')).toHaveText('Без этапа');
    await page.getByRole('button', { name: 'Доска', exact: true }).click();
    await expect(board.getByRole('heading', { name: 'Без этапа' })).toBeVisible();
    await board.getByRole('button', { name: /Сайт и меню кофейни/ }).click();
    await expect(page.getByRole('combobox', { name: 'Этап сделки' })).toContainText('Без этапа');
    await choose(page, 'Этап сделки', 'Смета');
    await expect(page.getByText(/Без этапа → Смета/)).toBeVisible();
    await nav(page).getByRole('button', { name: 'Аналитика' }).click();
    await expect(page.getByText('50 %', { exact: true })).toBeVisible();
    const outcome = page.getByRole('button', { name: /Портфолио мастерской/ });
    await expect(outcome).toBeVisible();
    await expect(outcome.locator('.analytics-result-client .stage-label')).toHaveText('Завершено');
    await expect(outcome.locator('.analytics-result-amount')).toHaveText(/69\s000\s₽/);
    const pipeline = page.getByRole('region', { name: 'Воронка сейчас' });
    const pipelineHeight = (await pipeline.boundingBox())!.height;
    await page.screenshot({ path: info.outputPath('analytics-light.png') });
    await page.getByRole('button', { name: 'Диаграмма', exact: true }).click();
    const chart = page.getByRole('group', { name: 'Диаграмма результатов сделок' });
    await expect(chart).toBeVisible();
    const column = chart.locator('.outcome-column:enabled').last();
    await column.click();
    await expect(column).toHaveAttribute('aria-pressed', 'true');
    await expect(outcome).toBeVisible();
    await expect(pipeline).toHaveCSS('align-self', 'start');
    await expect.poll(async () => (await pipeline.boundingBox())!.height).toBe(pipelineHeight);
    await chart.getByRole('button', { name: 'Сумма', exact: true }).click();
    await expect(column).toHaveAttribute('aria-label', /Выручка по\s+завершённым сделкам: 69\s000\s₽/);
    await expect(column).toHaveAttribute('aria-pressed', 'true');
    await expect(chart.locator('.outcome-column-bar [data-stage-color="red"]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Сайт иллюстратора/ })).toHaveCount(0);
    await page.screenshot({ path: info.outputPath('outcome-revenue.png') });
    await chart.getByRole('button', { name: 'Количество', exact: true }).click();
    await expect(column).toHaveAttribute('aria-label', /Завершено: 1. Отказы: 1/);
    await page.getByRole('button', { name: '7 дней', exact: true }).click();
    await expect(chart.locator('.outcome-column[aria-pressed="true"]')).toHaveCount(0);
    await expect(outcome).toHaveCount(0);
    const custom = page.getByRole('button', { name: 'Свой период', exact: true });
    await custom.click();
    const startDate = page.getByLabel('Дата начала');
    const endDate = page.getByLabel('Дата окончания');
    const applyDates = page.getByRole('button', { name: 'Показать', exact: true });
    const today = localDate();
    await startDate.fill(today);
    await endDate.fill('2000-01-01');
    await applyDates.click();
    await expect(page.getByRole('alert')).toHaveText(/Дата окончания должна быть не\s+раньше даты начала/);
    await expect(custom).toHaveAttribute('aria-pressed', 'false');
    await endDate.fill(today);
    await applyDates.click();
    await expect(custom).toHaveAttribute('aria-pressed', 'true');
    await expect(chart.locator('.outcome-column')).toHaveCount(1);
    await chart.getByRole('button', { name: 'Сумма', exact: true }).click();
    await expect(chart.locator('.outcome-column')).toHaveAttribute('aria-label', /69\s000\s₽/);
    await page.screenshot({ path: info.outputPath('analytics-custom-period.png') });
    const originalViewport = page.viewportSize()!;
    await page.setViewportSize({ width: 320, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await page.setViewportSize(originalViewport);
    await startDate.fill('2000-01-01');
    await endDate.fill('2000-01-01');
    await applyDates.click();
    await expect(page.getByText('Пока нет результатов')).toBeVisible();
    await page.getByRole('button', { name: '7 дней', exact: true }).click();
    await expect(startDate).toHaveCount(0);
    await page.getByRole('button', { name: 'Список', exact: true }).click();
    const funnelStage = page.locator('.analytics-stage-row').first();
    await funnelStage.click();
    await expect(funnelStage).toHaveAttribute('aria-pressed', 'true');
    await expect(funnelStage.locator('..')).toHaveCSS('padding-bottom', '4px');
    await nav(page).getByRole('button', { name: 'Сделки' }).click();
    await page.getByRole('button', { name: 'Этапы', exact: true }).click();
    await page.getByRole('button', { name: 'Удалить «Завершено»', exact: true }).click();
    await page.getByRole('button', { name: 'Удалить этап', exact: true }).click();
    await expect(board.getByRole('heading', { name: 'Без этапа' })).toBeVisible();
    await expect(board.getByRole('button', { name: /Портфолио мастерской/ }).locator('.stage-label')).toHaveText('Завершено');
    await nav(page).getByRole('button', { name: 'Аналитика' }).click();
    await expect(page.getByText('50 %', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Выйти из демо' }).click();
    await expect(page.getByText('Открытых задач пока нет')).toBeVisible();
    await nav(page).getByRole('button', { name: 'Аналитика' }).click();
    await page.getByRole('button', { name: 'Диаграмма', exact: true }).click();
    await expect(chart.getByRole('button', { name: 'Сумма', exact: true })).toBeVisible();
    await expect(page.getByText('Пока нет результатов')).toBeVisible();

    await context.setOffline(true);
    await page.reload();
    await addClient(page, firstClient, true);
    await page.reload();
    const amountInWork = page.getByRole('region', { name: 'Сумма в работе' }).locator('.focus-banner-amount');
    await expect(amountInWork).toHaveText('30 000 ₽');
    await nav(page).getByRole('button', { name: 'Сделки' }).click();
    await page.locator('.deal-card').filter({ hasText: firstClient }).click();
    const payments = page.getByRole('region', { name: 'Доплаты', exact: true });
    for (const amount of ['10000', '20000']) {
      await payments.getByRole('button', { name: 'Добавить доплату', exact: true }).click();
      await payments.getByLabel('Сумма доплаты, ₽').fill(amount);
      await payments.getByRole('button', { name: 'Сохранить доплату', exact: true }).click();
      await expect(payments.getByRole('form')).toHaveCount(0);
    }
    await expect(payments.getByRole('listitem')).toHaveCount(2);
    await nav(page).getByRole('button', { name: 'Сегодня' }).click();
    await expect(amountInWork).toHaveText('0 ₽');
    await nav(page).getByRole('button', { name: 'Клиенты' }).click();
    await expect(page.getByText(firstClient, { exact: true })).toBeVisible();
    await expect(page.locator('.client-tag').filter({ hasText: 'Дизайн' })).toHaveAttribute('data-stage-color', 'violet');
    await expect(page.getByRole('link', { name: 'Telegram' })).toHaveAttribute('href', 'https://t.me/test_studio');
    await expect(page.locator('.client-avatar img')).toBeVisible();
    await nav(page).getByRole('button', { name: 'Настройки' }).click();
    const [backup] = await Promise.all([
      page.waitForEvent('download'), page.getByRole('button', { name: 'Сохранить копию' }).click(),
    ]);
    const backupPath = info.outputPath('backup.json');
    await backup.saveAs(backupPath);
    expect(JSON.parse(readFileSync(backupPath, 'utf8')).data.clients[0].name).toBe(firstClient);
    await nav(page).getByRole('button', { name: 'Клиенты' }).click();
    await page.getByRole('button', { name: 'Новый клиент' }).click();
    await page.getByLabel('Имя или название').fill('Лишняя запись');
    await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
    await expect(page.getByText('Лишняя запись', { exact: true })).toBeVisible();
    await nav(page).getByRole('button', { name: 'Настройки' }).click();
    const [picker] = await Promise.all([
      page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Восстановить из файла' }).click(),
    ]);
    page.once('dialog', (dialog) => void dialog.accept());
    await picker.setFiles(backupPath);
    await expect(page.getByText('Данные восстановлены', { exact: true })).toBeVisible();
    await nav(page).getByRole('button', { name: 'Клиенты' }).click();
    await expect(page.getByText('Лишняя запись', { exact: true })).toHaveCount(0);
    await expect(page.getByText(firstClient, { exact: true })).toBeVisible();
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('textbox', { name: 'Поиск по CRM' })).toBeFocused();
    await page.getByRole('textbox', { name: 'Поиск по CRM' }).fill('Клиент для');
    await expect(page.getByRole('button', { name: /Клиент для проверки/ })).toHaveCount(2);
    await nav(page).getByRole('button', { name: 'Сегодня' }).click();

    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      for (const theme of ['светлую', 'тёмную']) {
        const toggle = page.getByRole('button', { name: `Включить ${theme} тему` });
        if (await toggle.isVisible()) await toggle.click();
        for (const route of ['Сегодня', 'Сделки', 'Клиенты', 'Задачи', 'Заметки', 'Аналитика', 'Настройки']) {
          await nav(page).getByRole('button', { name: route }).click();
          expect(await page.evaluate(() => document.documentElement.scrollWidth), `${route}, ${width}px`).toBe(width);
          if (route === 'Клиенты') await expect(page.getByRole('columnheader', { name: 'Клиент', exact: true })).toHaveCSS('font-size', '14px');
          if (route === 'Задачи') await expect(page.getByRole('button', { name: 'Просроченные', exact: true })).toHaveCSS('font-size', '16px');
        }
      }
    }
    await nav(page).getByRole('button', { name: 'Настройки' }).click();
    await expect(page.getByText('Воронка сделок', { exact: true })).toHaveCount(0);
    await choose(page, 'Масштаб текста', '110% — крупнее на 10%');
    await expect(page.locator('html')).toHaveCSS('font-size', '17.6px');
    await choose(page, 'Масштаб текста', '150% — крупнее на 50%');
    await expect(page.getByRole('heading', { name: 'Текст и читаемость' })).toBeVisible();
    for (const route of ['Сегодня', 'Сделки', 'Клиенты', 'Задачи', 'Заметки', 'Аналитика', 'Настройки']) {
      await nav(page).getByRole('button', { name: route }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${route}, 320px, масштаб 150%`).toBe(320);
    }
    await choose(page, 'Масштаб текста', '100% — исходный размер');
    await page.setViewportSize({ width: 390, height: 850 });
    await nav(page).getByRole('button', { name: 'Сегодня' }).click();
    const nextMetric = page.getByRole('button', { name: 'Следующий показатель' });
    await nextMetric.click();
    await expect(page.getByRole('button', { name: 'Предыдущий показатель' })).toBeEnabled();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.getByRole('button', { name: 'Добавить задачу' }).click();
    await expect(page.getByLabel('Название задачи')).toBeFocused();
    await expect(page.getByRole('dialog')).toHaveCSS('transition-duration', '0.34s, 0.34s');
    await expect(page.getByRole('dialog')).toHaveCSS('opacity', '1');
    await page.screenshot({ path: info.outputPath('mobile-dialog.png') });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Добавить задачу' })).toBeFocused();
  } finally { await browser.close(); }
});
