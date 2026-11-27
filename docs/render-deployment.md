# Deploy WorkSphere to Render

The root `render.yaml` Blueprint creates the API and web services. MongoDB is hosted separately on Atlas.

## Set up MongoDB Atlas

1. Create an Atlas cluster and a database user with a strong, unique password.
2. Add the `worksphere` database to the Node.js connection string.
3. In Atlas Network Access, allow the Render service's outbound IP addresses. Do not commit the connection string or share it in chat.

## Deploy the Blueprint

1. In Render, choose **New → Blueprint** and connect this repository on the `main` branch.
2. Set `MONGODB_URI` when prompted. The Blueprint generates distinct application secrets for the API.
3. Wait for `worksphere-api` and `worksphere-web` to deploy. The frontend proxies API and Socket.IO requests through the same origin, so the session cookies work without cross-origin browser requests.
4. The default frontend URL is `https://worksphere-web.onrender.com`. If Render assigns a different URL, update the API's `CLIENT_URL` environment variable to that exact HTTPS origin. Update it again if you attach a custom domain.
5. Test `https://<your-web-host>/api/v1/health`, then register a new account. Do not run the demo seed in production.

## Before using it with real users

- The Blueprint uses Render's free web-service plan. Free services can sleep while idle.
- The API stores uploads on local disk, which is ephemeral on the free plan. To retain uploads, use a paid persistent disk mounted at `/data/uploads` or configure durable object storage.
- Configure SMTP variables on the API service to send password-reset and invitation emails.
- Billing is simulated; do not treat it as real payment processing.
