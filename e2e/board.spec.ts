import { expect, test, type Page } from '@playwright/test';

// The seeded accounts and posts come from apps/api/src/seed.ts.
// Tests share one database, so each test creates data under a unique name.
let counter = 0;
function unique(label: string): string {
  counter += 1;
  return `${label} ${Date.now()}-${counter}`;
}

async function signUp(page: Page): Promise<{ name: string; email: string }> {
  const name = unique('Tester');
  const email = `tester-${Date.now()}-${counter}@example.com`;
  await page.goto('/signup');
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('password-123');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
  return { name, email };
}

async function logIn(page: Page, email: string, password: string): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
}

async function createPost(page: Page, title: string, details = ''): Promise<void> {
  await page.getByLabel('Title').fill(title);
  if (details) await page.getByLabel('Details').fill(details);
  await page.getByRole('button', { name: 'Post feedback' }).click();
  await expect(page.getByRole('link', { name: title })).toBeVisible();
}

test('a visitor can read the board but is asked to log in to take part', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Feedback', level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Dark mode' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Export feedback to CSV' })).toBeVisible();
  await expect(page.getByLabel('Title')).toHaveCount(0);

  await page.getByRole('button', { name: 'Vote for Keyboard shortcuts' }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test('a new user can sign up and post feedback', async ({ page }) => {
  const { name } = await signUp(page);
  const title = unique('Offline mode');
  await createPost(page, title, 'Let me read posts without a connection.');

  const row = page.getByRole('listitem').filter({ hasText: title });
  await expect(row).toContainText(name);
  await expect(row).toContainText('Open');
  await expect(page.getByLabel('Title')).toHaveValue('');
});

test('a vote is counted once and survives a reload', async ({ page }) => {
  await signUp(page);
  const title = unique('Vote target');
  await createPost(page, title);

  const vote = page.getByRole('button', { name: `Vote for ${title}` });
  await expect(vote).toHaveAttribute('aria-pressed', 'false');
  await expect(vote).toContainText('0');

  await vote.click();
  await expect(vote).toHaveAttribute('aria-pressed', 'true');
  await expect(vote).toContainText('1');

  await page.reload();
  await expect(vote).toHaveAttribute('aria-pressed', 'true');
  await expect(vote).toContainText('1');

  await vote.click();
  await expect(vote).toHaveAttribute('aria-pressed', 'false');
  await expect(vote).toContainText('0');
});

test('a user can comment on a post', async ({ page }) => {
  const { name } = await signUp(page);
  const title = unique('Comment target');
  await createPost(page, title);
  await page.getByRole('link', { name: title }).click();
  await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
  await expect(page.getByText('No comments yet.')).toBeVisible();

  const text = unique('I agree with this');
  await page.getByLabel('Add a comment').fill(text);
  await page.getByRole('button', { name: 'Comment', exact: true }).click();

  const comments = page.getByRole('list', { name: 'Comments' });
  await expect(comments).toContainText(text);
  await expect(comments).toContainText(name);
  await expect(page.getByRole('heading', { name: 'Comments (1)' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('list', { name: 'Comments' })).toContainText(text);
});

test('only an admin can change a post status, and the filter follows it', async ({ page }) => {
  await signUp(page);
  const title = unique('Status target');
  await createPost(page, title);
  await page.getByRole('link', { name: title }).click();
  await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Status', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('link', { name: 'Log in' }).first()).toBeVisible();

  await logIn(page, 'admin@example.com', 'admin-password');
  await page.getByRole('link', { name: title }).click();
  await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('done');
  await expect(page.locator('article .badge')).toHaveText('Done');

  await page.goto('/');
  await page.getByLabel('Show').selectOption('done');
  await expect(page.getByRole('link', { name: title })).toBeVisible();
  await page.getByLabel('Show').selectOption('open');
  await expect(page.getByRole('link', { name: 'Keyboard shortcuts' })).toBeVisible();
  await expect(page.getByRole('link', { name: title })).toHaveCount(0);
});

test('a wrong password shows an error and does not log in', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill('alice@example.com');
  await page.getByLabel('Password').fill('not-her-password');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('alert')).toHaveText('Wrong email or password');
  await expect(page.getByRole('button', { name: 'Log out' })).toHaveCount(0);
});

test('a title of only spaces is rejected with a clear message', async ({ page }) => {
  await signUp(page);
  await page.getByLabel('Title').fill('   ');
  await page.getByRole('button', { name: 'Post feedback' }).click();
  await expect(page.getByRole('alert')).toHaveText('The title cannot be blank');
});
