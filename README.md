# Anita Carr links page

A self-hosted links page. Visitors see the links; adding `#edit` to the address (or pressing Edit at the bottom) opens the password-protected editor.

| File | What it is |
| --- | --- |
| `content.json` | Everything on the page: profile, links, colours |
| `links.md` | Readable copy of the page, rewritten on every publish |
| `images/` | Pictures, served by GitHub Pages' CDN |
| `index.html`, `style.css`, `app.js` | The public page |
| `editor.js`, `editor.css`, `store.js` | The editor, login and saving |
| `login.json` | The GitHub key, encrypted with the editor password (created during setup) |

## Changing the code

After changing any `.js` or `.css` file, run `sh version.sh`. It gives the files a new version number so browsers never mix old and new ones. Editing links on the website doesn't need this.

## How editing works

There is no server. Publishing makes a commit to this repository, and GitHub Pages updates the site about a minute later. Any change can be undone from the commit history.

The GitHub key should only have access to this repository (Contents: read and write). `login.json` is public, so its safety depends on a long, unique password. If the password leaks, delete the key in GitHub's settings, then use "Forgot password" to set up a new one.
