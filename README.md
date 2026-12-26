# My Quote Collection

A small website for a personal collection of quotes, written in one Markdown file and hosted free on GitHub Pages.

**Live site:** https://imperial603.github.io/Quotes/

Plain HTML, CSS and JavaScript. No build step, no packages to install.

## Features

- A random quote on top, with Shuffle and Copy
- Search that filters as you type
- "See all" view with a position line
- Several colour themes, each with light and dark modes
- Animated background and transitions, reduced when your device asks for less motion

## Use it for your own quotes

1. **Fork** this repository (or download it and push it to a new one of your own).
2. Replace the contents of `index.md` with your quotes.
3. Make it yours (see below).
4. In your repository, open **Settings → Pages**, choose **Deploy from a branch**, then `main` and `/ (root)`.
5. After a minute or two, your site is at `https://YOUR-USERNAME.github.io/REPOSITORY-NAME/`.

### Writing quotes

Put each quote on its own line, as a blockquote or a bullet:

```markdown
> - First quote goes here.

- Second quote goes here.
```

Once the file has any such lines, other lines are not shown. A `# Heading` in `index.md` becomes the page title.

### Things to change

| Where | What |
|---|---|
| `index.html`, under `YOUR LINKS` | GitHub and Instagram links, and the email address in `data-address` |
| `index.html`, in `<head>` | Title, description, and every `imperial603.github.io/Quotes` address |
| `preview.png` | The image shown when the link is shared (1200 × 630) |
| `favicon.svg` | The browser tab icon |
| `colors.json` | Theme colours |

### Preview on your computer

Opening `index.html` directly will not load the quotes. Run a local server in the project folder instead (needs Python):

```
python -m http.server
```

Then visit http://localhost:8000.

### Publishing new quotes

```
git add index.md
git commit -m "Update quotes"
git push
```

`.gitignore` ignores every file except those it lists. If you add a new file, add a `!filename` line for it.

## Files

| File | Role |
|---|---|
| `index.md` | The quotes |
| `index.html`, `style.css`, `app.js` | The site |
| `colors.json` | Theme colours |
| `favicon.svg`, `preview.png` | Tab icon and link preview |
| `.nojekyll` | Tells GitHub Pages to serve the files as they are |

## Licence

The code is under the [MIT licence](LICENSE). The licence does not cover the quotes in `index.md`, which belong to their respective authors, or my personal links. Please use your own.
