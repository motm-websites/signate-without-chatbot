/* TEMPORARY: homepage contact form -> visitor's own email application (mailto:).
   Stands in for contact-form.js + form-validation.js, which post to /api/contact-handler.php.
   Makes no network request. To go back to PHP, see the comment beside the form in index.html. */
(function () {
  'use strict';
  var form = document.querySelector('form[data-form="contact"]');
  if (!form) return;

  var RECIPIENT = 'signate@tataelxsi.co.in';
  var SUBJECT = 'SignaTE Website Enquiry';
  var OPENING = 'Your email application is opening with your enquiry details. Please review and send your email.';
  var FALLBACK = 'If your email application did not open, please email us directly at ' + RECIPIENT + '.';
  var LONG_MESSAGE = ' Long messages may not open automatically; you can copy your message from the form above.';
  var LONG_URL = 2000; // Windows browsers may ignore mailto: links longer than about 2,000 characters
  var WAIT_MS = 2500;

  var btn = form.querySelector('[type="submit"]');
  var btnText = btn.textContent;
  var status = form.querySelector('.form-status');
  var busy = false;

  // Book a Demo, Health Check, Pilot and ROI buttons link to /?msg=...#contact
  try {
    var msg = new URLSearchParams(location.search).get('msg');
    var box = form.elements.message;
    if (msg && !box.value) box.value = msg.slice(0, 2000);
  } catch (e) {}

  function value(name) { return form.elements[name].value.trim(); }

  // Neutral colours, not the green "success" style: nothing has been sent yet
  function show(text) {
    status.textContent = text;
    status.style.cssText = 'display:block;background:var(--canvas);color:var(--text-primary);border:1px solid var(--border-strong)';
  }

  // Extra checks the PHP handler used to make: blank-only text, and email domains without a dot
  function validate() {
    ['name', 'message'].forEach(function (name) {
      form.elements[name].setCustomValidity(form.elements[name].value && !value(name) ? 'Please fill in this field.' : '');
    });
    var email = value('email');
    form.elements.email.setCustomValidity(
      email && !/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email) ? 'Please enter a valid email address.' : '');
    return form.reportValidity();
  }

  // Clear a custom error as soon as the visitor edits the field
  form.addEventListener('input', function (e) {
    if (e.target.setCustomValidity) e.target.setCustomValidity('');
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy) return; // stops double clicks and repeated Enter presses
    status.style.cssText = 'display:none';
    if (!validate()) return;

    var body = [
      'Name: ' + value('name'),
      'Email: ' + value('email'),
      'Phone: ' + value('phone'),
      'Company: ' + value('company'),
      'Message: ' + value('message').replace(/\r?\n/g, '\r\n')
    ].join('\r\n\r\n');
    var url = 'mailto:' + RECIPIENT +
      '?subject=' + encodeURIComponent(SUBJECT) +
      '&body=' + encodeURIComponent(body);

    busy = true;
    btn.disabled = true;
    btn.textContent = 'Opening email...';
    show(OPENING);
    window.location.href = url;

    // A page can't reliably tell whether an email application opened, so always add the
    // fallback. The form keeps its values so the visitor can try again or copy them.
    setTimeout(function () {
      show(OPENING + ' ' + FALLBACK + (url.length > LONG_URL ? LONG_MESSAGE : ''));
      busy = false;
      btn.disabled = false;
      btn.textContent = btnText;
    }, WAIT_MS);
  });
})();
