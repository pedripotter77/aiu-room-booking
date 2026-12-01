# Authentication setup

1. Run `auth_migration.sql` in pgAdmin against the project database.
2. From the repository root, assign a login and password to the existing teacher with ID 2:

   ```powershell
   go run . set-password 2 teacher
   ```

3. Create an administrator account:

   ```powershell
   go run . create-user admin "Администратор AIU" admin
   ```

   The command asks for the password twice without displaying it. Use at least 12 characters. Do not send passwords in chat or commit them.

4. Start the server with `go run .`. Sign in from the profile icon. The account role stored in PostgreSQL determines access; the browser cannot switch roles.

Sessions are kept in server memory and expire after eight hours. Restarting the Go server signs users out. Admin approval and rejection update the booking status and rejection reason in PostgreSQL. Rejected bookings no longer block a room slot.
