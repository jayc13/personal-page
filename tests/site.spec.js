// @ts-check
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;

const SOCIAL_LINKS = {
  GitHub: 'https://github.com/jayc13',
  LinkedIn: 'https://www.linkedin.com/in/caballerojavier13/',
  Medium: 'https://medium.com/@caballerojavier',
};

test.describe('home page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('has the expected title and metadata', async ({ page }) => {
    await expect(page).toHaveTitle('Javier Caballero · Software Developer in Test');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /Software Developer in Test/);
    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /width=device-width/);
  });

  test('shows the name, role and lead', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Javier Caballero');
    await expect(page.locator('.role')).toHaveText('Software Developer in Test');
    await expect(page.locator('.lead')).toContainText('build quality into the way software gets made');
  });

  test('lists the three working principles', async ({ page }) => {
    const section = page.getByRole('region', { name: 'How I work' });
    await expect(section).toBeVisible();
    await expect(section.locator('dt')).toHaveText(['Quality by design', 'Traceability', 'Steady improvement']);
    await expect(section.locator('dd')).toHaveCount(3);
  });

  test('loads the profile picture', async ({ page }) => {
    const avatar = page.getByRole('img', { name: 'Portrait of Javier Caballero' });
    await expect(avatar).toBeVisible();
    const naturalWidth = await avatar.evaluate((img) => /** @type {HTMLImageElement} */ (img).naturalWidth);
    expect(naturalWidth).toBeGreaterThan(0);
  });

  test('links to the social profiles in a new tab', async ({ page }) => {
    const links = page.locator('.links a');
    await expect(links).toHaveCount(Object.keys(SOCIAL_LINKS).length);

    for (const [name, href] of Object.entries(SOCIAL_LINKS)) {
      const link = page.getByRole('link', { name });
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute('href', href);
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', /\bnoopener\b/);
      await expect(link).toHaveAttribute('rel', /\bme\b/);
    }
  });

  test('has no horizontal scroll', async ({ page }) => {
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('has no console errors or failed requests', async ({ page }) => {
    const problems = [];
    page.on('console', (msg) => msg.type() === 'error' && problems.push(msg.text()));
    page.on('pageerror', (err) => problems.push(err.message));
    page.on('response', (res) => res.status() >= 400 && problems.push(`${res.status()} ${res.url()}`));
    await page.reload({ waitUntil: 'networkidle' });
    expect(problems).toEqual([]);
  });

  // Reduced motion skips the fade-in, so axe measures the final colors.
  test('has no detectable accessibility violations', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test('has no accessibility violations in dark mode', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });
});

test.describe('social links', () => {
  test.beforeEach(async ({ context }) => {
    // Stub the external sites so the tests do not depend on them being
    // reachable or on what they serve (LinkedIn, for one, redirects to a login).
    await context.route(/^https:\/\/(github\.com|www\.linkedin\.com|medium\.com)\//, (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><title>External site</title>' }),
    );
  });

  for (const [name, href] of Object.entries(SOCIAL_LINKS)) {
    test(`${name} opens in a new tab`, async ({ page, context }) => {
      await page.goto('/');
      const homeUrl = page.url();

      const [newTab] = await Promise.all([
        context.waitForEvent('page'),
        page.getByRole('link', { name }).click(),
      ]);
      await newTab.waitForLoadState();

      expect(newTab).not.toBe(page);
      expect(context.pages()).toHaveLength(2);
      await expect(newTab).toHaveURL(href);
      await expect(newTab).toHaveTitle('External site');
      // rel="noopener" keeps the new site from controlling this page.
      expect(await newTab.evaluate(() => window.opener)).toBeNull();
      // The site stays open in the original tab.
      expect(page.url()).toBe(homeUrl);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Javier Caballero');
    });
  }
});

test.describe('layout', () => {
  test('stacks the profile above the content on narrow screens', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const intro = await page.locator('.intro').boundingBox();
    const lead = await page.locator('.lead').boundingBox();
    expect(intro && lead && intro.y + intro.height <= lead.y).toBe(true);
  });

  test('places the profile beside the content on wide screens', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    const profile = await page.locator('.profile').boundingBox();
    const content = await page.locator('.content').boundingBox();
    expect(profile && content && profile.x + profile.width <= content.x).toBe(true);
  });
});

test.describe('static files', () => {
  test('serves the favicons', async ({ request }) => {
    for (const path of ['/img/favicon.png', '/img/favicon.svg']) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(200);
    }
  });

  test('robots.txt allows only the home page', async ({ request }) => {
    const res = await request.get('/robots.txt');
    expect(res.status()).toBe(200);
    const body = await res.text();
    expect(body).toContain('Allow: /$');
    expect(body).toContain('Disallow: /');
  });
});

test.describe('countdown page', () => {
  test('counts down to the end time with the given title', async ({ page }) => {
    const end = new Date(Date.now() + ((2 * 24 + 3) * 3600 + 4 * 60 + 30) * 1000).toISOString();
    await page.goto(`/countdown?title=${encodeURIComponent('Launch day')}&end=${encodeURIComponent(end)}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Launch day');
    await expect(page).toHaveTitle('Launch day · Countdown');
    await expect(page.locator('#days')).toHaveText('2');
    await expect(page.locator('#hours')).toHaveText('03');
    await expect(page.locator('#minutes')).toHaveText('04');
    await expect(page.locator('#setup')).toBeHidden();
  });

  test('accepts a Unix timestamp in seconds', async ({ page }) => {
    const end = Math.floor(Date.now() / 1000) + 90 * 60;
    await page.goto(`/countdown?end=${end}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Countdown');
    await expect(page.locator('#hours')).toHaveText('01');
    await expect(page.locator('#minutes')).toHaveText(/^(29|30)$/);
  });

  test('shows when the time is up', async ({ page }) => {
    await page.goto('/countdown?title=Past&end=2020-01-01T00:00:00Z');
    await expect(page.getByRole('status')).toHaveText('Time’s up!');
    await expect(page.locator('#seconds')).toHaveText('00');
  });

  test('shows the setup form without an end time', async ({ page }) => {
    await page.goto('/countdown');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('New countdown');
    await page.getByLabel('Title').fill('Holidays');
    await page.getByLabel(/Ends at/).fill('2099-12-24T18:00');
    await page.getByRole('button', { name: 'Start countdown' }).click();
    await expect(page).toHaveURL(/[?&]end=2099-12-2\dT\d\d%3A00%3A00Z/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Holidays');
  });

  test('shows each digit on a flip card', async ({ page }) => {
    const end = new Date(Date.now() + (123 * 86400 + 5 * 3600) * 1000 + 30000).toISOString();
    await page.goto(`/countdown?end=${encodeURIComponent(end)}`);
    const days = page.locator('[data-unit="days"] .flip .half.top');
    await expect(days).toHaveText(['1', '2', '3']);
    await expect(page.locator('[data-unit="hours"] .flip .half.top')).toHaveText(['0', '5']);
    await expect(page.getByRole('link', { name: 'New countdown' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Copy link' })).toBeVisible();
  });

  test('fills the end time from a quick pick', async ({ page }) => {
    await page.goto('/countdown');
    await page.getByRole('button', { name: 'New Year' }).click();
    const year = new Date().getFullYear() + 1;
    await expect(page.getByLabel(/Ends at/)).toHaveValue(new RegExp(`^${year}-01-01T00:00(:00)?$`));
    await expect(page.getByLabel('Title')).toHaveValue(`New Year ${year}`);
    await page.getByRole('button', { name: 'Start countdown' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`New Year ${year}`);
  });

  /** Width of the clock (first unit to last unit) as a share of main's content width. */
  const clockShare = (page) =>
    page.evaluate(() => {
      const units = [...document.querySelectorAll('.unit')].map((u) => u.getBoundingClientRect());
      const left = Math.min(...units.map((r) => r.left));
      const right = Math.max(...units.map((r) => r.right));
      const main = document.querySelector('main');
      const style = getComputedStyle(main);
      const content = main.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      return (right - left) / content;
    });

  test('fills 80% of the width by default', async ({ page }) => {
    await page.goto('/countdown?end=2099-01-01T00:00:00Z');
    await expect(page.locator('[data-unit="seconds"] .flip')).toHaveCount(2);
    const share = await clockShare(page);
    expect(share).toBeGreaterThan(0.72);
    expect(share).toBeLessThan(0.85);
  });

  test('sizes the clock from the size parameter', async ({ page }) => {
    await page.goto('/countdown?end=2099-01-01T00:00:00Z&size=50');
    await expect(page.locator('[data-unit="seconds"] .flip')).toHaveCount(2);
    const share = await clockShare(page);
    expect(share).toBeGreaterThan(0.42);
    expect(share).toBeLessThan(0.55);
  });

  test('forces a theme from the theme parameter', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/countdown?end=2099-01-01T00:00:00Z&theme=dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(17, 17, 16)');
  });

  test('customizes size and theme and keeps them in the link', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/countdown?end=2099-01-01T00:00:00Z');
    const toggle = page.getByRole('button', { name: 'Customize' });
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');

    await page.getByRole('radio', { name: 'Light' }).check({ force: true });
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(250, 250, 249)');
    await page.getByRole('slider', { name: 'Size' }).fill('60');
    await expect(page.locator('#size-output')).toHaveText('60%');
    await expect(page).toHaveURL(/[?&]theme=light/);
    await expect(page).toHaveURL(/[?&]size=60/);

    await page.reload();
    await page.getByRole('button', { name: 'Customize' }).click();
    await expect(page.getByRole('radio', { name: 'Light' })).toBeChecked();
    await expect(page.getByRole('slider', { name: 'Size' })).toHaveValue('60');

    await page.getByRole('radio', { name: 'Auto' }).check({ force: true });
    await expect(page).not.toHaveURL(/theme=/);
  });

  test('has no accessibility violations with the customize panel open', async ({ page }) => {
    for (const theme of ['light', 'dark']) {
      await page.goto(`/countdown?end=2099-01-01T00:00:00Z&theme=${theme}`);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.getByRole('button', { name: 'Customize' }).click();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    }
  });

  test('explains an invalid end time', async ({ page }) => {
    await page.goto('/countdown?end=not-a-date');
    await expect(page.locator('#setup-message')).toContainText('not a valid date');
  });

  for (const colorScheme of /** @type {const} */ (['light', 'dark'])) {
    test(`has no accessibility violations in ${colorScheme} mode`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto('/countdown?title=Test&end=2099-01-01T00:00:00Z');
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      await page.goto('/countdown');
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  }

  test('has no horizontal scroll on narrow screens', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/countdown?title=Test&end=2099-01-01T00:00:00Z');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
