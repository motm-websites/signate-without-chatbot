<?php
if (!defined('SIGNATE_API')) {
    http_response_code(404);
    exit;
}

return [
    'mail_to'            => 'signate@tataelxsi.co.in',
    'mail_from'          => 'no-reply@signate.io',
    'mail_from_name'     => 'SignaTE Website',
    'mail_envelope_from' => 'no-reply@signate.io',
    'mail_transport'     => 'mail',
];
