import fs from "node:fs";
import path from "node:path";

const distDir = path.resolve(process.cwd(), "dist");
const indexPath = path.join(distDir, "index.html");

if (!fs.existsSync(indexPath)) {
  console.error(`Missing built entrypoint at ${indexPath}`);
  process.exit(1);
}

const html = fs.readFileSync(indexPath, "utf8");

const routes = [
  "men",
  "women",
  "accessories",
  "login",
  "forgot-password",
  "reset-password",
  "oauth/callback",
  "signup",
  "track",
  "privacy",
  "terms",
  "shipping-returns",
  "checkout",
  "account",
  "account/orders",
  "account/profile",
  "admin",
  "admin/products",
  "admin/products/new",
  "admin/orders",
  "admin/customers",
  "admin/reviews",
  "admin/traffic",
  "admin/support",
  "admin/coupons",
  "admin/inventory",
  "admin/activity",
  "admin/settings"
];

for (const route of routes) {
  const targetDir = path.join(distDir, ...route.split("/"));
  fs.mkdirSync(targetDir, { recursive: true });
  fs.writeFileSync(path.join(targetDir, "index.html"), html, "utf8");
}

fs.writeFileSync(path.join(distDir, "404.html"), html, "utf8");
console.log(`Generated static SPA entrypoints for ${routes.length} routes + 404.html.`);
