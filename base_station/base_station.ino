/*
 * BASE_STATION - Surface ESP32 Gateway (ESP-NOW Receiver -> Wi-Fi HTTP POST)
 *
 * Leave WIFI_SSID or SERVER_URL empty ("") to test the 3-node ESP-NOW link
 * locally over the Arduino Serial Monitor before connecting to your backend.
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <esp_now.h>
#include <esp_wifi.h>

#if __has_include("device_secrets.h")
#include "device_secrets.h"
#else
#define MINESHIELD_DEVICE_TOKEN "CONFIGURE_DEVICE_TOKEN"
#define MINESHIELD_WIFI_SSID ""
#define MINESHIELD_WIFI_PASSWORD ""
#endif

// ---------------------------------------------------------------------------
// CONFIGURATION - Wi-Fi Router & Backend Endpoint
// ---------------------------------------------------------------------------
const char* WIFI_SSID     = MINESHIELD_WIFI_SSID; // Configure locally in device_secrets.h
const char* WIFI_PASSWORD = MINESHIELD_WIFI_PASSWORD; // Keep Wi-Fi credentials out of Git
const char* SERVER_URL    = "https://ixyehpsaeujhpeqnvhed.supabase.co/functions/v1/telemetry"; // Supabase Edge Function
const uint8_t FALLBACK_CHANNEL = 1; // Used only when WIFI_SSID is empty

// ---------------------------------------------------------------------------
// SHARED ESP-NOW PACKET STRUCTURE (61 bytes, packed)
// ---------------------------------------------------------------------------
typedef struct __attribute__((packed)) {
  char miner_id[16];
  char anchor_id[16];
  int32_t rssi;
  int32_t ch4_ppm;
  int32_t co_ppm;
  uint8_t fall_detected;
  char alert_type[16];
} TelemetryPacket;

portMUX_TYPE mux = portMUX_INITIALIZER_UNLOCKED;
const uint8_t RX_QUEUE_SIZE = 16;
TelemetryPacket rxQueue[RX_QUEUE_SIZE] = {};
volatile uint8_t rxHead = 0;
volatile uint8_t rxTail = 0;

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
void OnDataRecv(const esp_now_recv_info_t *info, const uint8_t *incomingData, int len) {
  int32_t rxRssi = info->rx_ctrl->rssi;
#else
void OnDataRecv(const uint8_t *mac_addr, const uint8_t *incomingData, int len) {
  int32_t rxRssi = -60;
#endif
  if (len != sizeof(TelemetryPacket)) return;

  portENTER_CRITICAL_ISR(&mux);
  uint8_t nextHead = (rxHead + 1) % RX_QUEUE_SIZE;
  if (nextHead == rxTail) rxTail = (rxTail + 1) % RX_QUEUE_SIZE; // Drop oldest if congested.
  TelemetryPacket* packet = &rxQueue[rxHead];
  memcpy(packet, incomingData, sizeof(TelemetryPacket));
  // Direct helmet broadcasts are recorded separately and never treated as a floor anchor.
  if (strlen(packet->anchor_id) == 0) {
    strlcpy(packet->anchor_id, "BASE_STATION", sizeof(packet->anchor_id));
    packet->rssi = rxRssi;
  }
  rxHead = nextHead;
  portEXIT_CRITICAL_ISR(&mux);
}

void setup() {
  Serial.begin(115200);
  delay(500);

  WiFi.mode(WIFI_STA);

  if (strlen(WIFI_SSID) > 0) {
    Serial.print("Connecting to Wi-Fi: ");
    Serial.println(WIFI_SSID);
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

    unsigned long startWait = millis();
    while (WiFi.status() != WL_CONNECTED && (millis() - startWait < 15000)) {
      delay(300);
      Serial.print(".");
    }
    Serial.println();

    if (WiFi.status() == WL_CONNECTED) {
      WiFi.setSleep(false); // Prevent modem sleep from dropping ESP-NOW frames
      Serial.print("[OK] Wi-Fi Connected! IP: ");
      Serial.println(WiFi.localIP());
      Serial.print("[IMPORTANT] Set WIFI_CHANNEL = ");
      Serial.print(WiFi.channel());
      Serial.println(" in helmet_node.ino and anchor_node.ino!");
    } else {
      Serial.println("[WARN] Wi-Fi connection timed out; running on fallback channel.");
      esp_wifi_set_channel(FALLBACK_CHANNEL, WIFI_SECOND_CHAN_NONE);
    }
  } else {
    WiFi.disconnect();
    esp_wifi_set_channel(FALLBACK_CHANNEL, WIFI_SECOND_CHAN_NONE);
    Serial.print("[TEST MODE] Wi-Fi disabled. Using ESP-NOW Channel ");
    Serial.println(FALLBACK_CHANNEL);
  }

  if (esp_now_init() != ESP_OK) {
    Serial.println("[ERROR] ESP-NOW init failed!");
    while (1) delay(1000);
  }

  esp_now_register_recv_cb(OnDataRecv);

  Serial.print("[OK] BASE_STATION Ready | MAC: ");
  Serial.println(WiFi.macAddress());
}

void loop() {
  TelemetryPacket pkt = {};
  bool havePacket = false;
  portENTER_CRITICAL(&mux);
  if (rxTail != rxHead) {
    memcpy(&pkt, &rxQueue[rxTail], sizeof(TelemetryPacket));
    rxTail = (rxTail + 1) % RX_QUEUE_SIZE;
    havePacket = true;
  }
  portEXIT_CRITICAL(&mux);

  if (havePacket) {

    String jsonPayload = "{";
    jsonPayload += "\"miner_id\":\"" + String(pkt.miner_id) + "\",";
    jsonPayload += "\"anchor_id\":\"" + String(pkt.anchor_id) + "\",";
    jsonPayload += "\"rssi\":" + String(pkt.rssi) + ",";
    jsonPayload += "\"ch4_ppm\":" + String(pkt.ch4_ppm) + ",";
    jsonPayload += "\"co_ppm\":" + String(pkt.co_ppm) + ",";
    jsonPayload += "\"fall_detected\":" + String(pkt.fall_detected ? "true" : "false") + ",";
    jsonPayload += "\"alert_type\":\"" + String(pkt.alert_type) + "\"";
    jsonPayload += "}";

    Serial.println(jsonPayload);

    if (strlen(SERVER_URL) > 0 && WiFi.status() == WL_CONNECTED) {
      HTTPClient http;
      bool begun = false;
      if (strncmp(SERVER_URL, "https://", 8) == 0) {
        WiFiClientSecure secureClient;
        secureClient.setInsecure();
        begun = http.begin(secureClient, SERVER_URL);
        if (begun) {
          http.addHeader("Content-Type", "application/json");
          http.addHeader("x-device-token", MINESHIELD_DEVICE_TOKEN);
          int httpCode = http.POST(jsonPayload);
          Serial.printf("HTTPS POST -> code=%d\n", httpCode);
        }
        http.end();
      } else {
        begun = http.begin(SERVER_URL);
        if (begun) {
          http.addHeader("Content-Type", "application/json");
          http.addHeader("x-device-token", MINESHIELD_DEVICE_TOKEN);
          int httpCode = http.POST(jsonPayload);
          Serial.printf("HTTP POST -> code=%d\n", httpCode);
        }
        http.end();
      }
    }
  }
  delay(10);
}
