# 🌍 IoT Environmental Monitoring System (M5Stack Core2)

## Overview
Embedded prototype on **M5Stack Core2** that streams **temperature**, **humidity**, and **barometric pressure** over Wi‑Fi to a **real‑time web dashboard**.  
Included features: **alerts**, **data logging (SQLite)**, and **live + historical visualization**.

This project demonstrates full‑stack capability—from firmware to data presentation—bridging **hardware, data, and software**.

---

## Architecture

- **Firmware (ESP32 / Arduino – PlatformIO)**
  - Auto‑detects **BME280**, **BMP280**, **SHT31** (I²C).
  - **Simulation fallback** if no sensors are present → dashboard remains usable.
  - Sends JSON via **WebSocket** to the server at a 3s interval.
- **Server (Node.js + Express + WebSocket + SQLite)**
  - REST API `/api/data` to read history.
  - **WebSocket** for live stream and **threshold‑based alerts** (via `.env`).
  - Responsive dashboard built with **Chart.js**.

---

## Features
- Live stream of `temp_c`, `hum_pct`, `pres_hpa` every 3 seconds.
- Dashboard: KPI cards + multi‑axis line chart + alert feed.
- Thresholds configurable in `server/.env` (`TEMP_HIGH`, `TEMP_LOW`, `HUM_HIGH`, `PRES_LOW`).
- SQLite data logging with historical API.
- Automatic **simulation mode** for demo without hardware.

---

## Project Structure

```
iot-env-monitor/
├── firmware/                 # Embedded code (PlatformIO)
│   ├── platformio.ini
│   ├── include/
│   │   ├── secrets.h.example
│   │   └── secrets.h         # (create from example)
│   └── src/
│       └── main.cpp
└── server/                   # Backend + Dashboard
    ├── index.js
    ├── package.json
    ├── .env.example
    ├── data.db              # (auto-generated)
    └── public/
        ├── index.html
        ├── style.css
        └── script.js
```

---

## Quick Start

### 1) Server (dashboard)
```bash
cd server
cp .env.example .env
npm install
npm start   # http://localhost:8080
```

### 2) Firmware (M5Stack Core2)
1. Install **PlatformIO** (VS Code).  
2. Copy `firmware/include/secrets.h.example` → `firmware/include/secrets.h` and fill:
   ```cpp
   #define WIFI_SSID   "YourSSID"
   #define WIFI_PASS   "YourPassword"
   #define SERVER_HOST "SERVER_IP"  // e.g., 192.168.1.42
   #define SERVER_PORT 8080
   #define DEVICE_NAME "Core2-ENV-01"
   ```
3. Connect the board, select environment **m5stack-core2**, then **Build & Upload**.  
4. The screen shows IP and WS status; open the dashboard to see live data.

### Supported sensors
- **BME280** (T + RH + P) – I²C `0x76/0x77`  
- **SHT31** (T + RH) – I²C `0x44/0x45`  
- **BMP280** (P) – I²C `0x76/0x77`  
> If none are found, firmware **simulates** realistic values.

---

## Alerts
Default thresholds: `TEMP_HIGH=35`, `TEMP_LOW=5`, `HUM_HIGH=80`, `PRES_LOW=990`.  
Adjust them in `server/.env` and restart the server.

---

## Smoke Test
- Start the **server** → open the Live dashboard.  
- Flash the **firmware** → points appear on the chart; alerts show when thresholds are crossed.  
- Unplug sensors → dashboard still works via **simulation**.

---

## Roadmap Ideas
- Auth + multi‑device support, CSV export, advanced alert rules, OTA updates.
