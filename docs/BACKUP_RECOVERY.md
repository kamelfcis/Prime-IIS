# Backup and recovery

| Data | Protected by | Goes back to |
|---|---|---|
| Database | Turso's own history | any moment of the last day |
| Database | A complete copy every night at 02:20 Egyptian time, and before every release. The newest 30 stay in `C:\PrimeIIS\backups` | the last copy |
| Pictures and documents | R2 stores each file several times. The program deletes nothing by itself | not a protection against deleting by hand in Cloudflare |
| Program | GitHub, and the last five releases on the server | any release |
| Keys | Not copied anywhere. New ones are made at Turso, Cloudflare and Resend | |

A copy is an ordinary SQLite file with all tables, indexes and locks. Sign-ins are left out, so everybody signs in again after a restore. It holds customer data: only administrators of the server can open the folder, and it must not be sent by email.

## Making a copy

`.\backup.ps1` on the server. The result is written into `C:\PrimeIIS\logs\backup.log`. A failed copy leaves no file, only the word FAILED there.

## Restoring

A restore always goes into a **new, empty** database. The damaged one stays untouched until the new one is proven.

1. At Turso, create a database and a token for it.
2. In PowerShell as administrator, with the address and token in `TARGET_DATABASE_URL` and `TARGET_DATABASE_AUTH_TOKEN`:

   `C:\PrimeIIS\node\node.exe C:\PrimeIIS\current\dist\db.js restore --from C:\PrimeIIS\backups\<file>`

   It prints the number of rows per table, checks every reference, and writes all or nothing.
3. Run `.\settings.ps1` and enter the new address and token.
4. `Restart-Service prime-iis-api`, then `.\check.ps1`.
5. Sign in and look at the latest requests and quotations.

For a mistake of the last hours, Turso's own history loses less: create the new database there from a point in time, then continue with step 3.

## If the server is lost

The website stays online, because its pages are in Cloudflare. Requests from visitors can still be sent through WhatsApp. On a new server, follow "First installation" in [DEPLOYMENT](DEPLOYMENT.md) with the same keys and database.

## Practice

A copy that was never restored is only a hope. Restore one into a temporary database every three months, compare the numbers, and delete it.
