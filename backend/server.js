/**
 * StageHub Backend Server - Production Entry Point
 * This file is the startup file for cPanel Passenger/Phusion
 */

const path = require("path");

// Load environment variables from the backend root
require("dotenv").config({
  path: path.join(__dirname, ".env"),
});

// Start the compiled application
require("./dist/index.js");
