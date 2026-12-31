---
title: A send rejects when the input holds too many files
summary: Handle the rejection from messaging.send, or remove files from the input before you call it.
issues: [2847]
items:
  - key: upload.maxFiles
    kind: config
    change: behavior
    detection: runtime
---

### Who is affected

Hosts that set `upload.maxFiles` and call {@link ChatInstanceMessaging.send} themselves.

In 1.x, the limit applied only when files were added, and a send went out with whatever the input held. In 2.0, a send that fails gives its files back to the input. If the user added more files in the meantime, the input can hold more than the limit. A send then rejects before `pre:send` runs, and nothing shows. The input shows an error and disables its own Send button until the user removes files.

### What to do

Catch the rejection. To clear the extra files from code, call `messaging.removeFile` with the IDs in {@link ChatState.pendingUploads}, then send again.
