-- Sojourn database setup
-- Run this once in MySQL Workbench (File > Open SQL Script, then the lightning button).
-- The community_routes table is created by the server automatically.

CREATE DATABASE IF NOT EXISTS sojourn;
USE sojourn;

CREATE TABLE IF NOT EXISTS users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  full_name     VARCHAR(100) NOT NULL,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL
);
