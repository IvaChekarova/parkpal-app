#include <Servo.h>

Servo entryServo;
Servo exitServo;

const int ENTRY_SERVO_PIN = 5;
const int EXIT_SERVO_PIN = 9;
const int ENTRY_IR_PIN = 2;
const int EXIT_IR_PIN = 7;

const int DETECTION_LED_PIN = 13;
const int RED_LED_PIN = 12;
const int GREEN_LED_PIN = 11;

const int ENTRY_CLOSED_ANGLE = 90;
const int ENTRY_OPEN_ANGLE = 10;
const int EXIT_CLOSED_ANGLE = 0;
const int EXIT_OPEN_ANGLE = 90;
const unsigned long DETECT_DELAY_MS = 4000;
const unsigned long EXIT_CLEAR_DELAY_MS = 1500;

unsigned long entryDetectStart = 0;
bool entryDetecting = false;
bool entrySentWaiting = false;
bool entryGateOpen = false;

unsigned long exitDetectStart = 0;
unsigned long exitClearStart = 0;
bool exitDetecting = false;
bool exitSentWaiting = false;
bool exitGateOpen = false;

String serialBuffer = "";

void moveServo(Servo &servo, int fromAngle, int toAngle) {
  int step = fromAngle < toAngle ? 1 : -1;
  for (int angle = fromAngle; angle != toAngle; angle += step) {
    servo.write(angle);
    delay(15);
  }
  servo.write(toAngle);
}

void openGate(Servo &servo, int closedAngle, int openAngle) {
  moveServo(servo, closedAngle, openAngle);
}

void closeGate(Servo &servo, int closedAngle, int openAngle) {
  moveServo(servo, openAngle, closedAngle);
}

void handleBackendCommand(String command) {
  command.trim();
  command.toUpperCase();

  if (command == "OPEN_ENTRY") {
    // Final hardware safeguard: never open if the vehicle left after
    // ENTRY_WAITING but before the backend command arrived.
    bool vehicleStillPresent = digitalRead(ENTRY_IR_PIN) == LOW;
    if (!vehicleStillPresent || !entrySentWaiting || entryGateOpen) {
      Serial.println("ENTRY_GATE_REJECTED");
      return;
    }

    openGate(entryServo, ENTRY_CLOSED_ANGLE, ENTRY_OPEN_ANGLE);
    entryGateOpen = true;
    Serial.println("ENTRY_GATE_OPENED");
    return;
  }

  if (command == "OPEN_EXIT") {
    bool vehicleStillPresent = digitalRead(EXIT_IR_PIN) == LOW;
    if (!vehicleStillPresent || !exitSentWaiting || exitGateOpen) {
      Serial.println("EXIT_GATE_REJECTED");
      return;
    }

    openGate(exitServo, EXIT_CLOSED_ANGLE, EXIT_OPEN_ANGLE);
    exitGateOpen = true;
    Serial.println("EXIT_GATE_OPENED");
    return;
  }
}

void readBackendCommands() {
  while (Serial.available() > 0) {
    char character = (char)Serial.read();

    if (character == '\n') {
      handleBackendCommand(serialBuffer);
      serialBuffer = "";
    } else if (character != '\r') {
      serialBuffer += character;
    }
  }
}

void updateEntryGate() {
  bool vehicleDetected = digitalRead(ENTRY_IR_PIN) == LOW;

  if (vehicleDetected) {
    if (!entryDetecting) {
      entryDetecting = true;
      entryDetectStart = millis();
    }

    if (!entrySentWaiting && millis() - entryDetectStart >= DETECT_DELAY_MS) {
      Serial.println("ENTRY_WAITING");
      entrySentWaiting = true;
    }
    return;
  }

  bool hadEntryActivity = entryDetecting || entrySentWaiting || entryGateOpen;

  if (entryGateOpen) {
    closeGate(entryServo, ENTRY_CLOSED_ANGLE, ENTRY_OPEN_ANGLE);
    entryGateOpen = false;
    Serial.println("ENTRY_GATE_CLOSED");
  }

  entryDetecting = false;
  entrySentWaiting = false;
  entryDetectStart = 0;

  if (hadEntryActivity) {
    Serial.println("ENTRY_CLEAR");
  }
}

void updateExitGate() {
  bool vehicleDetected = digitalRead(EXIT_IR_PIN) == LOW;

  if (vehicleDetected) {
    exitClearStart = 0;

    if (!exitDetecting) {
      exitDetecting = true;
      exitDetectStart = millis();
    }

    if (!exitSentWaiting && millis() - exitDetectStart >= DETECT_DELAY_MS) {
      Serial.println("EXIT_WAITING");
      exitSentWaiting = true;
    }
    return;
  }

  bool hadExitActivity = exitDetecting || exitSentWaiting || exitGateOpen;

  if (exitGateOpen) {
    if (exitClearStart == 0) {
      exitClearStart = millis();
      return;
    }

    if (millis() - exitClearStart < EXIT_CLEAR_DELAY_MS) {
      return;
    }

    closeGate(exitServo, EXIT_CLOSED_ANGLE, EXIT_OPEN_ANGLE);
    exitGateOpen = false;
    Serial.println("EXIT_GATE_CLOSED");
  }

  exitDetecting = false;
  exitSentWaiting = false;
  exitDetectStart = 0;
  exitClearStart = 0;

  if (hadExitActivity) {
    Serial.println("EXIT_CLEAR");
  }
}

void updateLeds() {
  bool anyGateOpen = entryGateOpen || exitGateOpen;
  bool anyVehicleDetected = entryDetecting || exitDetecting;

  digitalWrite(DETECTION_LED_PIN, anyVehicleDetected ? HIGH : LOW);
  digitalWrite(GREEN_LED_PIN, anyGateOpen ? HIGH : LOW);
  digitalWrite(RED_LED_PIN, anyGateOpen ? LOW : HIGH);
}

void setup() {
  pinMode(ENTRY_IR_PIN, INPUT);
  pinMode(EXIT_IR_PIN, INPUT);
  pinMode(DETECTION_LED_PIN, OUTPUT);
  pinMode(RED_LED_PIN, OUTPUT);
  pinMode(GREEN_LED_PIN, OUTPUT);

  entryServo.attach(ENTRY_SERVO_PIN);
  exitServo.attach(EXIT_SERVO_PIN);
  entryServo.write(ENTRY_CLOSED_ANGLE);
  exitServo.write(EXIT_CLOSED_ANGLE);

  digitalWrite(RED_LED_PIN, HIGH);
  digitalWrite(GREEN_LED_PIN, LOW);
  digitalWrite(DETECTION_LED_PIN, LOW);

  Serial.begin(9600);
  Serial.println("PARKPAL_READY");
}

void loop() {
  readBackendCommands();
  updateEntryGate();
  updateExitGate();
  updateLeds();
}
