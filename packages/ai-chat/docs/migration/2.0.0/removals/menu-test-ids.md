---
title: Menu options and actions no longer take a test ID
summary: Delete testId, and find the option or action by its role and text in your tests.
issues: [1576]
items:
  - key: CustomMenuOption.testId
    kind: symbol
    change: removed
    detection: silent
  - key: ToolbarAction.testId
    kind: symbol
    change: removed
    detection: silent
---

### Who is affected

Hosts that set `testId` to give their own controls a `data-testid` attribute. In 2.0 the chat ignores the field in all three places that took it:

- Header menu options, in {@link HeaderConfig.menuOptions}.
- Header actions, in {@link HeaderConfig.actions}.
- Input actions, in {@link InputConfig.actions}.

TypeScript flags the field only in an object literal that you write straight into a typed config. Other hosts get no signal. The chat looks and works the same, but a test that looks up the ID stops finding the control. Search your code and tests for `testId`.

The IDs in {@link PageObjectId} still work, including `PageObjectId.CLOSE_CHAT`.

### What to do

Delete `testId`. Nothing replaces it, and the chat offers no other way to put a test ID on these controls. In your tests, find the control by its role and name instead. Its name is its `text`, even when a button shows only an icon.

- A header menu option has the `menuitem` role.
- An action has the `button` role in the header or the input row, and the `menuitem` role inside a menu. A header action that sets `isSelected` is a `menuitemcheckbox` inside the header's menu.
- A name lookup can't find a header action button that sets `href`. Find its Carbon element by text: `page.locator('cds-icon-button', { hasText: 'Docs' })`.

If two controls share a name, give one of them different text, or search inside the header or the input. If you translate the text, read the name from the same strings your app uses.

Tests that run in jsdom or happy-dom can't always look up a role inside the chat's shadow DOM. There, search the shadow roots for the Carbon element and compare its text. Use `label` on a `cds-menu-item`. Use the trimmed `textContent` on a `cds-icon-button`, `cds-button`, or `cds-copy-button`.

### Before (1.x)

```ts
const header = {
  menuOptions: [{ text: 'Help', handler: openHelp, testId: 'help-option' }],
};

// In a Playwright test
await page.getByTestId('help-option').click();
```

### After (2.0)

```ts
const header = {
  menuOptions: [{ text: 'Help', handler: openHelp }],
};

// In a Playwright test
await page.getByRole('menuitem', { name: 'Help' }).click();
```
