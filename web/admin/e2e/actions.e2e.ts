import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

// Presses every button that runs one of the API's row actions (api/admin.yaml, `row_actions`), and
// expects the server to accept each. These write, so they run only against a throwaway database:
//   VANTAGE_WRITES=1 VANTAGE_URL=http://127.0.0.1:8090 npx playwright test
test.skip(!process.env.VANTAGE_WRITES, "writes to the database: set VANTAGE_WRITES=1");

const toast = (page: Page, text: string | RegExp) =>
  expect(page.locator(".toast:not(.bad)").filter({ hasText: text }).first()).toBeVisible();

/** The first document number in an element, such as PO-40160. */
const docNumber = async (el: ReturnType<Page["locator"]>) => (await el.innerText()).match(/[A-Z]+-\d+/)![0];

/** Inserts records through the API, for what the sample data doesn't have. */
async function insert(baseURL: string, items: { table: string; patch: Record<string, unknown> }[]) {
  const ws = new WebSocket(baseURL.replace(/^http/, "ws") + "/v1/ws");
  await new Promise<void>((resolve, reject) => {
    ws.onerror = () => reject(new Error("socket error"));
    ws.onopen = () => ws.send(JSON.stringify({ t: "hello", id: 1, protocol: 1 }));
    ws.onmessage = (m) => {
      const f = JSON.parse(String(m.data));
      if (f.t === "welcome") items.forEach((item, i) => ws.send(JSON.stringify({ t: "flash", id: 10 + i, ...item })));
      else if (f.id >= 10 && f.t !== "flashed") reject(new Error(JSON.stringify(f)));
      else if (f.id === 9 + items.length) resolve();
    };
  });
  ws.close();
}

test("a sales order is confirmed, shipped and invoiced", async ({ page }) => {
  await page.goto("/sales");
  await page.getByRole("button", { name: /^Draft/ }).click();
  await expect(page.locator("table.table tbody tr.click .status").first()).toHaveText("Draft");
  await page.locator("table.table tbody tr.click").first().click();
  await page.getByRole("button", { name: "Confirm order" }).click();
  await toast(page, "confirmed");
  await page.getByRole("button", { name: "Post goods issue" }).click();
  await toast(page, "shipped");
  await page.getByRole("button", { name: "Create invoice" }).click();
  await toast(page, "Invoice created");
  await expect(page.getByLabel("Document flow")).toContainText(/INV-\d+/);
});

test("a purchase order is sent, received, billed and the bill approved", async ({ page }) => {
  await page.goto("/inbox");
  const task = page.locator(".task").first();
  const number = await docNumber(task);
  await task.getByRole("button", { name: "Approve & send" }).click();
  await toast(page, `${number} sent to`);

  await page.goto("/purchasing");
  await page.locator(".card-pad", { hasText: number }).getByRole("button", { name: "Post goods receipt" }).click();
  await toast(page, `${number} received`);
  await page.locator(".task", { hasText: number }).getByRole("button", { name: "Enter bill" }).click();
  await toast(page, `Bill drafted for ${number}`);

  await page.goto("/inbox");
  await page.getByRole("button", { name: /Supplier bills to approve/ }).click();
  await page.locator(".task", { hasText: number }).getByRole("button", { name: "Approve" }).click();
  await toast(page, "approved");
});

test("a work order is released, started and completed", async ({ page }) => {
  await page.goto("/production");
  await page.locator(".gantt-bar").first().waitFor();
  const drawer = page.locator(".drawer");
  // the first work order still to be released
  const bars = page.locator(".gantt-bar");
  let number = "";
  for (let i = 0; i < (await bars.count()) && !number; i++) {
    await bars.nth(i).click();
    await expect(drawer.getByRole("button", { name: /Release|Start|Confirm completion/ }).first()).toBeVisible();
    if (await drawer.getByRole("button", { name: "Release" }).isVisible()) number = await docNumber(drawer);
    else await page.keyboard.press("Escape").then(() => page.reload()).then(() => bars.first().waitFor());
  }
  await drawer.getByRole("button", { name: "Release" }).click();
  await toast(page, `${number} released`);
  const bar = page.locator(".gantt-row", { hasText: number }).locator(".gantt-bar");
  await bar.click();
  await drawer.getByRole("button", { name: "Start" }).click();
  await toast(page, `${number} started`);
  await bar.click();
  await drawer.getByRole("button", { name: "Confirm completion" }).click();
  await toast(page, `${number} complete`);
});

test("leave requests are approved and rejected", async ({ page }) => {
  await page.goto("/inbox");
  await page.getByRole("button", { name: /Leave requests/ }).click();
  await page.locator(".task").first().waitFor();
  const pending = await page.locator(".task").count();
  await page.locator(".task").getByRole("button", { name: "Approve" }).first().click();
  await toast(page, "Leave approved");
  await expect(page.locator(".task")).toHaveCount(pending - 1); // the approved one has left the list
  await page.locator(".task").getByRole("button", { name: "Reject" }).first().click();
  await toast(page, "Leave rejected");
});

test("a draft invoice is issued", async ({ page, baseURL }) => {
  await insert(baseURL!, [{ table: "invoices", patch: { customer: "customer:c001", amount: 12_300, status: "draft" } }]);
  await page.goto("/sales/receivables?view=draft");
  await page.getByRole("button", { name: "Issue invoice" }).first().click();
  await toast(page, "issued");
});

test("a balanced journal entry is posted", async ({ page, baseURL }) => {
  const memo = `Test entry ${Date.now()}`;
  const entry = `journal_entry:test${Date.now()}`;
  const line = (account: string, debit: number, credit: number) => ({ table: "journal_lines", patch: { entry, account, debit, credit } });
  await insert(baseURL!, [
    { table: "journal_entries", patch: { id: entry, memo, source: "manual", status: "draft" } },
    line("gl_account:a1000", 500, 0),
    line("gl_account:a4000", 0, 500),
  ]);
  await page.goto("/inbox");
  await page.getByRole("button", { name: /Journal entries to post/ }).click();
  await page.locator(".task", { hasText: memo }).getByRole("button", { name: "Post", exact: true }).click();
  await toast(page, "posted");
});
