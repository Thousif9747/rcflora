# RC Flora on Amazon EC2

Use a Free Tier eligible Ubuntu EC2 instance. Point the chosen hostname to the instance and allow TCP 80 and 443. Restrict SSH to the administrator's IP or use the account's existing access method. Install Docker Engine and the Compose plugin before starting the release.

Extract the release, then copy env.example to .env. Set PUBLIC_HOST to the hostname without a scheme. Generate a unique DJANGO_SECRET_KEY and DB_PASSWORD on the instance. For each value, use openssl rand -hex 32. Keep .env readable only by the deployment user.

Run bash start.sh. This starts PostgreSQL and Redis, applies Django migrations, collects static files, and imports the bundled catalog into an empty store. Public product media and database records persist in Docker volumes.

Create the production administrator with docker compose exec backend python manage.py createsuperuser. Use a fresh password. Configure the project's production email and OTP provider before testing account registration.

Check /api/health/, /shop, and /admin over HTTPS. Test an admin draft and a cash-on-delivery order with approved stock and delivery details before making the storefront public to customers.
