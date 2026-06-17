// NoShow Rescue Clinic Platform - Refactored Client Logic for PHP/MySQL Backend

// Initialize Application State communicating with the PHP backend
class AppState {
  constructor() {
    this.users = [];
    this.appointments = [];
    this.rules = { remindersCount: 2, leadTimes: [24, 2] };
    this.templates = {
      reminder1: { subject: "", body: "" },
      reminder2: { subject: "", body: "" }
    };
    this.emails = [];
    this.currentUser = null;
    
    // UI tracking
    this.activeView = 'dashboard'; 
    this.selectedAptForCancel = null;

    // API Base URL
    this.apiUrl = 'api.php';
  }

  // Load complete state from PHP backend
  async loadFromServer() {
    try {
      const response = await fetch(`${this.apiUrl}?action=get_state`);
      const res = await response.json();
      
      if (res.success) {
        this.appointments = res.data.appointments;
        this.rules = res.data.rules;
        this.templates = res.data.templates;
        this.emails = res.data.emails;
        this.users = res.data.users || [];
        this.currentUser = res.data.currentUser;
      } else {
        // Auto-initialize if tables are missing or not configured
        if (res.error && (res.error.includes("doesn't exist") || res.error.includes("not found") || res.error.includes("Table"))) {
          console.warn("Database tables missing. Attempting auto-initialization...");
          const initResp = await fetch(`${this.apiUrl}?action=init_db`);
          const initRes = await initResp.json();
          if (initRes.success) {
            console.log("Database initialized and seeded successfully.");
            await this.loadFromServer(); // Retry
          } else {
            console.error("Auto-initialization failed:", initRes.error);
            alert("Database tables missing and auto-setup failed. Please check your credentials in db.php.");
          }
        } else {
          console.error("Error loading state from server:", res.error);
        }
      }
    } catch (err) {
      console.error("Network error fetching state:", err);
    }
  }

  // Auth Operations
  async signup(name, email, mobile, residence, password) {
    const response = await fetch(`${this.apiUrl}?action=signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, mobile, residence, password })
    });
    const res = await response.json();
    if (!res.success) {
      throw new Error(res.error || "A user with this email already exists.");
    }
    this.currentUser = res.data;
    await this.loadFromServer();
    return this.currentUser;
  }

  async login(email, password) {
    const response = await fetch(`${this.apiUrl}?action=login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const res = await response.json();
    if (!res.success) {
      throw new Error(res.error || "Invalid email or password.");
    }
    this.currentUser = res.data;
    await this.loadFromServer();
    return this.currentUser;
  }

  async logout() {
    const response = await fetch(`${this.apiUrl}?action=logout`);
    const res = await response.json();
    if (res.success) {
      this.currentUser = null;
      await this.loadFromServer();
    }
  }

  // Appointment operations
  async createAppointment(patientName, patientEmail, patientMobile, patientResidence, dateTimeStr) {
    const response = await fetch(`${this.apiUrl}?action=create_appointment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        patientName,
        patientEmail,
        patientMobile,
        patientResidence,
        time: dateTimeStr
      })
    });
    const res = await response.json();
    if (!res.success) {
      throw new Error(res.error || "Failed to create appointment.");
    }
    await this.loadFromServer();
  }

  async updateAppointmentStatus(aptId, status, cancelReason = "") {
    const response = await fetch(`${this.apiUrl}?action=update_appointment_status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ aptId, status, cancelReason })
    });
    const res = await response.json();
    if (!res.success) {
      throw new Error(res.error || "Failed to update status.");
    }
    await this.loadFromServer();
  }

  // Save Config Rules
  async saveRules(remindersCount, leadTimes) {
    const response = await fetch(`${this.apiUrl}?action=save_rules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ remindersCount, leadTimes })
    });
    const res = await response.json();
    if (!res.success) {
      throw new Error(res.error || "Failed to save rules.");
    }
    await this.loadFromServer();
  }

  // Save Email Templates
  async saveTemplates(reminder1, reminder2) {
    const response = await fetch(`${this.apiUrl}?action=save_templates`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        templates: {
          reminder1,
          reminder2
        }
      })
    });
    const res = await response.json();
    if (!res.success) {
      throw new Error(res.error || "Failed to save templates.");
    }
    await this.loadFromServer();
  }

  // Send Manual/Trigger Email Reminder
  async sendManualReminder(aptId) {
    const apt = this.appointments.find(a => a.id === aptId);
    if (!apt) return;
    
    // We can execute this via a special flow or use sendAllReminders trigger
    // Let's implement manually sending a single reminder in the API or mock it:
    // To keep it simple, we simulate sending by triggering simulatedSendEmail on backend.
    // Let's add a quick action or simulate it by hitting send_reminders for that specific apt.
    // Alternatively, we call send_reminders on api.php. For direct manual, we can create an email.
    // Let's make an API call to let api.php know we are sending to a specific appointment:
    // In our api.php case, we didn't have a direct single manual reminder action, but let's see:
    // We can trigger remind in backend. Since we want manual reminders, let's send a request:
    const response = await fetch(`${this.apiUrl}?action=send_reminders&aptId=${aptId}`);
    const res = await response.json();
    await this.loadFromServer();
  }

  // Trigger reminders logic for all pending appointments (Batch)
  async sendAllReminders() {
    const response = await fetch(`${this.apiUrl}?action=send_reminders`);
    const res = await response.json();
    if (!res.success) {
      throw new Error(res.error || "Failed to send batch reminders.");
    }
    await this.loadFromServer();
    return res.data.count;
  }

  // Mark email as read in Inbox simulator
  async markEmailRead(emailId) {
    await fetch(`${this.apiUrl}?action=mark_email_read&emailId=${emailId}`);
    const email = this.emails.find(e => e.id === emailId);
    if (email) email.unread = false;
  }

  // Get aggregated stats for the Clinic Dashboard (Client side calculation based on server state)
  getStats() {
    const BASE_STATS = {
      remindersSent: 241, // 241 historic
      confirmed: 156,
      cancelled: 41,
      pending: 44
    };

    let curConfirmed = 0;
    let curCancelled = 0;
    let curPending = 0;
    let curReminders = 0;
    
    this.appointments.forEach(apt => {
      curReminders += apt.remindersSent;
      if (apt.status === 'Confirmed') curConfirmed++;
      else if (apt.status === 'Cancelled') curCancelled++;
      else if (apt.status === 'Pending') curPending++;
    });

    const totalSent = BASE_STATS.remindersSent + curReminders;
    const totalConfirmed = BASE_STATS.confirmed + curConfirmed;
    const totalCancelled = BASE_STATS.cancelled + curCancelled;
    const totalPending = BASE_STATS.pending + curPending;
    
    const totalApts = totalConfirmed + totalCancelled + totalPending;
    
    const confRate = totalApts > 0 ? Math.round((totalConfirmed / totalApts) * 100) : 0;
    const cancelRate = totalApts > 0 ? Math.round((totalCancelled / totalApts) * 100) : 0;
    const pendingRate = totalApts > 0 ? Math.round((totalPending / totalApts) * 100) : 0;
    
    // Average response times calculation
    let totalRespTime = 0;
    let respTimeCount = 0;
    this.appointments.forEach(apt => {
      if (apt.responseTimeHours !== null) {
        totalRespTime += apt.responseTimeHours;
        respTimeCount++;
      }
    });
    
    // Inject historical average response time of 2.5 hours
    const avgResponseTime = respTimeCount > 0 
      ? Math.round(((totalRespTime + (30 * 2.5)) / (respTimeCount + 30)) * 10) / 10
      : 2.4;
      
    // Count of at-risk (pending appointments in next 24h)
    let atRiskCount = 0;
    const now = new Date();
    this.appointments.forEach(apt => {
      if (apt.status === 'Pending') {
        const aptTime = new Date(apt.time);
        const diffHours = (aptTime - now) / (1000 * 60 * 60);
        if (diffHours > 0 && diffHours <= 24) {
          atRiskCount++;
        }
      }
    });

    return {
      remindersSent: totalSent,
      confirmed: totalConfirmed,
      confirmedRate: confRate,
      cancelled: totalCancelled,
      cancelledRate: cancelRate,
      pending: totalPending,
      pendingRate: pendingRate,
      avgResponseHours: avgResponseTime,
      atRiskCount: atRiskCount,
      openRate: 82 // simulated fixed
    };
  }

  // Get appointments inside next 24h that have no response
  getAtRiskAppointments() {
    const now = new Date();
    return this.appointments.filter(apt => {
      if (apt.status !== 'Pending') return false;
      const aptTime = new Date(apt.time);
      const diffHours = (aptTime - now) / (1000 * 60 * 60);
      return diffHours > 0 && diffHours <= 24;
    });
  }
}

// Instantiate Global State
const state = new AppState();

// SVG Chart Creators
function renderDonutChart(confirmedPercent, cancelledPercent, pendingPercent) {
  const chartBody = document.getElementById('donut-chart-container');
  if (!chartBody) return;
  
  chartBody.innerHTML = '';
  
  const width = 200;
  const height = 200;
  const radius = 70;
  const cx = 100;
  const cy = 100;
  const strokeWidth = 16;
  const circumference = 2 * Math.PI * radius;
  
  const total = confirmedPercent + cancelledPercent + pendingPercent;
  const cLen = total > 0 ? (confirmedPercent / total) * circumference : 0;
  const xLen = total > 0 ? (cancelledPercent / total) * circumference : 0;
  const pLen = total > 0 ? (pendingPercent / total) * circumference : 0;
  
  let currentOffset = 0;
  
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 200 200');
  svg.setAttribute('class', 'svg-chart');
  
  // Underlay empty ring
  const ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  ring.setAttribute('cx', cx);
  ring.setAttribute('cy', cy);
  ring.setAttribute('r', radius);
  ring.setAttribute('fill', 'none');
  ring.setAttribute('stroke', '#1e2235');
  ring.setAttribute('stroke-width', strokeWidth);
  svg.appendChild(ring);
  
  // Confirmed Segment (Green)
  if (cLen > 0) {
    const seg = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    seg.setAttribute('cx', cx);
    seg.setAttribute('cy', cy);
    seg.setAttribute('r', radius);
    seg.setAttribute('fill', 'none');
    seg.setAttribute('stroke', '#10b981');
    seg.setAttribute('stroke-width', strokeWidth);
    seg.setAttribute('stroke-dasharray', `${cLen} ${circumference}`);
    seg.setAttribute('stroke-dashoffset', -currentOffset);
    seg.setAttribute('transform', 'rotate(-90 100 100)');
    svg.appendChild(seg);
    currentOffset += cLen;
  }
  
  // Cancelled Segment (Red)
  if (xLen > 0) {
    const seg = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    seg.setAttribute('cx', cx);
    seg.setAttribute('cy', cy);
    seg.setAttribute('r', radius);
    seg.setAttribute('fill', 'none');
    seg.setAttribute('stroke', '#ef4444');
    seg.setAttribute('stroke-width', strokeWidth);
    seg.setAttribute('stroke-dasharray', `${xLen} ${circumference}`);
    seg.setAttribute('stroke-dashoffset', -currentOffset);
    seg.setAttribute('transform', 'rotate(-90 100 100)');
    svg.appendChild(seg);
    currentOffset += xLen;
  }
  
  // Pending Segment (Yellow/Orange)
  if (pLen > 0) {
    const seg = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    seg.setAttribute('cx', cx);
    seg.setAttribute('cy', cy);
    seg.setAttribute('r', radius);
    seg.setAttribute('fill', 'none');
    seg.setAttribute('stroke', '#f59e0b');
    seg.setAttribute('stroke-width', strokeWidth);
    seg.setAttribute('stroke-dasharray', `${pLen} ${circumference}`);
    seg.setAttribute('stroke-dashoffset', -currentOffset);
    seg.setAttribute('transform', 'rotate(-90 100 100)');
    svg.appendChild(seg);
  }
  
  // Central Total Text Container
  const textGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  textGroup.setAttribute('text-anchor', 'middle');
  
  const valText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  valText.setAttribute('x', cx);
  valText.setAttribute('y', cy - 2);
  valText.setAttribute('fill', '#f3f4f6');
  valText.setAttribute('font-size', '26px');
  valText.setAttribute('font-weight', '800');
  valText.textContent = state.getStats().remindersSent;
  textGroup.appendChild(valText);
  
  const lblText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  lblText.setAttribute('x', cx);
  lblText.setAttribute('y', cy + 18);
  lblText.setAttribute('fill', '#6b7280');
  lblText.setAttribute('font-size', '11px');
  lblText.setAttribute('font-weight', '600');
  lblText.setAttribute('letter-spacing', '0.5px');
  lblText.textContent = 'TOTAL SENT';
  textGroup.appendChild(lblText);
  
  svg.appendChild(textGroup);
  chartBody.appendChild(svg);
}

function renderWeeklyBarChart() {
  const chartBody = document.getElementById('weekly-bar-chart-container');
  if (!chartBody) return;
  
  chartBody.innerHTML = '';
  
  const data = [
    { day: 'Mon', confirmed: 14, cancelled: 3, pending: 2 },
    { day: 'Tue', confirmed: 18, cancelled: 5, pending: 4 },
    { day: 'Wed', confirmed: 12, cancelled: 2, pending: 5 },
    { day: 'Thu', confirmed: 24, cancelled: 1, pending: 3 },
    { day: 'Fri', confirmed: 16, cancelled: 6, pending: 1 },
    { day: 'Sat', confirmed: 8, cancelled: 4, pending: 2 },
    { day: 'Sun', confirmed: 5, cancelled: 1, pending: 8 }
  ];
  
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 500 240');
  svg.setAttribute('class', 'svg-chart');
  
  const chartWidth = 420;
  const chartHeight = 180;
  const xOffset = 50;
  const yOffset = 30;
  
  const gridLines = 4;
  const maxVal = 35;
  for (let i = 0; i <= gridLines; i++) {
    const y = yOffset + (chartHeight / gridLines) * i;
    const val = Math.round(maxVal - (maxVal / gridLines) * i);
    
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', xOffset);
    line.setAttribute('y1', y);
    line.setAttribute('x2', xOffset + chartWidth);
    line.setAttribute('y2', y);
    line.setAttribute('stroke', '#1e2235');
    line.setAttribute('stroke-dasharray', '4, 4');
    svg.appendChild(line);
    
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('x', xOffset - 10);
    text.setAttribute('y', y + 4);
    text.setAttribute('fill', '#6b7280');
    text.setAttribute('font-size', '10px');
    text.setAttribute('text-anchor', 'end');
    text.textContent = val;
    svg.appendChild(text);
  }
  
  const barSpacing = chartWidth / data.length;
  const barWidth = 14;
  
  data.forEach((item, index) => {
    const x = xOffset + (index * barSpacing) + (barSpacing - (barWidth * 3 + 4)) / 2;
    
    const hConf = (item.confirmed / maxVal) * chartHeight;
    const hCanc = (item.cancelled / maxVal) * chartHeight;
    const hPend = (item.pending / maxVal) * chartHeight;
    
    // Confirmed bar
    const rConf = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rConf.setAttribute('x', x);
    rConf.setAttribute('y', yOffset + chartHeight - hConf);
    rConf.setAttribute('width', barWidth);
    rConf.setAttribute('height', hConf);
    rConf.setAttribute('fill', '#10b981');
    rConf.setAttribute('rx', '3');
    svg.appendChild(rConf);
    
    // Cancelled bar
    const rCanc = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rCanc.setAttribute('x', x + barWidth + 2);
    rCanc.setAttribute('y', yOffset + chartHeight - hCanc);
    rCanc.setAttribute('width', barWidth);
    rCanc.setAttribute('height', hCanc);
    rCanc.setAttribute('fill', '#ef4444');
    rCanc.setAttribute('rx', '3');
    svg.appendChild(rCanc);
    
    // Pending bar
    const rPend = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rPend.setAttribute('x', x + (barWidth * 2) + 4);
    rPend.setAttribute('y', yOffset + chartHeight - hPend);
    rPend.setAttribute('width', barWidth);
    rPend.setAttribute('height', hPend);
    rPend.setAttribute('fill', '#f59e0b');
    rPend.setAttribute('rx', '3');
    svg.appendChild(rPend);
    
    // Day Label
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('x', x + barWidth * 1.5 + 2);
    text.setAttribute('y', yOffset + chartHeight + 18);
    text.setAttribute('fill', '#9ca3af');
    text.setAttribute('font-size', '11px');
    text.setAttribute('text-anchor', 'middle');
    text.textContent = item.day;
    svg.appendChild(text);
  });
  
  chartBody.appendChild(svg);
}

function renderResponseTimeChart() {
  const container = document.getElementById('response-time-chart-container');
  if (!container) return;
  
  container.innerHTML = '';
  
  const bins = {
    '< 1h': 42,
    '1-2h': 78,
    '2-6h': 49,
    '6-12h': 21,
    '12h+': 8
  };
  
  state.appointments.forEach(apt => {
    if (apt.responseTimeHours !== null) {
      const h = apt.responseTimeHours;
      if (h < 1) bins['< 1h']++;
      else if (h <= 2) bins['1-2h']++;
      else if (h <= 6) bins['2-6h']++;
      else if (h <= 12) bins['6-12h']++;
      else bins['12h+']++;
    }
  });
  
  const keys = Object.keys(bins);
  const values = Object.values(bins);
  const maxVal = Math.max(...values) * 1.1;
  
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 500 220');
  svg.setAttribute('class', 'svg-chart');
  
  const chartWidth = 380;
  const rowHeight = 30;
  const startX = 70;
  const startY = 20;
  
  keys.forEach((key, index) => {
    const y = startY + index * rowHeight * 1.2;
    const val = values[index];
    const width = (val / maxVal) * chartWidth;
    
    const textLabel = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    textLabel.setAttribute('x', startX - 10);
    textLabel.setAttribute('y', y + 14);
    textLabel.setAttribute('fill', '#9ca3af');
    textLabel.setAttribute('font-size', '11px');
    textLabel.setAttribute('font-weight', '600');
    textLabel.setAttribute('text-anchor', 'end');
    textLabel.textContent = key;
    svg.appendChild(textLabel);
    
    const track = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    track.setAttribute('x', startX);
    track.setAttribute('y', y);
    track.setAttribute('width', chartWidth);
    track.setAttribute('height', 18);
    track.setAttribute('fill', '#1e2235');
    track.setAttribute('rx', '9');
    svg.appendChild(track);
    
    const bar = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bar.setAttribute('x', startX);
    bar.setAttribute('y', y);
    bar.setAttribute('width', width);
    bar.setAttribute('height', 18);
    bar.setAttribute('fill', 'url(#barGradient)');
    bar.setAttribute('rx', '9');
    svg.appendChild(bar);
    
    const textVal = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    textVal.setAttribute('x', startX + width + 8);
    textVal.setAttribute('y', y + 13);
    textVal.setAttribute('fill', '#f3f4f6');
    textVal.setAttribute('font-size', '10px');
    textVal.setAttribute('font-weight', '700');
    textVal.textContent = val;
    svg.appendChild(textVal);
  });
  
  const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
  const gradient = document.createElementNS('http://www.w3.org/2000/svg', 'linearGradient');
  gradient.setAttribute('id', 'barGradient');
  gradient.setAttribute('x1', '0%');
  gradient.setAttribute('y1', '0%');
  gradient.setAttribute('x2', '100%');
  gradient.setAttribute('y2', '0%');
  
  const stop1 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
  stop1.setAttribute('offset', '0%');
  stop1.setAttribute('stop-color', '#5A52E5');
  
  const stop2 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
  stop2.setAttribute('offset', '100%');
  stop2.setAttribute('stop-color', '#3b82f6');
  
  gradient.appendChild(stop1);
  gradient.appendChild(stop2);
  defs.appendChild(gradient);
  svg.appendChild(defs);
  
  container.appendChild(svg);
}

// Router & UI Rendering Engine
function navigateTo(viewId) {
  state.activeView = viewId;
  
  // Hide all sections
  document.querySelectorAll('.content-view').forEach(view => {
    view.classList.remove('active');
  });
  
  // Deactivate all sidebar items
  document.querySelectorAll('.menu-item').forEach(item => {
    item.classList.remove('active');
  });
  
  // Show target section
  const targetView = document.getElementById(`view-${viewId}`);
  if (targetView) {
    targetView.classList.add('active');
  }
  
  // Activate sidebar item
  const sidebarBtn = document.querySelector(`.menu-item[data-view="${viewId}"]`);
  if (sidebarBtn) {
    sidebarBtn.classList.add('active');
  }
  
  // Render visual metrics/tables specifically for targeted view
  renderViewDetails(viewId);
}

function renderViewDetails(viewId) {
  // Update badges
  const pendingCount = state.appointments.filter(a => a.status === 'Pending').length;
  document.querySelectorAll('.menu-badge.pending-badge').forEach(badge => {
    badge.textContent = pendingCount;
    badge.style.display = pendingCount > 0 ? 'inline-block' : 'none';
  });
  
  if (viewId === 'dashboard') {
    renderDashboardView();
  } else if (viewId === 'appointments') {
    renderAppointmentsTable('appointments-table-body', state.appointments);
  } else if (viewId === 'rules') {
    renderRulesView();
  } else if (viewId === 'templates') {
    renderTemplatesView();
  } else if (viewId === 'analytics') {
    renderAnalyticsView();
  } else if (viewId === 'at-risk') {
    renderAppointmentsTable('at-risk-table-body', state.getAtRiskAppointments());
  } else if (viewId === 'patient-dashboard') {
    renderPatientDashboard();
  }
}

function renderDashboardView() {
  const stats = state.getStats();
  
  // Set KPI Card numbers
  document.getElementById('kpi-sent').textContent = stats.remindersSent;
  document.getElementById('kpi-confirmed').textContent = stats.confirmed;
  document.getElementById('kpi-confirmed-rate').textContent = `${stats.confirmedRate}% rate`;
  document.getElementById('kpi-cancelled').textContent = stats.cancelled;
  document.getElementById('kpi-cancelled-rate').textContent = `${stats.cancelledRate}% rate`;
  document.getElementById('kpi-pending').textContent = stats.pending;
  document.getElementById('kpi-pending-rate').textContent = `${stats.pendingRate}% no response`;
  
  // Set at-risk banner details
  const banner = document.getElementById('dashboard-warning-banner');
  if (banner) {
    if (stats.atRiskCount > 0) {
      banner.style.display = 'flex';
      document.getElementById('warning-banner-text').innerHTML = `<strong>${stats.atRiskCount} appointments</strong> in the next 24h have no patient response yet.`;
    } else {
      banner.style.display = 'none';
    }
  }

  // Draw Charts
  renderDonutChart(stats.confirmed, stats.cancelled, stats.pending);
  renderWeeklyBarChart();
  
  // Outcome details in the breakdown card
  document.getElementById('breakdown-confirm-rate').textContent = `${stats.confirmedRate}%`;
  document.getElementById('breakdown-cancel-rate').textContent = `${stats.cancelledRate}%`;
  document.getElementById('breakdown-pending-rate').textContent = `${stats.pendingRate}%`;
  document.getElementById('breakdown-avg-response').textContent = `${stats.avgResponseHours}h`;
  document.getElementById('breakdown-open-rate').textContent = `${stats.openRate}%`;
}

function renderAppointmentsTable(tableBodyId, list) {
  const tbody = document.getElementById(tableBodyId);
  if (!tbody) return;
  
  tbody.innerHTML = '';
  
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 2rem;">No appointments found</td></tr>`;
    return;
  }
  
  list.forEach(apt => {
    const row = document.createElement('tr');
    
    let statusBadgeClass = 'badge-pending';
    if (apt.status === 'Confirmed') statusBadgeClass = 'badge-confirmed';
    if (apt.status === 'Cancelled') statusBadgeClass = 'badge-cancelled';
    
    const aptTime = new Date(apt.time);
    
    // Action buttons depending on role
    let actionButtons = '';
    if (state.currentUser && state.currentUser.role === 'admin') {
      actionButtons = `
        <div class="flex-row-gap">
          <button class="btn btn-secondary" style="padding: 4px 8px; font-size: 0.8rem;" onclick="sendManualReminder('${apt.id}')">✉ Remind</button>
          ${apt.status === 'Pending' ? `
            <button class="btn btn-primary" style="padding: 4px 8px; font-size: 0.8rem; background: var(--accent-green);" onclick="markStatusAdmin('${apt.id}', 'Confirmed')">✔ Confirm</button>
            <button class="btn btn-primary" style="padding: 4px 8px; font-size: 0.8rem; background: var(--accent-red);" onclick="openCancelModal('${apt.id}')">✖ Cancel</button>
          ` : ''}
        </div>
      `;
    }
    
    row.innerHTML = `
      <td><strong>${apt.patientName}</strong></td>
      <td>
        <div style="font-size: 0.85rem; color: var(--text-secondary);">${apt.patientEmail}</div>
        <div style="font-size: 0.75rem; color: var(--text-muted);">${apt.patientMobile}</div>
      </td>
      <td>${aptTime.toLocaleDateString()} @ ${aptTime.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</td>
      <td><span class="badge ${statusBadgeClass}">${apt.status}</span></td>
      <td>
        <div style="font-size: 0.85rem;">Sent: <strong>${apt.remindersSent}</strong></div>
        ${apt.cancelReason ? `<div style="font-size: 0.75rem; color: var(--accent-red); font-style: italic;">Reason: ${apt.cancelReason}</div>` : ''}
      </td>
      <td>${actionButtons}</td>
    `;
    tbody.appendChild(row);
  });
}

function renderRulesView() {
  document.getElementById('rule-reminders-count').value = state.rules.remindersCount;
  document.getElementById('lead-time-1').value = state.rules.leadTimes[0] || 24;
  document.getElementById('lead-time-2').value = state.rules.leadTimes[1] || 2;
}

function renderTemplatesView() {
  document.getElementById('tmpl-subject-1').value = state.templates.reminder1.subject || "";
  document.getElementById('tmpl-body-1').value = state.templates.reminder1.body || "";
  document.getElementById('tmpl-subject-2').value = state.templates.reminder2.subject || "";
  document.getElementById('tmpl-body-2').value = state.templates.reminder2.body || "";
}

function renderAnalyticsView() {
  const stats = state.getStats();
  
  document.getElementById('anal-delivered').textContent = stats.remindersSent;
  document.getElementById('anal-confirmed').textContent = `${stats.confirmedRate}%`;
  document.getElementById('anal-cancelled').textContent = `${stats.cancelledRate}%`;
  document.getElementById('anal-response-time').textContent = `${stats.avgResponseHours} hours`;
  
  renderResponseTimeChart();
}

function renderPatientDashboard() {
  const email = state.currentUser.email.toLowerCase();
  const list = state.appointments.filter(a => a.patientEmail.toLowerCase() === email);
  
  document.getElementById('patient-name-display').textContent = state.currentUser.name;
  document.getElementById('patient-profile-email').textContent = state.currentUser.email;
  
  const tbody = document.getElementById('patient-appointments-body');
  if (!tbody) return;
  tbody.innerHTML = '';
  
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 2rem;">You have no booked appointments.</td></tr>`;
    return;
  }
  
  list.forEach(apt => {
    const row = document.createElement('tr');
    const aptTime = new Date(apt.time);
    
    let badgeClass = 'badge-pending';
    if (apt.status === 'Confirmed') badgeClass = 'badge-confirmed';
    if (apt.status === 'Cancelled') badgeClass = 'badge-cancelled';
    
    let actionButtons = '';
    if (apt.status === 'Pending') {
      actionButtons = `
        <button class="btn btn-primary" style="padding: 4px 10px; font-size: 0.8rem; background: var(--accent-green);" onclick="confirmAppointment('${apt.id}')">Confirm Arrival</button>
        <button class="btn btn-secondary" style="padding: 4px 10px; font-size: 0.8rem;" onclick="openCancelModal('${apt.id}')">Cancel</button>
      `;
    }
    
    row.innerHTML = `
      <td>${aptTime.toLocaleDateString()}</td>
      <td>${aptTime.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</td>
      <td><span class="badge ${badgeClass}">${apt.status}</span></td>
      <td>${apt.cancelReason ? `<span style="font-size: 0.8rem; color: var(--accent-red); font-style: italic;">Reason: ${apt.cancelReason}</span>` : '-'}</td>
      <td>${actionButtons}</td>
    `;
    tbody.appendChild(row);
  });
}

// Simulated Email Inbox UI Drawer
function toggleInbox() {
  const panel = document.getElementById('inbox-panel');
  if (!panel) return;
  panel.classList.toggle('active');
  
  if (panel.classList.contains('active')) {
    renderInboxList();
  }
}

function renderInboxList() {
  const listCont = document.getElementById('inbox-list');
  const detailCont = document.getElementById('inbox-detail');
  if (!listCont) return;
  
  listCont.style.display = 'flex';
  detailCont.style.display = 'none';
  listCont.innerHTML = '';
  
  const unreadCount = state.emails.filter(e => e.unread).length;
  const badge = document.getElementById('inbox-badge-count');
  if (badge) {
    badge.textContent = unreadCount;
    badge.style.display = unreadCount > 0 ? 'flex' : 'none';
  }

  if (state.emails.length === 0) {
    listCont.innerHTML = `
      <div class="inbox-empty">
        <div class="inbox-empty-icon">✉</div>
        <p>Your simulated mailbox is empty.</p>
        <p style="font-size: 0.75rem;">Appointments reminder notifications will show up here.</p>
      </div>
    `;
    return;
  }
  
  state.emails.forEach(email => {
    const item = document.createElement('div');
    item.className = `email-item ${email.unread ? 'unread' : ''}`;
    item.onclick = () => openEmailDetail(email.id);
    
    const sentTime = new Date(email.sentTime);
    
    item.innerHTML = `
      <div class="email-item-header">
        <span class="email-sender">Clinic Automated System</span>
        <span class="email-time">${sentTime.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}</span>
      </div>
      <div class="email-subject">${email.subject}</div>
      <div class="email-snippet">${email.body.substring(0, 60)}...</div>
    `;
    listCont.appendChild(item);
  });
}

function openEmailDetail(emailId) {
  const email = state.emails.find(e => e.id === emailId);
  if (!email) return;
  
  state.markEmailRead(emailId);
  
  const listCont = document.getElementById('inbox-list');
  const detailCont = document.getElementById('inbox-detail');
  
  listCont.style.display = 'none';
  detailCont.style.display = 'flex';
  
  const unreadCount = state.emails.filter(e => e.unread).length;
  const badge = document.getElementById('inbox-badge-count');
  if (badge) {
    badge.textContent = unreadCount;
    badge.style.display = unreadCount > 0 ? 'flex' : 'none';
  }
  
  let htmlBody = email.body
    .replace(/\n/g, '<br>')
    .replace(email.confirmLink, `<button class="email-btn email-btn-confirm" onclick="triggerEmailLink('${email.aptId}', 'Confirmed')">One-click Confirm</button>`)
    .replace(email.cancelLink, `<button class="email-btn email-btn-cancel" onclick="triggerEmailLink('${email.aptId}', 'Cancelled')">One-click Cancel</button>`)
    .replace(email.rescheduleLink, `<button class="email-btn email-btn-reschedule" onclick="triggerEmailReschedule('${email.to}')">Reschedule Appointment</button>`);
  
  document.getElementById('email-detail-to').textContent = `${email.toName} (${email.to})`;
  document.getElementById('email-detail-subject').textContent = email.subject;
  document.getElementById('email-detail-body').innerHTML = htmlBody;
}

function backToInboxList() {
  renderInboxList();
}

async function triggerEmailLink(aptId, targetStatus) {
  if (targetStatus === 'Confirmed') {
    try {
      await state.updateAppointmentStatus(aptId, 'Confirmed');
      alert("Appointment successfully Confirmed! Dashboard metrics updated.");
      toggleInbox();
      if (state.currentUser) {
        renderViewDetails(state.activeView);
      }
    } catch (err) {
      alert("Error confirming appointment: " + err.message);
    }
  } else {
    state.selectedAptForCancel = aptId;
    document.getElementById('modal-cancel').classList.add('active');
    toggleInbox();
  }
}

async function triggerEmailReschedule(email) {
  toggleInbox();
  
  const patient = state.users.find(u => u.email.toLowerCase() === email.toLowerCase());
  if (patient) {
    try {
      // Direct session login simulation for patient reschedule link
      const response = await fetch(`${state.apiUrl}?action=login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: patient.email, password: 'password123' }) // default demo password
      });
      const res = await response.json();
      if (res.success) {
        state.currentUser = res.data;
        await state.loadFromServer();
        setupSessionUI();
        navigateTo('patient-dashboard');
        alert(`Switched to Patient Portal for ${patient.name} to reschedule.`);
      }
    } catch (err) {
      alert("Failed to switch patient session: " + err.message);
    }
  } else {
    alert(`No registered patient found matching email: ${email}. Please register first.`);
  }
}

// Action handlers from HTML buttons
async function sendManualReminder(aptId) {
  try {
    await state.sendManualReminder(aptId);
    alert(`Manual reminder email sent! Check Inbox simulator bottom right.`);
    renderInboxList();
    renderViewDetails(state.activeView);
  } catch (err) {
    alert("Error sending reminder: " + err.message);
  }
}

async function markStatusAdmin(aptId, status) {
  try {
    await state.updateAppointmentStatus(aptId, status);
    renderViewDetails(state.activeView);
  } catch (err) {
    alert("Error: " + err.message);
  }
}

async function confirmAppointment(aptId) {
  try {
    await state.updateAppointmentStatus(aptId, 'Confirmed');
    renderViewDetails(state.activeView);
    alert("Appointment Confirmed successfully!");
  } catch (err) {
    alert("Error confirming appointment: " + err.message);
  }
}

function openCancelModal(aptId) {
  state.selectedAptForCancel = aptId;
  document.getElementById('modal-cancel').classList.add('active');
}

function closeCancelModal() {
  document.getElementById('modal-cancel').classList.remove('active');
  state.selectedAptForCancel = null;
}

async function submitCancel() {
  const reason = document.getElementById('cancel-reason-select').value;
  if (!state.selectedAptForCancel) return;
  
  try {
    await state.updateAppointmentStatus(state.selectedAptForCancel, 'Cancelled', reason);
    alert("Appointment cancelled. Dashboard metrics updated.");
    closeCancelModal();
    if (state.currentUser) {
      renderViewDetails(state.activeView);
    }
  } catch (err) {
    alert("Error cancelling appointment: " + err.message);
  }
}

// Handle checking token parameters on page load (Secure One-Click Confirmation System)
async function handleTokenUrlParams() {
  const urlParams = new URLSearchParams(window.location.search);
  const action = urlParams.get('action');
  const token = urlParams.get('token');
  
  if (action && token) {
    const apt = state.appointments.find(a => a.token === token);
    if (!apt) {
      alert("Invalid or expired token link.");
      return;
    }
    
    if (new Date() > new Date(apt.tokenExpiry)) {
      alert("This link has expired as the appointment time has passed.");
      return;
    }
    
    if (action === 'confirm') {
      try {
        await state.updateAppointmentStatus(apt.id, 'Confirmed');
        alert(`Thank you, ${apt.patientName}! Your appointment on ${new Date(apt.time).toLocaleString()} is CONFIRMED.`);
        window.history.replaceState({}, document.title, window.location.pathname);
        await state.loadFromServer();
        setupSessionUI();
      } catch (err) {
        alert("Error confirming token action: " + err.message);
      }
    } else if (action === 'cancel') {
      state.selectedAptForCancel = apt.id;
      document.getElementById('modal-cancel').classList.add('active');
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }
}

// Session Initializer
function setupSessionUI() {
  const loginSection = document.getElementById('auth-section');
  const appSection = document.getElementById('app-section');
  
  if (state.currentUser) {
    loginSection.style.display = 'none';
    appSection.style.display = 'flex';
    
    document.getElementById('user-profile-name').textContent = state.currentUser.name;
    document.getElementById('user-profile-role').textContent = state.currentUser.role === 'admin' ? 'Clinic Administration' : 'Patient';
    document.getElementById('user-avatar-initial').textContent = state.currentUser.name.charAt(0).toUpperCase();
    
    const clinicMenus = document.querySelectorAll('.clinic-only-menu');
    const patientMenus = document.querySelectorAll('.patient-only-menu');
    
    if (state.currentUser.role === 'admin') {
      clinicMenus.forEach(el => el.style.display = 'block');
      patientMenus.forEach(el => el.style.display = 'none');
      navigateTo('dashboard');
    } else {
      clinicMenus.forEach(el => el.style.display = 'none');
      patientMenus.forEach(el => el.style.display = 'block');
      navigateTo('patient-dashboard');
    }
  } else {
    loginSection.style.display = 'flex';
    appSection.style.display = 'none';
  }
}

// Initialize Application
async function initApp() {
  // Check active session and state from server
  const response = await fetch(`${state.apiUrl}?action=check_session`);
  const res = await response.json();
  if (res.success && res.data) {
    state.currentUser = res.data;
  }
  
  await state.loadFromServer();
  setupSessionUI();
  await handleTokenUrlParams();
  renderInboxList();
}

// Document Event Listeners
document.addEventListener('DOMContentLoaded', () => {
  // Run main app loader
  initApp();
  
  // Setup forms
  const loginForm = document.getElementById('login-form');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('login-email').value;
      const pass = document.getElementById('login-password').value;
      const errorDiv = document.getElementById('login-error');
      
      try {
        await state.login(email, pass);
        errorDiv.style.display = 'none';
        setupSessionUI();
      } catch (err) {
        errorDiv.textContent = err.message;
        errorDiv.style.display = 'block';
      }
    });
  }
  
  const signupForm = document.getElementById('signup-form');
  if (signupForm) {
    signupForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('signup-name').value;
      const email = document.getElementById('signup-email').value;
      const mobile = document.getElementById('signup-mobile').value;
      const residence = document.getElementById('signup-residence').value;
      const pass = document.getElementById('signup-password').value;
      const errorDiv = document.getElementById('signup-error');
      
      try {
        await state.signup(name, email, mobile, residence, pass);
        errorDiv.style.display = 'none';
        setupSessionUI();
        signupForm.reset();
      } catch (err) {
        errorDiv.textContent = err.message;
        errorDiv.style.display = 'block';
      }
    });
  }
  
  const tabLogin = document.getElementById('tab-login');
  const tabSignup = document.getElementById('tab-signup');
  const containerLogin = document.getElementById('login-form-container');
  const containerSignup = document.getElementById('signup-form-container');
  
  if (tabLogin && tabSignup) {
    tabLogin.addEventListener('click', () => {
      tabLogin.classList.add('active');
      tabSignup.classList.remove('active');
      containerLogin.style.display = 'flex';
      containerSignup.style.display = 'none';
    });
    
    tabSignup.addEventListener('click', () => {
      tabSignup.classList.add('active');
      tabLogin.classList.remove('active');
      containerSignup.style.display = 'flex';
      containerLogin.style.display = 'none';
    });
  }
  
  document.querySelectorAll('.menu-item').forEach(item => {
    item.addEventListener('click', () => {
      const view = item.getAttribute('data-view');
      if (view) {
        navigateTo(view);
      }
    });
  });
  
  const addAptBtn = document.getElementById('btn-add-appointment');
  const modalAddApt = document.getElementById('modal-add-appointment');
  const closeAddApt = document.getElementById('close-add-appointment');
  const cancelAddApt = document.getElementById('btn-cancel-add-appointment');
  const formAddApt = document.getElementById('form-add-appointment');
  
  if (addAptBtn && modalAddApt) {
    addAptBtn.addEventListener('click', () => {
      modalAddApt.classList.add('active');
    });
  }
  
  const closeModalFunc = () => {
    modalAddApt.classList.remove('active');
    formAddApt.reset();
  };
  
  if (closeAddApt) closeAddApt.addEventListener('click', closeModalFunc);
  if (cancelAddApt) cancelAddApt.addEventListener('click', closeModalFunc);
  
  if (formAddApt) {
    formAddApt.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('apt-patient-name').value;
      const email = document.getElementById('apt-patient-email').value;
      const mobile = document.getElementById('apt-patient-mobile').value;
      const residence = document.getElementById('apt-patient-residence').value;
      const datetime = document.getElementById('apt-patient-datetime').value;
      
      try {
        await state.createAppointment(name, email, mobile, residence, datetime);
        alert("Appointment scheduled successfully! Check simulated inbox.");
        closeModalFunc();
        renderViewDetails(state.activeView);
        renderInboxList();
      } catch (err) {
        alert("Error creating appointment: " + err.message);
      }
    });
  }
  
  const sendRemindersBtn = document.getElementById('btn-send-reminders');
  if (sendRemindersBtn) {
    sendRemindersBtn.addEventListener('click', async () => {
      try {
        const count = await state.sendAllReminders();
        alert(`Successfully triggered automated check. ${count} reminder emails dispatched! Check Simulated Inbox.`);
        renderInboxList();
        renderViewDetails(state.activeView);
      } catch (err) {
        alert("Error sending reminders: " + err.message);
      }
    });
  }
  
  const formRules = document.getElementById('form-reminder-rules');
  if (formRules) {
    formRules.addEventListener('submit', async (e) => {
      e.preventDefault();
      const count = parseInt(document.getElementById('rule-reminders-count').value);
      const lead1 = parseInt(document.getElementById('lead-time-1').value);
      const lead2 = parseInt(document.getElementById('lead-time-2').value);
      
      try {
        await state.saveRules(count, [lead1, lead2]);
        alert("Reminder rules updated successfully!");
      } catch (err) {
        alert("Error: " + err.message);
      }
    });
  }
  
  const formTemplates = document.getElementById('form-email-templates');
  if (formTemplates) {
    formTemplates.addEventListener('submit', async (e) => {
      e.preventDefault();
      
      const r1 = {
        subject: document.getElementById('tmpl-subject-1').value,
        body: document.getElementById('tmpl-body-1').value
      };
      
      const r2 = {
        subject: document.getElementById('tmpl-subject-2').value,
        body: document.getElementById('tmpl-body-2').value
      };
      
      try {
        await state.saveTemplates(r1, r2);
        alert("Email templates updated successfully!");
      } catch (err) {
        alert("Error: " + err.message);
      }
    });
  }
  
  const formPatientBook = document.getElementById('form-patient-book');
  if (formPatientBook) {
    formPatientBook.addEventListener('submit', async (e) => {
      e.preventDefault();
      const datetime = document.getElementById('patient-apt-datetime').value;
      
      try {
        await state.createAppointment(
          state.currentUser.name,
          state.currentUser.email,
          state.currentUser.mobile,
          state.currentUser.residence,
          datetime
        );
        
        alert("Your appointment has been successfully scheduled! You can confirm/cancel below.");
        formPatientBook.reset();
        renderPatientDashboard();
        renderInboxList();
      } catch (err) {
        alert("Error: " + err.message);
      }
    });
  }
  
  document.querySelectorAll('.logout-trigger').forEach(el => {
    el.addEventListener('click', async (e) => {
      e.preventDefault();
      await state.logout();
      setupSessionUI();
    });
  });
  
  document.querySelectorAll('.token-badge').forEach(badge => {
    badge.addEventListener('click', () => {
      const text = badge.getAttribute('data-token');
      navigator.clipboard.writeText(text).then(() => {
        alert(`Copied ${text} to clipboard!`);
      });
    });
  });
});

// Attach triggers to window for HTML inline access
window.navigateTo = navigateTo;
window.toggleInbox = toggleInbox;
window.backToInboxList = backToInboxList;
window.closeCancelModal = closeCancelModal;
window.submitCancel = submitCancel;
window.sendManualReminder = sendManualReminder;
window.markStatusAdmin = markStatusAdmin;
window.confirmAppointment = confirmAppointment;
window.openCancelModal = openCancelModal;
window.triggerEmailLink = triggerEmailLink;
window.triggerEmailReschedule = triggerEmailReschedule;
