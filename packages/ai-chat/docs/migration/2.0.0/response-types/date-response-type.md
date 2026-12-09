---
title: The date response type is removed
summary: Render your own date input from a user_defined response, or offer dates as an option response.
issues: [1913]
items:
  - key: MessageResponseTypes.DATE
    kind: symbol
    change: removed
    detection: silent
    aliases: [date]
  - key: DateItem
    kind: symbol
    change: removed
    detection: compile
  - key: MessageSendSource.DATE_PICKER
    kind: symbol
    change: removed
    detection: silent
    aliases: [datePicker]
  - key: datePicker_chooseDate
    kind: language-key
    change: removed
    detection: silent
  - key: datePicker_confirmDate
    kind: language-key
    change: removed
    detection: silent
---

### Who is affected

Your assistant sends `{ "response_type": "date" }`, your code checks for `MessageSendSource.DATE_PICKER`, or your `strings` override sets a `datePicker_` key.

A TypeScript host that names one of these in code gets a build error. A backend that sends `date` as JSON, and code that compares with the string `datePicker`, get no signal.

### What happens to old date items

2.0 has no date picker. A `date` item, live or loaded from history, is an unknown type: the chat hands it to your user-defined renderer, the same as {@link MessageResponseTypes.USER_DEFINED | user_defined}. If your renderer doesn't draw it, the message shows nothing. Nothing warns.

### What to do

Send a {@link MessageResponseTypes.USER_DEFINED | user_defined} item and draw your own date control. When the user confirms, send the date. To offer a fixed set of dates, send an {@link MessageResponseTypes.OPTION | option} item instead.

Your sends use {@link MessageSendSource.INSTANCE_SEND}. Drop any check for `MessageSendSource.DATE_PICKER` and any `datePicker_` keys in `strings`.

### Before (1.x)

```json
{ "response_type": "date" }
```

### After (2.0)

```json
{
  "response_type": "user_defined",
  "user_defined": {
    "user_defined_type": "date_picker",
    "label": "Choose a date"
  }
}
```

```ts
// In your date control's confirm handler.
// dateMessageID is the ID of the message that held your control.
await instance.messaging.send({
  input: { text: '2026-12-18' }, // what your assistant parses
  history: {
    label: 'December 18, 2026', // what the user sees in the chat
    related_message_id: dateMessageID,
  },
});
```
