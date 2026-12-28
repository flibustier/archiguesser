import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const __dirname = dirname(fileURLToPath(import.meta.url));

import { test, expect } from "./fixtures.ts";

test("a double click on the right answer does not answer the next project", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.localStorage.setItem("clientID", "test");
  });
  const response = await page.request.get("/data/challenge/famous.json");
  const projects: { day: number; answer: string }[] = await response.json();

  await page.goto("/challenge/famous");
  const picture = await page
    .getByRole("img", { name: /^Picture/ })
    .getAttribute("src");
  const day = Number(picture?.split("/").at(-2));
  const answer = projects.find((project) => project.day === day)?.answer ?? "";
  await page.getByRole("button", { name: answer }).dblclick();

  await expect(page.getByRole("main")).toContainText("you have 4 projects");
  await page.waitForTimeout(700);
  await expect(page.getByRole("main")).toContainText("you have 4 projects");
});

test("play test challenge", async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem("clientID", "test");
  });

  await page.goto("/challenge/test");
  await expect(page.getByRole("main")).toContainText("You got it!!");

  await expect(page).toHaveScreenshot({
    fullPage: true,
    stylePath: join(__dirname, "style-when-screenshot.css"),
  });
});
