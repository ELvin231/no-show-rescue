<?php
// Start session for authentication
session_start();

// Enable error reporting for debugging, but return structured JSON on error
ini_set('display_errors', 0);
error_reporting(E_ALL);

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit;
}

require_once __DIR__ . '/db.php';

// Helper to format response
function sendResponse($success, $data = null, $error = null) {
    echo json_encode([
        'success' => $success,
        'data' => $data,
        'error' => $error
    ]);
    exit;
}

// Global exception handler
set_exception_handler(function($e) {
    sendResponse(false, null, $e->getMessage());
});

$action = isset($_GET['action']) ? $_GET['action'] : '';

$db = getDbConnection();

switch ($action) {
    case 'init_db':
        // Run schema setup and seed data
        initializeDatabase($db);
        break;

    case 'check_session':
        if (isset($_SESSION['user'])) {
            sendResponse(true, $_SESSION['user']);
        } else {
            sendResponse(true, null);
        }
        break;

    case 'login':
        $input = json_decode(file_get_contents('php://input'), true);
        $email = isset($input['email']) ? trim($input['email']) : '';
        $password = isset($input['password']) ? $input['password'] : '';

        $stmt = $db->prepare("SELECT * FROM users WHERE LOWER(email) = LOWER(?)");
        $stmt->execute([$email]);
        $user = $stmt->fetch();

        // Check password. Support both hashed password and plain-text fallback (for ease of transition)
        if ($user && (password_verify($password, $user['password']) || $password === $user['password'])) {
            // Update password to hash if it was plain-text
            if ($password === $user['password']) {
                $hash = password_hash($password, PASSWORD_BCRYPT);
                $update = $db->prepare("UPDATE users SET password = ? WHERE id = ?");
                $update->execute([$hash, $user['id']]);
                $user['password'] = $hash;
            }
            
            unset($user['password']); // Don't send password back to frontend
            $_SESSION['user'] = $user;
            sendResponse(true, $user);
        } else {
            sendResponse(false, null, 'Invalid email or password.');
        }
        break;

    case 'signup':
        $input = json_decode(file_get_contents('php://input'), true);
        $name = isset($input['name']) ? trim($input['name']) : '';
        $email = isset($input['email']) ? trim($input['email']) : '';
        $mobile = isset($input['mobile']) ? trim($input['mobile']) : '';
        $residence = isset($input['residence']) ? trim($input['residence']) : '';
        $password = isset($input['password']) ? $input['password'] : '';

        if (empty($name) || empty($email) || empty($password)) {
            sendResponse(false, null, 'Required fields missing.');
        }

        $stmt = $db->prepare("SELECT id FROM users WHERE LOWER(email) = LOWER(?)");
        $stmt->execute([$email]);
        if ($stmt->fetch()) {
            sendResponse(false, null, 'A user with this email already exists.');
        }

        $hashedPassword = password_hash($password, PASSWORD_BCRYPT);
        $insert = $db->prepare("INSERT INTO users (name, email, mobile, residence, password, role) VALUES (?, ?, ?, ?, ?, 'patient')");
        $insert->execute([$name, strtolower($email), $mobile, $residence, $hashedPassword,]);

        $newUserId = $db->lastInsertId();
        $user = [
            'id' => $newUserId,
            'name' => $name,
            'email' => strtolower($email),
            'mobile' => $mobile,
            'residence' => $residence,
            'role' => 'patient'
        ];

        $_SESSION['user'] = $user;
        sendResponse(true, $user);
        break;

    case 'logout':
        session_destroy();
        sendResponse(true, 'Logged out successfully.');
        break;

    case 'get_state':
        // Retrieve rules
        $rulesStmt = $db->query("SELECT * FROM rules LIMIT 1");
        $rules = $rulesStmt->fetch();
        if ($rules) {
            $rules['leadTimes'] = array_map('intval', explode(',', $rules['lead_times']));
            $rules['remindersCount'] = (int)$rules['reminders_count'];
            unset($rules['lead_times'], $rules['reminders_count']);
        } else {
            $rules = ['remindersCount' => 2, 'leadTimes' => [24, 2]];
        }

        // Retrieve templates
        $tempStmt = $db->query("SELECT * FROM templates");
        $templates = [];
        while ($row = $tempStmt->fetch()) {
            $templates[$row['type']] = [
                'subject' => $row['subject'],
                'body' => $row['body']
            ];
        }

        // Retrieve appointments
        $aptStmt = $db->query("SELECT * FROM appointments ORDER BY time ASC");
        $appointments = [];
        while ($row = $aptStmt->fetch()) {
            $appointments[] = [
                'id' => $row['id'],
                'patientName' => $row['patient_name'],
                'patientEmail' => $row['patient_email'],
                'patientMobile' => $row['patient_mobile'],
                'patientResidence' => $row['patient_residence'],
                'time' => $row['time'],
                'status' => $row['status'],
                'token' => $row['token'],
                'tokenExpiry' => $row['token_expiry'],
                'remindersSent' => (int)$row['reminders_sent'],
                'responseTimeHours' => $row['response_time_hours'] !== null ? (float)$row['response_time_hours'] : null,
                'cancelReason' => $row['cancel_reason'] ?: '',
                'createdTime' => $row['created_time']
            ];
        }

        // Retrieve emails
        $emailStmt = $db->query("SELECT * FROM emails ORDER BY sent_time DESC");
        $emails = [];
        while ($row = $emailStmt->fetch()) {
            $emails[] = [
                'id' => $row['id'],
                'to' => $row['to_email'],
                'toName' => $row['to_name'],
                'subject' => $row['subject'],
                'body' => $row['body'],
                'sentTime' => $row['sent_time'],
                'unread' => (bool)$row['unread'],
                'confirmLink' => $row['confirm_link'],
                'cancelLink' => $row['cancel_link'],
                'rescheduleLink' => $row['reschedule_link'],
                'aptId' => $row['apt_id']
            ];
        }

        // Retrieve users for simulated inbox switching
        $userStmt = $db->query("SELECT id, name, email, mobile, residence, role FROM users");
        $users = [];
        while ($row = $userStmt->fetch()) {
            $users[] = $row;
        }

        sendResponse(true, [
            'rules' => $rules,
            'templates' => $templates,
            'appointments' => $appointments,
            'emails' => $emails,
            'users' => $users,
            'currentUser' => isset($_SESSION['user']) ? $_SESSION['user'] : null
        ]);
        break;

    case 'create_appointment':
        $input = json_decode(file_get_contents('php://input'), true);
        $patientName = isset($input['patientName']) ? trim($input['patientName']) : '';
        $patientEmail = isset($input['patientEmail']) ? strtolower(trim($input['patientEmail'])) : '';
        $patientMobile = isset($input['patientMobile']) ? trim($input['patientMobile']) : '';
        $patientResidence = isset($input['patientResidence']) ? trim($input['patientResidence']) : '';
        $dateTimeStr = isset($input['time']) ? $input['time'] : '';

        if (empty($patientName) || empty($patientEmail) || empty($dateTimeStr)) {
            sendResponse(false, null, 'Required fields missing.');
        }

        $id = 'apt-' . substr(md5(uniqid(rand(), true)), 0, 9);
        $token = 'tok-' . substr(md5(uniqid(rand(), true)), 0, 9);
        
        $isoTime = date('Y-m-d H:i:s', strtotime($dateTimeStr));
        $createdTime = date('Y-m-d H:i:s');

        $stmt = $db->prepare("INSERT INTO appointments (id, patient_name, patient_email, patient_mobile, patient_residence, time, status, token, token_expiry, reminders_sent, response_time_hours, cancel_reason, created_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, '', ?)");
        $stmt->execute([
            $id, $patientName, $patientEmail, $patientMobile, $patientResidence,
            $isoTime, 'Pending', $token, $isoTime, $createdTime
        ]);

        // Automatically trigger confirmation email
        $aptObj = [
            'id' => $id,
            'patientName' => $patientName,
            'patientEmail' => $patientEmail,
            'patientMobile' => $patientMobile,
            'time' => $isoTime,
            'token' => $token
        ];
        simulatedSendEmail($db, $aptObj, 'booking_confirmation');

        sendResponse(true, $id);
        break;

    case 'update_appointment_status':
        $input = json_decode(file_get_contents('php://input'), true);
        $aptId = isset($input['aptId']) ? $input['aptId'] : '';
        $status = isset($input['status']) ? $input['status'] : '';
        $cancelReason = isset($input['cancelReason']) ? trim($input['cancelReason']) : '';

        if (empty($aptId) || empty($status)) {
            sendResponse(false, null, 'Required fields missing.');
        }

        // Fetch current appointment
        $stmt = $db->prepare("SELECT * FROM appointments WHERE id = ?");
        $stmt->execute([$aptId]);
        $apt = $stmt->fetch();

        if (!$apt) {
            sendResponse(false, null, 'Appointment not found.');
        }

        $prevStatus = $apt['status'];
        $responseTimeHours = $apt['response_time_hours'];

        if ($prevStatus === 'Pending' && $status !== 'Pending' && $responseTimeHours === null) {
            $start = strtotime($apt['created_time']);
            $diffSeconds = time() - $start;
            $responseTimeHours = round(($diffSeconds / 3600) * 10) / 10;
            if ($responseTimeHours < 0.1) $responseTimeHours = 0.1;
        }

        $update = $db->prepare("UPDATE appointments SET status = ?, cancel_reason = ?, response_time_hours = ? WHERE id = ?");
        $update->execute([$status, $status === 'Cancelled' ? $cancelReason : '', $responseTimeHours, $aptId]);

        sendResponse(true, 'Appointment status updated.');
        break;

    case 'save_rules':
        $input = json_decode(file_get_contents('php://input'), true);
        $remindersCount = isset($input['remindersCount']) ? (int)$input['remindersCount'] : 2;
        $leadTimes = isset($input['leadTimes']) ? $input['leadTimes'] : [24, 2];

        $leadTimesStr = implode(',', $leadTimes);

        // rules table has only 1 row
        $db->query("DELETE FROM rules");
        $stmt = $db->prepare("INSERT INTO rules (reminders_count, lead_times) VALUES (?, ?)");
        $stmt->execute([$remindersCount, $leadTimesStr]);

        sendResponse(true, 'Rules saved.');
        break;

    case 'save_templates':
        $input = json_decode(file_get_contents('php://input'), true);
        $templates = isset($input['templates']) ? $input['templates'] : [];

        foreach ($templates as $type => $data) {
            $stmt = $db->prepare("INSERT INTO templates (type, subject, body) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE subject = ?, body = ?");
            $stmt->execute([$type, $data['subject'], $data['body'], $data['subject'], $data['body']]);
        }

        sendResponse(true, 'Templates saved.');
        break;

    case 'send_reminders':
        $count = sendAllReminders($db);
        sendResponse(true, ['count' => $count]);
        break;

    case 'mark_email_read':
        $emailId = isset($_GET['emailId']) ? $_GET['emailId'] : '';
        if ($emailId) {
            $stmt = $db->prepare("UPDATE emails SET unread = 0 WHERE id = ?");
            $stmt->execute([$emailId]);
        }
        sendResponse(true, 'Email marked read.');
        break;

    default:
        sendResponse(false, null, 'Action not recognized.');
}

// Function to handle database initialization & seeding
function initializeDatabase($db) {
    // Read and run schema.sql
    $schemaFile = __DIR__ . '/schema.sql';
    if (!file_exists($schemaFile)) {
        throw new Exception("schema.sql not found at " . $schemaFile);
    }
    $sql = file_get_contents($schemaFile);
    
    // Split queries by semicolon to execute one by one
    $queries = array_filter(array_map('trim', explode(';', $sql)));
    foreach ($queries as $query) {
        if (!empty($query)) {
            $db->exec($query);
        }
    }

    // Clear old data to do a fresh seed
    $db->exec("TRUNCATE TABLE users");
    $db->exec("TRUNCATE TABLE appointments");
    $db->exec("TRUNCATE TABLE rules");
    $db->exec("TRUNCATE TABLE templates");
    $db->exec("TRUNCATE TABLE emails");

    // Seed Rules
    $db->exec("INSERT INTO rules (reminders_count, lead_times) VALUES (2, '24,2')");

    // Seed Templates
    $templates = [
        'reminder1' => [
            'subject' => 'Reminder: Your appointment at NoShow Clinic is in 24 hours',
            'body' => "Hi {patient_name},\n\nThis is a friendly reminder that you have an appointment scheduled for {appointment_time}.\n\nPlease confirm your attendance by clicking below:\n[CONFIRM_LINK]\n\nIf you need to cancel, please click below:\n[CANCEL_LINK]\n\nBest regards,\nNoShow Clinic Team"
        ],
        'reminder2' => [
            'subject' => 'Urgent Reminder: Your appointment is in 2 hours',
            'body' => "Hi {patient_name},\n\nYour appointment is coming up in 2 hours at {appointment_time}.\n\nPlease let us know if you are coming:\n[CONFIRM_LINK]\n\nIf you cannot make it, please cancel immediately to allow other patients to book:\n[CANCEL_LINK]\n\nBest regards,\nNoShow Clinic Team"
        ]
    ];
    $stmt = $db->prepare("INSERT INTO templates (type, subject, body) VALUES (?, ?, ?)");
    foreach ($templates as $type => $t) {
        $stmt->execute([$type, $t['subject'], $t['body']]);
    }

    // Seed Users
    $users = [
        [
            'email' => 'patient1@demo.com',
            'password' => password_hash('password123', PASSWORD_BCRYPT),
            'name' => 'Eleanor Vance',
            'mobile' => '+256 701 234567',
            'residence' => 'Plot 12, Kampala Road, Kampala',
            'role' => 'patient'
        ],
        [
            'email' => 'patient2@demo.com',
            'password' => password_hash('password123', PASSWORD_BCRYPT),
            'name' => 'Arthur Pendelton',
            'mobile' => '+256 772 345678',
            'residence' => 'Plot 45, Lugard Avenue, Entebbe',
            'role' => 'patient'
        ],
        [
            'email' => 'patient3@demo.com',
            'password' => password_hash('password123', PASSWORD_BCRYPT),
            'name' => 'Clara Oswald',
            'mobile' => '+256 752 456789',
            'residence' => 'Plot 3, Main Street, Jinja',
            'role' => 'patient'
        ],
        [
            'email' => 'patient4@demo.com',
            'password' => password_hash('password123', PASSWORD_BCRYPT),
            'name' => 'Marcus Aurelius',
            'mobile' => '+256 782 567890',
            'residence' => 'Plot 8, Gulu Highway, Gulu',
            'role' => 'patient'
        ],
        [
            'email' => 'admin@clinic.com',
            'password' => password_hash('admin123', PASSWORD_BCRYPT),
            'name' => 'Dr. Sarah Jenkins',
            'mobile' => '+256 700 999000',
            'residence' => 'Kampala Medical Chambers',
            'role' => 'admin'
        ]
    ];
    $stmt = $db->prepare("INSERT INTO users (email, password, name, mobile, residence, role) VALUES (?, ?, ?, ?, ?, ?)");
    foreach ($users as $u) {
        $stmt->execute([$u['email'], $u['password'], $u['name'], $u['mobile'], $u['residence'], $u['role']]);
    }

    // Seed Appointments with relative dynamic dates
    $now = new DateTime();
    
    // A function to adjust hours relative to now and output database format
    $relDate = function($hours) use ($now) {
        $d = clone $now;
        if ($hours >= 0) {
            $d->modify("+$hours hours");
        } else {
            $abs = abs($hours);
            $d->modify("-$abs hours");
        }
        return $d->format('Y-m-d H:i:s');
    };

    $appointments = [
        [
            'id' => 'apt-1',
            'patient_name' => 'Eleanor Vance',
            'patient_email' => 'patient1@demo.com',
            'patient_mobile' => '+256 701 234567',
            'patient_residence' => 'Plot 12, Kampala Road, Kampala',
            'time' => $relDate(1), // 1 hour in future
            'status' => 'Pending',
            'token' => 'tok-eleanor-1',
            'token_expiry' => $relDate(1),
            'reminders_sent' => 1,
            'response_time_hours' => null,
            'cancel_reason' => '',
            'created_time' => $relDate(-20)
        ],
        [
            'id' => 'apt-2',
            'patient_name' => 'Arthur Pendelton',
            'patient_email' => 'patient2@demo.com',
            'patient_mobile' => '+256 772 345678',
            'patient_residence' => 'Plot 45, Lugard Avenue, Entebbe',
            'time' => $relDate(23), // 23 hours in future
            'status' => 'Pending',
            'token' => 'tok-arthur-2',
            'token_expiry' => $relDate(23),
            'reminders_sent' => 1,
            'response_time_hours' => null,
            'cancel_reason' => '',
            'created_time' => $relDate(-30)
        ],
        [
            'id' => 'apt-3',
            'patient_name' => 'Clara Oswald',
            'patient_email' => 'patient3@demo.com',
            'patient_mobile' => '+256 752 456789',
            'patient_residence' => 'Plot 3, Main Street, Jinja',
            'time' => $relDate(5), // 5 hours in future
            'status' => 'Confirmed',
            'token' => 'tok-clara-3',
            'token_expiry' => $relDate(5),
            'reminders_sent' => 2,
            'response_time_hours' => 1.5,
            'cancel_reason' => '',
            'created_time' => $relDate(-24)
        ],
        [
            'id' => 'apt-4',
            'patient_name' => 'Marcus Aurelius',
            'patient_email' => 'patient4@demo.com',
            'patient_mobile' => '+256 782 567890',
            'patient_residence' => 'Plot 8, Gulu Highway, Gulu',
            'time' => $relDate(-2), // 2 hours ago
            'status' => 'Cancelled',
            'token' => 'tok-marcus-4',
            'token_expiry' => $relDate(-2),
            'reminders_sent' => 1,
            'response_time_hours' => 0.5,
            'cancel_reason' => 'Scheduling conflict',
            'created_time' => $relDate(-48)
        ],
        [
            'id' => 'apt-5',
            'patient_name' => 'Bruce Wayne',
            'patient_email' => 'bruce@waynecorp.com',
            'patient_mobile' => '+256 700 001939',
            'patient_residence' => 'Wayne Manor, Gotham',
            'time' => $relDate(48), // 2 days from now
            'status' => 'Confirmed',
            'token' => 'tok-bruce-5',
            'token_expiry' => $relDate(48),
            'reminders_sent' => 0,
            'response_time_hours' => 12.0,
            'cancel_reason' => '',
            'created_time' => $relDate(-12)
        ],
        [
            'id' => 'apt-6',
            'patient_name' => 'Diana Prince',
            'patient_email' => 'diana@themyscira.gov',
            'patient_mobile' => '+256 700 001941',
            'patient_residence' => 'Gateway City',
            'time' => $relDate(72), // 3 days from now
            'status' => 'Pending',
            'token' => 'tok-diana-6',
            'token_expiry' => $relDate(72),
            'reminders_sent' => 0,
            'response_time_hours' => null,
            'cancel_reason' => '',
            'created_time' => $relDate(-6)
        ]
    ];

    $stmt = $db->prepare("INSERT INTO appointments (id, patient_name, patient_email, patient_mobile, patient_residence, time, status, token, token_expiry, reminders_sent, response_time_hours, cancel_reason, created_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
    foreach ($appointments as $apt) {
        $stmt->execute([
            $apt['id'], $apt['patient_name'], $apt['patient_email'], $apt['patient_mobile'], $apt['patient_residence'],
            $apt['time'], $apt['status'], $apt['token'], $apt['token_expiry'], $apt['reminders_sent'],
            $apt['response_time_hours'], $apt['cancel_reason'], $apt['created_time']
        ]);
    }

    sendResponse(true, 'Database successfully initialized and seeded.');
}

// Helper: Simulated email generator
function simulatedSendEmail($db, $apt, $type = 'reminder1') {
    // Get host URL dynamically
    $protocol = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off' || $_SERVER['SERVER_PORT'] == 443) ? "https://" : "http://";
    $host = $_SERVER['HTTP_HOST'];
    $path = dirname($_SERVER['PHP_SELF']);
    // Clean directory path formatting
    if ($path === '/' || $path === '\\') {
        $path = '';
    }
    $actionBase = $protocol . $host . $path . '/index.html';

    $confirmLink = "{$actionBase}?action=confirm&token={$apt['token']}";
    $cancelLink = "{$actionBase}?action=cancel&token={$apt['token']}";
    $rescheduleLink = "{$actionBase}?action=reschedule&email=" . urlencode($apt['patientEmail']);

    $subject = "";
    $templateBody = "";

    if ($type === 'booking_confirmation') {
        $subject = "Appointment Booked: Confirmation and Details";
        $templateBody = "Hi {patient_name},\n\nYour appointment at NoShow Clinic has been successfully booked for {appointment_time}.\n\nYou can manage your appointment details at any time:\n[CONFIRM_LINK] to confirm your arrival.\n[CANCEL_LINK] to cancel if you cannot attend.\n\nThank you!\nNoShow Clinic Team";
    } else {
        $stmt = $db->prepare("SELECT * FROM templates WHERE type = ?");
        $stmt->execute([$type]);
        $tmpl = $stmt->fetch();
        if ($tmpl) {
            $subject = $tmpl['subject'];
            $templateBody = $tmpl['body'];
        } else {
            // Fallbacks
            if ($type === 'reminder2') {
                $subject = "Urgent Reminder: Your appointment is in 2 hours";
                $templateBody = "Hi {patient_name},\n\nYour appointment is coming up in 2 hours at {appointment_time}.\n\nPlease let us know if you are coming:\n[CONFIRM_LINK]\n\nIf you cannot make it, please cancel immediately to allow other patients to book:\n[CANCEL_LINK]\n\nBest regards,\nNoShow Clinic Team";
            } else {
                $subject = "Reminder: Your appointment at NoShow Clinic is in 24 hours";
                $templateBody = "Hi {patient_name},\n\nThis is a friendly reminder that you have an appointment scheduled for {appointment_time}.\n\nPlease confirm your attendance by clicking below:\n[CONFIRM_LINK]\n\nIf you need to cancel, please click below:\n[CANCEL_LINK]\n\nBest regards,\nNoShow Clinic Team";
            }
        }
    }

    $formattedTime = date('m/d/Y, h:i:s A', strtotime($apt['time']));
    $body = str_replace(
        ['{patient_name}', '{appointment_time}', '[CONFIRM_LINK]', '[CANCEL_LINK]', '[RESCHEDULE_LINK]'],
        [$apt['patientName'], $formattedTime, $confirmLink, $cancelLink, $rescheduleLink],
        $templateBody
    );

    $emailId = 'eml-' . substr(md5(uniqid(rand(), true)), 0, 9);
    $sentTime = date('Y-m-d H:i:s');

    $stmt = $db->prepare("INSERT INTO emails (id, to_email, to_name, subject, body, sent_time, unread, confirm_link, cancel_link, reschedule_link, apt_id) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)");
    $stmt->execute([
        $emailId, $apt['patientEmail'], $apt['patientName'], $subject, $body, $sentTime,
        $confirmLink, $cancelLink, $rescheduleLink, $apt['id']
    ]);

    if ($type !== 'booking_confirmation') {
        $update = $db->prepare("UPDATE appointments SET reminders_sent = reminders_sent + 1 WHERE id = ?");
        $update->execute([$apt['id']]);
    }
}

// Function to handle automated/batch reminders sending
function sendAllReminders($db) {
    $count = 0;
    
    // Get reminder rules
    $rulesStmt = $db->query("SELECT * FROM rules LIMIT 1");
    $rules = $rulesStmt->fetch();
    if ($rules) {
        $leadTimes = array_map('intval', explode(',', $rules['lead_times']));
    } else {
        $leadTimes = [24, 2];
    }

    // Get all pending appointments
    $stmt = $db->query("SELECT * FROM appointments WHERE status = 'Pending'");
    $appointments = $stmt->fetchAll();

    $now = time();

    foreach ($appointments as $apt) {
        $aptTime = strtotime($apt['time']);
        $diffHours = ($aptTime - $now) / 3600;
        
        $aptObj = [
            'id' => $apt['id'],
            'patientName' => $apt['patient_name'],
            'patientEmail' => $apt['patient_email'],
            'time' => $apt['time']
        ];

        if (in_array(24, $leadTimes) && $diffHours > 0 && $diffHours <= 24 && $apt['reminders_sent'] < 1) {
            simulatedSendEmail($db, $aptObj, 'reminder1');
            $count++;
        } else if (in_array(2, $leadTimes) && $diffHours > 0 && $diffHours <= 2 && $apt['reminders_sent'] < 2) {
            simulatedSendEmail($db, $aptObj, 'reminder2');
            $count++;
        } else if ($apt['reminders_sent'] === 0) {
            // Fallback general reminder if never sent
            simulatedSendEmail($db, $aptObj, 'reminder1');
            $count++;
        }
    }

    return $count;
}
?>
