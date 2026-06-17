CREATE DATABASE IF NOT EXISTS noshow CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE noshow;

CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    mobile VARCHAR(50) DEFAULT NULL,
    residence VARCHAR(255) DEFAULT NULL,
    role ENUM('admin','patient') NOT NULL DEFAULT 'patient',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS appointments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    patient_id INT DEFAULT NULL,
    patient_name VARCHAR(100) NOT NULL,
    patient_email VARCHAR(255) NOT NULL,
    patient_mobile VARCHAR(50) DEFAULT NULL,
    patient_residence VARCHAR(255) DEFAULT NULL,
    time DATETIME NOT NULL,
    status ENUM('Pending','Confirmed','Cancelled') NOT NULL DEFAULT 'Pending',
    cancel_reason VARCHAR(255) DEFAULT NULL,
    reminders_sent INT NOT NULL DEFAULT 0,
    response_time_hours DECIMAL(6,1) DEFAULT NULL,
    token VARCHAR(255) DEFAULT NULL,
    token_expiry DATETIME DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (patient_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS settings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    reminders_count INT NOT NULL DEFAULT 2,
    lead_time_1 INT NOT NULL DEFAULT 72,
    lead_time_2 INT NOT NULL DEFAULT 24,
    template_reminder_1_subject VARCHAR(255) DEFAULT 'Appointment Reminder',
    template_reminder_1_body TEXT DEFAULT 'Dear {patientName}, this is a reminder for your appointment on {appointmentTime}.',
    template_reminder_2_subject VARCHAR(255) DEFAULT 'Final Reminder',
    template_reminder_2_body TEXT DEFAULT 'Dear {patientName}, this is your final reminder for the appointment on {appointmentTime}.',
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

INSERT INTO settings (reminders_count, lead_time_1, lead_time_2, template_reminder_1_subject, template_reminder_1_body, template_reminder_2_subject, template_reminder_2_body)
SELECT 2, 72, 24, 'Appointment Reminder', 'Dear {patientName}, this is a reminder for your appointment on {appointmentTime}.', 'Final Reminder', 'Dear {patientName}, this is your final reminder for the appointment on {appointmentTime}.'
WHERE NOT EXISTS (SELECT 1 FROM settings WHERE id = 1);
