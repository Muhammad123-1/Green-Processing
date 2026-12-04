import { chromium } from 'playwright-core';
import { prisma } from '../src/lib/prisma';
import { createSessionToken } from '../src/lib/sessionToken'
// Session cookies are HMAC-signed now: load SESSION_SECRET / NEXTAUTH_SECRET from .env (same as the server)
try { process.loadEnvFile() } catch {}
import * as fs from 'fs';
import * as path from 'path';

const BASE_URL = 'http://localhost:3107';

async function main() {
  const docsDir = path.join(process.cwd(), 'docs', 'inventory-phase4', 'screenshots');
  const artifactDir = 'C:\\Users\\yoqub\\.gemini\\antigravity\\brain\\33b87ec9-c129-45b6-8fd2-ce5e10f00ddc\\screenshots';
  fs.mkdirSync(docsDir, { recursive: true });
  fs.mkdirSync(artifactDir, { recursive: true });

  const user = await prisma.user.findFirst({
    where: { role: { in: ['DIRECTOR', 'ADMIN'] }, isActive: true },
    select: { id: true, role: true, name: true },
  });
  if (!user) throw new Error('No active director user found');

  console.log('Launching browser...');
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      locale: 'uz-UZ',
      timezoneId: 'Asia/Tashkent',
    });

    await context.addCookies([
      {
        name: 'gp_session',
        value: await createSessionToken(user as any),
        url: BASE_URL,
      },
    ]);

    await context.route('**/*', async (route) => {
      if (route.request().method() === 'GET') {
        route.continue();
      } else {
        route.abort();
      }
    });

    const page = await context.newPage();
    console.log('Navigating to /director/dynamics...');
    await page.goto(`${BASE_URL}/director/dynamics`, { waitUntil: 'domcontentloaded', timeout: 60000 });

    const select = page.getByLabel('Hisobot davri');
    await select.waitFor({ timeout: 30000 });

    const targets = [
      { key: 'today', name: 'today.png', desc: 'Bugungi hisobot' },
      { key: 'week', name: 'week.png', desc: 'Haftalik hisobot' },
      { key: 'month', name: 'month.png', desc: 'Oylik hisobot' },
      { key: 'year', name: 'year.png', desc: 'Yillik hisobot' },
    ];

    for (const t of targets) {
      console.log(`Selecting preset: ${t.key} (${t.desc})...`);
      const responsePromise = page.waitForResponse(
        (r) => r.url().includes('/api/director/stock-balance?') && new URL(r.url()).searchParams.get('period') === t.key,
        { timeout: 60000 }
      );
      await select.selectOption(t.key);
      await responsePromise;
      await page.waitForTimeout(1000);

      const docPath = path.join(docsDir, t.name);
      const artPath = path.join(artifactDir, t.name);
      await page.screenshot({ path: docPath, fullPage: false });
      fs.copyFileSync(docPath, artPath);
      console.log(`Saved screenshot: ${docPath}`);
    }

    // Capture 2027 empty state via custom date range
    console.log('Selecting custom period for 2027 empty state...');
    await select.selectOption('custom');
    const inputFrom = page.getByLabel('Boshlanish sanasi');
    const inputTo = page.getByLabel('Tugash sanasi');
    await inputFrom.waitFor({ timeout: 10000 });
    await inputTo.waitFor({ timeout: 10000 });

    const responsePromise2027 = page.waitForResponse(
      (r) => r.url().includes('/api/director/stock-balance?') && r.url().includes('2027-12-31'),
      { timeout: 60000 }
    );

    await inputFrom.fill('2027-01-01');
    await inputTo.fill('2027-12-31');
    await responsePromise2027;
    await page.waitForTimeout(1000);

    const docPath2027 = path.join(docsDir, '2027-empty.png');
    const artPath2027 = path.join(artifactDir, '2027-empty.png');
    await page.screenshot({ path: docPath2027, fullPage: false });
    fs.copyFileSync(docPath2027, artPath2027);
    console.log(`Saved screenshot: ${docPath2027}`);

  } finally {
    await browser.close();
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
