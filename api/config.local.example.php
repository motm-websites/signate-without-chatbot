<?php
/**
 * Example server settings for the SignaTE website forms.
 *
 * 1. Copy this file to api/config.local.php on the web server.
 * 2. Replace the example addresses with your own.
 * 3. Keep config.local.php on the server only. Never publish it or commit it to version control.
 *
 * Anything left out keeps the default from api/config.php. The same settings can be given as
 * environment variables instead (SIGNATE_MAIL_TO, SIGNATE_MAIL_FROM, ...); see README.md.
 * This file holds no passwords: email is sent with PHP's built-in mail(), configured by the host.
 */
if (!defined('SIGNATE_API')) { http_response_code(404); exit; }

return [
    // Who receives every form submission.
    'mail_to'            => 'enquiries@example.com',

    // TEMPORARY TESTING: second address that also receives homepage enquiries. '' turns it off.
    // Left out, the default in api/config.php applies.
    // 'mail_to_testing' => '',

    // Sender address. Must be an address on a domain this server is allowed to send for
    // (check the domain's SPF record), otherwise messages are rejected or marked as spam.
    'mail_from'          => 'no-reply@example.com',
    'mail_from_name'     => 'SignaTE Website',

    // Envelope sender passed to mail() as -f. SPF is checked against this address, so on a server
    // you manage yourself set it to the same address as mail_from. Some hosts don't allow it.
    'mail_envelope_from' => '',

    // Writable folder for rate-limit and duplicate markers, ideally outside the web root.
    // 'storage_dir'     => '/home/account/signate-forms',

    // Set to true only when the site runs behind a proxy or CDN that sets X-Forwarded-For.
    // 'trust_proxy'     => false,
];
