import { Router } from "express";
import {
    updateOfferStatus,
    getOffers,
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

// Lectura pública: cualquiera ve las ofertas; el controlador oculta fase y notas a quien no es el propietario
router.get('/offers', getOffers);
router.get('/offers/decision-inbox', requireOwnerSession, getDecisionInbox);

// Escritura y operaciones internas: solo el propietario (token de Supabase o API key de ingesta)
router.get('/offers/import-jobs/:jobId', requireOwner, getImport);
router.post('/pipeline/run', requireOwner, triggerPipeline);
router.post('/offers/upload', requireOwner, uploadOffersCsv);
router.post('/offers/manual', requireOwner, createManualOffer);
router.delete('/offers/purge', requireOwner, purgeLowScoreOffers);
router.post('/offers/import/:fuente', requireOwner, importOffers);
router.patch('/offers/:id/status', requireOwner, updateOfferStatus);
// Kit de candidatura con IA: genera borradores, no guarda nada
router.post('/offers/:id/kit', requireOwner, createApplicationKit);

export default router;
