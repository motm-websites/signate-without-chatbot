<?php
/**
 * SignaTE form settings.
 *
 * This file is the single source of truth: change a value here, commit it and deploy.
 * On the server, an environment variable (SIGNATE_MAIL_TO, SIGNATE_MAIL_FROM, ...) replaces a value
 * when one is set; use that for testing or private values. README.md explains each setting.
 * An api/config.local.php left over from an earlier version is ignored.
 *
 * This file holds no passwords. It is not a web endpoint: it returns 404 if requested directly.
 */
if (!defined('SIGNATE_API')) { http_response_code(404); exit; }

$signateEnv = function ($name, $default) {
    $value = getenv($name);
    if ($value === false && isset($_SERVER[$name])) { $value = $_SERVER[$name]; }
    return ($value === false || $value === '') ? $default : $value;
};

return [
    // Who receives form submissions.
    'mail_to'            => $signateEnv('SIGNATE_MAIL_TO', 'signate@tataelxsi.co.in'),

    // TEMPORARY TESTING RECIPIENT: when set, also receives every homepage enquiry, alongside mail_to.
    // Empty = off. Turn it on with the SIGNATE_MAIL_TO_TESTING environment variable, not here.
    'mail_to_testing'    => $signateEnv('SIGNATE_MAIL_TO_TESTING', ''),

    // Sender address. MUST be an address on a domain the hosting server is allowed to send for,
    // otherwise most mail servers reject or spam the message. The handlers refuse to send without it.
    'mail_from'          => $signateEnv('SIGNATE_MAIL_FROM', 'no-reply@signate.io'),
    'mail_from_name'     => $signateEnv('SIGNATE_MAIL_FROM_NAME', 'SignaTE Website'),

    // Envelope sender (passed to mail() as -f). SPF is checked against it; keep it equal to mail_from.
    'mail_envelope_from' => $signateEnv('SIGNATE_MAIL_ENVELOPE_FROM', 'no-reply@signate.io'),

    // 'mail' = PHP mail() (default; the hosting provider must support and configure it).
    // 'log' = write the email to mail_log_file instead of sending, for testing only.
    'mail_transport'     => $signateEnv('SIGNATE_MAIL_TRANSPORT', 'mail'),
    'mail_log_file'      => $signateEnv('SIGNATE_MAIL_LOG_FILE', rtrim(sys_get_temp_dir(), '/\\') . '/signate-mail.log'),

    'subject_prefix'     => '[SignaTE Website]',

    // Spam and abuse protection
    'rate_limit_max'     => (int) $signateEnv('SIGNATE_RATE_LIMIT_MAX', 5),        // submissions per IP...
    'rate_limit_window'  => (int) $signateEnv('SIGNATE_RATE_LIMIT_WINDOW', 600),   // ...per this many seconds
    'duplicate_window'   => (int) $signateEnv('SIGNATE_DUPLICATE_WINDOW', 600),    // identical resubmissions ignored
    'min_fill_seconds'   => 2,                                                      // faster than this = bot

    // Writable folder for rate-limit and duplicate markers. Keep it outside the web root.
    'storage_dir'        => $signateEnv('SIGNATE_STORAGE_DIR', rtrim(sys_get_temp_dir(), '/\\') . '/signate-forms'),

    // Behind a reverse proxy / CDN, set to true so the visitor IP comes from X-Forwarded-For.
    'trust_proxy'        => filter_var($signateEnv('SIGNATE_TRUST_PROXY', 'false'), FILTER_VALIDATE_BOOLEAN),

    // Extra origins allowed to post to the handlers (e.g. 'https://www.example.com').
    // Requests from the site's own host are always allowed.
    'allowed_origins'    => array_filter(array_map('trim', explode(',', $signateEnv('SIGNATE_ALLOWED_ORIGINS', '')))),
];
