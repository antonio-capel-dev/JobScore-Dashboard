import { Router } from "express";
import {
    updateOfferStatus,
    getOffers,
    getRole,
    getDecisionInbox,
    importOffers,
    triggerPipeline,
    purgeLowScoreOffers,
    uploadOffersCsv,
    createManualOffer,
    getImport,
    createApplicationKit
} from "../controllers/offers.controller";
import { requireOwner, requireOwnerSession } from "../middleware/auth";

const router = Router();

// El catálogo real exige autorización; la demo pública vive en el frontend.
router.get('/auth/role', getRole);
router.get('/offers', getOffers);
router.get('/offers/decision-inbox', requireOwnerSession, getDecisionInbox);

// Escritura y operaciones internas: solo el propietario (token de Supabase o API key de ingesta)
router.get('/offers/import-jobs/:jobId', requireOwner, getImport);
router.post('/pipeline/run', requireOwner, triggerPipeline);
router.post('/offers/upload', requireOwner, uploadOffersCsv);
router.post('/offers/manual', requireOwnerSession, createManualOffer);
router.delete('/offers/purge', requireOwnerSession, purgeLowScoreOffers);
router.post('/offers/import/:fuente', requireOwner, importOffers);
router.patch('/offers/:id/status', requireOwnerSession, updateOfferStatus);
// Kit de candidatura con IA: genera borradores, no guarda nada
router.post('/offers/:id/kit', requireOwnerSession, createApplicationKit);

export default router;
