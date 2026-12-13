<?php
/*
 * Brass Booth — model proxy (server-side model shim).
 *
 * Lives in the booth web folder (redwhiteblue/booth/booth-proxy.php).
 * The browser POSTs a chat request HERE; this script forwards it to the
 * home Jetson through the guarded Tailscale Funnel tunnel, adding the
 * shared X-Site-Key header server-side. Browsers must NEVER call the
 * tunnel URL directly — the key is not shipped to the client.
 *
 * Config: data/model-config.php in THIS folder's data/ directory,
 * web-blocked by data/.htaccess (deny all). It returns an array:
 *   <?php return array(
 *       'url'   => 'https://<jetson-funnel-host>',
 *       'key'   => '<shared site key>',
 *       'model' => 'gemma-4-e2b-q4_k_s.gguf',
 *   );
 *
 * Contract (see TUNNEL-INTEGRATION.md):
 *   Request:  POST JSON {"messages":[{"role":"user","content":"..."}],
 *                        "max_tokens":700, "temperature":0.7}
 *             ("model" optional — the configured model is used if absent)
 *   Response: the model's OpenAI-compatible chat-completion JSON,
 *             passed through unchanged (same HTTP status).
 *   On any failure (unconfigured, tunnel down, model error):
 *             HTTP 502 {"error":"model_unavailable"} so the front end
 *             can serve its honest model-asleep fallback.
 */

define('BOOTH_DATA', __DIR__ . '/data');

function booth_proxy_fail($status, $msg) {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(array('error' => $msg));
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    booth_proxy_fail(405, 'method_not_allowed');
}

$cfgFile = BOOTH_DATA . '/model-config.php';
$cfg = is_file($cfgFile) ? include $cfgFile : null;
if (!is_array($cfg) || empty($cfg['url']) || empty($cfg['key'])) {
    booth_proxy_fail(502, 'model_unavailable');
}

$raw = file_get_contents('php://input');
if ($raw === false || $raw === '' || strlen($raw) > 200000) {
    booth_proxy_fail(400, 'bad_request');
}
$payload = json_decode($raw, true);
if (!is_array($payload) || empty($payload['messages']) || !is_array($payload['messages'])) {
    booth_proxy_fail(400, 'bad_request');
}
if (empty($payload['model'])) {
    $payload['model'] = isset($cfg['model']) && $cfg['model'] !== ''
        ? $cfg['model'] : 'gemma-4-e2b-q4_k_s.gguf';
}
if (!isset($payload['max_tokens'])) $payload['max_tokens'] = 700;
if (!isset($payload['temperature'])) $payload['temperature'] = 0.7;

$url = rtrim($cfg['url'], '/') . '/v1/chat/completions';
$headers = array('X-Site-Key: ' . $cfg['key'], 'Content-Type: application/json');
$body = json_encode($payload);

@set_time_limit(260);
$rawResp = false;
$code = 0;
if (function_exists('curl_init')) {
    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
    curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
    curl_setopt($ch, CURLOPT_TIMEOUT, 200);
    curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 10);
    $rawResp = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
} else {
    $opts = array('http' => array(
        'method' => 'POST',
        'header' => implode("\r\n", $headers),
        'content' => $body,
        'timeout' => 200,
        'ignore_errors' => true,
    ));
    $rawResp = @file_get_contents($url, false, stream_context_create($opts));
    if (isset($http_response_header[0]) &&
        preg_match('/\s(\d{3})\s/', $http_response_header[0], $m)) {
        $code = (int)$m[1];
    }
}
if ($rawResp === false || $code < 200 || $code >= 300) {
    booth_proxy_fail(502, 'model_unavailable');
}
http_response_code($code);
header('Content-Type: application/json; charset=utf-8');
echo $rawResp;
