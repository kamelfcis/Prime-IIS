# Deployment

Four places, each with one job:

| Address | Where | What |
|---|---|---|
| `www.primeiis.com`, `/admin` | Cloudflare Pages | Website and dashboard |
| `api.primeiis.com` | Windows server, behind a Cloudflare tunnel | API |
| `assets.primeiis.com` | Cloudflare R2, bucket `primeiis-public` | Pictures and logos |
| none | Turso | Database |

`primeiis.com` without `www` sends visitors to `www.primeiis.com`.

## DNS

The domain is registered at Hostinger. Its name servers point to Cloudflare since 2026-12-31. All records are managed in Cloudflare only.

| Type | Name | Points to | Used for |
|---|---|---|---|
| CNAME | `www` | the Pages project | Website |
| CNAME | `api` | `<tunnel id>.cfargotunnel.com`, proxied | API |
| R2 domain | `assets` | bucket `primeiis-public` | Pictures |
| MX | `@` | `mx`, `mx2`, `mx3.zoho.com` (10, 20, 50) | Incoming mail at Zoho |
| TXT | `@` | SPF with `include:zohomail.com`, and Zoho's proof of ownership | Mail |
| TXT | `primeiis._domainkey` | DKIM key of Zoho | Mail |

The mail records must survive every change of the domain. Resend adds its own records on a subdomain in Phase 13, so they never touch Zoho's.

## The server

Everything sits in `C:\PrimeIIS`. Nothing outside this folder is changed, except two services and one scheduled task.

| Folder | Content |
|---|---|
| `node` | An own copy of Node 24. The Node of other projects stays as it is |
| `releases\<name>` | One folder per release |
| `current` | A link to the release on the air |
| `config\api.env` | Settings and keys. Only administrators and the API's account can read it |
| `service` | The service wrapper (WinSW 2.12) and its settings |
| `tunnel` | An own `cloudflared` with its settings |
| `logs`, `temp`, `backups` | |

| Service | Account | Listens on |
|---|---|---|
| `prime-iis-api` | `NT SERVICE\prime-iis-api` | `127.0.0.1:4310` |
| `prime-iis-tunnel` | `NT SERVICE\prime-iis-tunnel` | `127.0.0.1:4311`, numbers for monitoring |

Both start with Windows, start again after a failure, and run with a lower priority than the other programs. No port is opened in the firewall.

### First installation

In a PowerShell window opened as administrator, inside the folder `server` of a release:

1. `.\setup.ps1 -ServiceWrapper <WinSW 2.12 exe>` prepares folders, Node and the service.
2. `.\settings.ps1 -R2AccountId <id>` asks for the keys. A person pastes them. They are not shown and never leave the server.
3. `.\release.ps1 -Name <name> -Sha256 <checksum>` prepares the database and starts the API. Then import the pictures with `dist\media.js import --source <folder> --apply` (same way as step 4), and press "Publish" in the dashboard once. The API draws the first pages as soon as it starts, before the pictures exist.
4. `C:\PrimeIIS\node\node.exe --env-file=C:\PrimeIIS\config\api.env C:\PrimeIIS\current\dist\owner.js create --email <email> --name "<name>"` makes the first owner. A person types the password.
5. `.\tunnel.ps1 -Cloudflared <cloudflared exe>` connects the API. Add the DNS record it prints.
6. `.\backup.ps1 -Schedule` starts the nightly copies.
7. `.\check.ps1` shows the result.

## A new version

1. Merge into `main` after all checks are green.
2. `VITE_API_URL=https://api.primeiis.com node scripts/release.mjs` builds the file and prints its SHA-256.
3. Bring the file to the server: either publish it as a GitHub release whose tag is the name of the file without `.zip` (it holds no keys), or copy it there and add `-File <path>` in the next step.
4. On the server: `.\release.ps1 -Name <name> -Sha256 <checksum>`. The script
   - compares the checksum,
   - copies the database,
   - updates the database,
   - switches, waits until `/ready` answers, and goes back by itself if it does not.

Cloudflare Pages builds the website from the same commit. A finished page names the files of its build, so both sides must come from one commit (K-23).

## Going back

- **API:** `.\release.ps1 -Back`. The last five releases stay on the server.
- **Website:** Cloudflare, Workers & Pages, the project, Deployments, choose the earlier one, "Rollback". Do it together with the API.
- **Look of the website:** the dashboard, Website templates, "Back to the previous one". No release is needed.
- **Database:** see [BACKUP_RECOVERY](BACKUP_RECOVERY.md). Migrations only add, so an earlier API works with the newer database.

## Pages project

| Setting | Value |
|---|---|
| Production branch | `main` |
| Root directory | `apps/web` |
| Build command | `pnpm run build` |
| Output | `dist` |
| `VITE_API_URL` | `https://api.primeiis.com` |
| `NODE_VERSION`, `PNPM_VERSION` | `24`, and the version in `package.json` |
| R2 binding `SITE` | bucket `primeiis-site` |
