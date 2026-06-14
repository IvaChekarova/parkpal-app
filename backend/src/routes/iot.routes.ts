import { Router } from 'express';
import {
  openGate, simulateEntry, simulateExit, simulateAvailability,
  getParkingStatus, arduinoSimulateEntry, arduinoSimulateExit,
  getIotStatus, verifyTicket, simulateValidTicket, openEntryManual, openExitManual,
  openEntryGate, openExitGate,
} from '../controllers/iot.controller';
import { authenticate } from '../middleware/auth.middleware';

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
router.get( '/verify-ticket/:ticketCode', verifyTicket);         // validation only
router.post('/open-entry-gate', authenticate, openEntryGate);    // only physical entry path
router.post('/open-exit-gate', authenticate, openExitGate);      // only physical exit path
router.post('/simulate-valid-ticket',   simulateValidTicket);    // disabled legacy route
router.post('/open-entry',              openEntryManual);        // disabled legacy route
router.post('/open-exit',               openExitManual);         // manual exit

export default router;
