---
title: An upload finishes in the draft where it started
summary: Read an upload's result from the input it was picked in, which the chat shows again when the agent chat ends.
issues: [2950]
items:
  - key: PublicInputState.structuredData
    kind: symbol
    change: behavior
    detection: silent
---

### Who is affected

Hosts with `upload.onFileUpload` and a service desk, whose users pick a file in the assistant input and then connect to an agent before the upload finishes. Nothing warns you.

In 1.x, the upload finished in whichever input was active when it settled. If an agent had joined by then, its result went to the agent's input, where the file didn't exist. The assistant input showed the file as uploading forever, and the file's `contributedData` never reached {@link PublicInputState.structuredData}.

In 2.0, the upload finishes in the input where the user picked it, whether it succeeds or fails. When the agent chat ends, the assistant input shows the file as uploaded or failed. Its `contributedData` joins `structuredData`, and the file's entry in {@link ChatSDKState.pendingUploads} carries the result or the `errorMessage`. While the agent chat runs, both show the agent's input, which never holds the file.

### What to do

Nothing, unless your code worked around the stuck upload. Read the result from the assistant input after the agent chat ends.
