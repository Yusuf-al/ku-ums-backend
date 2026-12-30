import dotenv from "dotenv";
import path from "path";

dotenv.config({
  path: path.join(process.cwd(), ".env"),
});

export default {
  node_env: process.env.NODE_ENV,
  port: process.env.PORT || 3500,
  db_url: process.env.DATABASE_URL,
  bcrypt_salt_round: process.env.BCRYPT_SALT_ROUNDS!,
  app_url: process.env.APP_URL,
  jwt_access_secret: process.env.JWT_ACCESS_SECRET!,
  jwt_refresh_secret: process.env.JWT_REFRESH_SECRET!,
  jwt_access_expires_in: process.env.JWT_ACCESS_EXPIRES_IN!,
  jwt_refresh_expires_in: process.env.JWT_REFRESH_EXPIRES_IN!,
  redis_user: process.env.REDIS_USER!,
  redis_password: process.env.REDIS_PASSWORD!,
  redis_host: process.env.REDIS_HOST!,
  redis_port: process.env.REDIS_PORT!,
  smtp_user: process.env.SMTP_USER!,
  smtp_password: process.env.SMTP_PASSWORD!,
  email_sender: process.env.EMAIL_SENDER!,
  cloudinary_cloud_name: process.env.CLOUDINARY_CLOUD_NAME!,
  cloudinary_api_key: process.env.CLOUDINARY_API_KEY!,
  cloudinary_api_secret: process.env.CLOUDINARY_API_SECRET!,
  // "true": staff need the discipline head's approval for a session too
  staff_session_announcement_needs_approval:
    process.env.STAFF_SESSION_ANNOUNCEMENT_NEEDS_APPROVAL === "true",
  // Off unless it is exactly "true". Off = the system works as before payments
  payment: {
    enabled: process.env.ENABLE_PAYMENT_MODULE === "true",
    // "false": staff can approve a registration before it is paid
    required_for_approval:
      process.env.PAYMENT_REQUIRED_FOR_APPROVAL !== "false",
    // "2" = second column of the fee table
    fee_column: process.env.PAYMENT_FEE_COLUMN === "2" ? 1 : 0,
    include_transport: process.env.PAYMENT_INCLUDE_TRANSPORT !== "false",
    // Public addresses of this server and of the website, without a slash at the end
    api_url: process.env.PAYMENT_API_URL?.replace(/\/+$/, ""),
    web_url: process.env.PAYMENT_WEB_URL?.replace(/\/+$/, ""),
    store_id: process.env.SSLCOMMERZ_STORE_ID,
    store_password: process.env.SSLCOMMERZ_STORE_PASSWORD,
    // Test mode unless it is exactly "true"
    is_live: process.env.SSLCOMMERZ_IS_LIVE === "true",
  },
};
