---
title: An image card with a link shows only the site's name
summary: Put the full address in the image's title or description if your users need to see it.
issues: [1860]
items:
  - key: ImageItem
    kind: symbol
    change: behavior
    detection: silent
---

### Who is affected

Hosts whose chat shows an image response with a link. In 1.x the card showed the full address. In 2.0 it shows only the host name, such as `www.example.com`. The link itself still goes to the full address.

### What to do

Nothing, unless your users need to read the whole address before they open it. Then put it in the item's `title` or `description`.
