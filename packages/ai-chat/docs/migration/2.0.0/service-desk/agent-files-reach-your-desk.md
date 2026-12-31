---
title: Files a user picks for an agent reach your service desk with the message
summary: Upload the files from filesToUpload in sendMessageToAgent, and stop sending them from filesSelectedForUpload.
issues: [2950]
items:
  - key: AdditionalDataToAgent.filesToUpload
    kind: symbol
    change: behavior
    detection: silent
  - key: ServiceDesk.filesSelectedForUpload
    kind: symbol
    change: behavior
    detection: silent
---

### Who is affected

Service desks that accept file uploads.

In 1.x, a file that a user picked during an agent chat reached only your `filesSelectedForUpload` method. The `filesToUpload` list in `sendMessageToAgent` was empty. In 2.0, the picked files show in the agent input, and the next message carries them in `filesToUpload`, as the docs always said.

If your desk uploads the files in `filesSelectedForUpload` to work around the empty list, and also reads `filesToUpload`, it now sends each file twice.

Two smaller changes come with it:

- When `allowMultipleFileUploads` is off, the user can add one file per message. If they pick several, the chat keeps one and says that it refused the rest.
- While your desk marks a picked file as failed, the user can't send until they remove it.

### What to do

Use `filesSelectedForUpload` only to check files, and report a problem with `setFileUploadStatus`. Upload the files when `sendMessageToAgent` gets them in {@link AdditionalDataToAgent.filesToUpload}.
