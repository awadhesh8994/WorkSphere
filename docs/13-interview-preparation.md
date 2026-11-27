# 13 — Interview Preparation

Be ready to explain implementation choices, trade-offs and failure cases. Do not claim scale or performance numbers that you have not measured.

## System design questions
1. What is multi-tenancy? Which tenancy model did you choose and why?
2. How do you prevent cross-tenant access?
3. How would you scale from one API instance to multiple instances?
4. Why a modular monolith rather than microservices?
5. How do you handle concurrent task updates?
6. How would you design search and pagination?
7. How do you keep notifications reliable?
8. How would you handle database connection pooling?

## Backend questions
1. What is middleware in Express?
2. What belongs in controller vs service vs repository?
3. How do database transactions work?
4. What are indexes and their trade-offs?
5. How do refresh-token rotation and revocation work?
6. What is idempotency?
7. How do you validate payment webhooks?
8. How do you prevent IDOR/BOLA?

## Database questions
1. Explain one-to-many and many-to-many relationships in this schema.
2. Why is Membership separate from User?
3. Why use composite foreign keys?
4. What is normalization?
5. When would you denormalize?
6. How do you isolate tenants in MongoDB without row-level security, and what are the limits of that approach?
7. How do you identify a slow query?

## Realtime and distributed systems
1. WebSocket vs HTTP polling?
2. How are Socket.IO rooms authorized?
3. What happens when a socket disconnects?
4. Why use a queue for email?
5. What are retries, backoff and dead-letter handling?
6. What is the transactional outbox pattern?

## Portfolio evidence
- Live demo with seeded sample organization and users.
- Architecture diagram and ER diagram.
- API documentation.
- Tests demonstrating tenant isolation.
- Short demo video.
- README explaining trade-offs and known limitations.
- Screenshots of actual implemented functionality.
