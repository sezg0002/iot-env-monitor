#include <M5Core2.h>
#include <WiFi.h>
#include <WebSocketsClient.h>
#include <ArduinoJson.h>
#include <Wire.h>

#include "secrets.h"

// Sensor libraries
#include <Adafruit_BME280.h>
#include <Adafruit_SHT31.h>
#include <Adafruit_BMP280.h>

Adafruit_BME280 bme280;
Adafruit_SHT31 sht31 = Adafruit_SHT31();
Adafruit_BMP280 bmp280;

bool haveBME280 = false;
bool haveSHT31  = false;
bool haveBMP280 = false;

WebSocketsClient webSocket;

unsigned long lastSend = 0;
const unsigned long SEND_INTERVAL_MS = 3000;

float tempC = NAN, hum = NAN, hPa = NAN;
bool simulate = false;

// WebSocket event handler (debug prints to Serial)
void wsEvent(WStype_t type, uint8_t * payload, size_t length) {
  switch(type) {
    case WStype_DISCONNECTED:
      Serial.println("[WS] Disconnected");
      break;
    case WStype_CONNECTED:
      Serial.printf("[WS] Connected to: %s\n", payload);
      break;
    case WStype_TEXT:
      Serial.printf("[WS] Message: %s\n", payload);
      break;
    default: break;
  }
}

// Connect to WiFi and print IP on the Core2 display
void connectWiFi() {
  M5.Lcd.setCursor(0, 30);
  M5.Lcd.printf("WiFi: %s\n", WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  int dots = 0;
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    M5.Lcd.print(".");
    if (++dots % 20 == 0) M5.Lcd.println();
  }
  M5.Lcd.println("\nWiFi connected!");
  M5.Lcd.printf("IP: %s\n", WiFi.localIP().toString().c_str());
}

// Connect to the WebSocket backend
void connectWS() {
  String host = SERVER_HOST;
  uint16_t port = SERVER_PORT;
  webSocket.begin(host, port, "/ws");
  webSocket.onEvent(wsEvent);
  webSocket.setReconnectInterval(3000);
}

// Probe for supported I2C sensors. If none present, enable simulation mode.
void detectSensors() {
  Wire.begin();
  // Try BME280 (temp+hum+press)
  haveBME280 = bme280.begin(0x76) || bme280.begin(0x77);
  // Try SHT31 (temp+hum) if no BME280
  if (!haveBME280) {
    haveSHT31 = sht31.begin(0x44) || sht31.begin(0x45);
  }
  // Try BMP280 (press) if no BME280
  if (!haveBME280) {
    haveBMP280 = bmp280.begin(0x76) || bmp280.begin(0x77);
  }
  if (!haveBME280 && !haveSHT31 && !haveBMP280) {
    simulate = true;
  }
}

// Read actual sensors (or generate smooth pseudo values in simulation mode)
void readSensors() {
  if (haveBME280) {
    tempC = bme280.readTemperature();
    hum   = bme280.readHumidity();
    hPa   = bme280.readPressure() / 100.0F;
  } else {
    if (haveSHT31) {
      tempC = sht31.readTemperature();
      hum   = sht31.readHumidity();
    }
    if (haveBMP280) {
      hPa   = bmp280.readPressure() / 100.0F;
    }
    if (!haveSHT31 && !haveBMP280) {
      // Simulation: gently drift values so charts look realistic
      static float t=22.0, H=45.0, P=1013.0;
      t += (random(-3,4))*0.05;
      H += (random(-3,3))*0.1;
      P += (random(-2,3))*0.2;
      tempC = t; hum = H; hPa = P;
    }
  }
}

// Draw a minimal UI on the Core2 screen
void drawUI() {
  M5.Lcd.fillScreen(BLACK);
  M5.Lcd.setTextColor(WHITE);
  M5.Lcd.setTextSize(2);
  M5.Lcd.setCursor(8, 10);
  M5.Lcd.println("IoT Env Monitor");
  M5.Lcd.setTextSize(2);
  M5.Lcd.setCursor(8, 40);
  M5.Lcd.printf("Device: %s\n", DEVICE_NAME);
  M5.Lcd.setCursor(8, 65);
  M5.Lcd.printf("WS: ws://%s:%d/ws\n", SERVER_HOST, SERVER_PORT);
}

// Update on-screen readings
void showReadings() {
  M5.Lcd.fillRect(0, 100, 320, 140, BLACK);
  M5.Lcd.setCursor(8, 110);
  M5.Lcd.setTextSize(3);
  M5.Lcd.printf("T: %.2f C\n", tempC);
  M5.Lcd.setCursor(8, 145);
  M5.Lcd.printf("H: %.2f %%\n", hum);
  M5.Lcd.setCursor(8, 180);
  M5.Lcd.printf("P: %.2f hPa\n", hPa);
  if (simulate) {
    M5.Lcd.setTextSize(2);
    M5.Lcd.setCursor(8, 215);
    M5.Lcd.setTextColor(YELLOW);
    M5.Lcd.print("SIMULATION MODE");
    M5.Lcd.setTextColor(WHITE);
  }
}

void setup() {
  M5.begin();
  M5.Axp.SetLcdVoltage(2800);
  M5.Lcd.setRotation(1);
  M5.Lcd.fillScreen(BLACK);
  M5.Lcd.setTextColor(WHITE);
  M5.Lcd.setTextSize(2);
  M5.Lcd.setCursor(8, 8);
  M5.Lcd.print("Booting...");
  Serial.begin(115200);

  detectSensors();
  connectWiFi();
  connectWS();
  drawUI();
}

void loop() {
  webSocket.loop();
  if (millis() - lastSend > SEND_INTERVAL_MS) {
    readSensors();
    showReadings();

    // Prepare JSON payload
    StaticJsonDocument<256> doc;
    doc["device"] = DEVICE_NAME;
    doc["temp_c"] = tempC;
    doc["hum_pct"] = hum;
    doc["pres_hpa"] = hPa;
    doc["ts"] = (uint32_t) (millis()/1000);

    String json;
    serializeJson(doc, json);
    webSocket.sendTXT(json);
    Serial.println(json);
    lastSend = millis();
  }
  M5.update();
}
