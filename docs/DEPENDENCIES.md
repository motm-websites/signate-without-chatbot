# SignaTE website: dependencies

What the website needs besides the files in this repository. No secret values belong in this file.

## How a change goes live

Local change → push to GitHub `main` → GitHub Actions checks → the server deploys that commit.

The workflow copies no files itself. It connects to the server over SSH and sends the commit ID; a script on the server does the rest. **That script is not in this repository**, so how it treats files that exist only on the server is not documented here.

## GitHub Secrets

| Secret | Purpose |
|---|---|
| `DEPLOY_SSH_KEY` | Key that lets GitHub Actions start a deployment |
| `DEPLOY_KNOWN_HOSTS` | Confirms the server's identity |

## Web server

- Serves the repository from the root of the domain over HTTPS, with `index.html` as the directory page.
- Runs `.php` files in `api/`.
- Passes `/chat-api/` to the chatbot service.
- Sends the security headers and blocks the private files listed in `README.md` sections 6 and 8. Servers other than Apache and LiteSpeed ignore `.htaccess`, so these must be set in the server's own configuration. Also block `/.github/`, `/.gitignore` and `.htaccess` files.

## PHP forms

| Need | Details |
|---|---|
| PHP | 7.4 or newer, 8.1+ recommended |
| Extensions | `json` and `filter` required; `mbstring` recommended |
| Composer packages | None |
| `mail()` | Enabled, with a working `sendmail_path` |
| Mail service | For example Postfix: running, with outgoing port 25 open or a relay configured on the server |
| Writable folder | For rate-limit and duplicate markers; the system temp folder by default |
| Error log | PHP errors from the forms start with `[signate-forms]` |

Settings are in `api/config.php`. Optional environment variables, all without secrets:

`SIGNATE_MAIL_TO`, `SIGNATE_MAIL_TO_TESTING`, `SIGNATE_MAIL_FROM`, `SIGNATE_MAIL_FROM_NAME`, `SIGNATE_MAIL_ENVELOPE_FROM`, `SIGNATE_MAIL_TRANSPORT`, `SIGNATE_MAIL_LOG_FILE`, `SIGNATE_RATE_LIMIT_MAX`, `SIGNATE_RATE_LIMIT_WINDOW`, `SIGNATE_DUPLICATE_WINDOW`, `SIGNATE_STORAGE_DIR`, `SIGNATE_TRUST_PROXY`, `SIGNATE_ALLOWED_ORIGINS`

**An environment variable overrides `config.php`.** If enquiries go to the wrong address, check these first.

A success message means the server accepted the email, not that it was delivered. Delivery problems appear only in the server's mail log.

## Email DNS

The sender is `no-reply@signate.io`, so `signate.io` needs an SPF record that includes the server's outgoing address. DKIM signing, a DMARC record and an MX record (to receive bounce messages) are recommended.

## Chatbot

| Need | Details |
|---|---|
| Node.js | 20 or newer; no npm packages |
| Ollama | 0.30.0 or newer, reachable only from the server itself |
| Models | `qwen3.5:0.8b` and `snowflake-arctic-embed2` |
| Service | Keeps `chatbot/api/server.js` running as a non-root user |
| `chatbot/.env` | Copy `chatbot/config/.env.example`. `ALLOWED_ORIGINS` is required |
| `chatbot/data/answers-vectors.json` | Generated on the server; `chatbot/README.md` explains how |

**Deployments must keep `chatbot/.env` and `answers-vectors.json`.** Neither is in Git.

## Other services

| Service | Used for |
|---|---|
| Google Fonts | The Open Sans typeface |
| DNS provider | Domain and email records |
| Microsoft 365 | Hosts the mailbox that receives enquiries |

## Not in this repository

- The server's deployment script, and its web server, PHP and chatbot service settings.
- The tools that generated the shared page header and footer (`partials/`, `tools/`). Header and footer changes must be made in each page.
