# Anita Carr links page

A self-hosted links page. Visitors see the links. To edit, open https://links.anitacarr.com.au/edit on any phone or computer, enter the PIN, and paste a GitHub token the first time on each device.

| File | What it is |
| --- | --- |
| `content.json` | Everything on the page: profile, links, colours |
| `links.md` | Readable copy of the page, rewritten on every publish |
| `images/` | Pictures, served by GitHub Pages' CDN |
| `index.html`, `style.css`, `app.js` | The public page |
| `editor.js`, `editor.css`, `store.js` | The editor, PIN and saving |
| `edit/index.html` | The /edit address, which opens the editor |

## Changing the code

After changing any `.js` or `.css` file, run `sh version.sh`. It gives the files a new version number so browsers never mix old and new ones. Editing links on the website doesn't need this.

## How editing works

There is no server. Publishing makes a commit to this repository, and GitHub Pages updates the site about a minute later. Any change can be undone from the commit history.

The GitHub token is what protects the page. It is stored only in the browser it was pasted into, and should be a fine-grained token with access to this repository alone (Contents: read and write). The PIN just keeps visitors out of the editor screen; it is not a security measure, because this code is public.

If a device with a saved token is lost, delete the token at https://github.com/settings/personal-access-tokens and make a new one.
