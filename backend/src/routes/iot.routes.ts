import { Router } from 'express';
import {
  openGate, simulateEntry, simulateExit, simulateAvailability,
  getParkingStatus, arduinoSimulateEntry, arduinoSimulateExit,
  getIotStatus, verifyTicket, simulateValidTicket, openEntryManual, openExitManual,
} from '../controllers/iot.controller';

const router = Router();

// ── Legacy QR-ticket app endpoints ────────────────────────────────────────────
router.post('/gate/open',               openGate);
router.post('/entry',                   simulateEntry);
router.post('/exit',                    simulateExit);
router.post('/simulate-availability',   simulateAvailability);

// ── Spot-count helpers ────────────────────────────────────────────────────────
router.get( '/parking-status',          getParkingStatus);
router.post('/simulate-entry',          arduinoSimulateEntry);
router.post('/simulate-exit',           arduinoSimulateExit);

// ── Hardware gate flow ────────────────────────────────────────────────────────
router.get( '/status',                  getIotStatus);           // full Arduino state
router.get( '/verify-ticket/:ticketCode', verifyTicket);         // QR scan → gate open
router.post('/simulate-valid-ticket',   simulateValidTicket);    // test without phone/QR
router.post('/open-entry',              openEntryManual);        // manual entry
router.post('/open-exit',               openExitManual);         // manual exit

export default router;
