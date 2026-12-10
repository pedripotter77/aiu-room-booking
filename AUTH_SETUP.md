# Authentication setup

1. Run `auth_migration.sql` and `rooms_api_migration.sql` in pgAdmin against the project database. The room migration adds all 16 rooms to the API with schedules copied from room 404 for demonstration; verify the real timetable before using this beyond a project demo.
2. From the repository root, assign a login and password to the existing teacher with ID 2:

   ```powershell
   go run . set-password 2 teacher
   ```

3. Create a read-only student account:

   ```powershell
   go run . create-user student "Студент AIU" student
   ```

   Students can view room schedules but cannot submit bookings or make admin decisions. If a student row already exists, find its ID with `SELECT id, name, role FROM users WHERE role = 'student';` and set credentials with `go run . set-password <ID> student` instead.

4. Create an administrator account:

   ```powershell
   go run . create-user admin "Администратор AIU" admin
   ```

   The command asks for the password twice without displaying it. Use at least 12 characters. Do not send passwords in chat or commit them.

5. Start the server with `go run .`. From the profile icon, a person can create an account with their name, a unique username, and a password of at least 12 characters. Public registration always creates a student account; only an operator can provision teacher or administrator accounts with the commands above. The account role stored in PostgreSQL determines access; the browser cannot switch roles.

Sessions are kept in server memory and expire after eight hours. Restarting the Go server signs users out. Admin approval and rejection update the booking status and rejection reason in PostgreSQL. Rejected bookings no longer block a room slot.
