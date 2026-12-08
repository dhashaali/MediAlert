# MediAlert

Medicine expiry and inventory dashboard built with HTML, CSS, Bootstrap 5, JavaScript, Express, and MySQL.

## Requirements

- Node.js 18 or newer
- MySQL 8 or compatible

## Setup

1. Create the database and tables by importing `database.sql` in MySQL Workbench, or run its statements in the MySQL command line.
2. From this project folder, install dependencies:

   ```powershell
   npm install
   ```

3. Create your local environment file:

   ```powershell
   Copy-Item .env.example .env
   ```

   Edit `.env` and set `DB_PASSWORD` to your MySQL password. Set `JWT_SECRET` to a private random string of at least 32 characters. Keep `.env` private; it is not included in the project template.

4. Start the server:

   ```powershell
   node server.js
   ```

5. Open [http://localhost:3000](http://localhost:3000), create an account, and sign in as a shopkeeper or customer.

The shopkeeper can add, edit, and delete their own medicines. Customers can view only medicines with stock available that have not expired. Passwords are stored as bcrypt hashes. The “Send reminder” action records a reminder in the database; an email/SMS delivery provider is not configured.

Bootstrap, Bootstrap Icons, and the login illustration's font are loaded from CDNs, so those visual assets need an internet connection.

## API

All medicine endpoints require the bearer token returned by `POST /api/login`.

- `POST /api/register`
- `POST /api/login`
- `GET /api/medicines`
- `POST /api/medicines` (shopkeeper)
- `PUT /api/medicines/:id` (own medicine, shopkeeper)
- `DELETE /api/medicines/:id` (own medicine, shopkeeper)
- `GET /api/medicines/expiring-soon` (shopkeeper)
- `GET /api/medicines/:id`
- `POST /api/medicines/:id/reminder` (shopkeeper)
