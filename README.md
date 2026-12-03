# RC Flora

RC Flora is a botanical shop for the web and Android. The website and Android app will share one React application and one Django REST API. The Android app will open the installable storefront through a Trusted Web Activity.

## Current source tree

```text
.
|-- .gitignore
|-- README.md
`-- frontend/
    |-- index.html
    |-- package.json
    |-- vite.config.js
    `-- src/
        |-- main.jsx
        |-- components/DesignKit.jsx
        |-- pages/DesignPreview.jsx
        `-- styles/theme.css
```

The workspace was empty at the start of implementation. The homepage at / and the /shop and product routes read their catalogs from Django. /design holds the shared component preview and /cart keeps a browser-local basket for guests and a Django-backed basket for signed-in customers.

## Run the design preview

```powershell
npm.cmd --prefix frontend install
npm.cmd --prefix frontend run dev
```

Open /design at the local address Vite prints. Run the build check with `npm.cmd --prefix frontend run build`.

## Intended architecture

React Router will separate customer, staff, and delivery partner views. Django REST Framework will enforce access to API resources and own inventory, pricing, tax, order, and payment state. PostgreSQL will store transactional data and audit histories. Redis will support caching and throttling. Nginx will serve the React build and forward API requests to Gunicorn. Firebase will support push notifications. Public catalog images and private payment and claim files will use separate access rules.

## Milestones

1. Inspect the workspace and define the architecture.
2. Establish the shared botanical design system and design preview.
3. Implement the Django data models, migrations, API, authentication, and permissions.
4. Build the management dashboard and operational workflows.
5. Connect the responsive storefront to the API.
6. Integrate order processing, payment review, delivery, claims, and notifications.
7. Configure Docker, Nginx, HTTPS, backups, and CI/CD.
8. Seed development data, run automated tests, and finish operational documentation.
9. Add PWA installation, offline behavior, updates, and push.
10. Package the Android TWA and verify signing, Digital Asset Links, and the release bundle.

## Backend source

The backend starts from RJ Agri Mart commit 6edf896. The local reference checkout is ignored. The RC Flora backend includes the inherited account, catalog, cart, wishlist, order, payment, refund, notification, serviceability, and announcement modules. Start with a clean RC Flora database and configure service accounts and sender addresses for RC Flora.

The inherited admin storefront, Android signing files, catalog export, environment files, and production configuration values have not been imported. Nursery-specific catalog and checkout rules require additional implementation and verification.

## Run the local backend

From the repository root, use Python 3.12 and a local environment.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe backend/manage.py migrate
.\.venv\Scripts\python.exe backend/manage.py seed_demo_catalog
.\.venv\Scripts\python.exe backend/manage.py createsuperuser
.\.venv\Scripts\python.exe backend/manage.py runserver 127.0.0.1:8000
```

Local endpoints include /api/health/, /api/docs/, and /django-admin/. Development uses SQLite and an in-memory cache. The Vite dev server proxies /api/ to Django on port 8000.

## Local commerce walkthrough

Create a local administrator with createsuperuser and sign in with the same email at /login. From /account open Payment Administration to configure a local test payment method. Add a serviceable test PIN code and a customer and delivery-partner account in Django administration. Use development-only payment information and sample images. At sign-in, guest quantities merge into the account cart using the larger quantity for each matching product and variant, subject to available stock for imported items. Checkout uses the server cart, recalculates pricing and reserves stock. Submit an image from the order page and approve it in /admin/payments. Assign the approved order from /admin/orders, then sign in as the delivery partner to update its status from /delivery.

Payment proofs and receipts are stored under backend/private_media by default. Set PRIVATE_MEDIA_ROOT to a dedicated private volume in deployment. Keep the directory outside the public media root. Any attachments already stored in a public media folder by an earlier version need to be relocated before serving that database.

Customers can open a delivered order and choose Request or Track a Return. Staff can approve, reject with a reason, or record resolution from /admin/claims. Recording resolution tracks work handled by staff and does not transfer money or restock damaged items.

## Karnataka delivery PIN directory

The bundled Karnataka PIN directory is a subset of the Department of Posts All India Pincode Directory on data.gov.in (GODL-India), obtained from the dropdevrahul/pincodes-india CSV mirror. It includes one representative post office and district per PIN. Django admin PIN entries take precedence for local eligibility overrides, fees, and estimates.

## Catalog data

The repository includes the public catalog snapshot and images in
`frontend/catalog-demo/`. Run `npm ci` and `npm run build:demo` from
`frontend/` for a self-contained storefront preview.

For a fresh Django database, run migrations, copy the contents of
`frontend/catalog-demo/media/` to the configured public media root,
then run `python manage.py loaddata ../deploy/ec2/catalog-seed.json`
from `backend/`. The fixture includes the catalog, options, stock,
and public storefront content. Create production staff accounts separately.
