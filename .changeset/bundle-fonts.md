---
"@fransek/start": minor
"@fransek/create-start": minor
---

The templates bundle Inter with the app through `@fontsource-variable/inter`, and preload it, instead of importing it from Google Fonts. Visitors' IP addresses no longer go to Google, and the first render no longer waits for a stylesheet from another domain.

**Breaking:** the content security policy no longer allows `fonts.googleapis.com` and `fonts.gstatic.com`. An app that loads Google Fonts falls back to its system font in production, so before upgrading, install the font's [Fontsource](https://fontsource.org) package and import that in `src/styles.css` instead. For Inter, import `@fontsource-variable/inter` and name the family `"Inter Variable"`. To keep Google Fonts, add its hosts in `onResponse`, as the security docs show.
