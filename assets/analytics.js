/* Website analytics; the project token is injected at deployment. */
(function () {
  var config = window.SITE_POSTHOG_CONFIG;
  if (!config || !config.token || !config.host) {
    if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
      console.warn('PostHog configuration is missing; website analytics are disabled.');
    }
    return;
  }
  var isPacePal = document.body.hasAttribute('data-pacepal-analytics');
  var script = document.createElement('script');
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = config.host.replace('.i.posthog.com', '-assets.i.posthog.com') + '/static/array.js';
  script.onload = function () {
    if (!window.posthog) return;
    var options = {
      api_host: config.host,
      defaults: '2026-08-30',
      capture_pageview: true,
      disable_session_recording: true,
      disable_surveys: true,
      before_send: function (event) {
        if (event && event.properties) {
          event.properties.site = 'paceandstaystrong';
          if (new URLSearchParams(location.search).get('utm_source') === 'codex_test') {
            event.properties.traffic_type = 'test';
          }
        }
        return event;
      }
    };
    if (isPacePal) {
      options.autocapture = false;
      options.person_profiles = 'never';
    }
    window.posthog.init(config.token, options);
    if (!isPacePal) return;

    document.addEventListener('click', function (event) {
      var link = event.target.closest('a[data-pacepal-link]');
      if (!link || event.defaultPrevented) return;
      window.posthog.capture('pacepal_setup_link_clicked', {
        destination: link.dataset.pacepalLink
      }, { transport: 'sendBeacon', send_instantly: true });
    });
    document.addEventListener('pacepal:message-copied', function (event) {
      window.posthog.capture('pacepal_setup_message_copied', {
        setup_mode: event.detail
      });
    });
  };
  document.head.appendChild(script);
}());
