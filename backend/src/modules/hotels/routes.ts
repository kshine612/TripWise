import { Router } from 'express';
import { listCatalog } from '../locations/listing';

export const hotels = Router();
hotels.get('/hotels', listCatalog('hotels'));
