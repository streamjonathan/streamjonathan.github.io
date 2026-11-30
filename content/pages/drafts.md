---
title: "Draft posts — for review"
slug: drafts
draft: false
noindex: true
eleventyExcludeFromCollections: true
description: "Draft posts waiting for review — not published yet."
---

This page is only on the preview branch. These posts are still drafts — none of them is live on jonathanmccallum.com. Click one to read it, then say **p** to publish it, or **d** to delete it.

There are {{ collections.draftPosts.length }} draft posts, newest first:

{% for post in collections.draftPosts | reverse %}
- [{{ post.data.title }}]({{ post.url }}) — {{ post.date | readableDate }}
{% endfor %}
