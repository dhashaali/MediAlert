CREATE DATABASE IF NOT EXISTS medialert_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE medialert_db;

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(254) NOT NULL,
  password_hashed VARCHAR(255) NOT NULL,
  role ENUM('shopkeeper', 'customer') NOT NULL,
  phone VARCHAR(30) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS medicines (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  batch_no VARCHAR(80) NOT NULL,
  category ENUM('Tablet', 'Syrup', 'Injection', 'Ointment', 'Capsule') NOT NULL,
  quantity INT UNSIGNED NOT NULL DEFAULT 0,
  price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  mfg_date DATE NOT NULL,
  expiry_date DATE NOT NULL,
  supplier VARCHAR(150) NULL,
  description TEXT NULL,
  dosage VARCHAR(255) NULL,
  how_to_use TEXT NULL,
  side_effects TEXT NULL,
  added_by INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_medicines_expiry (expiry_date),
  KEY idx_medicines_category (category),
  KEY idx_medicines_added_by (added_by),
  CONSTRAINT fk_medicines_user FOREIGN KEY (added_by)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reminders (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  medicine_id INT UNSIGNED NOT NULL,
  message VARCHAR(500) NOT NULL,
  reminder_date DATE NOT NULL,
  status ENUM('pending', 'sent') NOT NULL DEFAULT 'pending',
  PRIMARY KEY (id),
  KEY idx_reminders_medicine (medicine_id),
  CONSTRAINT fk_reminders_medicine FOREIGN KEY (medicine_id)
    REFERENCES medicines (id) ON DELETE CASCADE
) ENGINE=InnoDB;
