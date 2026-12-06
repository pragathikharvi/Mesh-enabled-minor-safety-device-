/*
 * Floor anchor relay ESP32 (ESP-NOW Receiver + RSSI + Relay)
 *
 * Receives TelemetryPacket from HELMET_01, measures incoming radio RSSI,
 * stamps its configured floor anchor ID, and forwards to BASE_STATION.
 * Flash one copy per level: ANCHOR_B1, ANCHOR_B2, or ANCHOR_B3.
 */

#include <WiFi.h>
#include <esp_now.h>
#include <esp_wifi.h>

// ---------------------------------------------------------------------------
// CONFIGURATION - Update BASE_STATION MAC address and Wi-Fi channel
// ---------------------------------------------------------------------------
const char* ANCHOR_ID = "ANCHOR_B1"; // Set B2/B3 on the other basement floor boards
uint8_t baseStationMac[] = {0xB4, 0xA6, 0x4A, 0x72, 0x20, 0xB8}; // BASE_STATION MAC
const uint8_t WIFI_CHANNEL = 1; // Must match BASE_STATION's Wi-Fi router channel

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
TelemetryPacket relayBuf = {};
volatile bool hasRelayPacket = false;
volatile bool lastRelayAck   = false;

// Fallback RSSI tracking for Arduino-ESP32 Core v2.x
#if ESP_ARDUINO_VERSION < ESP_ARDUINO_VERSION_VAL(3, 0, 0)
volatile int32_t latestRxRssi = -60;

void promiscuousRxCb(void *buf, wifi_promiscuous_pkt_type_t type) {
  wifi_promiscuous_pkt_t *ppkt = (wifi_promiscuous_pkt_t *)buf;
  latestRxRssi = ppkt->rx_ctrl.rssi;
}
#endif

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 3, 0)
void OnDataSent(const wifi_tx_info_t *tx_info, esp_now_send_status_t status) {
#else
void OnDataSent(const uint8_t *mac_addr, esp_now_send_status_t status) {
#endif
  lastRelayAck = (status == ESP_NOW_SEND_SUCCESS);
}

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 0, 0)
void OnDataRecv(const esp_now_recv_info_t *info, const uint8_t *incomingData, int len) {
  int32_t rxRssi = info->rx_ctrl->rssi;
#else
void OnDataRecv(const uint8_t *mac_addr, const uint8_t *incomingData, int len) {
  int32_t rxRssi = latestRxRssi;
#endif
  if (len != sizeof(TelemetryPacket)) return;

  portENTER_CRITICAL_ISR(&mux);
  memcpy(&relayBuf, incomingData, sizeof(TelemetryPacket));
  strlcpy(relayBuf.anchor_id, ANCHOR_ID, sizeof(relayBuf.anchor_id));
  relayBuf.rssi = rxRssi;
  hasRelayPacket = true;
  portEXIT_CRITICAL_ISR(&mux);
}

void setup() {
  Serial.begin(115200);
  delay(500);

  WiFi.mode(WIFI_STA);
  WiFi.disconnect();
  esp_wifi_set_channel(WIFI_CHANNEL, WIFI_SECOND_CHAN_NONE);

#if ESP_ARDUINO_VERSION < ESP_ARDUINO_VERSION_VAL(3, 0, 0)
  esp_wifi_set_promiscuous(true);
  esp_wifi_set_promiscuous_rx_cb(&promiscuousRxCb);
#endif

  if (esp_now_init() != ESP_OK) {
    Serial.println("[ERROR] ESP-NOW init failed!");
    while (1) delay(1000);
  }

  esp_now_register_send_cb(OnDataSent);
  esp_now_register_recv_cb(OnDataRecv);

  esp_now_peer_info_t peerInfo = {};
  memcpy(peerInfo.peer_addr, baseStationMac, 6);
  peerInfo.channel = WIFI_CHANNEL;
  peerInfo.encrypt = false;

  if (esp_now_add_peer(&peerInfo) != ESP_OK) {
    Serial.println("[ERROR] Failed to add BASE_STATION peer!");
    while (1) delay(1000);
  }

  Serial.printf("[OK] %s Ready | MAC: ", ANCHOR_ID);
  Serial.print(WiFi.macAddress());
  Serial.print(" | Channel: ");
  Serial.println(WIFI_CHANNEL);
}

void loop() {
  if (hasRelayPacket) {
    TelemetryPacket pkt = {};
    portENTER_CRITICAL(&mux);
    memcpy(&pkt, &relayBuf, sizeof(TelemetryPacket));
    hasRelayPacket = false;
    portEXIT_CRITICAL(&mux);

    // Spread same-burst forwarding attempts so all three floor reports are easier
    // for the base station to receive on the shared ESP-NOW channel.
    const unsigned long relayDelayMs = strcmp(ANCHOR_ID, "ANCHOR_B2") == 0 ? 35 :
                                       strcmp(ANCHOR_ID, "ANCHOR_B3") == 0 ? 60 : 10;
    delay(relayDelayMs);
    esp_err_t res = esp_now_send(baseStationMac, (uint8_t*)&pkt, sizeof(pkt));
    Serial.printf("RELAY [%s -> %s] | rssi=%d dBm | ch4=%d | co=%d | alert=%s | send=%s | ack=%s\n",
                  pkt.miner_id, pkt.anchor_id, pkt.rssi,
                  pkt.ch4_ppm, pkt.co_ppm, pkt.alert_type,
                  (res == ESP_OK ? "OK" : "ERR"),
                  (lastRelayAck ? "YES" : "NO"));
  }
  delay(10);
}
