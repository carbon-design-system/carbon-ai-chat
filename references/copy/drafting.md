# drafting.md: what to do before you draft any copy

Load this before you draft or revise any copy, local drafts included. It holds for all fourteen copy types.

## Write for readers who skip to code

Developers often scan headings, tables, and code before choosing which prose to read. That path must convey the point and its main limit. Apply this to all copy; adapt it to the format and audience. A short comment or UI string needs clear wording, not added headings, code, or tables. Keep headings required by a template; make their opening line state the point.

- **Give each example a distinct job.** Show the action and its result. Use before/after when it clarifies the change; cut examples that repeat a lesson.
- **Keep copied blocks honest.** Label proposed APIs, relevant versions, and placeholders inside the block. Put crucial defaults, failures, and compatibility limits beside the lines they qualify. Distinguish consumer code from library code.
- **Keep needed context adjacent.** Place related markup and CSS, or a call and its result, together. Omit setup only when it does not change the meaning, and name omitted inputs.
- **Make headings state the point.** Use a compact table for choices, scope, or version rules when it saves prose.
- **Let prose explain why.** Do not narrate code line by line. Keep crucial constraints visible on the skim path.
- **Shorten without weakening the contract.** Preserve scope, defaults, failures, compatibility, and accepted costs. A low reading grade alone does not prove the copy is clear.

Before handing back copy, skim only its headings, tables, and code, or the visible text when those forms do not fit. Check each example copied on its own. Fix a misleading block or its nearby label rather than adding a distant caveat.

## The steps

1. **Read your type's rules file** and [tone.md](../tone.md). A workflow skill names the type. If nothing names it, look it up in the [copy-type table](README.md#which-kind-of-copy). Links under Related guidance are navigation, so don't load every one.
2. **Draft** the fewest words that carry the idea.
3. **Measure** with `npm run reading-level -- <file>` when the type's gate asks for it. Over the ceiling, shorten sentences and swap long words for short ones. Never cut a qualifier that carries the contract.
4. **Revise** with [revision-pass.md](revision-pass.md), every time.
5. **Run the type's gate.** A PR description, an issue, an amendment comment, an ADR, or a posted review ends with a [cold review](cold-review.md). Other drafts don't.

## Related guidance

- [README.md](README.md): every copy type, its rules file, and which types the score can measure
