<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

require_once __DIR__ . '/db.php';

$action = $_GET['action'] ?? null;

function jsonResponse($data, $status = 200) {
    http_response_code($status);
    echo json_encode($data);
    exit;
}

function getRequestBody() {
    $input = file_get_contents('php://input');
    return json_decode($input, true) ?: [];
}

switch ($action) {
    case 'signup':
        $body = getRequestBody();
        if (empty($body['name']) || empty($body['email']) || empty($body['password'])) {
            jsonResponse(['error' => 'Missing required fields'], 400);
        }

        $stmt = $pdo->prepare('SELECT id FROM users WHERE email = ?');
        $stmt->execute([$body['email']]);
        if ($stmt->fetch()) {
            jsonResponse(['error' => 'Email already registered'], 409);
        }

        $passwordHash = password_hash($body['password'], PASSWORD_DEFAULT);
        $role = $body['role'] === 'admin' ? 'admin' : 'patient';
        $stmt = $pdo->prepare('INSERT INTO users (name, email, password, mobile, residence, role) VALUES (?, ?, ?, ?, ?, ?)');
        $stmt->execute([
            $body['name'],
            $body['email'],
            $passwordHash,
            $body['mobile'] ?? null,
            $body['residence'] ?? null,
            $role,
        ]);

        jsonResponse(['success' => true, 'userId' => $pdo->lastInsertId()]);
        break;

    case 'login':
        $body = getRequestBody();
        if (empty($body['email']) || empty($body['password'])) {
            jsonResponse(['error' => 'Missing required fields'], 400);
        }

        $stmt = $pdo->prepare('SELECT id, name, email, password, mobile, residence, role FROM users WHERE email = ?');
        $stmt->execute([$body['email']]);
        $user = $stmt->fetch();
        if (!$user || !password_verify($body['password'], $user['password'])) {
            jsonResponse(['error' => 'Invalid email or password'], 401);
        }

        unset($user['password']);
        jsonResponse(['success' => true, 'user' => $user]);
        break;

    case 'appointments':
        $body = getRequestBody();
        $userId = $body['userId'] ?? null;
        $role = $body['role'] ?? 'patient';

        if ($role === 'admin') {
            $stmt = $pdo->query('SELECT * FROM appointments ORDER BY time DESC');
            $appointments = $stmt->fetchAll();
        } else {
            $stmt = $pdo->prepare('SELECT * FROM appointments WHERE patient_id = ? ORDER BY time DESC');
            $stmt->execute([$userId]);
            $appointments = $stmt->fetchAll();
        }

        jsonResponse(['success' => true, 'appointments' => $appointments]);
        break;

    case 'create_appointment':
        $body = getRequestBody();
        if (empty($body['patientId']) || empty($body['patientName']) || empty($body['patientEmail']) || empty($body['time'])) {
            jsonResponse(['error' => 'Missing required fields'], 400);
        }

        $token = bin2hex(random_bytes(16));
        $tokenExpiry = date('Y-m-d H:i:s', strtotime($body['time']) + 86400);

        $stmt = $pdo->prepare('INSERT INTO appointments (patient_id, patient_name, patient_email, patient_mobile, patient_residence, time, token, token_expiry) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
        $stmt->execute([
            $body['patientId'],
            $body['patientName'],
            $body['patientEmail'],
            $body['patientMobile'] ?? null,
            $body['patientResidence'] ?? null,
            $body['time'],
            $token,
            $tokenExpiry,
        ]);

        jsonResponse(['success' => true, 'appointmentId' => $pdo->lastInsertId(), 'token' => $token]);
        break;

    case 'update_status':
        $body = getRequestBody();
        if (empty($body['appointmentId']) || empty($body['status'])) {
            jsonResponse(['error' => 'Missing required fields'], 400);
        }

        $stmt = $pdo->prepare('UPDATE appointments SET status = ?, cancel_reason = ? WHERE id = ?');
        $stmt->execute([$body['status'], $body['cancelReason'] ?? null, $body['appointmentId']]);
        jsonResponse(['success' => true]);
        break;

    case 'settings':
        $stmt = $pdo->query('SELECT * FROM settings ORDER BY id DESC LIMIT 1');
        $settings = $stmt->fetch();
        jsonResponse(['success' => true, 'settings' => $settings]);
        break;

    default:
        jsonResponse(['error' => 'Invalid action'], 400);
}
