import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    environment: "node", testTimeout: 30000, hookTimeout: 30000, fileParallelism: false,
    env: {
      NODE_ENV: "test",
      MONGODB_URI: process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017/worksphere_test?replicaSet=rs0&directConnection=true",
      JWT_ACCESS_SECRET: "test-access-secret-test-access-secret-12345",
      JWT_REFRESH_SECRET: "test-refresh-secret-test-refresh-secret-1234",
      FILE_SIGNING_SECRET: "test-file-secret-test-file-secret-1234567",
      BILLING_WEBHOOK_SECRET: "test-billing-secret-test-billing-secret-123",
      UPLOAD_DIR: "./uploads-test",
    },
  },
});
