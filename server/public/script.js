const statusEl = document.getElementById('status');
const elT = document.getElementById('temp');
const elH = document.getElementById('hum');
const elP = document.getElementById('pres');
const alertsEl = document.getElementById('alerts');

const ctx = document.getElementById('chart');
const chart = new Chart(ctx, {
  type: 'line',
  data: {
    labels: [],
    datasets: [
      { label: 'Temp (°C)', data: [], yAxisID: 'y' },
      { label: 'Hum (%)', data: [], yAxisID: 'y1' },
      { label: 'Press (hPa)', data: [], yAxisID: 'y2' },
    ]
  },
  options: {
    responsive: true,
    animation: false,
    scales: {
      y:  { position: 'left' },
      y1: { position: 'right' },
      y2: { position: 'right', display: false }
    }
  }
});

function addPoint(ts, t, h, p) {
  const time = new Date(ts*1000).toLocaleTimeString();
  chart.data.labels.push(time);
  chart.data.datasets[0].data.push(t);
  chart.data.datasets[1].data.push(h);
  chart.data.datasets[2].data.push(p);
  if (chart.data.labels.length > 120) {
    chart.data.labels.shift();
    chart.data.datasets.forEach(d => d.data.shift());
  }
  chart.update();
}

async function loadHistory() {
  const res = await fetch('/api/data?limit=300');
  const rows = await res.json();
  rows.forEach(r => addPoint(r.ts, r.temp_c, r.hum_pct, r.pres_hpa));
  if (rows.length) {
    const last = rows[rows.length-1];
    elT.textContent = `${(last.temp_c ?? 0).toFixed(2)} °C`;
    elH.textContent = `${(last.hum_pct ?? 0).toFixed(2)} %`;
    elP.textContent = `${(last.pres_hpa ?? 0).toFixed(2)} hPa`;
  }
}

function connectWS() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${proto}://${location.host}/ws`);
  ws.onopen = () => statusEl.textContent = 'Live: connected';
  ws.onclose = () => { statusEl.textContent = 'Live: disconnected'; setTimeout(connectWS, 1000); };
  ws.onmessage = (ev) => {
    try {
      const msg = JSON.parse(ev.data);
      if (msg.type === 'measurement') {
        const r = msg.row;
        elT.textContent = `${(r.temp_c ?? 0).toFixed(2)} °C`;
        elH.textContent = `${(r.hum_pct ?? 0).toFixed(2)} %`;
        elP.textContent = `${(r.pres_hpa ?? 0).toFixed(2)} hPa`;
        addPoint(r.ts, r.temp_c, r.hum_pct, r.pres_hpa);
      } else if (msg.type === 'alert') {
        msg.alerts.forEach(a => {
          const li = document.createElement('li');
          li.textContent = `${new Date().toLocaleTimeString()} – ${a}`;
          alertsEl.prepend(li);
        });
      }
    } catch {}
  };
}

loadHistory();
connectWS();
