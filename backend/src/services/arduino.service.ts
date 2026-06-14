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
  vehicleWaitingEntrySince: null as Date | null,
  vehicleWaitingExit:  false, // set when Arduino sends EXIT_WAITING
  vehicleWaitingExitSince: null as Date | null,
  serialConnected:     false,
};

// Module-level reference so controllers can write back to Arduino
let serialRef: InstanceType<typeof SerialPort> | null = null;
let pendingAck: {
  expected: string;
  resolve: () => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout;
} | null = null;

function clearPendingAck(error?: Error) {
  if (!pendingAck) return;
  clearTimeout(pendingAck.timer);
  const current = pendingAck;
  pendingAck = null;
  if (error) current.reject(error);
  else current.resolve();
}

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

// Used by validated gate endpoints where a missing/failed serial connection
// must prevent the reservation from being marked as entered.
export function sendToArduinoRequired(message: string, expectedAck?: string, timeoutMs = 5000): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!serialRef || !serialRef.isOpen) {
      reject(new Error('Arduino is not connected'));
      return;
    }
    if (expectedAck && pendingAck) {
      reject(new Error('Another Arduino command is still awaiting confirmation'));
      return;
    }

    if (expectedAck) {
      pendingAck = {
        expected: expectedAck.toUpperCase(),
        resolve,
        reject,
        timer: setTimeout(() => {
          clearPendingAck(new Error(`Arduino did not confirm ${message}`));
        }, timeoutMs),
      };
    }

    serialRef.write(`${message}\n`, err => {
      if (err) {
        console.warn(`[Arduino] Write error: ${err.message}`);
        if (expectedAck) clearPendingAck(err);
        reject(err);
        return;
      }

      serialRef!.drain(drainError => {
        if (drainError) {
          console.warn(`[Arduino] Drain error: ${drainError.message}`);
          if (expectedAck) clearPendingAck(drainError);
          reject(drainError);
          return;
        }
        console.log(`[Arduino] → Sent: "${message}"`);
        if (!expectedAck) resolve();
      });
    });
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

      if (pendingAck && msg === pendingAck.expected) {
        console.log(`[Arduino] ← Confirmed: "${msg}"`);
        clearPendingAck();

      } else if (msg === 'ENTRY_WAITING') {
        // Arduino sends this only after 4 continuous seconds of detection.
        iotState.vehicleWaitingEntry = true;
        iotState.vehicleWaitingEntrySince = new Date();
        console.log('[Arduino] Vehicle waiting at entry');

      } else if (msg === 'ENTRY_CLEAR') {
        iotState.vehicleWaitingEntry = false;
        iotState.vehicleWaitingEntrySince = null;
        console.log('[Arduino] Entry sensor clear');

      } else if (msg === 'ENTRY_GATE_REJECTED') {
        clearPendingAck(new Error('Arduino rejected OPEN_ENTRY because no vehicle is at the entry sensor'));
        console.warn('[Arduino] Entry gate command rejected — entry sensor is clear');

      } else if (msg === 'ENTRY_GATE_CLOSED') {
        console.log('[Arduino] Entry gate closed');

      } else if (msg === 'EXIT_GATE_REJECTED') {
        clearPendingAck(new Error('Arduino rejected OPEN_EXIT because no vehicle is at the exit sensor'));
        console.warn('[Arduino] Exit gate command rejected — exit sensor is clear');

      } else if (msg === 'EXIT_GATE_CLOSED') {
        console.log('[Arduino] Exit gate closed');

      } else if (msg === 'EXIT_CLEAR') {
        iotState.vehicleWaitingExit = false;
        iotState.vehicleWaitingExitSince = null;
        console.log('[Arduino] Exit sensor clear');

      } else if (msg === 'PARKPAL_READY') {
        console.log('[Arduino] ParkPal gate controller ready');

      } else if (msg === 'EXIT_WAITING') {
        // Arduino sends this only after 4 continuous seconds of detection.
        iotState.vehicleWaitingExit = true;
        iotState.vehicleWaitingExitSince = new Date();
        console.log('[Arduino] Vehicle waiting at exit');

      } else if (msg === 'ENTRY' || msg === 'EXIT') {
        // Legacy messages still supported (useful in Serial Monitor tests)
        handleIotEvent(msg);

      } else if (msg.length > 0) {
        console.log(`[Arduino] Ignored unknown message: "${line.trim()}"`);
      }
    });

    serial.on('error', (err: Error) => {
      console.warn(`[Arduino] Serial error: ${err.message}`);
      clearPendingAck(err);
      serialRef = null;
      iotState.serialConnected = false;
    });

    serial.on('close', () => {
      clearPendingAck(new Error('Arduino serial port closed'));
      serialRef = null;
      iotState.serialConnected = false;
      console.warn('[Arduino] Serial port closed');
    });

  } catch (e: any) {
    console.warn(`[Arduino] Failed to initialize: ${e.message}`);
    console.warn('[Arduino] Running in simulation-only mode.');
  }
}
