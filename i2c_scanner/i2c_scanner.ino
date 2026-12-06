/*
 * I2C & MPU Chip Diagnostic Scanner
 * Checks SDA=21/SCL=22 (and swapped SDA=22/SCL=21), then reads WHO_AM_I (0x75).
 */

#include <Wire.h>

uint8_t readWhoAmI(uint8_t addr) {
  Wire.beginTransmission(addr);
  Wire.write(0x75); // WHO_AM_I register
  if (Wire.endTransmission(false) != 0) return 0xFF;
  if (Wire.requestFrom((int)addr, 1) != 1) return 0xFF;
  return Wire.read();
}

void scanBus(int sda, int scl, const char* label) {
  static bool wireStarted = false;
  if (wireStarted) {
    Wire.end();
  }
  Wire.begin(sda, scl);
  wireStarted = true;
  Wire.setClock(100000);
  delay(50);

  Serial.printf("\n--- Scanning %s (SDA=%d, SCL=%d) ---\n", label, sda, scl);
  int count = 0;

  for (uint8_t addr = 1; addr < 127; addr++) {
    Wire.beginTransmission(addr);
    uint8_t err = Wire.endTransmission();
    if (err == 0) {
      count++;
      Serial.printf("Found I2C device at 0x%02X", addr);
      if (addr == 0x68 || addr == 0x69) {
        uint8_t id = readWhoAmI(addr);
        Serial.printf(" | WHO_AM_I = 0x%02X ", id);
        if (id == 0x68)      Serial.print("(Genuine MPU-6050)");
        else if (id == 0x70) Serial.print("(MPU-6500!)");
        else if (id == 0x71) Serial.print("(MPU-9250!)");
        else                 Serial.print("(Clone / Other IMU)");
      }
      Serial.println();
    }
  }

  if (count == 0) {
    Serial.println("No I2C devices found.");
  }
}

void setup() {
  Serial.begin(115200);
  delay(1000);
  Serial.println("\n=== MPU I2C Diagnostic ===");
}

void loop() {
  scanBus(21, 22, "Default Pins");
  scanBus(22, 21, "Swapped Pins");
  delay(4000);
}
