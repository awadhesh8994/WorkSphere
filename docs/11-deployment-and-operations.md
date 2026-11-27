# 11 — Deployment and Operations

## Local development
Docker Compose runs MongoDB (single-node replica set) and Redis. Run frontend and backend locally for fast reload. Keep local credentials in ignored `.env` files.

## Containerization
Create separate Docker images for:
- frontend static build served by a web server/CDN
- API process
- worker process

Do not bundle secrets into images. Run as non-root where possible. Pin image versions and scan dependencies/images.

## Example AWS production topology
- Route 53: DNS.
- CloudFront: frontend delivery.
- S3: static assets and uploaded files (private buckets).
- Application Load Balancer: API ingress.
- ECS/Fargate: API and worker containers.
- MongoDB Atlas or Amazon DocumentDB: managed database (needs transaction support; verify DocumentDB feature parity before choosing it).
- ElastiCache Redis: managed cache/queue backend.
- Secrets Manager or Parameter Store: secrets.
- CloudWatch: logs, metrics and alarms.

This is a target architecture, not a completed deployment. Choose services based on cost, region availability and operational needs.

## CI/CD pipeline
1. Install dependencies with lockfile.
2. Run lint and formatting checks.
3. Run unit/integration tests.
4. Build frontend and backend artifacts.
5. Build and scan Docker images.
6. Deploy to staging.
7. Run smoke tests.
8. Require approval for production.
9. Apply index changes through a controlled job (Mongoose `autoIndex` should be disabled in production once indexes exist).

## Operational requirements
- Structured JSON logs with request IDs.
- Error monitoring and alerting.
- Health and readiness endpoints.
- Database backups and restore drills.
- Redis availability monitoring.
- Queue depth and failed-job alerts.
- Rate-limit and authentication anomaly monitoring.
- Documented rollback and incident response.
- Data retention and deletion policy.

## Production security checklist
- HTTPS only.
- Secure cookie flags and CSRF controls.
- Strict CORS origins.
- Production secrets in a secret manager.
- Least-privilege database roles.
- Private database/cache networking.
- Encrypted backups and storage.
- Verified payment webhooks.
- Restricted object storage and signed URLs.
- Dependency and container scanning.
