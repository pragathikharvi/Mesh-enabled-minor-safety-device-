/*
 * Step 1: ESP32 Board Health Check & MAC Address Finder
 * Flash this to each of your 3 ESP32 DevKit V1 boards one by one.
 * Open Serial Monitor at 115200 baud and record each board's STA MAC address.
 */

#include <WiFi.h>

void setup() {
  Serial.begin(115200);
  delay(1000);

  WiFi.mode(WIFI_STA);
  delay(200);

  String mac = WiFi.macAddress();

  Serial.println("\n==========================================");
  Serial.println("ESP32 Board Test & MAC Address Finder");
  Serial.print("Chip Model : ");
  Serial.println(ESP.getChipModel());
  Serial.print("STA MAC    : ");
  Serial.println(mac);
  Serial.println("==========================================");
  Serial.println("Copy the MAC bytes above into:");
  Serial.println(" - anchorMac[]      in helmet_node.ino");
  Serial.println(" - baseStationMac[] in anchor_node.ino");
}

void loop() {
  delay(5000);
  Serial.print("Alive | MAC: ");
  Serial.println(WiFi.macAddress());
}
