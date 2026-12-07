/*
 * HELMET_01 - Physical ESP32 Helmet Node (ESP-NOW Transmitter)
 *
 * Uses direct Wire I2C on SDA=22, SCL=21 for MPU-6500 (0x68, +/-8g).
 * Implements:
 *   - 10-second upright false-alarm cancellation state machine
 *   - Single MQ-2 CH4 & CO ppm mapping
 *   - Local piezo buzzer & red LED alerts
 *   - ESP-NOW unicast telemetry every 1.5 seconds directly to BASE_STATION
 */

#include <WiFi.h>
#include <esp_now.h>
#include <esp_wifi.h>
#include <Wire.h>

// ---------------------------------------------------------------------------
// CONFIGURATION - Set these to the BASE_STATION MAC and ESP-NOW channel.
// The MAC below matches the base station address already used by anchor_node.ino.
// Verify it against the BASE_STATION MAC printed in its Serial Monitor.
uint8_t baseStationMac[] = {0xB4, 0xA6, 0x4A, 0x72, 0x20, 0xB8};
const uint8_t WIFI_CHANNEL = 6; // Must match BASE_STATION's Wi-Fi router channel

// ---------------------------------------------------------------------------
// PIN DEFINITIONS (HELMET_01)
// ---------------------------------------------------------------------------
const uint8_t IMU_ADDR   = 0x68;
const int SDA_PIN        = 22;   // Swapped wiring confirmed by I2C scanner
const int SCL_PIN        = 21;
const int MQ2_PIN        = 34;   // ADC1_CH6 (input only)
const int BUZZER_PIN     = 26;   // Active piezo buzzer (+)
const int LED_PIN        = 27;   // Red alert LED via 220 ohm resistor
const int CANCEL_BTN_PIN = 33;   // Pushbutton to GND (INPUT_PULLUP)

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

// ---------------------------------------------------------------------------
// STATE MACHINE & TIMING
// ---------------------------------------------------------------------------
enum FallState { NORMAL, PRE_ALERT, CONFIRMED_FALL };
FallState currentFallState = NORMAL;
unsigned long fallTriggerTime = 0;
unsigned long lastCancelTime  = 0;
unsigned long lastBtnPress    = 0;
unsigned long lastTelemetryMs = 0;

const unsigned long GRACE_PERIOD_MS       = 10000; // 10s upright cancel window
const unsigned long COOLDOWN_MS           = 3000;  // 3s post-cancel cooldown
const unsigned long TELEMETRY_INTERVAL_MS = 1000;  // Send sensor packet once per second

volatile bool lastSendSuccess = false;

#if ESP_ARDUINO_VERSION >= ESP_ARDUINO_VERSION_VAL(3, 3, 0)
void OnDataSent(const wifi_tx_info_t *tx_info, esp_now_send_status_t status) {
#else
void OnDataSent(const uint8_t *mac_addr, esp_now_send_status_t status) {
#endif
  lastSendSuccess = (status == ESP_NOW_SEND_SUCCESS);
}

void initIMU() {
  Wire.begin(SDA_PIN, SCL_PIN);

  Wire.beginTransmission(IMU_ADDR);
  Wire.write(0x6B); // PWR_MGMT_1
  Wire.write(0x00); // Wake up MPU-6500 / MPU-6050
  Wire.endTransmission(true);
  delay(50);

  Wire.beginTransmission(IMU_ADDR);
  Wire.write(0x1C); // ACCEL_CONFIG
  Wire.write(0x10); // +/- 8g range (4096 LSB/g)
  Wire.endTransmission(true);
  delay(10);
}

bool readAccelMS2(float &ax, float &ay, float &az) {
  Wire.beginTransmission(IMU_ADDR);
  Wire.write(0x3B); // ACCEL_XOUT_H
  if (Wire.endTransmission(false) != 0) return false;
  if (Wire.requestFrom(IMU_ADDR, (uint8_t)6, (uint8_t)true) != 6) return false;

  int16_t rawX = (int16_t)((Wire.read() << 8) | Wire.read());
  int16_t rawY = (int16_t)((Wire.read() << 8) | Wire.read());
  int16_t rawZ = (int16_t)((Wire.read() << 8) | Wire.read());

  ax = (rawX / 4096.0f) * 9.80665f;
  ay = (rawY / 4096.0f) * 9.80665f;
  az = (rawZ / 4096.0f) * 9.80665f;
  return true;
}

void initEspNow() {
  WiFi.mode(WIFI_STA);
  WiFi.disconnect();
  esp_wifi_set_channel(WIFI_CHANNEL, WIFI_SECOND_CHAN_NONE);

  if (esp_now_init() != ESP_OK) {
    Serial.println("[ERROR] ESP-NOW init failed!");
    while (1) delay(1000);
  }

  esp_now_register_send_cb(OnDataSent);

  esp_now_peer_info_t peerInfo = {};
  memcpy(peerInfo.peer_addr, baseStationMac, 6);
  peerInfo.channel = WIFI_CHANNEL;
  peerInfo.encrypt = false;

  if (esp_now_add_peer(&peerInfo) != ESP_OK) {
    Serial.println("[ERROR] Failed to add BASE_STATION peer!");
    while (1) delay(1000);
  }
}

void setup() {
  Serial.begin(115200);
  delay(500);

  pinMode(BUZZER_PIN, OUTPUT);
  pinMode(LED_PIN, OUTPUT);
  pinMode(CANCEL_BTN_PIN, INPUT_PULLUP);
  digitalWrite(LED_PIN, LOW);

  initIMU();
  initEspNow();

  Serial.println("==========================================");
  Serial.println("[OK] HELMET_01 IMU, MQ-2 & ESP-NOW Ready");
  Serial.print("My MAC      : ");
  Serial.println(WiFi.macAddress());
  Serial.printf("Base station MAC: %02X:%02X:%02X:%02X:%02X:%02X\n",
                baseStationMac[0], baseStationMac[1], baseStationMac[2],
                baseStationMac[3], baseStationMac[4], baseStationMac[5]);
  Serial.print("Wi-Fi Chan  : ");
  Serial.println(WIFI_CHANNEL);
  Serial.println("==========================================");
}

void loop() {
  unsigned long now = millis();
  static unsigned long lastImuMs = 0;
  static float ax = 0, ay = 0, az = 0, totalAccel = 0;
  static bool imuOk = false;

  // Sample IMU at 50 Hz (every 20 ms) instead of spamming I2C continuously
  if (now - lastImuMs >= 20) {
    lastImuMs = now;
    imuOk = readAccelMS2(ax, ay, az);
    if (imuOk) {
      totalAccel = sqrt(ax * ax + ay * ay + az * az);
      bool isUpright = (az > 7.0f && totalAccel < 14.0f);

      // 1. Trigger 10s PRE_ALERT on impact > 22.0 m/s^2 outside 3s cooldown
      if (totalAccel > 22.0f && currentFallState == NORMAL && (now - lastCancelTime > COOLDOWN_MS)) {
        currentFallState = PRE_ALERT;
        fallTriggerTime = now;
        Serial.println("[STATE] Impact detected -> PRE_ALERT (10s grace period)");
      }

      // 2. Upright false-alarm cancellation (active LOW button, debounced)
      if (digitalRead(CANCEL_BTN_PIN) == LOW && currentFallState != NORMAL && (now - lastBtnPress > 300)) {
        lastBtnPress = now;
        if (isUpright) {
          currentFallState = NORMAL;
          lastCancelTime = now;
          noTone(BUZZER_PIN);
          digitalWrite(LED_PIN, LOW);
          Serial.println("[STATE] Upright cancel accepted -> NORMAL");
        } else {
          Serial.println("[STATE] Cancel rejected (helmet not upright)");
        }
      }

      // 3. Escalate to CONFIRMED_FALL after 10 seconds without upright cancel
      if (currentFallState == PRE_ALERT && (now - fallTriggerTime >= GRACE_PERIOD_MS)) {
        currentFallState = CONFIRMED_FALL;
        Serial.println("[STATE] Grace period expired -> CONFIRMED_FALL");
      }
    }
  }

  // 4. Sample MQ-2, drive alerts, and transmit ESP-NOW packet every 1.5 seconds
  if (now - lastTelemetryMs >= TELEMETRY_INTERVAL_MS) {
    lastTelemetryMs = now;

    int mq2Raw = constrain(analogRead(MQ2_PIN), 0, 4095);
    int ch4_ppm = (mq2Raw < 3200)
                    ? map(mq2Raw, 0, 3199, 10, 400)
                    : map(mq2Raw, 3200, 4095, 1001, 2500);
    int co_ppm  = (mq2Raw < 3200)
                    ? map(mq2Raw, 0, 3199, 2, 20)
                    : map(mq2Raw, 3200, 4095, 51, 120);

    bool fall_detected = (currentFallState == CONFIRMED_FALL);
    const char* alertType = "NONE";

    if (currentFallState == CONFIRMED_FALL) {
      alertType = "FALL";
    } else if (currentFallState == PRE_ALERT) {
      alertType = "FALL_WARNING";
    } else if (ch4_ppm > 1000 || co_ppm > 50) {
      alertType = "GAS_HIGH";
    }

    // Drive local buzzer + LED
    if (strcmp(alertType, "FALL_WARNING") == 0) {
      digitalWrite(LED_PIN, !digitalRead(LED_PIN));
      tone(BUZZER_PIN, 800, 150);
    } else if (strcmp(alertType, "NONE") != 0) {
      digitalWrite(LED_PIN, HIGH);
      tone(BUZZER_PIN, 1200, 500);
    } else {
      digitalWrite(LED_PIN, LOW);
      noTone(BUZZER_PIN);
    }

    TelemetryPacket pkt = {};
    strlcpy(pkt.miner_id, "HELMET_01", sizeof(pkt.miner_id));
    strlcpy(pkt.anchor_id, "", sizeof(pkt.anchor_id));
    pkt.rssi = 0;
    pkt.ch4_ppm = ch4_ppm;
    pkt.co_ppm = co_ppm;
    pkt.fall_detected = fall_detected ? 1 : 0;
    strlcpy(pkt.alert_type, alertType, sizeof(pkt.alert_type));

    esp_err_t res = esp_now_send(baseStationMac, (uint8_t*)&pkt, sizeof(pkt));

    if (imuOk) {
      Serial.printf("Accel(%.2f, %.2f, %.2f | %.2f) | MQ2:%d -> ch4:%d co:%d fall:%d alert:%s | TX:%s ACK:%s\n",
                    ax, ay, az, totalAccel, mq2Raw,
                    pkt.ch4_ppm, pkt.co_ppm, pkt.fall_detected, pkt.alert_type,
                    (res == ESP_OK ? "OK" : "ERR"),
                    (lastSendSuccess ? "YES" : "NO"));
    } else {
      Serial.printf("IMU:ERR (check SDA=22/SCL=21 wires) | MQ2:%d -> ch4:%d co:%d | TX:%s ACK:%s\n",
                    mq2Raw, pkt.ch4_ppm, pkt.co_ppm,
                    (res == ESP_OK ? "OK" : "ERR"),
                    (lastSendSuccess ? "YES" : "NO"));
    }
  }
}
