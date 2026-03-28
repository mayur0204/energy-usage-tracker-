// frontend/app.js – cleaned, uses dynamic API_BASE, no graphs
(function () {
  'use strict';

  // --------- API BASE URL HANDLING ----------
  // If you want to hardcode a URL, add this in index.html BEFORE app.js:
  // <script>window.API_BASE_URL = "https://your-domain.com/api";</script>
  //
  // Otherwise:
  // - If opened via http/https: use same origin + /api
  // - If opened via file:// (double-click): fall back to http://localhost:4000/api
  var origin = window.location.origin || '';
  var base;
  if (window.API_BASE_URL) {
    base = window.API_BASE_URL; // manual override
  } else if (origin.indexOf('http') === 0) {
    base = origin.replace(/\/$/, '') + '/api';
  } else {
    // file:// or unknown -> fallback to local backend
    base = 'http://localhost:4000/api';
  }
  var API_BASE = base;

  var COST_PER_KWH = 10; // adjust if needed

  // ---------- Helper functions ----------
  function escapeHtml(s) {
    if (s === null || s === undefined) return '';
    return String(s).replace(/[&<>"']/g, function (m) {
      var map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      };
      return map[m] || m;
    });
  }

  function formatNumber(n, digits) {
    if (digits === undefined) digits = 2;
    var num = Number(n);
    if (isNaN(num)) num = 0;
    return num.toFixed(digits);
  }

  function safeJson(res) {
    return res.json().catch(function () {
      return null;
    });
  }

  // ---------- Main ----------
  document.addEventListener('DOMContentLoaded', function () {
    // Login elements
    var loginBtn = document.getElementById('loginBtn');
    var householdInput = document.getElementById('householdId');
    var passwordInput = document.getElementById('password');
    var loginMsg = document.getElementById('loginMsg');
    var authBox = document.getElementById('authBox');

    // Dashboard elements
    var controls = document.getElementById('controls');
    var tableWrap = document.getElementById('tableWrap');
    var applyBtn = document.getElementById('applyBtn');
    var categoryFilter = document.getElementById('categoryFilter');
    var fromInput = document.getElementById('from');
    var toInput = document.getElementById('to');
    var applianceBody = document.getElementById('applianceBody');
    var alertsEl = document.getElementById('alerts');
    var alertsText = document.getElementById('alertsText');

    if (!loginBtn || !householdInput || !passwordInput || !applianceBody) {
      console.error('One or more required DOM elements are missing. Check index.html IDs.');
      return;
    }

    var jwtToken = null;
    var currentHousehold = null;

    // ---------- UI helpers ----------
    function showLoginMessage(msg, isError) {
      if (isError === undefined) isError = true;
      if (!loginMsg) return;
      loginMsg.textContent = msg;
      loginMsg.style.color = isError ? '#b03a2e' : '#2b7a2b';
    }

    function showAlerts(text) {
      if (!alertsEl || !alertsText) return;
      alertsText.textContent = text;
      alertsEl.style.display = 'block';
    }

    function hideAlerts() {
      if (!alertsEl || !alertsText) return;
      alertsText.textContent = '';
      alertsEl.style.display = 'none';
    }

    function showUIAfterLogin() {
      if (authBox) authBox.classList.add('hidden');
      if (controls) controls.classList.remove('hidden');
      if (tableWrap) tableWrap.classList.remove('hidden');
    }

    // ---------- Render table ----------
    function renderTable(devices) {
      applianceBody.innerHTML = '';
      hideAlerts();

      if (!devices || !devices.length) {
        applianceBody.innerHTML =
          '<tr><td colspan="4" style="text-align:center;padding:18px;color:#666;">No data available</td></tr>';
        return;
      }

      devices.forEach(function (d) {
        var kwh = Number(d.estimated_kWh) || 0;
        var cost = kwh * COST_PER_KWH;

        var tr = document.createElement('tr');
        tr.innerHTML =
          '<td>' + escapeHtml(d.name || d.deviceId) + '</td>' +
          '<td>' + escapeHtml(d.category || 'general') + '</td>' +
          '<td style="text-align:center;">' + formatNumber(kwh, 2) + '</td>' +
          '<td style="text-align:center;">' + formatNumber(cost, 2) + '</td>';
        applianceBody.appendChild(tr);
      });

      // Alert if any device > 5 kWh
      var high = devices.find(function (d) {
        return (Number(d.estimated_kWh) || 0) > 5;
      });
      if (high) {
        showAlerts(
          escapeHtml(high.name) +
          ' is consuming high energy (' +
          formatNumber(high.estimated_kWh, 2) +
          ' kWh)'
        );
      }
    }

    // ---------- Fetch summary from backend ----------
    function fetchSummary() {
      if (!jwtToken || !currentHousehold) {
        showLoginMessage('Not logged in, cannot load data.', true);
        renderTable([]);
        return;
      }

      var params = [];
      if (fromInput && fromInput.value) params.push('from=' + encodeURIComponent(fromInput.value));
      if (toInput && toInput.value) params.push('to=' + encodeURIComponent(toInput.value));
      var qs = params.length ? '?' + params.join('&') : '';

      var url = API_BASE + '/devices/household/' + encodeURIComponent(currentHousehold) + '/summary' + qs;

      fetch(url, {
        headers: { 'Authorization': 'Bearer ' + jwtToken }
      })
        .then(function (res) {
          if (!res.ok) {
            showLoginMessage('Failed to load data from server', true);
            renderTable([]);
            return null;
          }
          return safeJson(res);
        })
        .then(function (data) {
          if (!data) return;
          var devices = Array.isArray(data.devices) ? data.devices : [];
          renderTable(devices);

          // Category filter (client side)
          if (categoryFilter && categoryFilter.value && categoryFilter.value !== 'All') {
            var selected = categoryFilter.value;
            Array.prototype.forEach.call(applianceBody.querySelectorAll('tr'), function (row) {
              var catCell = row.children[1];
              var catText = catCell ? catCell.textContent.trim() : '';
              row.style.display = (catText === selected) ? '' : 'none';
            });
          }
        })
        .catch(function (err) {
          console.error('Error fetching summary', err);
          showLoginMessage('Error contacting server', true);
          renderTable([]);
        });
    }

    // ---------- Login handler ----------
    loginBtn.addEventListener('click', function () {
      var householdId = householdInput.value.trim();
      var password = passwordInput.value;

      if (!householdId || !password) {
        showLoginMessage('Please enter householdId and password', true);
        return;
      }

      showLoginMessage('Logging in...', false);

      fetch(API_BASE + '/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ householdId: householdId, password: password })
      })
        .then(function (res) {
          if (!res.ok) {
            return safeJson(res).then(function (data) {
              var msg = data && data.message ? data.message : 'Invalid credentials';
              showLoginMessage(msg, true);
              throw new Error('Login failed');
            });
          }
          return safeJson(res);
        })
        .then(function (data) {
          if (!data || !data.token) {
            showLoginMessage('Invalid server response', true);
            return;
          }

          jwtToken = data.token;
          currentHousehold = data.householdId || householdId;

          showLoginMessage('Login successful', false);
          showUIAfterLogin();
          fetchSummary();
        })
        .catch(function (err) {
          console.error('Login error', err);
        });
    });

    // ---------- Apply filters ----------
    if (applyBtn) {
      applyBtn.addEventListener('click', function () {
        fetchSummary();
      });
    }

    // Initial UI
    if (controls) controls.classList.add('hidden');
    if (tableWrap) tableWrap.classList.add('hidden');
    hideAlerts();
  });
})();
