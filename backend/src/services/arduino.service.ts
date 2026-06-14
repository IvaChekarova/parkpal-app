import { SerialPort } from 'serialport';
import { ReadlineParser } from '@serialport/parser-readline';
import prisma from '../utils/prisma';

// ── In-memory state ───────────────────────────────────────────────────────────
// Single source of truth for the IoT status endpoint.
// env vars are read inside initArduinoService (after dotenv has run), not here.
export const iotState = {
  parkingId:           null as string | null,
  totalSpots:          5,
  availableSpots:      5,
  lastEvent:           null as 'ENTRY' | 'EXIT' | null,
  updatedAt:           new Date(),
  vehicleWaitingEntry: false, // set when Arduino sends ENTRY_WAITING
  vehicleWaitingExit:  false, // set when Arduino sends EXIT_WAITING
  serialConnected:     false,
};

// Module-level reference so controllers can write back to Arduino
let serialRef: InstanceType<typeof SerialPort> | null = null;

// ── Write to Arduino ──────────────────────────────────────────────────────────
// Called by controllers to open gates. Safe when serial is not connected.
export function sendToArduino(message: string): void {
  if (!serialRef || !serialRef.isOpen) {
    console.log(`[Arduino] (no serial) → would send: "${message}"`);
    return;
  }
  serialRef.write(`${message}\n`, (err) => {
    if (err) console.warn(`[Arduino] Write error: ${err.message}`);
    else     console.log(`[Arduino] → Sent: "${message}"`);
  });
}

// ── Spot counter ──────────────────────────────────────────────────────────────
// Called whenever a vehicle is confirmed to have entered or exited.
export async function handleIotEvent(event: 'ENTRY' | 'EXIT'): Promise<void> {
  if (event === 'ENTRY') {
    iotState.availableSpots = Math.max(0, iotState.availableSpots - 1);
  } else {
    iotState.availableSpots = Math.min(iotState.totalSpots, iotState.availableSpots + 1);
  }
  iotState.lastEvent = event;
  iotState.updatedAt = new Date();

  console.log(`[Arduino] ${event} → ${iotState.availableSpots}/${iotState.totalSpots} spots available`);

  if (iotState.parkingId) {
    try {
      await prisma.parkingLocation.update({
        where: { id: iotState.parkingId },
        data:  { availableSpots: iotState.availableSpots },
      });
    } catch (e: any) {
      console.warn(`[Arduino] DB sync failed: ${e.message}`);
    }
  }
}

// ── DB seed ───────────────────────────────────────────────────────────────────
async function loadStateFromDb(): Promise<void> {
  if (!iotState.parkingId) return;
  try {
    const parking = await prisma.parkingLocation.findUnique({ where: { id: iotState.parkingId } });
    if (parking) {
      iotState.totalSpots     = parking.totalSpots;
      iotState.availableSpots = parking.availableSpots ?? parking.totalSpots;
      console.log(`[Arduino] Loaded from DB: ${iotState.availableSpots}/${iotState.totalSpots} at "${parking.name}"`);
    } else {
      console.warn(`[Arduino] IOT_PARKING_ID "${iotState.parkingId}" not found in DB — using defaults`);
    }
  } catch (e: any) {
    console.warn(`[Arduino] Could not load state from DB: ${e.message}`);
  }
}

// ── Serial listener ───────────────────────────────────────────────────────────
// Safe to call even when Arduino is not connected — logs a warning and continues.
export async function initArduinoService(): Promise<void> {
  // Read env vars here — dotenv.config() has already run by the time this is called
  iotState.parkingId      = process.env.IOT_PARKING_ID ?? null;
  iotState.totalSpots     = parseInt(process.env.IOT_TOTAL_SPOTS ?? '5');
  iotState.availableSpots = iotState.totalSpots;

  await loadStateFromDb();

  const portPath = process.env.ARDUINO_PORT;
  if (!portPath) {
    console.warn('[Arduino] ARDUINO_PORT not set — Serial listener disabled.');
    console.warn('[Arduino] Use /iot/simulate-* endpoints or Serial Monitor for testing.');
    return;
  }

  const baudRate = parseInt(process.env.ARDUINO_BAUD_RATE ?? '9600');

  try {
    const serial = new SerialPort({ path: portPath, baudRate, autoOpen: false });
    const parser = serial.pipe(new ReadlineParser({ delimiter: '\n' }));

    serial.open((err) => {
      if (err) {
        console.warn(`[Arduino] Could not open "${portPath}": ${err.message}`);
        console.warn('[Arduino] Running in simulation-only mode.');
        return;
      }
      serialRef = serial;
      iotState.serialConnected = true;
      // Flush buffer so messages accumulated while backend was offline are discarded
      serial.flush((flushErr) => {
        if (flushErr) console.warn(`[Arduino] Buffer flush warning: ${flushErr.message}`);
      });
      console.log(`[Arduino] Connected on ${portPath} at ${baudRate} baud`);
    });

    parser.on('data', (line: string) => {
      const msg = line.trim().toUpperCase();

      if (msg === 'ENTRY_WAITING') {
        // Vehicle held at entry sensor for 4 s — backend now waits for QR scan
        iotState.vehicleWaitingEntry = true;
        console.log('[Arduino] Vehicle waiting at entry gate — awaiting QR scan');

      } else if (msg === 'EXIT_WAITING') {
        // Vehicle held at exit sensor for 4 s — auto-confirm and open
        iotState.vehicleWaitingExit = true;
        console.log('[Arduino] Vehicle waiting at exit gate — auto-confirming exit');
        sendToArduino('OPEN_EXIT');
        handleIotEvent('EXIT');
        iotState.vehicleWaitingExit = false;

      } else if (msg === 'ENTRY' || msg === 'EXIT') {
        // Legacy messages still supported (useful in Serial Monitor tests)
        handleIotEvent(msg);

      } else if (msg.length > 0) {
        console.log(`[Arduino] Ignored unknown message: "${line.trim()}"`);
      }
    });

    serial.on('error', (err: Error) => {
      console.warn(`[Arduino] Serial error: ${err.message}`);
      serialRef = null;
      iotState.serialConnected = false;
    });

    serial.on('close', () => {
      serialRef = null;
      iotState.serialConnected = false;
      console.warn('[Arduino] Serial port closed');
    });

  } catch (e: any) {
    console.warn(`[Arduino] Failed to initialize: ${e.message}`);
    console.warn('[Arduino] Running in simulation-only mode.');
  }
}
