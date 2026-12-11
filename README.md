# Anita Carr links page

A self-hosted links page. Visitors see the links. To edit, open https://links.anitacarr.com.au/edit on any phone or computer and enter the passcode. Each device stays logged in for a year.

| File | What it is |
| --- | --- |
| `content.json` | Everything on the page: profile, links, colours |
| `links.md` | Readable copy of the page, rewritten on every publish |
| `images/` | Pictures, served by GitHub Pages' CDN |
| `index.html`, `style.css`, `app.js` | The public page |
| `editor.js`, `editor.css`, `store.js` | The editor, passcode and saving |
| `edit/index.html` | The /edit address, which opens the editor |
| `server/` | The editor server on Cloudflare Workers, which holds the GitHub token |

## Changing the code

After changing any `.js` or `.css` file, run `sh version.sh`. It gives the files a new version number so browsers never mix old and new ones. Editing links on the website doesn't need this.

## How editing works

Publishing makes a commit to this repository, and GitHub Pages updates the site about a minute later. Any change can be undone from the commit history.

The GitHub token lives only on the editor server (a free Cloudflare Worker, `server/worker.js`), never in a browser or in this repository. The server checks the passcode, gives the device a pass, and only allows the few GitHub calls that saving the page needs. After 5 wrong passcodes in a row the login locks for 15 minutes, and each lockout after that doubles, up to 7 days; a correct passcode resets it. Devices already logged in keep working.

Server jobs, run inside `server/`:
- Change the passcode (also logs out every device): `npx wrangler secret put PASSWORD`
- Replace the GitHub token when it expires: `npx wrangler secret put GITHUB_TOKEN`
- Log out every device without changing the passcode: `npx wrangler secret put SESSION_KEY` with any new random text
