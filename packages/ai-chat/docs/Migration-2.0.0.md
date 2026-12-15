---
title: Migrating from 1.x to 2.0.0
children:
  - ./Migration-2.0.0-removals.md
  - ./Migration-2.0.0-names.md
  - ./Migration-2.0.0-response-types.md
  - ./Migration-2.0.0-messages.md
  - ./Migration-2.0.0-turns.md
  - ./Migration-2.0.0-events.md
  - ./Migration-2.0.0-framework-messages.md
  - ./Migration-2.0.0-session.md
  - ./Migration-2.0.0-panels.md
  - ./Migration-2.0.0-input.md
  - ./Migration-2.0.0-service-desk.md
  - ./Migration-2.0.0-custom-element.md
  - ./Migration-2.0.0-slots.md
  - ./Migration-2.0.0-theming.md
  - ./Migration-2.0.0-registration.md
  - ./Migration-2.0.0-language.md
---

## Overview

2.0.0 is the first major release since 1.0.0. It removes the APIs that 1.x deprecated, renames others, deprecates a few, and changes some behavior. This guide covers `@carbon/ai-chat`.

Some types list a fixed set of values, such as error types and item statuses. Where a type's docs say so, a 2.x minor release may add values to it, so handle values you don't know.

Use it as a lookup map. Find a 1.x name from your code in the [lookup map](#lookup-map), then follow its topic link. Each topic page lists its changes, with what to do and code from before and after.

Start with the [changes nothing warns about](#changes-nothing-warns-about). Your build and the browser console flag the rest.

## How to read an entry

Each entry on a topic page opens with a table of the 1.x items it covers:

- **1.x item** is the name as it appears in your code. It can be a type or member, a config path, a CSS custom property or class, an event, an element tag or attribute, a slot, a language key, or an import path.
- **Change** says what happened to it. Removed means gone. Renamed means the same job under a new name. Deprecated means it still works in 2.0, but you should move to the name in the 2.0 column. Reshaped means the same name with a different type or shape. Behavior means the same name and type with different results.
- **Detected** says when you find out. Build time means your install, type check, or build fails or warns. Run time means an error or warning when the page runs. Silent means nothing tells you, so you need to search for it.
- **2.0** names what to use instead, when there is one.

Below the table, a summary says what to do. The sections after it say who is affected and show code from before and after.
