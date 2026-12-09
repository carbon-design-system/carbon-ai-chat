---
title: Sent text keeps its outer whitespace
summary: Trim the text in your own send handler if you compare or store it, and set maxInputCharacters to false to turn off the input's character limit.
issues: [2942]
items:
  - key: MessageInput.text
    kind: symbol
    change: behavior
    detection: silent
  - key: input.maxInputCharacters
    kind: config
    change: reshaped
    detection: silent
---

### Who is affected

Hosts whose send handler, service desk, or history reads the text a user sends from the built-in input. Nothing warns you.

In 1.x, the input trimmed the text before it sent it. In 2.0 it sends the text as typed:

- Leading and trailing spaces and line breaks reach `customSendMessage` and the service desk.
- The space the chat adds after a chosen mention or command is sent too. Choosing `/summarize` and sending sends `"/summarize "`.
- A draft of only whitespace still can't be sent. A blank caption sent with files reaches you as typed, and the chat draws no empty bubble for it.
- {@link ChatInstanceMessaging.send} never trims and never checks the character limit, in 1.x or 2.0.

{@link InputConfig.maxInputCharacters} now also takes `false`, which turns the input's limit off: no error, and Send stays enabled. Unset still means 10000, and a number still blocks Send past the limit while keeping every character the user typed. The limit belongs to the input only, so check length on your server.

### What to do

Trim the text where you compare it, as in `request.input.text.trim()`, or where you store it, if your code expects no outer whitespace. If you passed `Infinity` to turn off the limit, pass `false`.
