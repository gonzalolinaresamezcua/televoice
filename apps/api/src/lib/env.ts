import path from "path";
import dotenv from "dotenv";
import { loadEnv } from "@televoice/config";

dotenv.config({ path: path.resolve(process.cwd(), "../../.env") });
dotenv.config();

export const env = loadEnv({
  ...process.env,
  DATABASE_URL: process.env.DATABASE_URL || "file:./dev.db",
  JWT_SECRET: process.env.JWT_SECRET || "televoice-dev-secret-change-me",
});
