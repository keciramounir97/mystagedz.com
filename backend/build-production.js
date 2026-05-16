#!/usr/bin/env node

// Production build helper aligned with the Passenger runtime.
// The deploy target is src/index.ts -> dist/index.js.
const fs = require("fs");
const path = require("path");

const distDir = path.join(__dirname, "dist");
if (!fs.existsSync(distDir)) {
  fs.mkdirSync(distDir, { recursive: true });
}

const filesToCopy = ["src/index.ts"];

const transpileFile = (filePath) => {
  const content = fs.readFileSync(filePath, "utf8");

  let jsContent = content
    .replace(/import\s+.*?\s+from\s+['"][^'"]+['"];?\s*/g, "")
    .replace(/export\s+interface\s+.*?\{[\s\S]*?\}/g, "")
    .replace(/export\s+type\s+.*?=.*?;/g, "")
    .replace(/:\s*string|:\s*number|:\s*boolean|:\s*any/g, "")
    .replace(/<[^>]*>/g, "")
    .replace(/\?\./g, "?.")
    .replace(/private\s+/g, "")
    .replace(/public\s+/g, "")
    .replace(/protected\s+/g, "")
    .replace(/readonly\s+/g, "")
    .replace(/as\s+.*?;/g, "");

  return jsContent;
};

filesToCopy.forEach((file) => {
  const srcPath = path.join(__dirname, file);
  const fileName = path.basename(file, ".ts");
  const destPath = path.join(__dirname, "dist", fileName + ".js");
  const destPathDir = path.dirname(destPath);

  if (!fs.existsSync(destPathDir)) {
    fs.mkdirSync(destPathDir, { recursive: true });
  }

  if (fs.existsSync(srcPath)) {
    const jsContent = transpileFile(srcPath);
    fs.writeFileSync(destPath, jsContent);
    console.log(`Built ${file}`);
  }
});

const packageJson = {
  name: "stagehub-backend",
  version: "2.0.0",
  main: "index.js",
  scripts: {
    start: "node index.js",
  },
  dependencies: {
    express: "^4.18.2",
    cors: "^2.8.5",
    helmet: "^7.0.0",
    compression: "^1.7.4",
    morgan: "^1.10.0",
    dotenv: "^16.3.1",
    bcryptjs: "^2.4.3",
    jsonwebtoken: "^9.0.2",
    mysql2: "^3.6.0",
    knex: "^2.5.1",
    "socket.io": "^4.7.2",
    winston: "^3.10.0",
  },
  engines: {
    node: ">=18.0.0",
  },
};

fs.writeFileSync(path.join(__dirname, "dist", "package.json"), JSON.stringify(packageJson, null, 2));

console.log("Production build completed for src/index.ts");
