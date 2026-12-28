import { test, expect } from "./fixtures.ts";
import { json } from "./api.mock.ts";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem("clientID", "test");
  });

  await page.goto("/day/0");

  await page.route(
    "https://en.wikipedia.org/w/api.php?origin=*&format=json&action=query&prop=extracts&exintro&explaintext&redirects=1&titles=Eiffel_Tower",
    async (route) => {
      await route.fulfill({ json });
    },
  );
});

test("win a daily game", async ({ page }) => {
  // skip first guess
  await page.getByRole("button", { name: "SKIP" }).click();
  // second picture should show
  await expect(page.getByRole("button", { name: "2" })).toBeVisible();
  // try a wrong guess
  await page.getByPlaceholder("Search for building name /").click();
  await page
    .getByPlaceholder("Search for building name /")
    .fill("united nations");
  // use keyboard to select first result
  await page.getByPlaceholder("Search for building name /").press("Enter");
  // use keyboard to validate the guess
  await page.getByPlaceholder("Search for building name /").press("Enter");
  // the guess should be shown in history
  await expect(page.getByRole("main")).toContainText(
    "United Nations Headquarters in New York / Le Corbusier, Harrison Wallace Kirkman, Nikolai Bassov, Gaston Brunfaut, Ernest Cormier, Liang Seu-Cheng, Sven Markelius, Oscar Niemeyer, Howard Robertson, Argyle Soilleux Garnet, Julio Vilamajo / New York, United States of America (USA)",
  );
  // A hint should be shown
  await expect(page.getByRole("main")).toContainText(
    "Hint: Built in 1887-1889.",
  );
  // 4 guesses remaining
  await expect(page.getByRole("main")).toContainText("4 guesses remaining");
  // skip the next guess
  await page.getByRole("button", { name: "SKIP" }).click();
  // A new hint should be shown
  await expect(page.getByRole("main")).toContainText(
    "Hint: Built in 1887-1889. The location is France",
  );
  // try the right guess
  await page.getByPlaceholder("Search for building name /").click();
  await page.getByPlaceholder("Search for building name /").fill("eif");
  await expect(page.getByRole("list")).toContainText(
    "Eiffel Tower / Gustave Eiffel / Paris, France",
  );
  // click on first result
  await page
    .locator("li")
    .filter({ hasText: "Eiffel Tower / Gustave Eiffel" })
    .click();
  // click on submit button
  await page.getByRole("button", { name: "SUBMIT" }).click();

  // we should have won the game
  await expect(page.getByRole("heading")).toContainText("You got it! 🎉");
  await expect(page.locator("#share-message")).toContainText(
    "🟥 🟥 🟥 🟩 ⬛ ⬛",
  );
  await page.getByRole("button", { name: "Show Guesses" }).click();
  await expect(
    page.getByRole("button", { name: "Hide Guesses" }),
  ).toBeVisible();
  await expect(page.locator(".history-row")).toHaveCount(4);
  await expect(page).toHaveScreenshot({ fullPage: true });

  // click on "Learn more about it" button
  const page1Promise = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Learn more about it" }).click();
  const page1 = await page1Promise;
  // should open wikipedia page
  await expect(page1.locator("#firstHeading")).toContainText("Eiffel Tower");

  // click on "Try another one!" button
  await page.getByRole("button", { name: "Try another one!" }).click();
  // should show the replay page
  await expect(page).toHaveURL("/replay");
  await page.getByText("Today", { exact: true }).click();
  await expect(page).toHaveURL("/");
  // we should have 6 guesses remaining
  await expect(page.getByRole("main")).toContainText("6 guesses remaining");

  // the finished day is remembered, with its guesses
  await page.goto("/day/0");
  await expect(page.getByRole("heading")).toContainText("You got it! 🎉");
  await expect(page.locator("#share-message")).toContainText(
    "🟥 🟥 🟥 🟩 ⬛ ⬛",
  );
});

test("a game in progress survives a visit to another day", async ({ page }) => {
  await page.getByRole("button", { name: "SKIP" }).click();
  await page.getByRole("button", { name: "SKIP" }).click();
  await expect(page.getByRole("main")).toContainText("4 guesses remaining");

  // play another day meanwhile
  await page.goto("/day/1");
  await expect(page.getByRole("main")).toContainText("6 guesses remaining");
  await page.getByRole("button", { name: "SKIP" }).click();
  await expect(page.getByRole("main")).toContainText("5 guesses remaining");

  // both games are where they were left
  await page.goto("/day/0");
  await expect(page.getByRole("main")).toContainText("4 guesses remaining");
  await expect(page.getByRole("button", { name: "3" })).toBeVisible();
  await page.goto("/day/1");
  await expect(page.getByRole("main")).toContainText("5 guesses remaining");
});

test("the search field survives special characters", async ({ page }) => {
  const input = page.getByPlaceholder("Search for building name /");
  await input.fill("eiffel ** (((");
  await expect(page.getByRole("list")).toContainText(
    "Eiffel Tower / Gustave Eiffel / Paris, France",
  );
  await input.fill("saint pierre firminy");
  await expect(page.getByRole("list")).toContainText(
    "Church Saint-Pierre of Firminy",
  );
});

test("lose a daily game", async ({ page }) => {
  // skip all guesses
  await page.getByRole("button", { name: "SKIP" }).click();
  await page.getByRole("button", { name: "SKIP" }).click();
  await page.getByRole("button", { name: "SKIP" }).click();
  await page.getByRole("button", { name: "SKIP" }).click();
  await page.getByRole("button", { name: "SKIP" }).click();
  await page.getByRole("button", { name: "SKIP" }).click();

  await expect(page.getByText("🟥 🟥 🟥 🟥 🟥 🟥")).toBeVisible();
  await page.getByRole("button", { name: "Show Guesses" }).click();
  await expect(
    page.getByRole("button", { name: "Hide Guesses" }),
  ).toBeVisible();
  await expect(page.locator(".history-row")).toHaveCount(6);
  await expect(page).toHaveScreenshot({ fullPage: true });
});

test("a double click on SUBMIT does not use up the next turn", async ({
  page,
}) => {
  await page.getByPlaceholder("Search for building name /").fill("louvre");
  await page.locator(".suggestion").first().click();
  await page.getByRole("button", { name: "SUBMIT" }).dblclick();

  await expect(page.getByRole("main")).toContainText("5 guesses remaining");
  // skipping works again just after
  await page.getByRole("button", { name: "SKIP" }).click();
  await expect(page.getByRole("main")).toContainText("4 guesses remaining");
});

test("the game can be played with the keyboard", async ({ page }) => {
  const skip = page.getByRole("button", { name: "SKIP" });
  await skip.press("Enter");
  await expect(page.getByRole("main")).toContainText("5 guesses remaining");

  await page.getByRole("button", { name: "Picture 1" }).press("Enter");
  await expect(page.getByRole("img", { name: "Picture 1" })).toBeVisible();
});

test("the arrows change the picture, unless a name is being typed", async ({
  page,
}) => {
  await page.getByRole("button", { name: "SKIP" }).click();
  await expect(page.getByRole("img", { name: "Picture 2" })).toBeVisible();

  const input = page.getByPlaceholder("Search for building name /");
  await input.fill("eiffel");
  await input.press("ArrowLeft");
  await expect(page.getByRole("img", { name: "Picture 2" })).toBeVisible();

  await input.fill("");
  await input.press("ArrowLeft");
  await expect(page.getByRole("img", { name: "Picture 1" })).toBeVisible();
});

test("a misspelled name is found, an unknown one says so", async ({ page }) => {
  const input = page.getByPlaceholder("Search for building name /");
  await input.fill("niemayer");
  await expect(page.getByRole("list")).toContainText(
    "Nothing for “niemayer”, closest names:",
  );
  await expect(page.locator(".suggestion").first()).toContainText("Niemeyer");

  await input.fill("qwertyuiop");
  await expect(page.getByRole("list")).toContainText("Nothing found");
  await expect(page.locator(".suggestion")).toHaveCount(0);
});

test("names are suggested while the keyboard is composing a word", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "needs the DevTools protocol");
  await page.getByPlaceholder("Search for building name /").click();
  const devTools = await page.context().newCDPSession(page);
  await devTools.send("Input.imeSetComposition", {
    text: "eiff",
    selectionStart: 4,
    selectionEnd: 4,
  });

  await expect(page.getByRole("list")).toContainText("Eiffel Tower");
  await expect(page.getByRole("button", { name: "SUBMIT" })).toBeDisabled();
});

test("the field and its button are on screen, below the picture", async ({
  page,
}) => {
  const width = page.viewportSize()?.width ?? 0;
  await page.setViewportSize({ width, height: width < 768 ? 664 : 640 });
  await expect(page.getByRole("button", { name: "SKIP" })).toBeInViewport({
    ratio: 1,
  });
});

test("a suggestion is sent with the Enter key, without leaving the page", async ({
  page,
}) => {
  // day 0 is today, won by a player with enough points to be asked
  await page.clock.setFixedTime(new Date(2022, 6, 1, 12));
  let suggested: { project?: string } = {};
  await page.route(/\/feedback$/, async (route) => {
    suggested = route.request().postDataJSON();
    await route.fulfill({ body: "ok" });
  });
  await page.evaluate(() =>
    window.localStorage.setItem("challenges", JSON.stringify({ famous: 2 })),
  );
  await page.goto("/");
  await page.getByPlaceholder("Search for building name /").fill("eiffel");
  await page.locator(".suggestion").first().click();
  await page.getByRole("button", { name: "SUBMIT" }).click();

  const dialog = page.getByRole("dialog", { name: "Well done!" });
  const project = dialog.getByLabel("You get to write down a project");
  await project.fill("Villa Cavrois");
  await project.press("Enter");

  await expect(dialog).toContainText("Thank you for your suggestion!");
  expect(suggested.project).toBe("Villa Cavrois");
  await expect(page).toHaveURL("/");
  // sent, not skipped
  await expect(dialog).not.toBeVisible();
  expect(
    await page.evaluate(() => window.localStorage.getItem("feedback")),
  ).not.toContain("skipped");
});
