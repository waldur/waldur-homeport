import { test, expect, Page } from '@playwright/test';

/**
 * #725: the window scrolls the page, not <body>. <body> is a `page` container,
 * and containment keeps its overflow and background from reaching the
 * viewport. While <body> scrolled itself, content placed outside it let the
 * window scroll on past the footer into an unpainted, white canvas, taking
 * the sticky header with it.
 */

const VIEWPORT = { width: 1280, height: 480 };

const RESOURCES = Array.from({ length: 10 }, (_, i) => ({
  url: `/api/marketplace-resources/r${i}/`,
  uuid: `uuid-${i}`,
  name: `Resource ${i + 1}`,
  offering_type: 'Marketplace.Basic',
  offering_state: 'Active',
  state: 'OK',
  resource_type: 'Test.Resource',
}));

const json = (body: unknown, count?: number) => ({
  status: 200,
  contentType: 'application/json',
  headers:
    count === undefined ? undefined : { 'x-result-count': String(count) },
  body: JSON.stringify(body),
});

async function mockApi(page: Page) {
  // Catch-all first: Playwright runs the most recently registered handler, so
  // the specific routes below must be registered after it to win.
  await page.route('**/api/**', (route) => route.fulfill(json([], 0)));
  await page.route('**/api/configuration/**', (route) =>
    route.fulfill(
      json({
        WALDUR_CORE: { SITE_NAME: 'Waldur', LANGUAGE_CHOICES: ['en'] },
        LANGUAGES: [['en', 'English']],
        LANGUAGE_CODE: 'en',
        FEATURES: {},
      }),
    ),
  );
  await page.route('**/api/users/me/**', (route) =>
    route.fulfill(
      json({
        url: '/api/users/me/',
        uuid: 'me',
        username: 'alice',
        full_name: 'Alice Staff',
        is_staff: true,
        is_support: true,
        permissions: [],
      }),
    ),
  );
  await page.route('**/api/marketplace-resources/**', (route) =>
    route.fulfill(json(RESOURCES, RESOURCES.length)),
  );
}

async function openResourceList(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('waldur/cookies/consent', 'true');
    localStorage.setItem('waldur/auth/token', 'test-token');
    localStorage.setItem(
      'waldur/auth/token_expires_at',
      '2099-01-01T00:00:00Z',
    );
  });
  await mockApi(page);
  await page.goto('/all-resources/');
  await expect(
    page.locator('table tbody tr').nth(RESOURCES.length - 1),
  ).toBeVisible();
}

/** Where the sticky header and the footer are in the window. */
async function chromePosition(page: Page) {
  // An open dialog hides the rest of the page from assistive technology.
  const header = (await page
    .getByRole('banner', { includeHidden: true })
    .boundingBox())!;
  const footer = (await page.getByTestId('app-footer').boundingBox())!;
  return {
    headerTop: Math.round(header.y),
    footerBottom: Math.round(footer.y + footer.height),
  };
}

test.describe('Page scrolling', () => {
  test.use({ viewport: VIEWPORT });

  test('scrolls the window, with the header kept and the footer at the bottom', async ({
    page,
  }) => {
    await openResourceList(page);
    const scroll = await page.evaluate(() => {
      const root = document.documentElement;
      window.scrollTo(0, root.scrollHeight);
      return {
        windowScrolled: window.scrollY > 0,
        bodyScrolls: document.body.scrollHeight > document.body.clientHeight,
        canvasPainted:
          getComputedStyle(root).backgroundColor !== 'rgba(0, 0, 0, 0)',
      };
    });
    expect({ ...scroll, ...(await chromePosition(page)) }).toEqual({
      windowScrolled: true,
      bodyScrolls: false,
      canvasPainted: true,
      headerTop: 0,
      footerBottom: VIEWPORT.height,
    });
  });

  test('keeps the header in place while a dialog locks the page', async ({
    page,
  }) => {
    await openResourceList(page);
    const scrollY = await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
      return window.scrollY;
    });
    // A click by script: Playwright's own would scroll the button into view.
    await page
      .getByRole('button', { name: 'Export', exact: true })
      .evaluate((button: HTMLElement) => button.click());
    await expect(page.locator('body')).toHaveAttribute('data-scroll-locked');
    await page.keyboard.press('Home');
    expect({
      ...(await chromePosition(page)),
      scrollY: await page.evaluate(() => window.scrollY),
    }).toEqual({
      headerTop: 0,
      footerBottom: VIEWPORT.height,
      scrollY,
    });
  });
});
