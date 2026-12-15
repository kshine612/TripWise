import { Router } from 'express';
import { listCatalog } from '../locations/listing';

export const activities = Router();
activities.get('/activities', listCatalog('activities'));
activities.get('/attractions', listCatalog('attractions'));
